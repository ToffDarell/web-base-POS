import { cookies } from 'next/headers';
import { database } from './db';
import { tokenHash, validScope } from './account-security';

export const SESSION_COOKIE = 'pos_session';
export const publicAccount = { id: true, username: true, fullName: true, role: true, branchId: true, supplierId: true, isActive: true } as const;

export async function currentAccount() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await database().accountSession.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { user: { include: { branch: true, supplier: true } } },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;
  if (!validScope(session.user.role, session.user.branchId, session.user.supplierId)) return null;
  if (session.user.branch && !session.user.branch.isActive) return null;
  if (session.user.supplier && !session.user.supplier.isActive) return null;
  return session.user;
}

export function visibleAccount(user: NonNullable<Awaited<ReturnType<typeof currentAccount>>>) {
  return { id: user.id, username: user.username, fullName: user.fullName, role: user.role,
    branchId: user.branchId, supplierId: user.supplierId, isActive: user.isActive };
}

export async function consumeAttempt(key: string, limit = 5) {
  const rows = await database().$queryRaw<{ count: number }[]>`
    INSERT INTO "AccountAttempt" ("key", "count", "expiresAt")
    VALUES (${key}, 1, NOW() + INTERVAL '15 minutes')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "AccountAttempt"."expiresAt" <= NOW() THEN 1 ELSE "AccountAttempt"."count" + 1 END,
      "expiresAt" = CASE WHEN "AccountAttempt"."expiresAt" <= NOW() THEN NOW() + INTERVAL '15 minutes' ELSE "AccountAttempt"."expiresAt" END
    RETURNING "count"`;
  return rows[0].count <= limit;
}
