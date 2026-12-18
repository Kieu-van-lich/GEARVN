# GEARVN Atelier — Backend Core API Contract (`BACKEND_CORE_API_CONTRACT.md`)

Tất cả phản hồi lỗi chuẩn hóa theo `ApiErrorResponse`:
```json
{ "error": "Thông báo tiếng Việt thân thiện", "errorCode": "STABLE_CODE", "correlationId": "...", "fieldErrors": { "field": "..." } }
```
Mọi request/response mang header `X-Correlation-ID`.

## 1. Auth, Phiên đăng nhập & MFA (`/api/auth`)
| Method | Route | Auth | Mô tả |
|---|---|---|---|
| `POST` | `/api/auth/register` | Anon | Đăng ký (ép role `CUSTOMER`, kiểm tra độ mạnh mật khẩu, trả `accessToken` + `refreshToken`) |
| `POST` | `/api/auth/login` | Anon | Đăng nhập (kiểm tra `IsLocked`, hỗ trợ `totpCode`/`recoveryCode` khi `MfaEnabled=true`) |
| `POST` | `/api/auth/google` | Anon | Xác thực Google ID Token (`email_verified`, `sub`, `IsLocked`) |
| `POST` | `/api/auth/refresh` | Anon | Xoay vòng `refreshToken`; phát hiện dùng lại -> `401 TOKEN_REUSE_DETECTED` |
| `POST` | `/api/auth/logout` | Anon/JWT | Thu hồi phiên hiện tại |
| `POST` | `/api/auth/logout-all` | JWT | Thu hồi toàn bộ `UserSessions` |
| `GET` | `/api/auth/sessions` | JWT | Danh sách phiên (gửi `X-Refresh-Token` để đánh dấu `isCurrent`) |
| `DELETE` | `/api/auth/sessions/{id}` | JWT | Thu hồi 1 phiên cụ thể |
| `POST` | `/api/auth/forgot-password` | Anon | Gửi mã đặt lại mật khẩu 1 lần qua `IEmailSender` (rate-limited, thông báo chung) |
| `POST` | `/api/auth/reset-password` | Anon | Đặt lại mật khẩu bằng token hash 1 lần & thu hồi mọi phiên |
| `POST` | `/api/auth/verify-email` | Anon | Xác thực email bằng token 1 lần |
| `POST` | `/api/auth/resend-verification` | JWT | Gửi lại email xác thực (rate-limited) |
| `GET` | `/api/auth/mfa/status` | Staff/Admin | Kiểm tra trạng thái MFA |
| `POST` | `/api/auth/mfa/setup` | Staff/Admin | Sinh `secretKey` & `otpAuthUri` |
| `POST` | `/api/auth/mfa/enable` | Staff/Admin | Bật MFA bằng TOTP 6 số, trả 6 recovery codes |
| `POST` | `/api/auth/mfa/disable` | Staff/Admin | Tắt MFA bằng TOTP 6 số |
| `GET/POST/PUT/DELETE` | `/api/auth/addresses` | JWT | Sổ địa chỉ có kiểm tra phân cấp hành chính VN (`INVALID_SHIPPING_ADDRESS`) |

## 2. Catalog, Search, Reviews & Back-in-Stock (`/api/products`, `/api/categories`)
| Method | Route | Auth | Mô tả |
|---|---|---|---|
| `GET` | `/api/categories` | Anon | Danh mục công khai (cached 5 phút, invalidate khi Admin sửa) |
| `GET` | `/api/products` | Anon | Tìm kiếm tiếng Việt SQL (`SearchNormalized`), lọc giá biến thể hiệu dụng, `inStockOnly`, `maxWeightG`, `sortBy` ổn định + `OFFSET/FETCH` (cached 60s theo version) |
| `GET` | `/api/products/{slug}` | Anon | Chi tiết sản phẩm |
| `GET` | `/api/products/{slug}/reviews` | Anon | Đánh giá `APPROVED`, phân trang, điểm TB & histogram 1–5★ |
| `POST` | `/api/products/{slug}/reviews` | JWT | Gửi đánh giá (bắt buộc đã mua đơn không hủy; 1 review/user/SP) |
| `POST/DELETE` | `/api/products/variants/{variantId}/back-in-stock` | Anon/JWT | Đăng ký/hủy báo hàng khi `StockQty = 0`; kích hoạt email chỉ khi `0 -> >0` |

## 3. Wishlist (`/api/wishlist`)
| Method | Route | Auth | Mô tả |
|---|---|---|---|
| `GET` | `/api/wishlist` | JWT | Danh sách yêu thích kèm giá & tồn kho hiện tại |
| `POST` | `/api/wishlist/items` | JWT | Thêm sản phẩm yêu thích |
| `DELETE` | `/api/wishlist/items/{productId}` | JWT | Xóa sản phẩm yêu thích |
| `POST` | `/api/wishlist/merge` | JWT | Gộp danh sách `productSlugs` từ local guest sau đăng nhập |

## 4. Cart, Voucher, Quote, Orders & Post-Sale
| Method | Route | Auth | Mô tả |
|---|---|---|---|
| `GET/POST/PATCH/DELETE` | `/api/cart`, `/api/cart/items` | Anon/JWT | Giỏ hàng (`X-Cart-Session`), giữ snapshot giá, cờ `isUnavailable`/`priceChanged` |
| `POST` | `/api/cart/merge` | JWT | Gộp giỏ guest idempotent, không ép `stock=0 -> qty=1`, tách biệt build 3D |
| `POST` | `/api/vouchers/validate` | Anon/JWT | Validate voucher đơn lẻ |
| `POST` | `/api/vouchers/available` | Anon/JWT | Danh sách voucher công khai khả dụng, sắp theo tiết kiệm & đánh dấu `isBest` |
| `POST` | `/api/orders/quote` | Anon/JWT | Nguồn duy nhất tính `Subtotal`, `DiscountAmount`, `ShippingFee`, `GrandTotal`, Free-Ship progress |
| `POST` | `/api/orders` | Anon/JWT | Đặt hàng (`Idempotency-Key` header, `expectedTotalAmount` -> `409 PRICE_CHANGED`, atomic stock) |
| `POST` | `/api/orders/{code}/tracking-token` | Anon | Cấp HMAC tracking token cho Guest sau xác minh email |
| `GET` | `/api/orders/{code}` | JWT / Tracking Token | Chi tiết đơn + `statusHistory` thật |
| `GET` | `/api/orders/{code}/payment-status` | JWT / Tracking Token | Trạng thái thanh toán tối thiểu, rate-limited |
| `POST` | `/api/orders/{code}/cancel` | JWT / Tracking Token | Khách tự hủy `PENDING`/`CONFIRMED` (hoàn tồn & voucher 1 lần; ngược lại `409 ORDER_NOT_CANCELLABLE`) |
| `POST` | `/api/orders/{code}/reorder` | JWT / Tracking Token | Thêm lại sản phẩm còn khả dụng vào giỏ theo giá hiện tại (không tự tạo đơn) |
| `POST` | `/api/orders/{code}/returns` | JWT | Gửi yêu cầu Đổi trả / Bảo hành theo `ReturnWarrantyPolicy` |
| `GET` | `/api/orders/returns/my` | JWT | Danh sách yêu cầu đổi trả/bảo hành của tôi |

## 5. Admin APIs
| Method | Route | Auth | Mô tả |
|---|---|---|---|
| `GET/PATCH` | `/api/admin/reviews` | Staff/Admin | Kiểm duyệt đánh giá (`APPROVED`/`HIDDEN`) |
| `GET/PATCH` | `/api/admin/returns` | Staff/Admin | Xử lý yêu cầu đổi trả/bảo hành |
| `POST/PATCH/DELETE` | `/api/admin/categories|products|variants` | Admin | Cập nhật catalog, tự động invalidate cache & gửi email Back-in-Stock khi `0 -> >0` |
