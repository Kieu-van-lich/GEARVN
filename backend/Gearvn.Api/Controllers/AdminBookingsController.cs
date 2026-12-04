using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Admin;
using Gearvn.Core.DTOs.Catalog;
using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = $"{RoleNames.Admin},{RoleNames.Staff}")]
public class AdminBookingsController : ControllerBase
{
    private readonly IAdminBookingService _bookingService;

    public AdminBookingsController(IAdminBookingService bookingService)
    {
        _bookingService = bookingService;
    }

    [HttpGet("bookings")]
    [ProducesResponseType(typeof(PagedResult<BookingDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<BookingDto>>> GetBookings(
        [FromQuery] AdminBookingListQuery query,
        CancellationToken ct)
    {
        var result = await _bookingService.GetBookingsAsync(query, ct);
        return Ok(result);
    }

    [HttpPatch("bookings/{id:guid}/status")]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateStatus(
        Guid id,
        [FromBody] UpdateBookingStatusRequest request,
        CancellationToken ct)
    {
        var result = await _bookingService.UpdateBookingStatusAsync(id, request, ct);
        return ToActionResult(result);
    }

    [HttpPost("bookings/check-in-qr")]
    [ProducesResponseType(typeof(BookingDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> CheckInQr([FromBody] CheckInQrRequest request, CancellationToken ct)
    {
        var result = await _bookingService.CheckInQrAsync(request, ct);
        return ToActionResult(result);
    }

    [HttpPatch("bookings/{id:guid}/items/{itemId:guid}/prepared")]
    [ProducesResponseType(typeof(BookingItemDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateItemPrepared(
        Guid id,
        Guid itemId,
        [FromBody] UpdateBookingItemPreparedRequest request,
        CancellationToken ct)
    {
        var result = await _bookingService.UpdateBookingItemPreparedAsync(id, itemId, request, ct);
        return ToActionResult(result);
    }

    [HttpPost("stations/{stationId:guid}/block-slot")]
    [ProducesResponseType(typeof(BlockedSlotDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> BlockSlot(
        Guid stationId,
        [FromBody] CreateBlockedSlotRequest request,
        CancellationToken ct)
    {
        var result = await _bookingService.BlockSlotAsync(stationId, request, ct);
        return ToActionResult(result);
    }

    [HttpDelete("stations/blocked-slots/{blockedSlotId:guid}")]
    public async Task<IActionResult> UnblockSlot(Guid blockedSlotId, CancellationToken ct)
    {
        var result = await _bookingService.UnblockSlotAsync(blockedSlotId, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return NoContent();
    }

    private IActionResult ToActionResult<T>(CommerceResult<T> result)
    {
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.ErrorMessage });
        }

        return StatusCode(result.StatusCode, result.Data);
    }
}
