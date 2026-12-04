# Task #5: Phase 4A — Backend Showroom & Experience Booking API

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

Xây dựng hoàn chỉnh hệ thống API **Đặt lịch Trải nghiệm Thiết bị tại Showroom**:
1. Cung cấp danh sách Showroom & khu vực trải nghiệm (`ExperienceStations`).
2. Tính toán lịch trống theo ngày & trạm (`GET /api/bookings/availability`) kết hợp số chỗ tối đa (`MaxConcurrentGuests`), booking đang giữ chỗ và các slot bị khóa bảo trì (`StationBlockedSlots`).
3. Đặt lịch trải nghiệm (`POST /api/bookings`) chống trùng slot (**Double-Booking**) bằng transaction khóa hàng trên SQL Server (`UPDLOCK, HOLDLOCK` / `Serializable`) và khóa đồng bộ trên InMemory DB; hỗ trợ đính kèm từ `1..5` sản phẩm hoặc bản build 3D (`ShareCode`) để nhân viên chuẩn bị sẵn.
4. Tra cứu, đổi giờ (`reschedule`) và hủy lịch (`cancel`, áp dụng quy tắc tối thiểu trước giờ hẹn **2 tiếng** đối với khách hàng, hoàn trả chỗ trống ngay lập tức).

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Showroom/`** (tạo mới):
  - `ShowroomDto.cs` & `ExperienceStationDto.cs`: `Id`, `Name`, `Slug`, `Address`, `City`, `OpenTime`, `CloseTime`, `SlotDurationMin`, `Stations` (`Id`, `Name`, `StationType`, `MaxConcurrentGuests`).
  - `SlotAvailabilityDto.cs` & `StationAvailabilityResponse.cs`: `ShowroomId`, `StationId`, `StationName`, `BookingDate`, `MaxConcurrentGuests`, `Slots` (`TimeSlot`, `BookedCount`, `AvailableSpots`, `IsBlocked`, `BlockReason`, `Status`: `"AVAILABLE"` | `"LIMITED"` | `"FULL"` | `"BLOCKED"`).
  - `CreateBookingRequest.cs`: `ShowroomId`, `StationId`, `BookingDate` (`DateOnly`), `TimeSlot`, `GuestName`, `GuestPhone`, `GuestEmail`, `SetupNotes`, `Items` (danh sách `CreateBookingItemRequest`: `ProductId?`, `ProductSlug?`, `VariantId?`, `SavedConfigId?`, `ShareCode?`).
  - `RescheduleBookingRequest.cs`: `StationId?`, `BookingDate`, `TimeSlot`, `GuestPhone?`, `GuestEmail?`.
  - `CancelBookingRequest.cs`: `GuestPhone?`, `GuestEmail?`, `Reason?`.
  - `BookingItemDto.cs` & `BookingDto.cs`: `Id`, `BookingCode`, `ShowroomId`, `ShowroomName`, `ShowroomAddress`, `StationId`, `StationName`, `BookingDate`, `TimeSlot`, `GuestName`, `GuestPhone`, `GuestEmail`, `SetupNotes`, `Status`, `QrToken`, `CreatedAt`, `Items`.
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `IBookingService.cs`: `GetShowroomsAsync`, `GetAvailabilityAsync`, `CreateBookingAsync`, `GetBookingByCodeAsync`, `GetMyBookingsAsync`, `RescheduleBookingAsync`, `CancelBookingAsync`.
- **`Gearvn.Infrastructure/Services/Showroom/`** (tạo mới):
  - `BookingService.cs`
- **`Gearvn.Api/Controllers/`** (tạo mới):
  - `ShowroomsController.cs` (`[Route("api/showrooms")]`, `GET /api/showrooms`).
  - `BookingsController.cs` (`[Route("api/bookings")]`).
- **`Gearvn.Api/Program.cs`**: Đăng ký DI `AddScoped<IBookingService, BookingService>()`.
- **`Gearvn.Tests/ShowroomBookingTests.cs`**: Bộ xUnit integration tests đầy đủ (bao gồm concurrent race test trên slot cuối cùng).

---

## 3. Hợp Đồng Endpoints & Quy Tắc Nghiệp Vụ

| Method & Route | Auth | Chức năng |
| :--- | :--- | :--- |
| `GET /api/showrooms` | Public | Trả danh sách `ShowroomDto` đang `IsActive == true` kèm các `Stations` đang `IsActive == true`. |
| `GET /api/bookings/availability` | Public | Query `stationId` (`Guid`), `date` (`DateOnly` / `YYYY-MM-DD`), optional `showroomId`. Trả `StationAvailabilityResponse` (`404` nếu station không tồn tại/inactive). |
| `POST /api/bookings` | Public / JWT optional | Tạo lịch hẹn, chống double-booking. Thành công trả `201 Created` kèm `BookingDto`; hết chỗ hoặc slot bị khóa trả `409 Conflict` kèm `suggestedSlots` (tối đa 3 slot còn trống gần nhất trong ngày). |
| `GET /api/bookings/my` | `[Authorize]` | Danh sách booking của user hiện tại, sắp xếp mới nhất trước. |
| `GET /api/bookings/{bookingCode}` | Public (verify) / JWT | Chủ booking (`UserId`), hoặc truyền query `guestPhone`/`guestEmail` khớp, hoặc `ADMIN`/`STAFF`. Sai quyền $\rightarrow$ `403`, không tìm thấy $\rightarrow$ `404`. |
| `PATCH /api/bookings/{bookingCode}/reschedule` | Public (verify) / JWT | Đổi ngày/giờ (hoặc sang station khác cùng showroom), giải phóng chỗ cũ, kiểm tra chống trùng ở slot mới trong cùng transaction. |
| `POST /api/bookings/{bookingCode}/cancel` | Public (verify) / JWT | Hủy lịch (`Status = "CANCELLED"`), giải phóng ngay chỗ trống trong `availability`. |

---

## 4. Ràng Buộc Kỹ Thuật Bắt Buộc

1. **Sinh danh sách Slot nhất quán**:
   - Từ `Showroom.OpenTime`, `Showroom.CloseTime`, `Showroom.SlotDurationMin`: chỉ tạo slot khi `slotStart.AddMinutes(SlotDurationMin) <= CloseTime` (ví dụ seed `09:30`–`21:00`, `90` phút $\rightarrow$ `09:30`, `11:00`, `12:30`, `14:00`, `15:30`, `17:00`, `18:30`), format `"HH:mm"`.
   - Trạng thái chiếm chỗ (`OccupyingStatuses`): `"PENDING"`, `"CONFIRMED"`, `"CHECKED_IN"`.
   - Trạng thái slot trong `SlotAvailabilityDto`:
     - Nếu có trong `StationBlockedSlots` $\rightarrow$ `IsBlocked = true`, `AvailableSpots = 0`, `Status = "BLOCKED"`.
     - Ngược lại: `AvailableSpots = Math.Max(0, MaxConcurrentGuests - BookedCount)`. `AvailableSpots == 0` $\rightarrow$ `"FULL"`; `AvailableSpots == 1 && MaxConcurrentGuests > 1` $\rightarrow$ `"LIMITED"`; còn lại $\rightarrow$ `"AVAILABLE"`.
2. **Validate đầu vào đặt lịch**:
   - `GuestName` và `GuestPhone` bắt buộc không rỗng.
   - `BookingDate`: tính theo giờ Việt Nam (`UTC+7`, dùng `TimeZoneInfo` hoặc offset `+7` an toàn cross-platform), không ở quá khứ (`< todayVn`) và không vượt quá `todayVn.AddDays(30)`.
   - Nếu `BookingDate == todayVn`, slot phải ở tương lai so với giờ hiện tại (`slotStart > nowVnTime`).
   - `Items`: từ `1` đến `5` thiết bị. Mỗi thiết bị phải có `Product` đang `Status == "ACTIVE"` và `IsExperienceable == true` (sai $\rightarrow$ `400 Bad Request`). Nếu có `VariantId` phải thuộc sản phẩm đó; nếu có `SavedConfigId`/`ShareCode` phải thuộc sản phẩm đó.
3. **Chống Double-Booking (SQL Server + InMemory Compatible)**:
   - Nếu `_db.Database.IsRelational()`: dùng `BeginTransactionAsync(System.Data.IsolationLevel.Serializable)` + khóa hàng `SELECT Id FROM ExperienceStations WITH (UPDLOCK, HOLDLOCK) WHERE Id = {stationId}`, kiểm tra `StationBlockedSlots` và đếm booking chiếm chỗ theo `(StationId, BookingDate, TimeSlot)`. Nếu bị khóa hoặc hết chỗ $\rightarrow$ `RollbackAsync()` và trả `409 Conflict` kèm `suggestedSlots` trong payload JSON `{ error, suggestedSlots }`.
   - Nếu chạy EF Core InMemory (test): đồng bộ hóa bằng `SemaphoreSlim` bao trọn bước kiểm tra slot + `SaveChangesAsync` để đảm bảo **concurrent race test luôn chỉ cho 1 request thành công và các request vượt sức chứa nhận `409 Conflict`**.
4. **Quy tắc Đổi giờ / Hủy lịch (2 tiếng & Chống IDOR)**:
   - Chỉ đổi/hủy được khi booking hiện tại có `Status` là `"PENDING"` hoặc `"CONFIRMED"`.
   - Chống IDOR: nếu caller là `ADMIN`/`STAFF` $\rightarrow$ cho phép; nếu booking có `UserId != null` $\rightarrow$ yêu cầu `currentUserId == booking.UserId` (hoặc khớp cả `guestPhone`/`guestEmail` nếu không đăng nhập nhưng phải kiểm tra chặt; tốt nhất: với booking có `UserId != null`, phải đúng `currentUserId`, trừ khi chưa login mà truyền đúng cả `guestPhone` nếu muốn hỗ trợ tra cứu nhanh — quy tắc an toàn chuẩn: nếu có `UserId`, bắt buộc đúng `UserId` hoặc `ADMIN`/`STAFF`; nếu `UserId == null`, bắt buộc khớp `guestPhone` hoặc `guestEmail`).
   - **Quy tắc trước 2 tiếng**: Với khách hàng (không phải `ADMIN`/`STAFF`), thời điểm bắt đầu slot (`BookingDate` + `TimeSlot` theo giờ VN `UTC+7`) phải cách hiện tại ít nhất `2 giờ` (`slotStartVn - nowVn >= TimeSpan.FromHours(2)`). Nếu `< 2 giờ` $\rightarrow$ `400 Bad Request`.
5. **Sinh mã & Không tạo Migration mới**:
   - `BookingCode`: `EXP-{yyyyMMdd}-{4 ký tự ngẫu nhiên}`, `QrToken`: chuỗi ngẫu nhiên 32 ký tự hex.
   - Không tạo Migration mới.

---

## 5. Tiêu Chí Nghiệm Thu (`ShowroomBookingTests.cs`)

- [ ] `GET /api/showrooms`: Trả đủ 2 showroom seed (TP.HCM Q1, Hà Nội Hoàn Kiếm) kèm tổng 6 active stations.
- [ ] `GET /api/bookings/availability`: Trả đúng danh sách slot, hiển thị `BLOCKED` khi có `StationBlockedSlot`, `LIMITED` khi còn 1/3 suất, `FULL` khi kín chỗ.
- [ ] `POST /api/bookings`:
  - Đặt lịch thành công với thiết bị trưng bày + kèm bản build 3D (`ShareCode`) trả `201 Created` (`EXP-...`, `QrToken`).
  - Từ chối khi `Items.Count > 5` hoặc chọn sản phẩm `IsExperienceable == false` (`400`).
  - Từ chối khi slot bị khóa bảo trì (`409`).
- [ ] **Concurrent Double-Booking Test**: 2 request đặt song song vào `Acoustic Listening Room` Hà Nội (`MaxConcurrentGuests = 1`) cùng ngày & giờ $\rightarrow$ đúng 1 request `201 Created`, 1 request `409 Conflict` (có `suggestedSlots`), DB chỉ có 1 booking active.
- [ ] **Reschedule, Cancel & Quy tắc 2 tiếng**:
  - Đổi giờ sang slot mới thành công (slot cũ trả chỗ, slot mới giảm chỗ).
  - Hủy lịch (hẹn >= 2 tiếng sau) thành công $\rightarrow$ `Status == "CANCELLED"` và `availability` tăng lại chỗ ngay.
  - Từ chối hủy/đổi giờ khi hẹn chỉ còn `< 2 tiếng` (`400 Bad Request`), và chặn truy cập/hủy lịch của người khác (`403`).
- [ ] `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%**, `0 Error(s)`.
