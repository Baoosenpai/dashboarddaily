# VN Life Dashboard — Chrome Side Panel Extension (Manifest V3)

Tiện ích mở thanh phụ **Corner HUD** ngay bên cạnh trình duyệt Chrome/Edge, dùng chung toàn bộ tính năng của web app (`/embed`) với quyền tối thiểu (`sidePanel`).

## Hướng dẫn nạp Extension vào Chrome (4 bước)

1. **Chạy ứng dụng web:** Khởi động server local bằng `npm run dev` (mặc định tại `http://localhost:3000/embed`), hoặc sửa `DASHBOARD_EMBED_URL` trong [`config.js`](./config.js) sang URL Vercel sau khi deploy (`https://<domain-cua-ban>.vercel.app/embed`).
2. **Mở trang tiện ích Chrome:** Truy cập `chrome://extensions/` trên thanh địa chỉ Chrome.
3. **Bật Developer mode:** Gạt bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. **Nạp thư mục `extension/`:** Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `extension/` trong repo -> bấm biểu tượng **VN Life Dashboard** trên thanh công cụ hoặc nhấn `Alt + D` để mở/đóng nhanh Side Panel.

## Opera GX

1. Từ thư mục dự án, chạy `npm run build:extension:opera`. Thư mục
   `build/extension-opera` là bản dành cho Opera, không phải `extension/`.
2. Mở `opera://extensions` → **Developer mode** → **Load unpacked** và chọn
   `build/extension-opera`.
3. Bật sidebar Opera GX nếu đang ẩn; mở **VN Life Dashboard** từ thanh bên.
4. Sao chép **ID** của bản vừa nạp và đối chiếu với `DASHBOARD_EXTENSION_IDS`
   trên Vercel. Với bản unpacked, ID có thể đổi nếu nạp từ đường dẫn khác.
   Nếu đổi trình duyệt hoặc đường dẫn, hãy kiểm tra lại ID, không xóa ID cũ
   nếu vẫn có tester đang dùng.

Bản Opera dùng cùng trang sidebar, quyền truy cập Vercel và luồng đăng nhập
như Chrome. Nếu không nhận được phiên web, sidebar hiện lý do và nút **Thử lại**.
Xem [hướng dẫn cấu hình Google](../docs/google-auth.md) trước khi thử với tài khoản thật.

## Phát hành cho người dùng bên ngoài

- Chrome: đóng gói nội dung thư mục `extension/`. Opera GX: chạy
  `npm run build:extension:opera`, đóng gói nội dung `build/extension-opera/`.
  File `manifest.json` phải ở ngay gốc ZIP. Không đưa file môi trường hoặc khóa
  riêng vào ZIP.
- Dùng [chính sách quyền riêng tư](https://dashboarddaily.vercel.app/privacy)
  cho bản phát hành sau khi trang đã lên production.
- Thêm ID **của bản phát hành** vào `DASHBOARD_EXTENSION_IDS` và redeploy.
  Những người cài cùng bản phát hành không cần thêm ID hoặc email riêng khi
  Google và Dashboard đã chuyển sang chế độ công khai.

## Sao lưu và khôi phục ở Side Panel

Tệp nhập và tài liệu JSON sau khi chuẩn hóa đều có giới hạn **2 MiB
(2.097.152 byte UTF-8)**. Dấu tiếng Việt và emoji có thể chiếm nhiều byte;
không tính theo số ký tự. Khi ảnh hoặc lịch sử Focus quá lớn, hãy giảm bớt
trước khi nhập/lưu. Khi mất kết nối tạm thời, bản đang chờ lưu vẫn ở máy và
được gửi lại khi mở panel. Giao diện báo đang chờ đồng bộ thay vì báo đã lưu.
Nếu bản extension cũ từ chối, hãy cập nhật extension
(với Opera GX: build lại và tải lại extension), mở panel và lưu lại cấu hình.
