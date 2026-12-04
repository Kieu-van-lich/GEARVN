using System.Globalization;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Admin;

public class AdminBookingService : IAdminBookingService
{
    private static readonly HashSet<string> AllowedBookingStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "PENDING",
        "CONFIRMED",
        "CHECKED_IN",
        "COMPLETED",
        "CANCELLED",
        "NO_SHOW"
    };

    private readonly AppDbContext _db;

    public AdminBookingService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<PagedResult<BookingDto>> GetBookingsAsync(
        AdminBookingListQuery query,
        CancellationToken ct = default)
    {
        var page = query.Page < 1 ? 1 : query.Page;
        var pageSize = Math.Clamp(query.PageSize, 1, 50);

        var dbQuery = _db.ExperienceBookings
            .AsNoTracking()
            .Include(b => b.Showroom)
            .Include(b => b.Station)
            .Include(b => b.Items)
                .ThenInclude(i => i.Product)
            .Include(b => b.Items)
                .ThenInclude(i => i.Variant)
            .Include(b => b.Items)
                .ThenInclude(i => i.SavedConfig)
            .AsQueryable();

        if (query.ShowroomId.HasValue)
        {
            dbQuery = dbQuery.Where(b => b.ShowroomId == query.ShowroomId.Value);
        }

        if (query.StationId.HasValue)
        {
            dbQuery = dbQuery.Where(b => b.StationId == query.StationId.Value);
        }

        if (query.DateFrom.HasValue)
        {
            dbQuery = dbQuery.Where(b => b.BookingDate >= query.DateFrom.Value);
        }

        if (query.DateTo.HasValue)
        {
            dbQuery = dbQuery.Where(b => b.BookingDate <= query.DateTo.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Status))
        {
            var status = query.Status.Trim().ToUpperInvariant();
            dbQuery = dbQuery.Where(b => b.Status.ToUpper() == status);
        }

        var bookings = await dbQuery
            .OrderByDescending(b => b.BookingDate)
            .ThenBy(b => b.TimeSlot)
            .ThenByDescending(b => b.CreatedAt)
            .ToListAsync(ct);

        var totalItems = bookings.Count;
        var totalPages = totalItems == 0 ? 0 : (int)Math.Ceiling(totalItems / (double)pageSize);

        var items = bookings
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(MapToBookingDto)
            .ToList();

        return new PagedResult<BookingDto>
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalItems = totalItems,
            TotalPages = totalPages
        };
    }

    public async Task<CommerceResult<BookingDto>> UpdateBookingStatusAsync(
        Guid bookingId,
        UpdateBookingStatusRequest request,
        CancellationToken ct = default)
    {
        var newStatus = request.Status.Trim().ToUpperInvariant();
        if (!AllowedBookingStatuses.Contains(newStatus))
        {
            return CommerceResult<BookingDto>.Failure(400, "Trạng thái lịch hẹn không hợp lệ.");
        }

        var booking = await _db.ExperienceBookings.FirstOrDefaultAsync(b => b.Id == bookingId, ct);
        if (booking is null)
        {
            return CommerceResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn.");
        }

        booking.Status = newStatus;
        if (!string.IsNullOrWhiteSpace(request.Note))
        {
            booking.SetupNotes = string.IsNullOrWhiteSpace(booking.SetupNotes)
                ? request.Note.Trim()
                : $"{booking.SetupNotes} | {request.Note.Trim()}";
            if (booking.SetupNotes.Length > 500)
            {
                booking.SetupNotes = booking.SetupNotes[..500];
            }
        }

        await _db.SaveChangesAsync(ct);

        var reloaded = await LoadBookingByIdAsync(booking.Id, ct);
        return CommerceResult<BookingDto>.Success(200, reloaded!);
    }

    public async Task<CommerceResult<BookingDto>> CheckInQrAsync(
        CheckInQrRequest request,
        CancellationToken ct = default)
    {
        var qrToken = request.QrToken?.Trim();
        var bookingCode = request.BookingCode?.Trim();

        if (string.IsNullOrWhiteSpace(qrToken) && string.IsNullOrWhiteSpace(bookingCode))
        {
            return CommerceResult<BookingDto>.Failure(400, "Vui lòng cung cấp qrToken hoặc bookingCode để check-in.");
        }

        ExperienceBooking? booking = null;
        if (!string.IsNullOrWhiteSpace(qrToken))
        {
            var tokenLower = qrToken.ToLowerInvariant();
            booking = await _db.ExperienceBookings.FirstOrDefaultAsync(b => b.QrToken.ToLower() == tokenLower, ct);
        }
        else if (!string.IsNullOrWhiteSpace(bookingCode))
        {
            var codeUpper = bookingCode.ToUpperInvariant();
            booking = await _db.ExperienceBookings.FirstOrDefaultAsync(b => b.BookingCode.ToUpper() == codeUpper, ct);
        }

        if (booking is null)
        {
            return CommerceResult<BookingDto>.Failure(404, "Không tìm thấy lịch hẹn khớp mã check-in.");
        }

        if (booking.Status is "CANCELLED" or "NO_SHOW")
        {
            return CommerceResult<BookingDto>.Failure(409, $"Không thể check-in lịch hẹn ở trạng thái {booking.Status}.");
        }

        booking.Status = "CHECKED_IN";
        await _db.SaveChangesAsync(ct);

        var reloaded = await LoadBookingByIdAsync(booking.Id, ct);
        return CommerceResult<BookingDto>.Success(200, reloaded!);
    }

    public async Task<CommerceResult<BookingItemDto>> UpdateBookingItemPreparedAsync(
        Guid bookingId,
        Guid itemId,
        UpdateBookingItemPreparedRequest request,
        CancellationToken ct = default)
    {
        var item = await _db.BookingItems
            .Include(i => i.Product)
            .Include(i => i.Variant)
            .Include(i => i.SavedConfig)
            .FirstOrDefaultAsync(i => i.Id == itemId && i.BookingId == bookingId, ct);

        if (item is null)
        {
            return CommerceResult<BookingItemDto>.Failure(404, "Không tìm thấy thiết bị trong lịch hẹn.");
        }

        item.PreparedChecked = request.PreparedChecked;
        await _db.SaveChangesAsync(ct);

        return CommerceResult<BookingItemDto>.Success(200, new BookingItemDto
        {
            Id = item.Id,
            ProductId = item.ProductId,
            ProductSlug = item.Product.Slug,
            ProductName = item.Product.Name,
            VariantId = item.VariantId,
            VariantName = item.Variant?.Name,
            SavedConfigId = item.SavedConfigId,
            ShareCode = item.SavedConfig?.ShareCode,
            PreparedChecked = item.PreparedChecked
        });
    }

    public async Task<CommerceResult<BlockedSlotDto>> BlockSlotAsync(
        Guid stationId,
        CreateBlockedSlotRequest request,
        CancellationToken ct = default)
    {
        var station = await _db.ExperienceStations
            .AsNoTracking()
            .FirstOrDefaultAsync(st => st.Id == stationId, ct);

        if (station is null)
        {
            return CommerceResult<BlockedSlotDto>.Failure(404, "Không tìm thấy khu vực trải nghiệm.");
        }

        if (!TimeOnly.TryParseExact(request.TimeSlot.Trim(), "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedTime))
        {
            return CommerceResult<BlockedSlotDto>.Failure(400, "Khung giờ phải đúng định dạng HH:mm.");
        }

        var normalizedSlot = parsedTime.ToString("HH:mm", CultureInfo.InvariantCulture);

        var alreadyBlocked = await _db.StationBlockedSlots
            .AsNoTracking()
            .AnyAsync(b => b.StationId == stationId && b.BlockedDate == request.BlockedDate && b.TimeSlot == normalizedSlot, ct);

        if (alreadyBlocked)
        {
            return CommerceResult<BlockedSlotDto>.Failure(409, $"Khung giờ {normalizedSlot} ngày {request.BlockedDate:yyyy-MM-dd} đã bị khóa trước đó.");
        }

        var blocked = new StationBlockedSlot
        {
            StationId = stationId,
            BlockedDate = request.BlockedDate,
            TimeSlot = normalizedSlot,
            Reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim()
        };

        _db.StationBlockedSlots.Add(blocked);
        await _db.SaveChangesAsync(ct);

        return CommerceResult<BlockedSlotDto>.Success(201, new BlockedSlotDto
        {
            Id = blocked.Id,
            StationId = blocked.StationId,
            StationName = station.Name,
            BlockedDate = blocked.BlockedDate,
            TimeSlot = blocked.TimeSlot,
            Reason = blocked.Reason
        });
    }

    public async Task<CommerceResult<bool>> UnblockSlotAsync(Guid blockedSlotId, CancellationToken ct = default)
    {
        var blocked = await _db.StationBlockedSlots.FirstOrDefaultAsync(b => b.Id == blockedSlotId, ct);
        if (blocked is null)
        {
            return CommerceResult<bool>.Failure(404, "Không tìm thấy bản ghi khóa slot.");
        }

        _db.StationBlockedSlots.Remove(blocked);
        await _db.SaveChangesAsync(ct);
        return CommerceResult<bool>.Success(204, true);
    }

    private async Task<BookingDto?> LoadBookingByIdAsync(Guid bookingId, CancellationToken ct)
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
