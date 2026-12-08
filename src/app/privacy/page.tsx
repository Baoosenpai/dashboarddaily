import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';

export const metadata: Metadata = { title: 'Quyền riêng tư | VN Life Dashboard' };

export default async function PrivacyPage() {
  // Render with the CSP nonce generated for this request by the proxy.
  await connection();
  return (
    <main lang="vi" className="mx-auto max-w-2xl space-y-6 px-6 py-12">
      <h1 className="text-3xl font-semibold">Quyền riêng tư của VN Life Dashboard</h1>
      <p>Bạn có thể dùng Dashboard mà không cần đăng nhập.</p>
      <section className="space-y-2">
        <h2 className="text-xl font-medium">Dữ liệu tài khoản</h2>
        <p>Khi bạn đăng nhập với Google, Dashboard dùng email, tên và ảnh đại diện để xác thực và hiển thị tài khoản. Supabase Auth lưu danh tính đăng nhập và email. Bảng hồ sơ Dashboard lưu mã người dùng, tên hiển thị, đường dẫn ảnh và thời điểm tạo hồ sơ.</p>
        <p>Tiện ích dùng phiên đăng nhập của Dashboard để hiển thị tên và ảnh. API dành cho tiện ích không trả mật khẩu hay token đăng nhập.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-medium">Dữ liệu trên thiết bị</h2>
        <p>Đăng nhập không đồng bộ bố cục, hình nền hoặc lịch sử Focus lên tài khoản. Xóa dữ liệu trình duyệt hoặc tiện ích có thể làm mất cấu hình lưu trên thiết bị đó.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-medium">Đăng xuất và xóa tài khoản</h2>
        <p>Đăng xuất kết thúc phiên trên trình duyệt hiện tại, không xóa tài khoản. Để yêu cầu xóa tài khoản và hồ sơ, liên hệ qua email hỗ trợ hiển thị trên màn hình đồng ý đăng nhập Google của Dashboard. Không gửi mật khẩu hoặc mã xác minh.</p>
      </section>
      <Link href="/" className="inline-block underline">Về Dashboard</Link>
    </main>
  );
}
