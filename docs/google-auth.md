# Đăng nhập Google cho Dashboard

Dashboard web vẫn chạy ở chế độ khách khi chưa cấu hình. Tính năng này chỉ
nhận diện tài khoản; không đồng bộ cấu hình, không chuyển dữ liệu local sang
Supabase và không thêm trang admin. Bản Side Panel dùng chung phiên với web
trong cùng hồ sơ trình duyệt.

## Cấu hình

1. Trong Supabase, chọn dự án Dashboard và mở **Authentication → Providers → Google**. Sao chép callback mà Supabase hiển thị.
2. Trong Google Cloud, đặt OAuth client loại **Web application**, thêm callback
   Supabase làm **Authorized redirect URI**, rồi nhập client ID và client secret
   vào cấu hình Google trong Supabase. Không đặt secret vào repo hoặc gửi qua chat.
3. Trong **Authentication → URL Configuration**, đặt Site URL là domain web
   chính. Thêm chính xác `http://localhost:3000/auth/callback` cho dev nếu cần và
   `https://dashboarddaily.vercel.app/auth/callback` cho domain hiện tại. Nếu dùng
   domain khác, thay bằng domain thật; ưu tiên URL chính xác, không wildcard.
4. Trong `.env.local` của bản dev, đặt `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` và
   `DASHBOARD_AUTH_ORIGIN=http://localhost:3000`. Khi tự deploy, đặt các biến
   tương ứng trong môi trường Production của Vercel với origin HTTPS.
   Không cần Supabase service-role key. Bản này có hồ sơ người dùng, nên cần chạy migration ở mục Side Panel và đặt danh sách email thử trước khi đăng nhập thật.
5. Chạy `npm ci` và `npm run dev`. Nếu Google để app ở trạng thái Testing, thử
   với tài khoản có trong danh sách test users của dự án Google Cloud.

## Kiểm tra trước khi phát hành

- Trang web vẫn dùng được khi không đăng nhập, kể cả khi thiếu cấu hình.
- Đăng nhập bằng tài khoản Google thử nghiệm; hiển thị đúng tên/email sau khi tải lại.
- Đăng xuất trên thiết bị này, tải lại và xác nhận đang ở chế độ khách.
- Thử hủy cấp quyền trên Google: quay về app với thông báo, không lộ chi tiết.
- Xem tài khoản thử nghiệm tại **Supabase → Authentication → Users**.
- Kiểm tra `/embed` và Chrome Side Panel không đổi; cấu hình cục bộ không bị xóa.

Tài liệu: [Google Sign-In của Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
và [Next.js SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs).

## Bật bản dùng thử trên Chrome hoặc Opera GX

1. Đọc và duyệt `supabase/migrations/202612080001_dashboard_user_profiles.sql` rồi chạy trong đúng project Supabase. Migration chỉ tạo bảng hồ sơ và chính sách truy cập theo từng user. User cũ có hồ sơ ở lần đăng nhập Google tiếp theo, không điền hàng loạt.
2. Nạp bản đúng trình duyệt theo [hướng dẫn extension](../extension/README.md) và sao chép ID của bản thực tế. Vercel cần `DASHBOARD_EXTENSION_IDS` (các ID 32 ký tự phân tách bằng dấu phẩy) và `DASHBOARD_AUTH_TEST_EMAILS` (email phân tách bằng dấu phẩy, không commit). Nếu mỗi máy dùng bản unpacked có ID khác, chỉ thêm ID của các máy dùng thử.
3. Bật Google provider. Thêm người thử trong Google Auth Platform → Audience nếu đang Testing. Dashboard còn kiểm danh sách riêng: với quyền Google cơ bản, Google Testing có thể không tự giới hạn người dùng. Danh sách phía Dashboard chặn dùng app và tạo hồ sơ; Supabase Auth vẫn có thể ghi nhận lần xác thực trước khi app từ chối.
4. Trên Supabase, thêm chính xác URL `https://dashboarddaily.vercel.app/auth/extension/callback` bên cạnh callback web. Google OAuth Client vẫn dùng callback của Supabase, không dùng hai URL Dashboard này.
5. Duyệt PR, chạy Preview/kiểm tra cấu hình đã cho phép đúng domain trước khi triển khai. Phần extension được cấu hình cho host production hiện tại; kiểm thử chức năng OAuth thật sau khi cấu hình project.

## Kiểm tra Side Panel

- Người khách vẫn dùng được Dashboard, không ghi đè widget hay lịch sử Focus.
- Bấm nút nhỏ ở đầu panel, Google mở ở tab mới. Sau khi xác thực, panel chỉ đóng đúng tab do chính nó mở, và chỉ sau khi máy chủ xác nhận nhận được phiên.
- Mở lại panel và web trong cùng hồ sơ Chrome, kiểm tra cùng một phiên. Đăng xuất ở một nơi và quay lại nơi kia; giao diện cập nhật theo lần kiểm tra lại.
- Thử hủy, người ngoài danh sách, thiếu bảng hồ sơ, và trình duyệt chặn cookie bên thứ ba. Trường hợp nhận phiên thất bại chỉ hiện lý do và Thử lại, không đóng tab hoàn tất.
- Kiểm tra dòng hồ sơ trong `public.dashboard_user_profiles`. Không có wallpaper, lịch sử Focus hoặc thông tin cấu hình trong bảng. Email chỉ nằm trong Supabase Auth.

## Mở đăng nhập công khai

1. Triển khai code mới nhưng giữ cấu hình pilot cho tới khi sẵn sàng. Trang quyền riêng tư: `https://dashboarddaily.vercel.app/privacy`.
2. Trong Google Auth Platform, xem **Audience** và đặt **External / In production** bằng **Publish app**. Chỉ yêu cầu các quyền cơ bản `openid`, `email` và `profile`; hoàn tất xác minh nếu Console yêu cầu. Dùng URL chính sách quyền riêng tư của Dashboard trong **Branding**.
3. Trong Vercel → **Settings → Environment Variables**, tạo biến chỉ ở máy chủ `DASHBOARD_AUTH_MODE=public` cho **Production** và tạo deployment mới. Biến email thử không còn giới hạn tài khoản lúc chế độ public bật; có thể giữ để quay lại pilot. Nếu cần quay lại pilot, bỏ biến chế độ public rồi triển khai lại, không cần sửa bảng hồ sơ.
4. Quyền đăng nhập công khai không cấp quyền cho mọi extension: tiếp tục giới hạn `DASHBOARD_EXTENSION_IDS` theo ID bản phát hành chính thức của từng trình duyệt. Không dùng wildcard và không yêu cầu người dùng gửi ID của bản phát hành chính thức.
5. Xác nhận một tài khoản Google không nằm trong danh sách cũ đăng nhập được, đúng hồ sơ Supabase, và đăng xuất được. Bản khách vẫn phải chạy khi chưa đăng nhập.
