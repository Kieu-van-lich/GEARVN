# Task #1: Phase 1B — Auth Email/Password, Google OAuth 2.0, JWT, Sổ Địa Chỉ & RBAC

- **Trạng thái**: `IN_PROGRESS` (Đang giao cho Worker — Cuộc trò chuyện 1)
- **Phạm vi**: Chỉ thao tác trong thư mục `backend/` (`Gearvn.Core`, `Gearvn.Infrastructure`, `Gearvn.Api`, `Gearvn.Tests`). Không chỉnh sửa `frontend/`, `demo/`, `ai-service/` hay `Headphone/`.

---

## 1. Mục Tiêu

Hoàn thiện phân hệ xác thực và phân quyền (Phase 1B) trên Backend ASP.NET Core 10 để:
1. Người dùng có thể đăng ký, đăng nhập bằng Email/Password hoặc Google OAuth 2.0 (`id_token`).
2. Hệ thống cấp JWT nội bộ có đầy đủ claims chuẩn (`sub`, `NameIdentifier`, `email`, `role`, `jti`).
3. Người dùng đã đăng nhập quản lý được Sổ địa chỉ cá nhân (`/api/auth/addresses`) mà không bị lỗ hổng IDOR.
4. RBAC chặn được role `CUSTOMER` truy cập vào khu vực `ADMIN`/`STAFF` (trả `403 Forbidden`).

---

## 2. Phạm Vi File Dự Kiến Tạo / Sửa

- **`Gearvn.Core/DTOs/Auth/`** (tạo mới):
  - `RegisterRequest.cs`, `LoginRequest.cs`, `GoogleLoginRequest.cs`
  - `AuthResponse.cs`, `UserProfileDto.cs`
  - `AddressDto.cs`, `CreateAddressRequest.cs`, `UpdateAddressRequest.cs`
- **`Gearvn.Core/Interfaces/`** (tạo mới):
  - `IJwtTokenService.cs`
  - `IGoogleTokenValidator.cs` (kèm record payload tối thiểu như `Subject`, `Email`, `EmailVerified`, `FullName`, `AvatarUrl`)
  - `IAuthService.cs`
- **`Gearvn.Infrastructure/Services/Auth/`** (tạo mới):
  - `JwtTokenService.cs`
  - `GoogleTokenValidator.cs` (gọi `GoogleJsonWebSignature.ValidateAsync`, đọc `Google:ClientId` từ `IConfiguration`)
  - `AuthService.cs`
- **`Gearvn.Api/Controllers/`** (tạo mới):
  - `AuthController.cs` (`[Route("api/auth")]`)
  - `AdminAuthProbeController.cs` (chứa `GET /api/admin/ping` để kiểm chứng RBAC ngay ở Phase 1B)
- **`Gearvn.Api/Program.cs`** (chỉnh sửa tối thiểu):
  - Đăng ký DI cho `IJwtTokenService`, `IGoogleTokenValidator`, `IAuthService`.
  - Bổ sung cấu hình Bearer JWT cho Swagger (`AddSwaggerGen`) nếu cần.
  - Thêm `public partial class Program { }` ở cuối file nếu dùng `WebApplicationFactory<Program>` trong test.
- **`Gearvn.Tests/`** (tạo mới):
  - `AuthAndRbacTests.cs`

---

## 3. Hợp Đồng Endpoint & Logic Nghiệp Vụ

| Method & Route | Auth / Role | Yêu cầu xử lý | Response chuẩn |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/register` | Public | Validate email hợp lệ, `password` tối thiểu 8 ký tự, `fullName` không rỗng. Chuẩn hóa email `Trim().ToLowerInvariant()`. Kiểm tra trùng email $\rightarrow$ `409 Conflict`. Hash mật khẩu bằng `BCrypt.Net.BCrypt.HashPassword`. **Gán cứng `Role = RoleNames.Customer`** (không nhận role từ client). | `201 Created` trả `AuthResponse` (`accessToken`, `expiresAtUtc`, `user`) |
| `POST /api/auth/login` | Public | Chuẩn hóa email, tìm user, kiểm tra `PasswordHash != null` và `BCrypt.Verify`. Sai email/mật khẩu hoặc tài khoản chỉ có Google (chưa có password) $\rightarrow$ trả thông báo chung chung (không lộ email có tồn tại hay không). | `200 OK` trả `AuthResponse` hoặc `401 Unauthorized` |
| `POST /api/auth/google` | Public | Nhận `idToken`, gọi `IGoogleTokenValidator.ValidateAsync`. Kiểm tra `EmailVerified == true`. Tìm user theo `GoogleSub` trước; nếu chưa có thì tìm theo `Email` để liên kết (`GoogleSub`, cập nhật `AvatarUrl`/`UpdatedAt`); nếu vẫn chưa có thì tạo user mới (`Role = RoleNames.Customer`, `PasswordHash = null`). | `200 OK` trả `AuthResponse`; `401 Unauthorized` nếu token Google không hợp lệ |
| `GET /api/auth/me` | `[Authorize]` | Lấy `userId` từ JWT (`NameIdentifier` / `sub`). Trả `UserProfileDto` kèm danh sách `Addresses` sắp xếp mặc định lên đầu. | `200 OK` hoặc `401 Unauthorized` |
| `GET /api/auth/addresses` | `[Authorize]` | Lấy danh sách địa chỉ của chính user hiện tại. | `200 OK` |
| `POST /api/auth/addresses` | `[Authorize]` | Tạo địa chỉ mới cho user hiện tại (`Guid.CreateVersion7()`). Nếu `IsDefault == true` (hoặc là địa chỉ đầu tiên) thì hạ `IsDefault = false` ở các địa chỉ cũ của user đó trong cùng giao dịch lưu. | `201 Created` trả `AddressDto` |
| `PUT /api/auth/addresses/{id}` | `[Authorize]` | Kiểm tra `Address.Id == id && Address.UserId == currentUserId` (chống IDOR). Nếu `IsDefault == true` thì hạ `IsDefault` của các địa chỉ còn lại thuộc user đó. | `200 OK` trả `AddressDto` hoặc `404 Not Found` |
| `DELETE /api/auth/addresses/{id}` | `[Authorize]` | Kiểm tra `Address.Id == id && Address.UserId == currentUserId`. Xóa địa chỉ. | `204 No Content` hoặc `404 Not Found` |
| `GET /api/admin/ping` | `[Authorize(Roles = "ADMIN,STAFF")]` | Trả thông tin xác nhận quyền (`status`, `role`, `userId`). | `200 OK` cho `ADMIN`/`STAFF`; `403 Forbidden` cho `CUSTOMER`; `401` nếu chưa login |

---

## 4. Ràng Buộc Kỹ Thuật Bắt Buộc

1. **Không tạo Migration mới**: Các entity `User` và `Address` trong `InitialCreate` đã có đủ toàn bộ cột cần thiết (`Email`, `PasswordHash`, `GoogleSub`, `FullName`, `Phone`, `Role`, `AvatarUrl`, bảng `Addresses`).
2. **Chuẩn ID & Thời gian**: Dùng `Guid.CreateVersion7()` và `DateTime.UtcNow` đồng bộ với `Gearvn.Core.Entities`.
3. **JWT Claims**: Token phát hành phải chứa đủ `JwtRegisteredClaimNames.Sub` (`user.Id`), `ClaimTypes.NameIdentifier` (`user.Id`), `JwtRegisteredClaimNames.Email`, `ClaimTypes.Role` (`user.Role`), `JwtRegisteredClaimNames.Jti`, dùng `Jwt:SecretKey`, `Jwt:Issuer`, `Jwt:Audience`, `Jwt:ExpiryMinutes` từ `IConfiguration`.
4. **Bảo mật cấu hình**: Tuyệt đối không hardcode secret/client secret vào `appsettings.json` (chỉ đọc qua `IConfiguration`). Nếu `Google:ClientId` rỗng trong cấu hình dev/test, `GoogleTokenValidator` vẫn hỗ trợ xác thực an toàn (hoặc truyền `Audience` khi `ClientId` có giá trị).
5. **Tách interface để test sạch**: `GoogleTokenValidator` phải đứng sau `IGoogleTokenValidator` để `Gearvn.Tests` có thể mock khi test Google OAuth mà không gọi mạng thật.

---

## 5. Tiêu Chí Nghiệm Thu (Checklist Review của Orchestrator)

- [ ] `AuthAndRbacTests.cs` bao phủ đủ các kịch bản:
  - Đăng ký thành công (`201`), đăng ký trùng email (`409`), đăng ký email/mật khẩu không hợp lệ (`400`), không cho tự nâng quyền `ADMIN` qua body.
  - Đăng nhập đúng mật khẩu (`200`), sai mật khẩu / sai email (`401`).
  - Google OAuth (qua mock `IGoogleTokenValidator`): tạo user mới & liên kết tài khoản có sẵn cùng email.
  - `GET /api/auth/me`: `401` khi thiếu token, `200` khi có token hợp lệ.
  - CRUD `/api/auth/addresses`: đổi `IsDefault` chỉ còn 1 địa chỉ mặc định; user A không sửa/xóa được địa chỉ của user B (`404`).
  - RBAC `GET /api/admin/ping`: `CUSTOMER` nhận `403 Forbidden`, `STAFF` & `ADMIN` nhận `200 OK`.
- [ ] `dotnet build` và `dotnet test d:\Learning\C#\GEARVN\backend\Gearvn.slnx` PASS **100%** (bao gồm 6 test cũ + toàn bộ test mới), `0 Error(s)`.
