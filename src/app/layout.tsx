import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Bảng điều khiển đời thực — VN Dashboard',
  description:
    'Dashboard dữ liệu đời thực dạng widget kéo-thả cho người Việt: Thời tiết, Giá xăng Petrolimex, Tiền điện EVN 5 bậc, Lịch thi, Chỉ số cá nhân & Giá linh kiện PC.',
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var raw = localStorage.getItem('vn_dashboard_theme_v1');
    var pref = (raw === 'light' || raw === 'dark' || raw === 'system') ? raw : 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {children}
      </body>
    </html>
  );
}
