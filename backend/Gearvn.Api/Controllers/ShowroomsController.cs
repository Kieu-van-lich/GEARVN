using Gearvn.Core.DTOs.Showroom;
using Gearvn.Core.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Gearvn.Api.Controllers;

[ApiController]
[Route("api/showrooms")]
[AllowAnonymous]
public class ShowroomsController : ControllerBase
{
    private readonly IBookingService _bookingService;

    public ShowroomsController(IBookingService bookingService)
    {
        _bookingService = bookingService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(List<ShowroomDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<List<ShowroomDto>>> GetShowrooms(CancellationToken ct)
    {
        var showrooms = await _bookingService.GetShowroomsAsync(ct);
        return Ok(showrooms);
    }
}
