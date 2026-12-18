using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.DTOs.Customizer;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Entities;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;

namespace Gearvn.Tests;

public class ShowroomBookingTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task GetShowrooms_ReturnsTwoShowroomsAndSixActiveStations()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();

        var resp = await client.GetAsync("/api/showrooms");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        var showrooms = await resp.Content.ReadFromJsonAsync<List<ShowroomDto>>(JsonOptions);
        Assert.NotNull(showrooms);
        Assert.Equal(2, showrooms.Count);
        Assert.Equal(6, showrooms.Sum(s => s.Stations.Count));
        Assert.Contains(showrooms, s => s.Slug == "gearvn-atelier-hcm-q1");
        Assert.Contains(showrooms, s => s.Slug == "gearvn-atelier-hn-hk");
    }

    [Fact]
    public async Task GetAvailability_ShowsBlockedLimitedFullAndAvailableStatuses()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();
        var targetDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(3);

        Guid hcmShowroomId;
        Guid kbLabId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hcm = await db.Showrooms.FirstAsync(s => s.Slug == "gearvn-atelier-hcm-q1");
            var kbLab = await db.ExperienceStations.FirstAsync(st => st.ShowroomId == hcm.Id && st.Name == "Keyboard & Switch Lab");
            hcmShowroomId = hcm.Id;
            kbLabId = kbLab.Id;

            // Block 11:00
            db.StationBlockedSlots.Add(new StationBlockedSlot
            {
                StationId = kbLabId,
                BlockedDate = targetDate,
                TimeSlot = "11:00",
                Reason = "Bảo trì switch tester"
            });

            // Cancelled booking at 09:30 -> must NOT consume capacity
            db.ExperienceBookings.Add(new ExperienceBooking
            {
                BookingCode = "EXP-TEST-CANC",
                ShowroomId = hcmShowroomId,
                StationId = kbLabId,
                BookingDate = targetDate,
                TimeSlot = "09:30",
                GuestName = "Cancelled Guest",
                GuestPhone = "0900000000",
                Status = "CANCELLED",
                QrToken = "tok-cancel-0930"
            });

            // 2 bookings at 14:00 (Max=3 -> 1 remaining -> LIMITED)
            for (var i = 1; i <= 2; i++)
            {
                db.ExperienceBookings.Add(new ExperienceBooking
                {
                    BookingCode = $"EXP-TEST-LIM{i}",
                    ShowroomId = hcmShowroomId,
                    StationId = kbLabId,
                    BookingDate = targetDate,
                    TimeSlot = "14:00",
                    GuestName = $"Guest {i}",
                    GuestPhone = $"090000001{i}",
                    Status = "CONFIRMED",
                    QrToken = $"tok-lim-{i}"
                });
            }

            // 3 bookings at 15:30 (Max=3 -> 0 remaining -> FULL)
            for (var i = 1; i <= 3; i++)
            {
                db.ExperienceBookings.Add(new ExperienceBooking
                {
                    BookingCode = $"EXP-TEST-FUL{i}",
                    ShowroomId = hcmShowroomId,
                    StationId = kbLabId,
                    BookingDate = targetDate,
                    TimeSlot = "15:30",
                    GuestName = $"Full Guest {i}",
                    GuestPhone = $"090000002{i}",
                    Status = "PENDING",
                    QrToken = $"tok-ful-{i}"
                });
            }

            await db.SaveChangesAsync();
        }

        var availability = await client.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={kbLabId}&date={targetDate:yyyy-MM-dd}", JsonOptions);

        Assert.NotNull(availability);
        Assert.Equal(7, availability.Slots.Count);
        Assert.Equal(["09:30", "11:00", "12:30", "14:00", "15:30", "17:00", "18:30"], availability.Slots.Select(s => s.TimeSlot).ToArray());

        var slot0930 = availability.Slots.Single(s => s.TimeSlot == "09:30");
        Assert.Equal("AVAILABLE", slot0930.Status);
        Assert.Equal(3, slot0930.AvailableSpots);

        var slot1100 = availability.Slots.Single(s => s.TimeSlot == "11:00");
        Assert.True(slot1100.IsBlocked);
        Assert.Equal("BLOCKED", slot1100.Status);
        Assert.Equal(0, slot1100.AvailableSpots);

        var slot1400 = availability.Slots.Single(s => s.TimeSlot == "14:00");
        Assert.Equal("LIMITED", slot1400.Status);
        Assert.Equal(1, slot1400.AvailableSpots);

        var slot1530 = availability.Slots.Single(s => s.TimeSlot == "15:30");
        Assert.Equal("FULL", slot1530.Status);
        Assert.Equal(0, slot1530.AvailableSpots);
    }

    [Fact]
    public async Task CreateBooking_WithExperienceableProductsAndShareCode_ValidatesRulesAndBlockedSlots()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();
        var futureDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(4);

        // First save a custom 3D K-75 configuration so we can attach its ShareCode
        var saveCustomResp = await client.PostAsJsonAsync("/api/customizer/configurations", new SaveConfigurationRequest
        {
            ProductSlug = "gearvn-k75-pro",
            SelectedComponentCodes = ["case-obsidian", "plate-pc", "sw-oilking", "kc-a-chalk", "kc-m-obsidian", "kc-ac-vermilion"]
        });
        Assert.Equal(HttpStatusCode.Created, saveCustomResp.StatusCode);
        var savedConfig = await saveCustomResp.Content.ReadFromJsonAsync<SavedConfigurationDto>(JsonOptions);

        Guid hcmShowroomId;
        Guid kbLabId;
        Guid laptopStandId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hcm = await db.Showrooms.FirstAsync(s => s.Slug == "gearvn-atelier-hcm-q1");
            var kbLab = await db.ExperienceStations.FirstAsync(st => st.ShowroomId == hcm.Id && st.Name == "Keyboard & Switch Lab");
            var stand = await db.Products.FirstAsync(p => p.Slug == "gearvn-stand-cnc");
            hcmShowroomId = hcm.Id;
            kbLabId = kbLab.Id;
            laptopStandId = stand.Id;

            db.StationBlockedSlots.Add(new StationBlockedSlot
            {
                StationId = kbLabId,
                BlockedDate = futureDate,
                TimeSlot = "12:30",
                Reason = "Sự kiện workshop"
            });
            await db.SaveChangesAsync();
        }

        // Valid booking with experienceable gear + 3D ShareCode -> 201 Created
        var createResp = await client.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcmShowroomId,
            StationId = kbLabId,
            BookingDate = futureDate,
            TimeSlot = "09:30",
            GuestName = "Tran Minh Hieu",
            GuestPhone = "0908111222",
            GuestEmail = "hieu@gearvn.vn",
            SetupNotes = "Chuẩn bị sẵn switch Oil King",
            Items =
            [
                new CreateBookingItemRequest { ShareCode = savedConfig!.ShareCode },
                new CreateBookingItemRequest { ProductSlug = "gearvn-k65-he" }
            ]
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var booking = await createResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);
        Assert.NotNull(booking);
        Assert.StartsWith("EXP-", booking.BookingCode);
        Assert.Equal(32, booking.QrToken.Length);
        Assert.Equal("CONFIRMED", booking.Status);
        Assert.Equal(2, booking.Items.Count);
        Assert.Contains(booking.Items, i => i.ShareCode == savedConfig.ShareCode);

        // Reject > 5 items -> 400
        var tooManyResp = await client.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcmShowroomId,
            StationId = kbLabId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Test",
            GuestPhone = "0908111223",
            Items = Enumerable.Range(0, 6)
                .Select(_ => new CreateBookingItemRequest { ProductSlug = "gearvn-k75-pro" })
                .ToList()
        });
        Assert.Equal(HttpStatusCode.BadRequest, tooManyResp.StatusCode);

        // Reject IsExperienceable == false -> 400
        var nonExpResp = await client.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcmShowroomId,
            StationId = kbLabId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Test",
            GuestPhone = "0908111224",
            Items = [new CreateBookingItemRequest { ProductId = laptopStandId }]
        });
        Assert.Equal(HttpStatusCode.BadRequest, nonExpResp.StatusCode);

        // Blocked slot -> 409 Conflict + suggestedSlots
        var blockedResp = await client.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcmShowroomId,
            StationId = kbLabId,
            BookingDate = futureDate,
            TimeSlot = "12:30",
            GuestName = "Blocked Guest",
            GuestPhone = "0908111225",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-k75-pro" }]
        });
        Assert.Equal(HttpStatusCode.Conflict, blockedResp.StatusCode);
        using var doc = JsonDocument.Parse(await blockedResp.Content.ReadAsStringAsync());
        var suggested = doc.RootElement.GetProperty("suggestedSlots").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.NotEmpty(suggested);
        Assert.DoesNotContain("12:30", suggested);
    }

    [Fact]
    public async Task CreateBooking_ConcurrentDoubleBookingOnHnAcousticRoom_AllowsOnlyOne()
    {
        using var factory = await CreateSeededFactoryAsync();
        var futureDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(5);

        Guid hnShowroomId;
        Guid acousticHnId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hn = await db.Showrooms.FirstAsync(s => s.Slug == "gearvn-atelier-hn-hk");
            var acoustic = await db.ExperienceStations.FirstAsync(st => st.ShowroomId == hn.Id && st.Name == "Acoustic Listening Room");
            Assert.Equal(1, acoustic.MaxConcurrentGuests);
            hnShowroomId = hn.Id;
            acousticHnId = acoustic.Id;
        }

        using var client1 = factory.CreateClient();
        using var client2 = factory.CreateClient();

        var req1 = new CreateBookingRequest
        {
            ShowroomId = hnShowroomId,
            StationId = acousticHnId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Audiophile 1",
            GuestPhone = "0911111111",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-arc-01" }]
        };
        var req2 = new CreateBookingRequest
        {
            ShowroomId = hnShowroomId,
            StationId = acousticHnId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Audiophile 2",
            GuestPhone = "0922222222",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-arc-studio" }]
        };

        var responses = await Task.WhenAll(
            client1.PostAsJsonAsync("/api/bookings", req1),
            client2.PostAsJsonAsync("/api/bookings", req2));

        var statuses = responses.Select(r => r.StatusCode).OrderBy(s => (int)s).ToArray();
        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Conflict], statuses);

        var conflictResp = responses.Single(r => r.StatusCode == HttpStatusCode.Conflict);
        using (var doc = JsonDocument.Parse(await conflictResp.Content.ReadAsStringAsync()))
        {
            var suggested = doc.RootElement.GetProperty("suggestedSlots").EnumerateArray().Select(e => e.GetString()).ToList();
            Assert.Equal(3, suggested.Count);
            Assert.DoesNotContain("14:00", suggested);
        }

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var activeCount = await db.ExperienceBookings.CountAsync(b =>
                b.StationId == acousticHnId &&
                b.BookingDate == futureDate &&
                b.TimeSlot == "14:00" &&
                b.Status != "CANCELLED");
            Assert.Equal(1, activeCount);
        }
    }

    [Fact]
    public async Task RescheduleAndCancel_EnforcesOwnershipTwoHourRuleAndReleasesSlots()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var ownerClient = factory.CreateClient();
        using var otherClient = factory.CreateClient();
        var futureDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(2);

        var regOwner = await (await ownerClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "bookowner@gearvn.vn",
            Password = "Password123!",
            FullName = "Booking Owner"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        var regOther = await (await otherClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest
        {
            Email = "bookother@gearvn.vn",
            Password = "Password123!",
            FullName = "Other User"
        })).Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);

        ownerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regOwner!.AccessToken);
        otherClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regOther!.AccessToken);

        Guid hnShowroomId;
        Guid acousticHnId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hn = await db.Showrooms.FirstAsync(s => s.Slug == "gearvn-atelier-hn-hk");
            var acoustic = await db.ExperienceStations.FirstAsync(st => st.ShowroomId == hn.Id && st.Name == "Acoustic Listening Room");
            hnShowroomId = hn.Id;
            acousticHnId = acoustic.Id;
        }

        // Create booking at 14:00
        var createResp = await ownerClient.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hnShowroomId,
            StationId = acousticHnId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Booking Owner",
            GuestPhone = "0901234567",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-arc-01" }]
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);

        // /my shows owner booking; other user gets 403 on Get / Reschedule / Cancel
        var myBookings = await ownerClient.GetFromJsonAsync<List<BookingDto>>("/api/bookings/my", JsonOptions);
        Assert.Single(myBookings!, b => b.BookingCode == created!.BookingCode);

        Assert.Equal(HttpStatusCode.Forbidden, (await otherClient.GetAsync($"/api/bookings/{created!.BookingCode}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await otherClient.PostAsJsonAsync($"/api/bookings/{created.BookingCode}/cancel", new CancelBookingRequest())).StatusCode);

        // Reschedule 14:00 -> 17:00
        var rescheduleResp = await ownerClient.PatchAsJsonAsync($"/api/bookings/{created.BookingCode}/reschedule", new RescheduleBookingRequest
        {
            BookingDate = futureDate,
            TimeSlot = "17:00"
        });
        Assert.Equal(HttpStatusCode.OK, rescheduleResp.StatusCode);
        var rescheduled = await rescheduleResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);
        Assert.Equal("17:00", rescheduled!.TimeSlot);

        var availAfterReschedule = await ownerClient.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={acousticHnId}&date={futureDate:yyyy-MM-dd}", JsonOptions);
        Assert.Equal(1, availAfterReschedule!.Slots.Single(s => s.TimeSlot == "14:00").AvailableSpots);
        Assert.Equal(0, availAfterReschedule.Slots.Single(s => s.TimeSlot == "17:00").AvailableSpots);

        // Cancel >= 2 hours in advance -> Status CANCELLED and 17:00 spot freed immediately
        var cancelResp = await ownerClient.PostAsJsonAsync($"/api/bookings/{created.BookingCode}/cancel", new CancelBookingRequest
        {
            Reason = "Thay đổi kế hoạch"
        });
        Assert.Equal(HttpStatusCode.OK, cancelResp.StatusCode);
        var cancelled = await cancelResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);
        Assert.Equal("CANCELLED", cancelled!.Status);

        var availAfterCancel = await ownerClient.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={acousticHnId}&date={futureDate:yyyy-MM-dd}", JsonOptions);
        Assert.Equal(1, availAfterCancel!.Slots.Single(s => s.TimeSlot == "17:00").AvailableSpots);

        // Seed an imminent booking (< 2 hours away in UTC+7) -> cancel & reschedule must be rejected with 400
        var imminentVn = DateTime.UtcNow.AddHours(7).AddMinutes(45);
        var imminentCode = "EXP-SOON-0001";
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.ExperienceBookings.Add(new ExperienceBooking
            {
                BookingCode = imminentCode,
                UserId = regOwner.User.Id,
                ShowroomId = hnShowroomId,
                StationId = acousticHnId,
                BookingDate = DateOnly.FromDateTime(imminentVn),
                TimeSlot = imminentVn.ToString("HH:mm", CultureInfo.InvariantCulture),
                GuestName = "Booking Owner",
                GuestPhone = "0901234567",
                Status = "CONFIRMED",
                QrToken = "tok-soon-0001"
            });
            await db.SaveChangesAsync();
        }

        var soonCancel = await ownerClient.PostAsJsonAsync($"/api/bookings/{imminentCode}/cancel", new CancelBookingRequest());
        Assert.Equal(HttpStatusCode.BadRequest, soonCancel.StatusCode);

        var soonReschedule = await ownerClient.PatchAsJsonAsync($"/api/bookings/{imminentCode}/reschedule", new RescheduleBookingRequest
        {
            BookingDate = futureDate,
            TimeSlot = "18:30"
        });
        Assert.Equal(HttpStatusCode.BadRequest, soonReschedule.StatusCode);
    }

    [Fact]
    public async Task GetAvailability_PastDateMarksSlotsBlocked_AndGuestLookupMatchesFormattedPhone()
    {
        using var factory = await CreateSeededFactoryAsync();
        using var client = factory.CreateClient();
        var pastDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(-1);
        var futureDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7)).AddDays(6);

        Guid hcmShowroomId;
        Guid kbLabId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hcm = await db.Showrooms.FirstAsync(s => s.Slug == "gearvn-atelier-hcm-q1");
            var kbLab = await db.ExperienceStations.FirstAsync(st => st.ShowroomId == hcm.Id && st.Name == "Keyboard & Switch Lab");
            hcmShowroomId = hcm.Id;
            kbLabId = kbLab.Id;
        }

        // Past date availability -> every slot is blocked and has 0 available spots
        var pastAvail = await client.GetFromJsonAsync<StationAvailabilityResponse>(
            $"/api/bookings/availability?stationId={kbLabId}&date={pastDate:yyyy-MM-dd}", JsonOptions);
        Assert.NotNull(pastAvail);
        Assert.NotEmpty(pastAvail.Slots);
        Assert.All(pastAvail.Slots, s =>
        {
            Assert.True(s.IsBlocked);
            Assert.Equal(0, s.AvailableSpots);
            Assert.Equal("BLOCKED", s.Status);
        });

        // Empty stationId short-circuits to 404
        var emptyStationResp = await client.GetAsync($"/api/bookings/availability?stationId={Guid.Empty}&date={futureDate:yyyy-MM-dd}");
        Assert.Equal(HttpStatusCode.NotFound, emptyStationResp.StatusCode);

        // Guest booking lookup tolerates spaces/dashes in phone number
        var createResp = await client.PostAsJsonAsync("/api/bookings", new CreateBookingRequest
        {
            ShowroomId = hcmShowroomId,
            StationId = kbLabId,
            BookingDate = futureDate,
            TimeSlot = "14:00",
            GuestName = "Phone Format Guest",
            GuestPhone = "0908 111 222",
            Items = [new CreateBookingItemRequest { ProductSlug = "gearvn-k75-pro" }]
        });
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var booking = await createResp.Content.ReadFromJsonAsync<BookingDto>(JsonOptions);

        var lookupResp = await client.GetAsync($"/api/bookings/{booking!.BookingCode}?guestPhone=0908-111-222");
        Assert.Equal(HttpStatusCode.OK, lookupResp.StatusCode);
    }

    private static async Task<GearvnShowroomWebApplicationFactory> CreateSeededFactoryAsync()
    {
        var factory = new GearvnShowroomWebApplicationFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await GearvnDbSeeder.SeedAsync(db, NullLogger.Instance);
        return factory;
    }

    private sealed class GearvnShowroomWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-showroom-test-{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");
            builder.UseSetting("Jwt:Issuer", "Gearvn.Api");
            builder.UseSetting("Jwt:Audience", "Gearvn.Web");

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
                services.RemoveAll<AppDbContext>();
                services.AddDbContext<AppDbContext>(opt => opt.UseInMemoryDatabase(_dbName));
            });
        }
    }
}
