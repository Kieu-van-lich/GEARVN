# KIẾN TRÚC TRIỂN KHAI DỰ ÁN MIỄN PHÍ (FULL-STACK + AI/ML + GOOGLE AUTH)

Tài liệu này tổng hợp danh sách các nền tảng hosting miễn phí, cơ chế xác thực người dùng (Google OAuth) và kiến trúc giao tiếp cho hệ thống bao gồm: **Next.js (Frontend)**, **C# RESTful API (Backend chính)**, **SQL Server (Cơ sở dữ liệu)** và **Python AI/ML Service (Chatbot & Machine Learning thuần túy)**.

## 1. Tổng quan các nền tảng sử dụng (Chi phí: 0 VNĐ)

| Thành phần hệ thống | Công nghệ | Nền tảng Deploy | Cấu hình & Giới hạn gói Free | Yêu cầu đăng ký |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | Next.js | **Vercel** | Hỗ trợ SSR/App Router tối ưu, băng thông lớn, miễn phí SSL, tự động deploy qua GitHub. | Tài khoản GitHub / Email |
| **Backend chính** | C# (ASP.NET Core Web API) | **Render** | **512MB RAM**, 0.1 vCPU. Deploy qua Docker. Tự động ngủ (sleep) sau 15 phút không có truy cập. | Tài khoản GitHub / Email |
| **Database** | Microsoft SQL Server | **Somee.com** | **30MB Data** + 30MB Log + 100MB Backup. Hỗ trợ kết nối từ xa (Remote Connection). | Chỉ cần Email (Không cần thẻ) |
| **AI / ML Service** | Python (FastAPI + ML/DL) | **Hugging Face Spaces** | **16GB RAM**, 2 vCPU (CPU Basic). Deploy qua Docker. Tự ngủ sau 48 giờ không có truy cập. | Chỉ cần Email (Không cần thẻ) |
| **Xác thực (Auth)** | Google OAuth 2.0 + JWT | **Google Cloud Console** | Miễn phí không giới hạn lượt đăng nhập Google; Backend C# tự xác thực token và lưu User vào SQL Server. | Tài khoản Google (Gmail) |

---

## 2. Sơ đồ luồng hoạt động (Architecture Flow)

Hệ thống được tách thành các dịch vụ độc lập (Microservices) nhằm cách ly tài nguyên, tránh tình trạng mô hình Machine Learning ngốn RAM làm sập Backend C#:

1. **Xác thực người dùng (Google OAuth 2.0):**
   * Người dùng bấm *Đăng nhập với Google* trên **Next.js (Vercel)** $\rightarrow$ Google trả về `id_token`.
   * Next.js gửi `id_token` tới endpoint `POST /api/auth/google` của **C# Web API (Render)**.
   * C# xác thực chữ ký token với Google, kiểm tra/tạo mới bản ghi `User` trong **SQL Server (Somee)**, sau đó cấp phát **JWT Access Token** nội bộ của hệ thống trả về cho Frontend.
2. **Giao tiếp nghiệp vụ:**
   * **Vercel (Next.js)** $\leftrightarrow$ **Render (C# Web API):** C# kiểm tra JWT Header, xử lý nghiệp vụ, quản lý phiên chat và đọc/ghi dữ liệu vào **SQL Server (Somee)**.
3. **Xử lý AI / Machine Learning:**
   * **Render (C# Web API)** $\leftrightarrow$ **Hugging Face Spaces (Python FastAPI):** Khi có yêu cầu liên quan đến AI/Chatbot, C# gửi dữ liệu đầu vào qua HTTP REST API sang Python. Python chạy mô hình Machine Learning dự đoán (Inference) và trả kết quả JSON về cho C#.

---

## 3. Lưu ý kỹ thuật quan trọng cho từng nền tảng

### A. Google Cloud Console & Xác thực (Google OAuth 2.0)
* **Tạo Credentials miễn phí:** Truy cập `console.cloud.google.com` $\rightarrow$ tạo Project mới $\rightarrow$ vào mục **APIs & Services** $\rightarrow$ **Credentials** $\rightarrow$ tạo **OAuth 2.0 Client ID** (loại *Web application*).
* **Cấu hình Authorized JavaScript origins:** Bắt buộc khai báo cả hai đường dẫn là `http://localhost:3000` (môi trường dev) và domain thật trên Vercel (ví dụ: `https://ten-du-an.vercel.app`) để tránh lỗi chặn CORS/Origin từ Google.
* **Thư viện triển khai:**
  * **Frontend (Next.js):** Sử dụng `@react-oauth/google` (hoặc `next-auth`) để lấy `id_token` từ phía client.
  * **Backend (C#):** Cài gói NuGet `Google.Apis.Auth`, sử dụng hàm `GoogleJsonWebSignature.ValidateAsync(idToken)` để xác minh token trước khi tạo User trong bảng `Users` của SQL Server và sinh JWT nội bộ.

### B. Vercel (Frontend Next.js)
* Cấu hình biến môi trường `NEXT_PUBLIC_API_URL` trỏ tới đường dẫn HTTPS của Backend C# trên Render và `NEXT_PUBLIC_GOOGLE_CLIENT_ID` lấy từ Google Cloud Console.
* Xử lý trạng thái loading thân thiện ở giao diện vì Render (sau 15 phút) và Hugging Face (sau 48 giờ) có thể mất khoảng 15–30 giây để khởi động lại (Cold Start) ở lần truy cập đầu tiên.

### C. Render (Backend C# Web API)
* **Đóng gói Docker:** Tạo `Dockerfile` chuẩn cho .NET ở thư mục gốc để deploy lên Render.
* **Biến môi trường bảo mật:** Lưu `Google:ClientId`, `Jwt:SecretKey` và `ConnectionStrings:DefaultConnection` trong mục **Environment Variables** của Render (không đẩy trực tiếp lên GitHub public).
* **Giao tiếp với AI Service:** Sử dụng `IHttpClientFactory` để gọi sang Hugging Face Spaces. Bắt buộc bọc trong `try-catch` và thiết lập `Timeout` (khoảng 15–30 giây) để tránh treo toàn bộ Backend nếu service Python phản hồi chậm.
* **Chuỗi kết nối SQL Server:** Thêm tham số `Encrypt=True;TrustServerCertificate=True;` vào `Connection String` để tránh lỗi chứng chỉ SSL trên môi trường Linux container.

### D. Somee.com (SQL Server Database)
* **Đường dẫn đăng ký gói Free trực tiếp:** `https://somee.com/freeaspnethosting.aspx` (tránh nhầm lẫn với các gói trả phí ở trang chủ).
* **Quy tắc duy trì gói miễn phí:** Database bắt buộc phải phát sinh ít nhất **1 câu lệnh truy vấn** trong vòng 30 ngày để không bị hệ thống tự động xóa.
* **Tối ưu dung lượng (30MB):** Không lưu trực tiếp file ảnh/âm thanh dạng nhị phân (`VARBINARY`) vào SQL Server; chỉ lưu đường dẫn URL (ví dụ lưu URL ảnh đại diện Google `Picture` dạng chuỗi `NVARCHAR`).

### E. Hugging Face Spaces (Python AI / ML Service)
* **Chọn đúng phần cứng miễn phí:** Khi tạo Space mới, chọn SDK là **Docker** và giữ nguyên phần cứng mặc định là **`CPU basic (2 vCPU · 16 GB · Free)`** để không bị yêu cầu thẻ ngân hàng.
* **Chỉ chạy Inference (Suy luận):** Huấn luyện mô hình (Training) trên máy cá nhân hoặc Google Colab, xuất trọng số ra file nhẹ (`.joblib`, `.onnx`, `.pt`) rồi mới đưa vào container Docker.
* **Tối ưu dung lượng Docker Image:**
  * Sử dụng base image gọn nhẹ như `python:3.10-slim`.
  * Nếu dùng PyTorch, cài đặt bản **CPU-only** (`--extra-index-url https://download.pytorch.org/whl/cpu`) để giảm ~2.5GB thư viện GPU không dùng tới.
* **Quản lý bộ nhớ (RAM):** Nạp mô hình AI vào biến toàn cục ngay khi FastAPI khởi động (`lifespan`), tuyệt đối không nạp lại mô hình bên trong từng API request.
* **Bảo mật kết nối:** Thiết lập một `API_KEY` bí mật trong phần *Variables and secrets* của Space và kiểm tra header này ở FastAPI để đảm bảo chỉ có Backend C# của bạn mới được phép gọi vào mô hình AI.