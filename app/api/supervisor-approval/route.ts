import { createHash, timingSafeEqual } from 'node:crypto';

// shortcut: this throttle covers one server process, use a shared limiter when deploying multiple instances.
let failures = 0;
let windowStarted = 0;

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  let sameOrigin = false;
  try {
    const source = new URL(origin ?? '');
    const host = request.headers.get('host') ?? new URL(request.url).host;
    sameOrigin = ['http:', 'https:'].includes(source.protocol) && source.host === host && source.origin === origin;
  } catch { /* Invalid origins are rejected below. */ }
  if (!sameOrigin) return Response.json({ error: 'Request origin is not allowed.' }, { status: 403 });
  if (Date.now() - windowStarted > 60_000) { failures = 0; windowStarted = Date.now(); }
  if (failures >= 5) return Response.json({ error: 'Too many attempts. Wait one minute and try again.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const body = await request.text();
  if (body.length > 4096) return Response.json({ error: 'Invalid approval request.' }, { status: 400 });
  let password: unknown;
  try { password = JSON.parse(body).password; } catch { return Response.json({ error: 'Invalid approval request.' }, { status: 400 }); }
  if (typeof password !== 'string' || password.length > 256) return Response.json({ error: 'Enter a valid password.' }, { status: 400 });

  // 1. Check configured POS_SUPERVISOR_PASSWORD first (fast path)
  const configured = process.env.POS_SUPERVISOR_PASSWORD;
  if (configured && configured.length >= 12) {
    const digest = (value: string) => createHash('sha256').update(value).digest();
    if (timingSafeEqual(digest(password), digest(configured))) {
      return Response.json({ approved: true }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }

  // 2. Also check active ADMIN/MANAGER accounts in the database (if DB is configured)
  if (process.env.DATABASE_URL) {
    try {
      const [{ database }, { verifyPassword }] = await Promise.all([
        import('../../../lib/db'),
        import('../../../lib/account-security')
      ]);
      const db = database();
      const supervisors = await db.user.findMany({
        where: { isActive: true, role: { in: ['ADMIN', 'MANAGER'] } },
        select: { id: true, fullName: true, username: true, passwordHash: true },
        take: 15
      });
      for (const sup of supervisors) {
        if (await verifyPassword(password, sup.passwordHash)) {
          return Response.json(
            { approved: true, supervisorId: sup.id, supervisorName: sup.fullName || sup.username },
            { headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }
    } catch {
      // If DB is unavailable in unit tests, fall through to env check
    }
  }

  if (!configured || configured.length < 12) {
    if (!process.env.DATABASE_URL) {
      return Response.json({ error: 'Supervisor approval is unavailable. Ask an administrator to finish security setup.' }, { status: 503 });
    }
  }
  failures++;
  return Response.json({ error: 'Incorrect supervisor password.' }, { status: 401 });
}
