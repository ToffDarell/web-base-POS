import { redirect } from 'next/navigation';
import { currentAccount, visibleAccount } from '@/lib/accounts';
import { AccountProvider } from './AccountContext';
import type { RoleType } from '../lib/pasarabu-data';

export async function AuthenticatedPage({ roles, children }: { roles: RoleType[]; children: React.ReactNode }) {
  let user: Awaited<ReturnType<typeof currentAccount>>;
  try {
    user = await currentAccount();
  } catch {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-sm space-y-3">
          <h1 className="text-base font-semibold text-foreground">Database connection unavailable</h1>
          <p className="text-sm text-muted-foreground">
            PASARABU could not reach the PostgreSQL database. In local development, start the database first and then refresh this page.
          </p>
          <pre className="rounded-lg border border-border bg-secondary/60 px-3 py-2 font-mono text-xs text-foreground">
            pnpm dev:all
          </pre>
          <p className="text-xs text-muted-foreground">
            Or run <code className="font-mono">pnpm db:local</code> in a separate terminal alongside <code className="font-mono">pnpm dev</code>.
          </p>
        </div>
      </main>
    );
  }
  if (!user) redirect('/login');
  if (!roles.includes(user.role)) redirect(user.role === 'SUPPLIER' ? '/supplier-portal' : user.role === 'CASHIER' ? '/pos' : '/');
  return <AccountProvider user={visibleAccount(user)}>{children}</AccountProvider>;
}
