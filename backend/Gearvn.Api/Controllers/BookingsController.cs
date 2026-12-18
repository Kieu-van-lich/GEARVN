using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/bookings")]
public class BookingsController : ControllerBase
{
    private readonly IBookingService _bookingService;

    public BookingsController(IBookingService bookingService)
    {
        _bookingService = bookingService;
    }

    [HttpGet("availability")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(StationAvailabilityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAvailability(
        [FromQuery] Guid stationId,
        [FromQuery] DateOnly? date,
        [FromQuery] Guid? showroomId,
        CancellationToken ct)
    {
        if (stationId == Guid.Empty)
        {
            return NotFound(new { error = "Không tìm thấy khu vực trải nghiệm." });
        }

        var targetDate = date ?? DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        var availability = await _bookingService.GetAvailabilityAsync(stationId, targetDate, showroomId, ct);
        if (availability is null)
        {
            return NotFound(new { error = "Không tìm thấy khu vực trải nghiệm." });
        }

        return Ok(availability);
    }

    [HttpPost]
    [AllowAnonymous]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateBooking([FromBody] CreateBookingRequest request, CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var result = await _bookingService.CreateBookingAsync(userId, request, ct);
        if (!result.Succeeded)
        {
            if (result.StatusCode == StatusCodes.Status409Conflict && result.SuggestedSlots is not null)
            {
                return StatusCode(result.StatusCode, new
                {
                    error = result.ErrorMessage,
                    suggestedSlots = result.SuggestedSlots
                });
            }

            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return CreatedAtAction(
            nameof(GetBookingByCode),
            new { bookingCode = result.Data!.BookingCode },
            result.Data);
    }

    [HttpGet("my")]
    [Authorize]
    [ProducesResponseType(typeof(List<BookingDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMyBookings(CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        if (!userId.HasValue)
        {
            return Unauthorized(new { error = "Phiên đăng nhập không hợp lệ." });
        }

        var bookings = await _bookingService.GetMyBookingsAsync(userId.Value, ct);
        return Ok(bookings);
    }

    [HttpGet("{bookingCode}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetBookingByCode(
        string bookingCode,
        [FromQuery] string? guestPhone,
        [FromQuery] string? guestEmail,
        CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var result = await _bookingService.GetBookingByCodeAsync(bookingCode, userId, role, guestPhone, guestEmail, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpPatch("{bookingCode}/reschedule")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Reschedule(
        string bookingCode,
        [FromBody] RescheduleBookingRequest request,
        CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var result = await _bookingService.RescheduleBookingAsync(bookingCode, userId, role, request, ct);
        if (!result.Succeeded)
        {
            if (result.StatusCode == StatusCodes.Status409Conflict && result.SuggestedSlots is not null)
            {
                return StatusCode(result.StatusCode, new
                {
                    error = result.ErrorMessage,
                    suggestedSlots = result.SuggestedSlots
                });
            }

            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    [HttpPost("{bookingCode}/cancel")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Cancel(
        string bookingCode,
        [FromBody] CancelBookingRequest? request,
        CancellationToken ct)
    {
        var userId = GetCurrentUserIdOrNull();
        var role = User.FindFirstValue(ClaimTypes.Role);
        var result = await _bookingService.CancelBookingAsync(bookingCode, userId, role, request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return Ok(result.Data);
    }

    private Guid? GetCurrentUserIdOrNull()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}
