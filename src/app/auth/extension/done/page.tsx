export default async function ExtensionLoginDone({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const { result } = await searchParams;
  const message = result === 'success'
    ? 'Bạn đã xác thực tài khoản. Hãy quay lại Side Panel; tab này sẽ tự đóng nếu tiện ích nhận được phiên.'
    : result === 'not-allowed'
      ? 'Tài khoản này chưa có quyền tham gia đợt dùng thử.'
      : result === 'profile-unavailable'
        ? 'Chưa thể tạo hồ sơ. Vui lòng báo người quản lý Dashboard rồi thử lại.'
        : 'Đăng nhập chưa hoàn tất. Bạn có thể đóng tab này và thử lại từ Side Panel.';
  return <main className="mx-auto my-16 max-w-sm px-5">
    <h1 className="mb-3 text-xl font-semibold">Đăng nhập Dashboard</h1>
    <p className="mb-4 text-sm text-neutral-300">{message}</p>
  </main>;
}
