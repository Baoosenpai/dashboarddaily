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
   Thêm `SUPABASE_SECRET_KEY` riêng cho máy chủ (xem thứ tự triển khai bên dưới).
   Với pilot, đặt danh sách email thử trước khi đăng nhập thật.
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

1. Chuẩn bị bảng và quyền theo mục **Triển khai quyền tạo hồ sơ** dưới đây. User cũ thiếu hồ sơ sẽ được tạo hồ sơ ở lần đăng nhập đủ điều kiện tiếp theo, không điền hàng loạt.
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


## Triển khai quyền tạo hồ sơ

Cả callback web và extension chỉ sử dụng tài khoản do Supabase Auth xác minh (`getUser()`).
Trong pilot, email đã xác nhận phải nằm trong danh sách; ở chế độ public, tài khoản
phải có email đã xác nhận và provider Google trong metadata do Auth quản lý.
Chỉ sau khi kiểm tra các điều kiện này, máy chủ mới tạo hồ sơ. Không có API nhận
`user_id` từ trình duyệt để ghi thay. Khóa chính và `ON CONFLICT DO NOTHING` giữ
nguyên hồ sơ cũ khi người dùng đăng nhập lại hoặc hai callback tới cùng lúc.

**Thứ tự triển khai (thử trong staging trước):**

1. Kiểm tra lịch sử migration. Nếu là database mới, tạo bảng bằng
   `supabase/migrations/202612080001_dashboard_user_profiles.sql` rồi áp dụng
   `202612080002_dashboard_profile_writer.sql` trước khi mở đăng nhập.
   Với project đang chạy bản cũ, **không chạy lại 0001**: nó cấp lại quyền ghi trực tiếp.
2. Trong Supabase → Settings → API Keys, tạo một **Secret key** riêng cho server
   của môi trường đó. Đặt giá trị làm biến **Secret** tên `SUPABASE_SECRET_KEY` trên
   máy chủ (Vercel Production cho bản thật). Khóa này có quyền cao: không dùng
   publishable key ở đây và không dán secret vào chat, Git, biến `NEXT_PUBLIC_*`,
   extension, log hoặc fixture. Không nối Preview không tin cậy vào database production.
   Google OAuth client secret vẫn chỉ nằm trong Supabase. Nếu thiếu khóa hoặc ghi
   thất bại, callback không tạo hồ sơ, đăng xuất phiên cục bộ và báo lỗi; khách vẫn dùng được.
3. Nếu nâng cấp **database đang phục vụ bản cũ**: bảo đảm role `service_role` đã có
   quyền đọc/ghi cần thiết trước khi chuyển traffic sang code mới. Có thể cấp trước
   bằng `GRANT SELECT, INSERT ON public.dashboard_user_profiles TO service_role;`
   (không cấp gì thêm cho client). Deploy code mới cùng secret; xác nhận callback
   đủ điều kiện đăng nhập thành công. Khi callback cũ không còn nhận traffic, áp
   dụng migration 0002 để thu hồi quyền ghi trực tiếp, kể cả quyền từng cột. Đừng
   trì hoãn bước này: code mới **một mình không chặn** quyền ghi trực tiếp đã cấp
   bởi 0001. Cũng không thu hồi trước trong khi bản cũ vẫn đang xử lý đăng nhập.
4. Sau 0002, user chỉ được đọc hồ sơ của mình; client (kể cả tài khoản đủ điều kiện)
   không thể tự tạo/sửa/xóa hồ sơ. Không xóa hoặc thay đổi hồ sơ đã có.
   Đăng nhập lại bằng web, Chrome và Opera GX, kiểm tra cả tài khoản được phép và
   bị từ chối. Nếu cần rollback code, giữ writer tương thích 0002 hoặc tạm ngừng
   đăng nhập; **không** khôi phục quyền INSERT cho client.
5. Trên **database test dùng một lần** có role Supabase và đã áp dụng cả hai
   migration, chạy `psql -v ON_ERROR_STOP=1 -f supabase/tests/dashboard_profile_authority.sql`
   với kết nối test. Bài kiểm tra chạy trong transaction rồi rollback: writer tạo
   đúng một hồ sơ khi gọi lại, authenticated đọc được hồ sơ của mình nhưng không
   đọc được hồ sơ khác hoặc tự tạo hồ sơ mới, anon không có quyền đọc/ghi.
