using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Showroom;

public class BookingService : IBookingService
{
    private const string ActiveStatus = "ACTIVE";
    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly string[] OccupyingStatuses = ["PENDING", "CONFIRMED", "CHECKED_IN"];
    private static readonly SemaphoreSlim InMemoryBookingLock = new(1, 1);

    private readonly AppDbContext _db;

    public BookingService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<List<ShowroomDto>> GetShowroomsAsync(CancellationToken ct = default)
    {
        var showrooms = await _db.Showrooms
            .AsNoTracking()
            .Where(s => s.IsActive)
            .Include(s => s.Stations.Where(st => st.IsActive))
            .OrderBy(s => s.City)
            .ThenBy(s => s.Name)
            .ToListAsync(ct);

        return showrooms.Select(s => new ShowroomDto
        {
            Id = s.Id,
            Name = s.Name,
            Slug = s.Slug,
            Address = s.Address,
            City = s.City,
            OpenTime = s.OpenTime,
            CloseTime = s.CloseTime,
            SlotDurationMin = s.SlotDurationMin,
            Stations = s.Stations
                .Where(st => st.IsActive)
                .OrderBy(st => st.Name)
                .Select(st => new ExperienceStationDto
                {
                    Id = st.Id,
                    Name = st.Name,
                    StationType = st.StationType,
                    MaxConcurrentGuests = st.MaxConcurrentGuests
                })
                .ToList()
        }).ToList();
    }

    public async Task<StationAvailabilityResponse?> GetAvailabilityAsync(
        Guid stationId,
        DateOnly date,
        Guid? showroomId = null,
        CancellationToken ct = default)
    {
        var station = await _db.ExperienceStations
            .AsNoTracking()
            .Include(st => st.Showroom)
            .FirstOrDefaultAsync(st => st.Id == stationId && st.IsActive && st.Showroom.IsActive, ct);

        if (station is null)
        {
            return null;
        }

        if (showroomId.HasValue && station.ShowroomId != showroomId.Value)
        {
            return null;
        }

        var slots = await BuildAvailabilitySlotsAsync(station, station.Showroom, date, excludeBookingId: null, ct);

        return new StationAvailabilityResponse
        {
            ShowroomId = station.ShowroomId,
            StationId = station.Id,
            StationName = station.Name,
            BookingDate = date,
            MaxConcurrentGuests = station.MaxConcurrentGuests,
            Slots = slots
        };
    }

    public async Task<BookingOperationResult<BookingDto>> CreateBookingAsync(
        Guid? userId,
        CreateBookingRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.GuestName) || string.IsNullOrWhiteSpace(request.GuestPhone))
        {
            return BookingOperationResult<BookingDto>.Failure(400, "Tên và số điện thoại khách hàng không được để trống.");
        }

        if (request.Items is null || request.Items.Count < 1 || request.Items.Count > 5)
        {
            return BookingOperationResult<BookingDto>.Failure(400, "Vui lòng chọn từ 1 đến 5 thiết bị muốn trải nghiệm.");
        }

        var station = await _db.ExperienceStations
            .AsNoTracking()
            .Include(st => st.Showroom)
            .FirstOrDefaultAsync(st => st.Id == request.StationId && st.IsActive && st.Showroom.IsActive, ct);

        if (station is null)
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy khu vực trải nghiệm đang hoạt động.");
        }

        if (station.ShowroomId != request.ShowroomId)
        {
            return BookingOperationResult<BookingDto>.Failure(400, "Khu vực trải nghiệm không thuộc showroom đã chọn.");
        }

        var dateTimeError = ValidateBookingDateAndSlot(
            station.Showroom,
            request.BookingDate,
            request.TimeSlot,
            out var normalizedTimeSlot,
            out var slotTime);
        if (dateTimeError is not null)
        {
            return BookingOperationResult<BookingDto>.Failure(400, dateTimeError);
        }

        var itemsResult = await ResolveBookingItemsAsync(request.Items, ct);
        if (!itemsResult.Succeeded)
        {
            return BookingOperationResult<BookingDto>.Failure(itemsResult.StatusCode, itemsResult.ErrorMessage!);
        }

        var isRelational = _db.Database.IsRelational();
        if (!isRelational)
        {
            await InMemoryBookingLock.WaitAsync(ct);
        }

        try
        {
            async Task<BookingOperationResult<BookingDto>> ExecuteCreateBookingAsync()
            {
                await using var tx = isRelational
                    ? await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct)
                    : null;

                if (isRelational)
                {
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"SELECT Id FROM ExperienceStations WITH (UPDLOCK, HOLDLOCK) WHERE Id = {station.Id}",
                        ct);
                }

                var slots = await BuildAvailabilitySlotsAsync(station, station.Showroom, request.BookingDate, excludeBookingId: null, ct);
                var targetSlot = slots.FirstOrDefault(s => s.TimeSlot == normalizedTimeSlot);

                if (targetSlot is null || targetSlot.IsBlocked || targetSlot.AvailableSpots <= 0)
                {
                    if (tx is not null)
                    {
                        await tx.RollbackAsync(ct);
                    }

                    var suggested = BuildSuggestedSlots(slots, request.BookingDate, slotTime);
                    var errorMessage = targetSlot?.IsBlocked == true
                        ? $"Khung giờ {normalizedTimeSlot} tạm khóa bảo trì: {targetSlot.BlockReason ?? "Showroom bảo trì"}."
                        : $"Khung giờ {normalizedTimeSlot} đã hết chỗ. Vui lòng chọn khung giờ khác.";

                    return BookingOperationResult<BookingDto>.Failure(409, errorMessage, suggested);
                }

                var nowUtc = DateTime.UtcNow;
                var bookingCode = await GenerateUniqueBookingCodeAsync(request.BookingDate, ct);
                var qrToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();

                var booking = new ExperienceBooking
                {
                    BookingCode = bookingCode,
                    UserId = userId,
                    ShowroomId = station.ShowroomId,
                    StationId = station.Id,
                    BookingDate = request.BookingDate,
                    TimeSlot = normalizedTimeSlot,
                    GuestName = request.GuestName.Trim(),
                    GuestPhone = request.GuestPhone.Trim(),
                    GuestEmail = string.IsNullOrWhiteSpace(request.GuestEmail) ? null : request.GuestEmail.Trim().ToLowerInvariant(),
                    SetupNotes = string.IsNullOrWhiteSpace(request.SetupNotes) ? null : request.SetupNotes.Trim(),
                    Status = "CONFIRMED",
                    QrToken = qrToken,
                    CreatedAt = nowUtc
                };

                foreach (var resolved in itemsResult.Items!)
                {
                    booking.Items.Add(new BookingItem
                    {
                        Booking = booking,
                        ProductId = resolved.ProductId,
                        VariantId = resolved.VariantId,
                        SavedConfigId = resolved.SavedConfigId,
                        PreparedChecked = false
                    });
                }

                _db.ExperienceBookings.Add(booking);
                await _db.SaveChangesAsync(ct);

                if (tx is not null)
                {
                    await tx.CommitAsync(ct);
                }

                var createdDto = await LoadBookingDtoByIdAsync(booking.Id, ct);
                return BookingOperationResult<BookingDto>.Success(201, createdDto!);
            }

            if (isRelational)
            {
                var strategy = _db.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    _db.ChangeTracker.Clear();
                    return await ExecuteCreateBookingAsync();
                });
            }

            return await ExecuteCreateBookingAsync();
        }
        finally
        {
            if (!isRelational)
            {
                InMemoryBookingLock.Release();
            }
        }
    }

    public async Task<BookingOperationResult<BookingDto>> GetBookingByCodeAsync(
        string bookingCode,
        Guid? userId,
        string? userRole,
        string? guestPhone,
        string? guestEmail,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(bookingCode))
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        var normalizedCode = bookingCode.Trim().ToUpperInvariant();
        var booking = await _db.ExperienceBookings
            .AsNoTracking()
            .Include(b => b.Showroom)
            .Include(b => b.Station)
            .Include(b => b.Items)
                .ThenInclude(i => i.Product)
            .Include(b => b.Items)
                .ThenInclude(i => i.Variant)
            .Include(b => b.Items)
                .ThenInclude(i => i.SavedConfig)
            .FirstOrDefaultAsync(b => b.BookingCode.ToUpper() == normalizedCode, ct);

        if (booking is null)
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        if (!CanAccessBooking(booking, userId, userRole, guestPhone, guestEmail))
        {
            return BookingOperationResult<BookingDto>.Failure(403, "Bạn không có quyền truy cập lịch hẹn này.");
        }

        return BookingOperationResult<BookingDto>.Success(200, MapToBookingDto(booking));
    }

    public async Task<List<BookingDto>> GetMyBookingsAsync(Guid userId, CancellationToken ct = default)
    {
        var bookings = await _db.ExperienceBookings
            .AsNoTracking()
            .Include(b => b.Showroom)
            .Include(b => b.Station)
            .Include(b => b.Items)
                .ThenInclude(i => i.Product)
            .Include(b => b.Items)
                .ThenInclude(i => i.Variant)
            .Include(b => b.Items)
                .ThenInclude(i => i.SavedConfig)
            .Where(b => b.UserId == userId)
            .OrderByDescending(b => b.CreatedAt)
            .ToListAsync(ct);

        return bookings.Select(MapToBookingDto).ToList();
    }

    public async Task<BookingOperationResult<BookingDto>> RescheduleBookingAsync(
        string bookingCode,
        Guid? userId,
        string? userRole,
        RescheduleBookingRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(bookingCode))
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        var normalizedCode = bookingCode.Trim().ToUpperInvariant();
        var isPrivileged = IsPrivilegedRole(userRole);

        var isRelational = _db.Database.IsRelational();
        if (!isRelational)
        {
            await InMemoryBookingLock.WaitAsync(ct);
        }

        try
        {
            async Task<BookingOperationResult<BookingDto>> ExecuteRescheduleAsync()
            {
                await using var tx = isRelational
                    ? await _db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct)
                    : null;

                var booking = await _db.ExperienceBookings
                    .Include(b => b.Showroom)
                    .Include(b => b.Station)
                    .FirstOrDefaultAsync(b => b.BookingCode.ToUpper() == normalizedCode, ct);

                if (booking is null)
                {
                    return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
                }

                if (!CanAccessBooking(booking, userId, userRole, request.GuestPhone, request.GuestEmail))
                {
                    return BookingOperationResult<BookingDto>.Failure(403, "Bạn không có quyền thay đổi lịch hẹn này.");
                }

                if (booking.Status is not ("PENDING" or "CONFIRMED"))
                {
                    return BookingOperationResult<BookingDto>.Failure(400, $"Không thể đổi giờ lịch hẹn đang ở trạng thái {booking.Status}.");
                }

                if (!isPrivileged && IsWithinMinimumLeadWindow(booking.BookingDate, booking.TimeSlot))
                {
                    return BookingOperationResult<BookingDto>.Failure(400, "Khách hàng chỉ được đổi giờ trước thời điểm hẹn tối thiểu 2 tiếng.");
                }

                var targetStation = booking.Station;
                if (request.StationId.HasValue && request.StationId.Value != booking.StationId)
                {
                    var foundStation = await _db.ExperienceStations
                        .FirstOrDefaultAsync(st => st.Id == request.StationId.Value && st.IsActive && st.ShowroomId == booking.ShowroomId, ct);
                    if (foundStation is null)
                    {
                        return BookingOperationResult<BookingDto>.Failure(404, "Khu vực trải nghiệm mới không hợp lệ hoặc không thuộc cùng showroom.");
                    }
                    targetStation = foundStation;
                }

                var dateTimeError = ValidateBookingDateAndSlot(
                    booking.Showroom,
                    request.BookingDate,
                    request.TimeSlot,
                    out var normalizedSlot,
                    out var slotTime);
                if (dateTimeError is not null)
                {
                    return BookingOperationResult<BookingDto>.Failure(400, dateTimeError);
                }

                if (isRelational)
                {
                    await _db.Database.ExecuteSqlInterpolatedAsync(
                        $"SELECT Id FROM ExperienceStations WITH (UPDLOCK, HOLDLOCK) WHERE Id = {targetStation.Id}",
                        ct);
                }

                var slots = await BuildAvailabilitySlotsAsync(
                    targetStation,
                    booking.Showroom,
                    request.BookingDate,
                    excludeBookingId: booking.Id,
                    ct);

                var targetSlot = slots.FirstOrDefault(s => s.TimeSlot == normalizedSlot);
                if (targetSlot is null || targetSlot.IsBlocked || targetSlot.AvailableSpots <= 0)
                {
                    if (tx is not null)
                    {
                        await tx.RollbackAsync(ct);
                    }

                    var suggested = BuildSuggestedSlots(slots, request.BookingDate, slotTime);
                    return BookingOperationResult<BookingDto>.Failure(
                        409,
                        $"Khung giờ mới {normalizedSlot} đã hết chỗ hoặc đang bảo trì.",
                        suggested);
                }

                booking.StationId = targetStation.Id;
                booking.BookingDate = request.BookingDate;
                booking.TimeSlot = normalizedSlot;
                await _db.SaveChangesAsync(ct);

                if (tx is not null)
                {
                    await tx.CommitAsync(ct);
                }

                var updatedDto = await LoadBookingDtoByIdAsync(booking.Id, ct);
                return BookingOperationResult<BookingDto>.Success(200, updatedDto!);
            }

            if (isRelational)
            {
                var strategy = _db.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    _db.ChangeTracker.Clear();
                    return await ExecuteRescheduleAsync();
                });
            }

            return await ExecuteRescheduleAsync();
        }
        finally
        {
            if (!isRelational)
            {
                InMemoryBookingLock.Release();
            }
        }
    }

    public async Task<BookingOperationResult<BookingDto>> CancelBookingAsync(
        string bookingCode,
        Guid? userId,
        string? userRole,
        CancelBookingRequest? request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(bookingCode))
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        var normalizedCode = bookingCode.Trim().ToUpperInvariant();
        var booking = await _db.ExperienceBookings
            .FirstOrDefaultAsync(b => b.BookingCode.ToUpper() == normalizedCode, ct);

        if (booking is null)
        {
            return BookingOperationResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        if (!CanAccessBooking(booking, userId, userRole, request?.GuestPhone, request?.GuestEmail))
        {
            return BookingOperationResult<BookingDto>.Failure(403, "Bạn không có quyền hủy lịch hẹn này.");
        }

        if (booking.Status is not ("PENDING" or "CONFIRMED"))
        {
            return BookingOperationResult<BookingDto>.Failure(400, $"Không thể hủy lịch hẹn đang ở trạng thái {booking.Status}.");
        }

        if (!IsPrivilegedRole(userRole) && IsWithinMinimumLeadWindow(booking.BookingDate, booking.TimeSlot))
        {
            return BookingOperationResult<BookingDto>.Failure(400, "Khách hàng chỉ được hủy lịch trước thời điểm hẹn tối thiểu 2 tiếng.");
        }

        booking.Status = "CANCELLED";
        if (!string.IsNullOrWhiteSpace(request?.Reason))
        {
            booking.SetupNotes = string.IsNullOrWhiteSpace(booking.SetupNotes)
                ? $"[Lý do hủy]: {request.Reason.Trim()}"
                : $"{booking.SetupNotes} | [Lý do hủy]: {request.Reason.Trim()}";
            if (booking.SetupNotes.Length > 500)
            {
                booking.SetupNotes = booking.SetupNotes[..500];
            }
        }

        await _db.SaveChangesAsync(ct);

        var cancelledDto = await LoadBookingDtoByIdAsync(booking.Id, ct);
        return BookingOperationResult<BookingDto>.Success(200, cancelledDto!);
    }

    private async Task<List<SlotAvailabilityDto>> BuildAvailabilitySlotsAsync(
        ExperienceStation station,
        Core.Entities.Showroom showroom,
        DateOnly date,
        Guid? excludeBookingId,
        CancellationToken ct)
    {
        var slotTimes = GenerateSlotTimes(showroom.OpenTime, showroom.CloseTime, showroom.SlotDurationMin);

        var blockedBySlot = await _db.StationBlockedSlots
            .AsNoTracking()
            .Where(b => b.StationId == station.Id && b.BlockedDate == date)
            .ToDictionaryAsync(b => b.TimeSlot, b => b.Reason, StringComparer.OrdinalIgnoreCase, ct);

        var bookingQuery = _db.ExperienceBookings
            .AsNoTracking()
            .Where(b => b.StationId == station.Id
                && b.BookingDate == date
                && OccupyingStatuses.Contains(b.Status));

        if (excludeBookingId.HasValue)
        {
            var exId = excludeBookingId.Value;
            bookingQuery = bookingQuery.Where(b => b.Id != exId);
        }

        var countsBySlot = await bookingQuery
            .GroupBy(b => b.TimeSlot)
            .Select(g => new { TimeSlot = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TimeSlot, x => x.Count, StringComparer.OrdinalIgnoreCase, ct);

        var result = new List<SlotAvailabilityDto>(slotTimes.Count);
        foreach (var t in slotTimes)
        {
            var slotKey = t.ToString("HH:mm", CultureInfo.InvariantCulture);
            var bookedCount = countsBySlot.GetValueOrDefault(slotKey, 0);

            if (blockedBySlot.TryGetValue(slotKey, out var blockReason))
            {
                result.Add(new SlotAvailabilityDto
                {
                    TimeSlot = slotKey,
                    BookedCount = bookedCount,
                    AvailableSpots = 0,
                    IsBlocked = true,
                    BlockReason = blockReason,
                    Status = "BLOCKED"
                });
                continue;
            }

            var availableSpots = Math.Max(0, station.MaxConcurrentGuests - bookedCount);
            var status = availableSpots == 0
                ? "FULL"
                : (availableSpots == 1 && station.MaxConcurrentGuests > 1 ? "LIMITED" : "AVAILABLE");

            result.Add(new SlotAvailabilityDto
            {
                TimeSlot = slotKey,
                BookedCount = bookedCount,
                AvailableSpots = availableSpots,
                IsBlocked = false,
                Status = status
            });
        }

        return result;
    }

    private static List<string> BuildSuggestedSlots(
        List<SlotAvailabilityDto> slots,
        DateOnly bookingDate,
        TimeOnly requestedSlotTime)
    {
        var nowVn = GetVietnamNow();
        var todayVn = DateOnly.FromDateTime(nowVn);
        var nowVnTime = TimeOnly.FromDateTime(nowVn);

        return slots
            .Where(s => !s.IsBlocked && s.AvailableSpots > 0)
            .Select(s => (
                Slot: s.TimeSlot,
                Parsed: TimeOnly.ParseExact(s.TimeSlot, "HH:mm", CultureInfo.InvariantCulture)))
            .Where(x => bookingDate > todayVn || x.Parsed > nowVnTime)
            .OrderBy(x => Math.Abs((x.Parsed.ToTimeSpan() - requestedSlotTime.ToTimeSpan()).TotalMinutes))
            .ThenBy(x => x.Parsed)
            .Take(3)
            .Select(x => x.Slot)
            .ToList();
    }

    private static string? ValidateBookingDateAndSlot(
        Core.Entities.Showroom showroom,
        DateOnly bookingDate,
        string rawTimeSlot,
        out string normalizedSlot,
        out TimeOnly parsedSlotTime)
    {
        normalizedSlot = string.Empty;
        parsedSlotTime = default;

        if (!TimeOnly.TryParseExact(rawTimeSlot.Trim(), "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out parsedSlotTime))
        {
            return "Khung giờ phải đúng định dạng HH:mm (ví dụ 09:30, 14:00).";
        }

        normalizedSlot = parsedSlotTime.ToString("HH:mm", CultureInfo.InvariantCulture);

        var validSlots = GenerateSlotTimes(showroom.OpenTime, showroom.CloseTime, showroom.SlotDurationMin);
        if (!validSlots.Contains(parsedSlotTime))
        {
            return $"Khung giờ {normalizedSlot} không nằm trong lịch phục vụ của showroom ({showroom.OpenTime:HH:mm} - {showroom.CloseTime:HH:mm}).";
        }

        var nowVn = GetVietnamNow();
        var todayVn = DateOnly.FromDateTime(nowVn);
        var nowVnTime = TimeOnly.FromDateTime(nowVn);

        if (bookingDate < todayVn)
        {
            return "Ngày đặt lịch không thể ở trong quá khứ.";
        }

        if (bookingDate > todayVn.AddDays(30))
        {
            return "Chỉ hỗ trợ đặt lịch trải nghiệm trước tối đa 30 ngày.";
        }

        if (bookingDate == todayVn && parsedSlotTime <= nowVnTime)
        {
            return "Khung giờ trải nghiệm hôm nay phải ở tương lai so với hiện tại.";
        }

        return null;
    }

    private async Task<(bool Succeeded, int StatusCode, string? ErrorMessage, List<(Guid ProductId, Guid? VariantId, Guid? SavedConfigId)>? Items)>
        ResolveBookingItemsAsync(List<CreateBookingItemRequest> requestedItems, CancellationToken ct)
    {
        var resolved = new List<(Guid ProductId, Guid? VariantId, Guid? SavedConfigId)>(requestedItems.Count);

        foreach (var item in requestedItems)
        {
            SavedConfiguration? savedConfig = null;
            if (item.SavedConfigId.HasValue || !string.IsNullOrWhiteSpace(item.ShareCode))
            {
                var shareCode = item.ShareCode?.Trim().ToLowerInvariant();
                savedConfig = await _db.SavedConfigurations
                    .AsNoTracking()
                    .Include(s => s.Product)
                    .FirstOrDefaultAsync(s =>
                        (item.SavedConfigId.HasValue && s.Id == item.SavedConfigId.Value) ||
                        (!string.IsNullOrWhiteSpace(shareCode) && s.ShareCode.ToLower() == shareCode), ct);

                if (savedConfig is null)
                {
                    return (false, 404, "Không tìm thấy cấu hình 3D đã lưu.", null);
                }
            }

            Product? product = null;
            if (item.ProductId.HasValue)
            {
                product = await _db.Products
                    .AsNoTracking()
                    .FirstOrDefaultAsync(p => p.Id == item.ProductId.Value && p.Status == ActiveStatus, ct);
            }
            else if (!string.IsNullOrWhiteSpace(item.ProductSlug))
            {
                var slug = item.ProductSlug.Trim().ToLowerInvariant();
                product = await _db.Products
                    .AsNoTracking()
                    .FirstOrDefaultAsync(p => p.Slug.ToLower() == slug && p.Status == ActiveStatus, ct);
            }
            else if (savedConfig is not null)
            {
                product = savedConfig.Product.Status == ActiveStatus ? savedConfig.Product : null;
            }

            if (product is null)
            {
                return (false, 400, "Thiết bị trải nghiệm không tồn tại hoặc đã ngừng kinh doanh.", null);
            }

            if (!product.IsExperienceable)
            {
                return (false, 400, $"Sản phẩm '{product.Name}' hiện không hỗ trợ đặt lịch trải nghiệm tại showroom.", null);
            }

            if (savedConfig is not null && savedConfig.ProductId != product.Id)
            {
                return (false, 400, $"Cấu hình 3D '{savedConfig.ShareCode}' không thuộc sản phẩm '{product.Name}'.", null);
            }

            if (item.VariantId.HasValue)
            {
                var variantExists = await _db.ProductVariants
                    .AsNoTracking()
                    .AnyAsync(v => v.Id == item.VariantId.Value && v.ProductId == product.Id && v.IsActive, ct);
                if (!variantExists)
                {
                    return (false, 400, $"Biến thể không hợp lệ cho sản phẩm '{product.Name}'.", null);
                }
            }

            resolved.Add((product.Id, item.VariantId, savedConfig?.Id));
        }

        return (true, 200, null, resolved);
    }

    private async Task<BookingDto?> LoadBookingDtoByIdAsync(Guid bookingId, CancellationToken ct)
    {
        var booking = await _db.ExperienceBookings
            .AsNoTracking()
            .Include(b => b.Showroom)
            .Include(b => b.Station)
            .Include(b => b.Items)
                .ThenInclude(i => i.Product)
            .Include(b => b.Items)
                .ThenInclude(i => i.Variant)
            .Include(b => b.Items)
                .ThenInclude(i => i.SavedConfig)
            .FirstOrDefaultAsync(b => b.Id == bookingId, ct);

        return booking is null ? null : MapToBookingDto(booking);
    }

    private async Task<string> GenerateUniqueBookingCodeAsync(DateOnly bookingDate, CancellationToken ct)
    {
        var datePart = bookingDate.ToString("yyyyMMdd", CultureInfo.InvariantCulture);
        for (var attempt = 0; attempt < 8; attempt++)
        {
            var suffix = new char[4];
            for (var i = 0; i < suffix.Length; i++)
            {
                suffix[i] = CodeAlphabet[RandomNumberGenerator.GetInt32(CodeAlphabet.Length)];
            }

            var candidate = $"EXP-{datePart}-{new string(suffix)}";
            var exists = await _db.ExperienceBookings.AsNoTracking().AnyAsync(b => b.BookingCode == candidate, ct);
            if (!exists)
            {
                return candidate;
            }
        }

        return $"EXP-{datePart}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}";
    }

    private static List<TimeOnly> GenerateSlotTimes(TimeOnly openTime, TimeOnly closeTime, int slotDurationMin)
    {
        var slots = new List<TimeOnly>();
        if (slotDurationMin <= 0)
        {
            return slots;
        }

        var current = openTime.ToTimeSpan();
        var closeSpan = closeTime.ToTimeSpan();
        var duration = TimeSpan.FromMinutes(slotDurationMin);

        while (current + duration <= closeSpan)
        {
            slots.Add(TimeOnly.FromTimeSpan(current));
            current += duration;
        }

        return slots;
    }

    private static bool CanAccessBooking(
        ExperienceBooking booking,
        Guid? userId,
        string? userRole,
        string? guestPhone,
        string? guestEmail)
    {
        if (IsPrivilegedRole(userRole))
        {
            return true;
        }

        if (booking.UserId.HasValue)
        {
            return userId.HasValue && userId.Value == booking.UserId.Value;
        }

        var phoneMatches = !string.IsNullOrWhiteSpace(guestPhone)
            && string.Equals(booking.GuestPhone, guestPhone.Trim(), StringComparison.OrdinalIgnoreCase);
        var emailMatches = !string.IsNullOrWhiteSpace(guestEmail)
            && !string.IsNullOrWhiteSpace(booking.GuestEmail)
            && string.Equals(booking.GuestEmail, guestEmail.Trim(), StringComparison.OrdinalIgnoreCase);

        return phoneMatches || emailMatches;
    }

    private static bool IsPrivilegedRole(string? userRole) =>
        string.Equals(userRole, RoleNames.Admin, StringComparison.OrdinalIgnoreCase)
        || string.Equals(userRole, RoleNames.Staff, StringComparison.OrdinalIgnoreCase);

    private static bool IsWithinMinimumLeadWindow(DateOnly bookingDate, string timeSlot)
    {
        if (!TimeOnly.TryParseExact(timeSlot, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var slotTime))
        {
            return false;
        }

        var slotStartVn = bookingDate.ToDateTime(slotTime);
        var nowVn = GetVietnamNow();
        return slotStartVn - nowVn < TimeSpan.FromHours(2);
    }

    private static DateTime GetVietnamNow() => DateTime.UtcNow.AddHours(7);

    private static BookingDto MapToBookingDto(ExperienceBooking booking) => new()
    {
        Id = booking.Id,
        BookingCode = booking.BookingCode,
        UserId = booking.UserId,
        ShowroomId = booking.ShowroomId,
        ShowroomName = booking.Showroom.Name,
        ShowroomAddress = booking.Showroom.Address,
        StationId = booking.StationId,
        StationName = booking.Station.Name,
        BookingDate = booking.BookingDate,
        TimeSlot = booking.TimeSlot,
        GuestName = booking.GuestName,
        GuestPhone = booking.GuestPhone,
        GuestEmail = booking.GuestEmail,
        SetupNotes = booking.SetupNotes,
        Status = booking.Status,
        QrToken = booking.QrToken,
        CreatedAt = booking.CreatedAt,
        Items = booking.Items.Select(i => new BookingItemDto
        {
            Id = i.Id,
            ProductId = i.ProductId,
            ProductSlug = i.Product.Slug,
            ProductName = i.Product.Name,
            VariantId = i.VariantId,
            VariantName = i.Variant?.Name,
            SavedConfigId = i.SavedConfigId,
            ShareCode = i.SavedConfig?.ShareCode,
            PreparedChecked = i.PreparedChecked
        }).ToList()
    };
}
