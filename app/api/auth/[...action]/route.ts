import { loadAccountScopes } from '@/lib/operations-db';
import { cookies } from 'next/headers';
import { database } from '@/lib/db';
import { consumeAttempt, currentAccount, publicAccount, SESSION_COOKIE, visibleAccount } from '@/lib/accounts';
import { allowedOrigin, hashPassword, newToken, roles, tokenHash, username, validScope, validatePassword, verifyPassword, type AccountRole } from '@/lib/account-security';

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message: string, status: number): never => { throw Object.assign(new Error(message), { status }); };
const dummyHash = `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`;

async function body(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return fail('JSON body required.', 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) { await reader.cancel(); return fail('Request too large.', 413); }
    chunks.push(value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error();
    return parsed as Record<string, unknown>;
  } catch { return fail('Invalid JSON body.', 400); }
}

async function handle(request: Request) {
  try {
    const path = new URL(request.url).pathname.replace('/api/auth/', '');
    const method = request.method;
    if (method !== 'GET' && !allowedOrigin(request)) return reply({ error: 'Request origin is not allowed.' }, 403);
    const db = database();
    if (path === 'login' && method === 'POST') {
      const data = await body(request);
      let name: string;
      try { name = username(data.username); validatePassword(data.password); } catch { return reply({ error: 'Invalid username or password.' }, 401); }
      if (!await consumeAttempt('login:global', 300) || !await consumeAttempt(`login:${name}`)) return reply({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
      const user = await db.user.findUnique({ where: { username: name }, include: { branch: true, supplier: true } });
      const valid = await verifyPassword(data.password, user?.passwordHash ?? dummyHash);
      if (!valid || !user?.isActive || (user.branch && !user.branch.isActive) || (user.supplier && !user.supplier.isActive)) return reply({ error: 'Invalid username or password.' }, 401);
      const token = newToken();
      const jar = await cookies();
      const prior = jar.get(SESSION_COOKIE)?.value;
      await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
        const fresh = await tx.user.findUnique({ where: { id: user.id } });
        if (!fresh?.isActive || fresh.passwordHash !== user.passwordHash) fail('Sign in again.', 401);
        if (prior) await tx.accountSession.deleteMany({ where: { tokenHash: tokenHash(prior) } });
        await tx.accountSession.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
        await tx.accountSession.create({ data: { tokenHash: tokenHash(token), userId: user.id, expiresAt: new Date(Date.now() + 8 * 3600_000) } });
      });
      jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 8 * 3600 });
      return reply({ user: visibleAccount(user) });
    }
    if (path === 'logout' && method === 'POST') {
      const jar = await cookies();
      const token = jar.get(SESSION_COOKIE)?.value;
      if (token) await db.accountSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
      jar.delete(SESSION_COOKIE);
      return reply({ ok: true });
    }
    const user = await currentAccount();
    if (!user) return reply({ error: 'Sign in required.' }, 401);
    if (path === 'me' && method === 'GET') return reply({ user: visibleAccount(user) });
    if (path === 'password' && method === 'POST') {
      const data = await body(request);
      if (!await consumeAttempt(`password:${user.id}`)) return reply({ error: 'Too many attempts.' }, 429);
      if (!await verifyPassword(data.currentPassword, user.passwordHash)) return reply({ error: 'Incorrect current password.' }, 401);
      try { validatePassword(data.password); } catch (e) { return reply({ error: (e as Error).message }, 400); }
      const passwordHash = await hashPassword(data.password);
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { passwordHash } }),
        db.accountSession.deleteMany({ where: { userId: user.id } }),
        db.accountAudit.create({ data: { actorId: user.id, targetId: user.id, action: 'PASSWORD_CHANGED' } }),
      ]);
      (await cookies()).delete(SESSION_COOKIE);
      return reply({ ok: true, signInRequired: true });
    }
    if (path === 'scopes' && method === 'GET') return reply(await loadAccountScopes(user));
    if (user.role !== 'ADMIN') return reply({ error: 'Administrator access required.' }, 403);
    if (path === 'users' && method === 'GET') return reply({ users: await db.user.findMany({ select: publicAccount, orderBy: { username: 'asc' }, take: 500 }) });
    if (path === 'users' && method === 'POST') {
      const data = await body(request);
      let name: string;
      try { name = username(data.username); validatePassword(data.password); } catch (e) { return reply({ error: (e as Error).message }, 400); }
      if (typeof data.fullName !== 'string' || !data.fullName.trim() || data.fullName.length > 120) return reply({ error: 'Full name is required (maximum 120 characters).' }, 400);
      const role = data.role as AccountRole;
      if (!roles.includes(role)) return reply({ error: 'Invalid role.' }, 400);
      const branchId = typeof data.branchId === 'string' && data.branchId ? data.branchId : null;
      const supplierId = typeof data.supplierId === 'string' && data.supplierId ? data.supplierId : null;
      if (!validScope(role, branchId, supplierId)) return reply({ error: 'Managers and cashiers need a branch; suppliers need a supplier record; admins have no scope assignment.' }, 400);
      if (branchId && !await db.branch.findFirst({ where: { id: branchId, isActive: true } })) return reply({ error: 'Select an active branch.' }, 400);
      if (supplierId && !await db.supplier.findFirst({ where: { id: supplierId, isActive: true } })) return reply({ error: 'Select an active supplier.' }, 400);
      const passwordHash = await hashPassword(data.password);
      const account = await db.$transaction(async tx => {
        const created = await tx.user.create({ data: { username: name, fullName: (data.fullName as string).trim(), role, branchId, supplierId, passwordHash }, select: publicAccount });
        await tx.accountAudit.create({ data: { actorId: user.id, targetId: created.id, action: 'ACCOUNT_CREATED' } });
        return created;
      });
      return reply({ user: account }, 201);
    }
    const id = path.match(/^users\/([^/]+)$/)?.[1];
    if (id && method === 'PATCH') {
      if (id === user.id) return reply({ error: 'Use the password endpoint for your own account. You cannot disable yourself.' }, 400);
      const data = await body(request);
      if (typeof data.isActive !== 'boolean' && data.password === undefined) return reply({ error: 'Provide isActive or a new password.' }, 400);
      let passwordHash: string | undefined;
      if (data.password !== undefined) {
        try { validatePassword(data.password); } catch (e) { return reply({ error: (e as Error).message }, 400); }
        passwordHash = await hashPassword(data.password);
      }
      const account = await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(709513)`;
        const target = await tx.user.findUnique({ where: { id } });
        if (data.isActive === false && target?.role === 'ADMIN' && target.isActive && await tx.user.count({ where: { role: 'ADMIN', isActive: true } }) <= 1) fail('The last active Admin cannot be disabled.', 409);
        const updated = await tx.user.update({ where: { id }, data: { ...(typeof data.isActive === 'boolean' ? { isActive: data.isActive } : {}), ...(passwordHash ? { passwordHash } : {}) }, select: publicAccount });
        await tx.accountSession.deleteMany({ where: { userId: id } });
        await tx.accountAudit.create({ data: { actorId: user.id, targetId: id, action: passwordHash ? 'PASSWORD_RESET' : data.isActive ? 'ACCOUNT_ENABLED' : 'ACCOUNT_DISABLED' } });
        return updated;
      });
      return reply({ user: account });
    }
    return reply({ error: 'Endpoint not found.' }, 404);
  } catch (error) {
    const e = error as { status?: number; message?: string; code?: string };
    if (e.status) return reply({ error: e.message }, e.status);
    if (e.code === 'P2002') return reply({ error: 'Username already exists.' }, 409);
    if (e.code === 'P2025') return reply({ error: 'Account not found.' }, 404);
    return reply({ error: 'Account service is unavailable. Contact your administrator.' }, 503);
  }
}

export { handle as GET, handle as POST, handle as PATCH };
