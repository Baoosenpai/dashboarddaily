import Link from 'next/link';
import { connection } from 'next/server';
import { CornerHudRoot } from '@/components/hud/CornerHudRoot';
import { isDashboardGoogleSignInEnabled } from '@/lib/auth/config';
import { RefreshAccountSession } from './auth/refresh-session';
import { canUseDashboardAccount } from '@/lib/auth/profile';
import { createDashboardAuth, hasDashboardSession } from '@/lib/auth/server';
import { signInWithGoogle, signOutDashboard } from './auth/actions';

const AUTH_MESSAGES = {
  failed: 'Không đăng nhập được. Bạn có thể thử lại hoặc tiếp tục dùng với tư cách khách.',
  unavailable: 'Đăng nhập Google chưa được bật. Dashboard vẫn dùng được với tư cách khách.',
  'not-allowed': 'Tài khoản Google này chưa được phép đăng nhập.',
  'profile-unavailable': 'Chưa thể tạo hồ sơ. Vui lòng liên hệ người quản lý Dashboard.',
  'signout-failed': 'Chưa đăng xuất được. Vui lòng thử lại.',
} as const;

export default async function HomePage({
  searchParams,
}: { searchParams: Promise<{ auth?: string | string[] }> }) {
  await connection();
  const auth = isDashboardGoogleSignInEnabled() ? await createDashboardAuth(false) : null;
  const issue = (await searchParams).auth;
  const message =
    typeof issue === 'string' && Object.hasOwn(AUTH_MESSAGES, issue)
      ? AUTH_MESSAGES[issue as keyof typeof AUTH_MESSAGES]
      : null;

  // Do not make a remote auth request for visitors with no session cookie.
  const { user: verifiedUser } = auth && await hasDashboardSession()
    ? (await auth.client.auth.getUser()).data
    : { user: null };
  const user = canUseDashboardAccount(verifiedUser) ? verifiedUser : null;
  const name = typeof user?.user_metadata?.full_name === 'string'
    ? user.user_metadata.full_name.trim().slice(0, 100)
    : null;

  return (
    <>
      {auth && <RefreshAccountSession />}
      {(auth || message) && (
        <aside aria-label="Tài khoản Dashboard" className="fixed top-3 left-3 z-[60] max-w-[calc(100vw-1.5rem)] rounded-xl border border-white/15 bg-neutral-950/95 p-2.5 text-sm text-neutral-100 shadow-lg">
          {user ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 max-w-60 break-all">
                {name && <p className="font-semibold">{name}</p>}
                <p className="text-xs text-neutral-300">{user.email}</p>
              </div>
              <form action={signOutDashboard}>
                <button className="rounded-md border border-white/20 px-2.5 py-1.5 hover:bg-white/10">Đăng xuất</button>
              </form>
            </div>
          ) : auth ? (
            <form action={signInWithGoogle}>
              <button className="rounded-md border border-white/20 px-2.5 py-1.5 hover:bg-white/10">Đăng nhập bằng Google</button>
            </form>
          ) : null}
          {auth && <Link href="/privacy" className="mt-1 inline-block text-xs text-neutral-300 underline">Quyền riêng tư</Link>}
          {message && <p role="status" className="mt-1 max-w-xs text-xs text-amber-200">{message}</p>}
        </aside>
      )}
      <CornerHudRoot />
    </>
  );
}
