import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VN Corner HUD — Bảng điều khiển đời thực',
  description:
    'Glassy Corner HUD (432px) dữ liệu đời thực cho người Việt: Thời tiết, Giá xăng Petrolimex, Tiền điện EVN 5 bậc, Lịch thi, Chỉ số cá nhân & Giá linh kiện PC.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body className="font-sans antialiased bg-[#09090b] text-[#fafafa]">
        {children}
      </body>
    </html>
  );
}
