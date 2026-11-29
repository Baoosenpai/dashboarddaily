# VN Life Dashboard — Chrome Side Panel Extension (Manifest V3)

Tiện ích mở thanh phụ **Corner HUD** ngay bên cạnh trình duyệt Chrome/Edge, dùng chung toàn bộ tính năng của web app (`/embed`) với quyền tối thiểu (`sidePanel`).

## Hướng dẫn nạp Extension vào Chrome (4 bước)

1. **Chạy ứng dụng web:** Khởi động server local bằng `npm run dev` (mặc định tại `http://localhost:3000/embed`), hoặc sửa `DASHBOARD_EMBED_URL` trong [`config.js`](./config.js) sang URL Vercel sau khi deploy (`https://<domain-cua-ban>.vercel.app/embed`).
2. **Mở trang tiện ích Chrome:** Truy cập `chrome://extensions/` trên thanh địa chỉ Chrome.
3. **Bật Developer mode:** Gạt bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. **Nạp thư mục `extension/`:** Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `extension/` trong repo -> bấm biểu tượng **VN Life Dashboard** trên thanh công cụ hoặc nhấn `Alt + D` để mở/đóng nhanh Side Panel.
