# Task Checklist: GEARVN Atelier — Backend Core Upgrade

Source plan: `tasks/plan.md` · Source spec: `Prompt.md`

---

## Task 1: Baseline audit Backend Core & chạy baseline tests
**Description:** Đọc đầy đủ các controller/service/component thuộc 5 phân hệ Backend Core trong `Prompt.md`, chạy baseline tests hiện có (Backend + Frontend + ML regression) để xác lập mốc trước khi chỉnh sửa và phân loại tình trạng từng bug `BUG 01`–`BUG 06`.
**Acceptance criteria:**
- [x] Xác nhận hiện trạng `git status`, `git diff`, bảo toàn toàn bộ thay đổi ML chưa commit và file untracked người dùng.
- [x] Chạy baseline `dotnet test`, `npm.cmd test`, `npx.cmd tsc --noEmit` ghi nhận số pass/fail ban đầu.
- [x] Phân loại chính xác tình trạng hiện tại (`Confirmed Bug` / `Potential Risk` / `Missing Feature` / `Already Fixed`) cho `BUG 01`–`BUG 06` và Phase 2–8.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test Gearvn.slnx` và `cd frontend; npm.cmd test`
- [x] Build succeeds: `cd backend; dotnet build Gearvn.slnx`
- [x] Manual check: Ghi nhận bảng phân loại audit vào ghi chú báo cáo để đối chiếu sau khi hoàn thành.
**Dependencies:** None
**Files likely touched:**
- `backend/Gearvn.Api/Controllers/*`
- `backend/Gearvn.Infrastructure/Services/*`
- `frontend/src/components/{checkout,layout,products,account}/*`
**Estimated scope:** Small (read-only audit + baseline run)

---

## Task 2: Sửa lỗi địa chỉ giao hàng không đồng nhất (BUG 01)
**Description:** Xây dựng bộ dữ liệu hành chính Việt Nam thống nhất giữa Backend và Frontend, tái sử dụng chung component chọn địa chỉ cho Checkout và Account (thêm/sửa), tự động reset cấp dưới khi đổi tỉnh/huyện và chặn tổ hợp địa chỉ mâu thuẫn tại Backend API.
**Acceptance criteria:**
- [x] Đổi tỉnh/thành phố tự động reset quận/huyện & phường/xã không hợp lệ (hỗ trợ cả luồng có cấp huyện và khu vực không dùng cấp huyện, giữ đọc địa chỉ cũ).
- [x] Hỗ trợ tìm kiếm địa chỉ có dấu/không dấu, chặn race condition khi đổi lựa chọn liên tục, dùng chung picker cho Checkout & Account.
- [x] `OrderService` và `AuthService` validate phân cấp địa chỉ, số điện thoại, độ dài, khoảng trắng và từ chối tổ hợp mâu thuẫn với HTTP 400 + lỗi tiếng Việt theo trường.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Address|FullyQualifiedName~Commerce"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Chọn Hà Nội -> Hoàn Kiếm -> Hàng Bài rồi đổi sang TP.HCM trên Checkout xác nhận cấp dưới được reset sạch.
**Dependencies:** Task 1
**Files likely touched:**
- `backend/Gearvn.Core/DTOs/Commerce/ShippingAddressDto.cs` (hoặc DTO tương ứng)
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `backend/Gearvn.Infrastructure/Services/Auth/AuthService.cs`
- `frontend/src/components/checkout/CheckoutClient.tsx`
- `frontend/src/components/account/AccountClient.tsx`
**Estimated scope:** Medium (4-5 files + shared Vietnam address dataset/picker)

---

## Task 3: Triển khai Order Idempotency & Inventory Concurrency (BUG 02 & Transaction)
**Description:** Bổ sung cơ chế Order Idempotency bền vững trong DB (khóa duy nhất theo scope user/guest + key + hash payload), xử lý đồng nhất checkout từ cart và checkout truyền items trực tiếp, kết hợp trừ tồn kho nguyên tử tại SQL Server để triệt tiêu double-order và overselling.
**Acceptance criteria:**
- [x] Cùng `Idempotency-Key` + cùng payload trả về đúng đơn hàng đã tạo, không tạo đơn thứ 2, không trừ kho/voucher/thanh toán lần 2 (kể cả luồng truyền items trực tiếp).
- [x] Cùng `Idempotency-Key` nhưng khác payload trả `409 IDEMPOTENCY_CONFLICT`.
- [x] Trừ tồn kho đảm bảo không âm (`StockQty >= qty`) và transaction rollback bảo toàn giỏ hàng, tồn kho, voucher khi thất bại.
- [x] Frontend sinh `Idempotency-Key` cho giao dịch, giữ nguyên khi retry, tạo mới khi sửa đơn, disable nút & chống double-click.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Commerce"` (gồm test idempotency, conflict, concurrent requests)
- [x] Build succeeds: `cd backend; dotnet build Gearvn.slnx`
- [x] Manual check: Kiểm tra migration mới bảo toàn dữ liệu hiện có.
**Dependencies:** Task 2
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Commerce/*`
- `backend/Gearvn.Infrastructure/Data/*` & migration mới
- `backend/Gearvn.Api/Controllers/OrdersController.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `frontend/src/components/checkout/CheckoutClient.tsx`
**Estimated scope:** Medium (4-5 files)

---

## Task 4: Bảo mật tra cứu đơn hàng & Payment Status (BUG 03)
**Description:** Bịt lỗ hổng IDOR/lộ thông tin trên `GET /api/orders/{orderCode}/payment-status` và luồng guest tracking bằng `guestEmail` trên URL; triển khai tracking token có chữ ký/thời hạn, giữ nguyên quyền Admin/Staff/Customer và không làm hỏng SePay QR polling.
**Acceptance criteria:**
- [x] Customer chỉ xem được đơn của mình; Guest bắt buộc có tracking token hợp lệ gắn với đơn (không để `guestEmail` trên URL); trả 401/403/404 chuẩn không lộ PII.
- [x] Có cơ chế cấp lại tracking token hợp lệ khi hết hạn; `payment-status` giảm thiểu dữ liệu trả về và áp dụng rate limiting phù hợp cho polling.
- [x] Webhook SePay hoạt động bình thường; không ghi token hay PII nhạy cảm vào application logs.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Order|FullyQualifiedName~Auth"` (kiểm tra cross-customer, guest no-token, valid/expired token, Admin/Staff)
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Verify luồng guest đặt COD/VietQR và polling payment status trên trang tracking hoạt động trơn tru không chứa email trong URL.
**Dependencies:** Task 3
**Files likely touched:**
- `backend/Gearvn.Api/Controllers/OrdersController.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `frontend/src/components/checkout/CheckoutClient.tsx`
- `frontend/src/components/checkout/OrderTrackingClient.tsx`
- `backend/Gearvn.Tests/CommerceAndSepayTests.cs`
**Estimated scope:** Medium (4-5 files)

---

## Task 5: Siết chặt Order Lifecycle & Payment Consistency (COD / SePay)
**Description:** Kiểm tra và khóa chặt ma trận chuyển trạng thái đơn hàng & trạng thái thanh toán (`Pending -> Confirmed -> Processing/Building -> Shipping -> Delivered/Completed`, `Cancelled`, `PaymentFailed`, `Expired`, `Returned/Refunded`), ngăn hủy đơn đã giao, ngăn thanh toán/hoàn tồn/hoàn voucher 2 lần và siết idempotency webhook SePay (thanh toán thiếu/sai tiền/quá hạn).
**Acceptance criteria:**
- [x] Chặn mọi chuyển trạng thái sai nghiệp vụ mà không đổi tên enum/giá trị DB hiện tại.
- [x] Duplicate webhook SePay, thanh toán thiếu tiền hoặc đến sau khi hủy/hết hạn được xử lý an toàn, đối soát rõ ràng, không đánh dấu Paid sai.
- [x] Không hoàn tồn kho hoặc hoàn lượt voucher quá 1 lần khi hủy đơn.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Order|FullyQualifiedName~Sepay|FullyQualifiedName~Admin"`
- [x] Build succeeds: `cd backend; dotnet build -c Release Gearvn.slnx`
- [ ] Manual check: Test state-transition matrix trong Admin Orders & SePay Sandbox simulator.
**Dependencies:** Task 4
**Files likely touched:**
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/SepayPaymentService.cs`
- `backend/Gearvn.Infrastructure/Services/Admin/AdminOrderService.cs`
- `backend/Gearvn.Tests/CommerceAndSepayTests.cs`
**Estimated scope:** Medium (4 files)

---

## Checkpoint 1: P0 Critical Gate
- [x] BUG 01, BUG 02, BUG 03 và Transaction/Payment Consistency pass toàn bộ test.
- [x] `dotnet build -c Release`, `dotnet test`, `npx.cmd tsc --noEmit` đều xanh.
- [x] Báo cáo tiến độ Checkpoint 1 và kiểm tra không làm gãy bất kỳ chức năng hiện có nào trước khi sang Phase 2.

---

## Task 6: Đưa tìm kiếm tiếng Việt về Backend & tối ưu EF Core Catalog (BUG 04 & Catalog Perf)
**Description:** Loại bỏ việc gọi `.ToListAsync()` trước khi lọc ở `CatalogService.cs` và bỏ việc quét 5 trang × 50 sản phẩm ở frontend; đẩy toàn bộ tìm kiếm có dấu/không dấu, đồng nghĩa, bộ lọc giá biến thể, sắp xếp ổn định và phân trang xuống SQL Server kèm debounce + AbortController ở frontend.
**Acceptance criteria:**
- [x] `"ban phim"` và `"bàn phím"`, `"chuot"` và `"chuột"`, `"K75"/"K-75"/"K 75"` cho kết quả nhất quán giữa Frontend và API, không giới hạn 250 sản phẩm; `"chuột"` xếp chuột trước lót chuột.
- [x] `CatalogService` đẩy `Where`, `OrderBy` (có secondary sort ổn định theo `Id`), `Skip`, `Take`, `CountAsync` xuống SQL Server với `AsNoTracking` + DTO projection, không load entity graph.
- [x] Frontend dùng debounce 250–400ms, `AbortController`, đồng bộ query string Back/Forward, reset `page=1` khi đổi filter, bổ sung gợi ý/lịch sử tìm kiếm gần đây và tách bạch Loading/Empty/Error.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Catalog"` (bao gồm bộ >250 và 1.000+ sản phẩm kiểm thử) & `cd frontend; npm.cmd test`
- [x] Build succeeds: `cd backend; dotnet build Gearvn.slnx` và `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Kiểm tra SQL log EF Core sinh ra xác nhận `OFFSET/FETCH` tại SQL Server.
**Dependencies:** Checkpoint 1
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Catalog/Product.cs` (trường search chuẩn hóa nếu cần)
- `backend/Gearvn.Infrastructure/Services/Catalog/CatalogService.cs`
- `backend/Gearvn.Api/Controllers/ProductsController.cs`
- `frontend/src/components/products/ProductsCatalogClient.tsx`
- `frontend/src/lib/search-normalize.ts`
**Estimated scope:** Medium (4-5 files)

---

## Task 7: Sửa Merge Cart, tồn kho & nâng cấp giỏ hàng đa kênh (BUG 05 & Phase 4)
**Description:** Sửa triệt để bug `Math.Max(1, guestItem.Variant.StockQty)` trong `CartService.cs`, làm merge cart idempotent & an toàn đồng thời, đánh dấu sản phẩm unavailable/thay đổi giá thay vì ép số lượng sai, giữ biệt lập custom build 3D khác nhau và đồng bộ badge/rollback ở frontend.
**Acceptance criteria:**
- [x] Khi tồn kho `= 0` hoặc sản phẩm ngừng bán, không tự tạo số lượng `1`; đánh dấu unavailable hoặc giữ phần hợp lệ kèm cảnh báo điều chỉnh số lượng/thay đổi giá.
- [x] Merge cart nhiều lần hoặc 2 request đồng thời có tính idempotent, không trùng item, không gộp 2 cấu hình 3D khác nhau.
- [x] Frontend đồng bộ Navbar badge, Cart Drawer, Cart Page, Checkout; xử lý out-of-order khi bấm +/- nhanh, rollback UI khi API fail và hỗ trợ hoàn tác khi xóa dòng giỏ hàng.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Cart|FullyQualifiedName~Commerce"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Test đủ 7 kịch bản Cart Regression (thêm M1 Chalk White, cùng biến thể, khác biến thể, vượt tồn 409, qty=0 xóa, xóa hết, cô lập session).
**Dependencies:** Task 6
**Files likely touched:**
- `backend/Gearvn.Infrastructure/Services/Commerce/CartService.cs`
- `backend/Gearvn.Core/DTOs/Commerce/CartDtos.cs`
- `frontend/src/stores/cart-store.ts`
- `frontend/src/components/layout/CartDrawer.tsx`
- `backend/Gearvn.Tests/CommerceAndSepayTests.cs`
**Estimated scope:** Medium (4-5 files)

---

## Task 8: Đồng bộ phí vận chuyển qua API Quote & thanh miễn phí vận chuyển (BUG 06)
**Description:** Cung cấp endpoint `POST /api/orders/quote` (cùng DTO chuẩn) làm nguồn duy nhất tính Subtotal, DiscountAmount, ShippingFee, GrandTotal, FreeShippingThreshold, RemainingForFreeShipping, IsFreeShipping và cảnh báo tồn kho/giá; bỏ hardcode ngưỡng ship ở frontend và hiển thị thanh tiến trình miễn phí vận chuyển.
**Acceptance criteria:**
- [x] Backend trả Quote đồng nhất cho cả Cart Drawer, Cart Page, Checkout và `OrderService.CreateOrderAsync`; hỗ trợ biên `0đ`, `999.999đ`, `1.000.000đ`, `1.000.001đ`, đơn trước/sau voucher và custom 3D.
- [x] Frontend không hardcode ngưỡng 1.000.000đ, tự động tính lại quote khi đổi voucher/số lượng/sản phẩm và cảnh báo nếu giá đổi từ lúc xem quote.
- [x] Cart Drawer / Cart Page hiển thị thanh tiến trình miễn phí vận chuyển gọn gàng đúng phong cách GEARVN Atelier.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Quote|FullyQualifiedName~Shipping|FullyQualifiedName~Commerce"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Kiểm tra hiển thị trên Cart Drawer, Cart Page và Checkout khớp từng đồng với kết quả đơn hàng tạo ra.
**Dependencies:** Task 7
**Files likely touched:**
- `backend/Gearvn.Api/Controllers/OrdersController.cs`
- `backend/Gearvn.Core/DTOs/Commerce/*`
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `frontend/src/components/layout/CartDrawer.tsx`
- `frontend/src/components/checkout/CheckoutClient.tsx`
**Estimated scope:** Medium (5 files)

---

## Task 9: Hoàn thiện Voucher Rules, Concurrency & Picker chọn mã giảm giá (Phase 5)
**Description:** Mở rộng `VoucherService` & `VouchersController` hỗ trợ đầy đủ rule nghiệp vụ (thời gian hiệu lực, max tổng/per-user, min order, danh mục/sản phẩm/brand/new customer, làm tròn VND), kiểm soát race condition lượt cuối cùng, và bổ sung giao diện "Chọn mã giảm giá" sắp xếp theo số tiền tiết kiệm nhất + gợi ý mã tốt nhất.
**Acceptance criteria:**
- [x] Validate voucher chuẩn hóa trim + case-insensitive, không âm tổng tiền, xử lý concurrency lượt cuối & rollback/hoàn lượt an toàn chỉ 1 lần, tương thích ngược mã hiện tại (`GEARVN10`).
- [x] API trả danh sách voucher khả dụng (loại trừ voucher riêng tư không thuộc phạm vi user) sắp theo mức tiết kiệm thực tế & đánh dấu `Best`.
- [x] UI Checkout/Cart cho phép xem, chọn/gỡ mã, xem số tiền cần mua thêm khi chưa đủ điều kiện, không tự ý đổi mã khách đã chọn.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Voucher|FullyQualifiedName~Commerce"` (gồm test biên `GEARVN10` và concurrency)
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Mở Checkout chọn từ danh sách voucher, kiểm tra áp/gỡ cập nhật Quote & Shipping khớp nhau.
**Dependencies:** Task 8
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Commerce/Voucher.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/VoucherService.cs`
- `backend/Gearvn.Api/Controllers/VouchersController.cs`
- `frontend/src/components/checkout/CheckoutClient.tsx`
- `backend/Gearvn.Tests/CommerceAndSepayTests.cs`
**Estimated scope:** Medium (5 files)

---

## Task 10: Củng cố Đăng ký/Đăng nhập, Quên mật khẩu & Xác thực Email (Phase 2.1–2.3)
**Description:** Nâng cấp form và API đăng ký/đăng nhập (chuẩn hóa email, độ mạnh mật khẩu, ẩn/hiện mật khẩu, rate limit, thông báo chung không lộ tài khoản tồn tại), bổ sung đầy đủ luồng Forgot/Reset Password (token 1 lần dạng hash, hết hạn, thu hồi phiên) và Email Verification qua `IEmailSender` abstraction.
**Acceptance criteria:**
- [x] Token reset password & verify email tạo bằng RNG mật mã, lưu hash, hết hạn đúng chính sách và dùng duy nhất 1 lần; không tiết lộ email tồn tại.
- [x] Thiết kế `IEmailSender` sạch với sandbox/fake sender cho dev/test; không giả vờ đã gửi email trên production khi SMTP chưa cấu hình; ghi rõ env vars cần thiết.
- [x] Email verification tương thích ngược với tài khoản cũ (không khóa hàng loạt user hiện hữu); UI AuthModal giữ nguyên phong cách và bổ sung link Quên mật khẩu / trạng thái xác thực trong `/account`.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Auth"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Chạy trọn vẹn Journey 5 (Quên mật khẩu -> sandbox email -> reset -> đăng nhập mật khẩu mới) ở local.
**Dependencies:** Checkpoint 1
**Files likely touched:**
- `backend/Gearvn.Core/Interfaces/IEmailSender.cs` & implementation
- `backend/Gearvn.Infrastructure/Services/Auth/AuthService.cs`
- `backend/Gearvn.Api/Controllers/AuthController.cs`
- `frontend/src/components/layout/AuthModal.tsx`
- `frontend/src/components/account/AccountClient.tsx`
**Estimated scope:** Medium (5 files)

---

## Task 11: Refresh Token Rotation, Quản lý phiên đăng nhập, Audit Google Login & RBAC (Phase 2.4–2.6)
**Description:** Bổ sung bảng `UserSessions` & Refresh Token rotation (token reuse detection, single-session revoke, logout, logout all devices), bảo đảm tương thích cross-domain Vercel ↔ Render, rà soát chặt Google ID Token + account linking, và kiểm định toàn bộ chính sách RBAC (401 vs 403).
**Acceptance criteria:**
- [x] Refresh token lưu hash theo phiên (thiết bị/trình duyệt/last-active), xoay vòng khi refresh, phát hiện reuse để thu hồi phiên, hỗ trợ đăng xuất 1 phiên hoặc tất cả thiết bị từ `/account`.
- [x] Tránh infinite refresh loop & deduplicate concurrent refresh calls ở frontend `api-client.ts`; giữ đăng nhập bình thường khi reload trang giữa Vercel và Render.
- [x] Audit Google Login (issuer, audience, exp, `email_verified`, `sub`, tài khoản khóa, không link mù quáng khi thiếu xác thực email); Customer/Staff/Admin tách bạch 401 vs 403 và chặn tự gán role khi đăng ký.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Auth|FullyQualifiedName~Rbac"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Kiểm tra tab quản lý phiên trong `/account`, refresh đồng thời nhiều request API không lỗi vòng lặp.
**Dependencies:** Task 10
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Auth/UserSession.cs`
- `backend/Gearvn.Infrastructure/Services/Auth/JwtTokenService.cs`
- `backend/Gearvn.Infrastructure/Services/Auth/GoogleTokenValidator.cs`
- `backend/Gearvn.Api/Controllers/AuthController.cs`
- `frontend/src/lib/api-client.ts`
**Estimated scope:** Medium (5 files)

---

## Checkpoint 2: P1 Core & Security Gate
- [x] BUG 04, BUG 05, BUG 06, Voucher, Auth, Forgot Password, Refresh Rotation, Google Login & RBAC đều PASS.
- [x] `dotnet build -c Release`, `dotnet test`, `npx.cmd tsc --noEmit`, `npm.cmd test`, `npm.cmd run build` xanh.

---

## Task 12: Nâng cấp Order History Timeline, Hủy đơn & Mua lại đơn hàng (Phase 6.4–6.5)
**Description:** Nâng cấp UI/API tra cứu lịch sử và chi tiết đơn hàng với timeline trạng thái thật (không timestamp giả), nút hủy đơn kèm lý do khi không đủ điều kiện, và chức năng "Mua lại" kiểm tra sản phẩm/biến thể/3D/tồn kho/giá mới trước khi thêm vào giỏ (không tự đặt đơn).
**Acceptance criteria:**
- [x] Timeline hiển thị theo `OrderStatusHistory` thật (hỗ trợ cả Cancelled, Unpaid, responsive mobile).
- [x] Khách chỉ hủy được đơn ở trạng thái hợp lệ (hoàn tồn kho + lượt voucher đúng 1 lần); nếu không thể hủy hiển thị lý do tiếng Việt rõ ràng.
- [x] API/UI "Mua lại" đọc đơn cũ, giữ biến thể + cấu hình 3D còn tương thích, dùng giá hiện hành, thông báo món đổi giá hoặc hết/ngừng bán, thêm phần hợp lệ vào giỏ mà không tự checkout.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Order|FullyQualifiedName~Reorder"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Thử Hủy đơn & Mua lại một đơn cũ trên `/account` và `/orders/[code]`.
**Dependencies:** Checkpoint 2
**Files likely touched:**
- `backend/Gearvn.Api/Controllers/OrdersController.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/OrderService.cs`
- `frontend/src/components/account/AccountClient.tsx`
- `frontend/src/components/checkout/OrderTrackingClient.tsx`
- `backend/Gearvn.Tests/CommerceAndSepayTests.cs`
**Estimated scope:** Medium (5 files)

---

## Task 13: Đồng bộ Wishlist, So sánh 4 sản phẩm & nâng cấp Product Variant UX (Phase 7.1–7.2, 3.4)
**Description:** Tích hợp Wishlist theo tài khoản (hỗ trợ merge sau đăng nhập từ local guest state), nâng cấp module so sánh sẵn có (`CompareProductsModal.tsx`) lên tối đa 4 sản phẩm làm nổi bật điểm khác biệt & không bịa thông số thiếu, đồng thời đồng bộ biến thể/URL/Quick View/cảnh báo sắp hết hàng.
**Acceptance criteria:**
- [x] Wishlist API + DB hỗ trợ thêm/xóa, gộp khi đăng nhập, hiển thị giá hiện tại, tồn kho, biến thể hợp lệ và thêm nhanh vào giỏ.
- [x] So sánh tối đa 4 sản phẩm cùng nhóm, làm nổi bật thông số khác nhau, ẩn/ghi rõ "Chưa có thông tin" thay vì suy diễn.
- [x] Chọn biến thể đồng bộ `?variant=` trên URL, đồng bộ giữa Quick View & Product Detail, vô hiệu lựa chọn không tương thích & cảnh báo sắp hết hàng.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Wishlist|FullyQualifiedName~Catalog"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Thử thêm/xóa Wishlist khi guest -> login merge, và mở so sánh 4 sản phẩm cùng danh mục.
**Dependencies:** Checkpoint 2
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Catalog/WishlistItem.cs`
- `backend/Gearvn.Api/Controllers/WishlistController.cs`
- `frontend/src/components/products/CompareProductsModal.tsx`
- `frontend/src/components/products/QuickViewModal.tsx`
- `frontend/src/components/products/ProductDetailClient.tsx`
**Estimated scope:** Medium (5 files)

---

## Task 14: Chuẩn hóa API Error Codes, Correlation ID, Structured Logging & Catalog Caching (Phase 8 & 3.5)
**Description:** Triển khai Global Exception Handling middleware chuẩn hóa mã lỗi ổn định (`INVALID_CREDENTIALS`, `INSUFFICIENT_STOCK`, `IDEMPOTENCY_CONFLICT`, v.v.) kèm `X-Correlation-ID` và duration logging (che sạch secret/PII), đồng thời bổ sung `IMemoryCache` an toàn cho danh mục/metadata công khai có invalidate ngay khi Admin sửa catalog.
**Acceptance criteria:**
- [x] Lỗi API trả đúng HTTP status + stable `errorCode` + thông báo tiếng Việt thân thiện, tuyệt đối không trả stack trace/SQL exception ra production response.
- [x] Mỗi request có `CorrelationId`, structured log ghi thời gian xử lý mà không lộ JWT/API key/PII.
- [x] Cache public catalog/categories có key theo đầy đủ query/filter, TTL ngắn cho giá/tồn, invalidate ngay khi Admin cập nhật sản phẩm/biến thể/danh mục, không bao giờ dùng cache lúc tạo đơn.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Cache|FullyQualifiedName~Health|FullyQualifiedName~Admin"`
- [x] Build succeeds: `cd backend; dotnet build -c Release Gearvn.slnx`
- [ ] Manual check: Sửa giá sản phẩm trong Admin -> kiểm tra `/api/products` trả giá mới ngay lập tức (cache invalidated).
**Dependencies:** Task 6, Checkpoint 2
**Files likely touched:**
- `backend/Gearvn.Api/Middleware/GlobalExceptionMiddleware.cs` (và CorrelationId)
- `backend/Gearvn.Core/DTOs/Common/ApiErrorResponse.cs`
- `backend/Gearvn.Infrastructure/Services/Catalog/CatalogService.cs`
- `backend/Gearvn.Infrastructure/Services/Admin/AdminCatalogService.cs`
- `frontend/src/lib/api-client.ts`
**Estimated scope:** Medium (5 files)

---

## Checkpoint 3: P2 Feature & API Gate
- [x] Order History Timeline, Cancel, Reorder, Wishlist, Compare 4, Variant UX, Error Codes, Logging & Cache Invalidation đều chạy thông suốt.
- [x] Không làm thay đổi hay hỏng trang AI Advisor, ML, Studio 3D, Booking, Admin Dashboard.

---

## Task 15: Triển khai Back In Stock Notification & Product Reviews xác nhận mua hàng (Phase 7.3–7.4)
**Description:** Hoàn thiện đăng ký/hủy nhận thông báo khi biến thể có hàng trở lại (chống trùng, chỉ kích hoạt khi `StockQty` chuyển từ `0 -> >0`), và nâng cấp module `Review` sẵn có với điều kiện đã mua hàng thành công, điểm trung bình, phân bố 1–5 sao, phân trang và quản trị Admin (không review giả).
**Acceptance criteria:**
- [x] Đăng ký Back-in-Stock gắn đúng `VariantId`, chống đăng ký trùng, hỗ trợ hủy, chỉ trigger thông báo (qua `IEmailSender` abstraction) khi Admin cập nhật/hoàn kho từ `0` lên `> 0`.
- [x] Chỉ khách hàng đã mua hàng hợp lệ (không hủy) mới gửi được Review (1 đánh giá/sản phẩm/user); tính rating trung bình + histogram 1–5 sao + phân trang & kiểm duyệt Admin.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Review|FullyQualifiedName~Stock|FullyQualifiedName~Admin"`
- [x] Build succeeds: `cd frontend; npx.cmd tsc --noEmit`
- [ ] Manual check: Kiểm tra hiển thị Reviews thật trên ProductDetailClient & nút Báo khi có hàng trên biến thể `StockQty = 0`.
**Dependencies:** Checkpoint 3
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Catalog/BackInStockSubscription.cs`
- `backend/Gearvn.Infrastructure/Services/Catalog/ReviewService.cs`
- `backend/Gearvn.Infrastructure/Services/Admin/AdminCatalogService.cs`
- `backend/Gearvn.Api/Controllers/ProductsController.cs`
- `frontend/src/components/products/ProductDetailClient.tsx`
**Estimated scope:** Medium (5 files)

---

## Task 16: Triển khai Return & Warranty có cấu hình & Admin MFA opt-in (Phase 7.5 & 2.6)
**Description:** Xây dựng quy trình yêu cầu đổi trả/bảo hành gắn với đơn hàng/order item với tham số nghiệp vụ đọc từ `appsettings` (không hardcode hạn đổi trả), và bổ sung TOTP MFA + recovery codes tùy chọn cho Admin (tắt mặc định để không khóa tài khoản quản trị hiện có).
**Acceptance criteria:**
- [x] Return/Warranty request gắn `OrderId` + `OrderItemId`, lưu lý do/trạng thái/lịch sử xử lý, khách chỉ xem của mình, Staff/Admin xử lý đúng quyền; mọi giới hạn ngày nằm trong config và ghi chú chờ xác nhận trước khi kích hoạt.
- [x] Admin có thể bật/tắt MFA TOTP + recovery codes trong `/account` hoặc Admin panel; khi bật, login yêu cầu bước xác nhận TOTP/recovery code trước khi cấp full Admin JWT.
**Verification:**
- [x] Tests pass: `cd backend; dotnet test --filter "FullyQualifiedName~Return|FullyQualifiedName~Warranty|FullyQualifiedName~Mfa|FullyQualifiedName~Auth"`
- [x] Build succeeds: `cd backend; dotnet build -c Release Gearvn.slnx`
- [ ] Manual check: Tạo yêu cầu đổi trả mẫu ở local DB & test bật/xác thực MFA cho Admin test.
**Dependencies:** Checkpoint 3
**Files likely touched:**
- `backend/Gearvn.Core/Entities/Commerce/ReturnWarrantyRequest.cs`
- `backend/Gearvn.Infrastructure/Services/Commerce/ReturnWarrantyService.cs`
- `backend/Gearvn.Infrastructure/Services/Auth/AuthService.cs`
- `backend/Gearvn.Api/Controllers/AuthController.cs` & `OrdersController.cs`
- `frontend/src/components/account/AccountClient.tsx`
**Estimated scope:** Medium (5 files)

---

## Checkpoint 4: P3 Enhancement Gate
- [x] Back-in-Stock, Verified Reviews, Return & Warranty, Admin MFA và toàn bộ unit/integration tests pass.
- [x] Regression check Python ML (`unittest`), `.NET` (`dotnet test -c Release`), Frontend (`tsc`, `eslint`, `npm test`, `next build`) đều PASS.

---

## Task 17: Kiểm thử SQL Server thực, đo Performance & Frontend E2E 8 Journeys (Phase 10–11)
**Description:** Viết và chạy bộ kiểm thử SQL Server thực (kiểm tra unique constraint, SQL translation, transaction isolation, last-item overselling concurrency với dataset >250 & 1.000+ sản phẩm thử nghiệm trên DB test cô lập), đo P50/P95 hiệu năng warm trước/sau cho 8 endpoint chính, và chạy Playwright/CDP E2E đủ 8 user journeys + responsive `320px`–`1920px`.
**Acceptance criteria:**
- [x] Chạy SQL Server integration test trên test DB riêng biệt (KHÔNG dùng production DB); xác nhận migrations, unique constraint, SQL translation, paging 260+ SP và concurrent last-item atomic stock trên `(localdb)\MSSQLLocalDB` (`GearvnIsolatedTest_*`, dropped in finally).
- [x] Đo hiệu năng thật (P50, P95, payload size) trên local warm test (`GearvnE2ETmp` LocalDB, 5 warmup + 30 runs) cho 8 endpoint chính.
- [x] Chạy E2E đủ Journey 1–8 và responsive check `320px..1920px` với `0` console error, `0` uncaught error, `0px` tràn ngang (`34/34 PASS`).
**Verification:**
- [x] Tests pass: Backend `80/80`, Frontend `9/9`, Chrome CDP E2E `34/34`, Python ML `21/21`.
- [x] Build succeeds: `cd backend; dotnet build -c Release Gearvn.slnx` và `cd frontend; npm.cmd run build`
- [x] Manual check: Ghi nhận số liệu đo đạc thực tế vào report; đã dọn sạch tiến trình dev/port tạm (`5019`, `3009`, `9229`) và drop DB tạm `GearvnE2ETmp`.
**Dependencies:** Checkpoint 4
**Files likely touched:**
- `backend/Gearvn.Tests/*` (SQL integration & performance harness)
- `frontend/tests/*` (E2E Playwright/CDP scripts)
- `backend/Gearvn.Infrastructure/Data/*` (index tuning nếu đo cho thấy cần)
**Estimated scope:** Medium (tests + measurement scripts)

---

## Task 18: Tài liệu kỹ thuật `docs/backend-core/`, UML/Mermaid & Báo cáo 11 mục (Phase 12–13 & XX)
**Description:** Hoàn thiện bộ tài liệu kỹ thuật đồ án và hướng dẫn triển khai dưới `docs/backend-core/` (`BACKEND_CORE_AUDIT.md`, `BACKEND_CORE_ARCHITECTURE.md`, `BACKEND_CORE_API_CONTRACT.md`, `BACKEND_CORE_TEST_REPORT.md`, `BACKEND_CORE_UPGRADE_REPORT.md`, `BACKEND_CORE_DEPLOYMENT.md`, 5 sơ đồ `.puml`/`.mmd`), đồng thời xuất báo cáo tổng kết 11 mục theo chuẩn Section XX của `Prompt.md`.
**Acceptance criteria:**
- [x] Đủ 6 file markdown + 5 file diagram (`customer-use-case.puml`, `functional-decomposition.mmd`, `authentication-sequence.mmd`, `checkout-sequence.mmd`, `order-state.mmd`) mô tả đúng Entity/Controller/Endpoint thực tế có trong code.
- [x] Cập nhật `*.env.example` (chỉ tên biến & placeholder, zero secret), hướng dẫn migration + rollback plan + thứ tự deploy Vercel/Render.
- [x] Không sửa `MAUBAOCAO_LAPTRINHWEBNANGCAO.doc`, không đụng `Prompt.md`, không tự ý `git commit` / `git push` / deploy production.
**Verification:**
- [x] Tests pass: Chạy lại toàn bộ test cuối cùng (`dotnet test -c Release` 80/80, `npm.cmd test` 9/9, Python `unittest` 21/21, CDP E2E 34/34).
- [x] Build succeeds: `dotnet build -c Release`, `npx.cmd tsc --noEmit`, `eslint` (`ProductDetailClient.tsx` 0 errors), `npm.cmd run build`.
- [x] Manual check: Đối chiếu trung thực mọi mục (SMTP production, SePay Live, prod deploy/migrations ghi rõ `NOT VERIFIED / BLOCKED`).
**Dependencies:** Task 17
**Files likely touched:**
- `docs/backend-core/*.md`
- `docs/backend-core/diagrams/*.{puml,mmd}`
- `backend/.env.example` / `frontend/.env.example`
- `plan/BAO_CAO/BAO_CAO_BACKEND_CORE_UPGRADE.md`
**Estimated scope:** Medium (docs + env examples)

---

## Checkpoint 5: Final Definition of Done
- [x] Tất cả 18 task trong `tasks/todo.md` được xác minh trung thực (`[x]` cho phần đã verified; ghi chú rõ `NOT VERIFIED / BLOCKED` cho SMTP prod, SePay Live, prod deploy/migration).
- [x] Zero regression trên ML (`21/21` python tests PASS), Storefront, Studio 3D, Booking, Admin, Google Login, SePay Webhook.
- [x] Báo cáo 11 mục gửi về đầy đủ bằng tiếng Việt và chưa thực hiện `git push`.
