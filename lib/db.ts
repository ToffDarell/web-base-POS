import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const shared = globalThis as unknown as {
  accountDb?: PrismaClient;
  accountDbPoolMax?: number | undefined;
  accountDbUrl?: string | undefined;
};

function poolMaxForUrl(connectionString: string): number | undefined {
  try {
    const parsed = new URL(connectionString);
    const limitParam = parsed.searchParams.get('connection_limit');
    if (limitParam) {
      const n = Number(limitParam);
      if (Number.isInteger(n) && n >= 1) return n;
    }
    // Prisma's local PGlite dev server (port 54342) drops concurrent pooled TCP connections (P1017).
    if ((parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') && parsed.port === '54342') {
      return 1;
    }
  } catch {
    // Fall back to pg.Pool defaults for non-standard connection strings
  }
  return undefined;
}

export function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_NOT_CONFIGURED');
  const max = poolMaxForUrl(connectionString);
  if (
    !shared.accountDb ||
    shared.accountDbPoolMax !== max ||
    shared.accountDbUrl !== connectionString
  ) {
    void shared.accountDb?.$disconnect().catch(() => undefined);
    shared.accountDb = new PrismaClient({
      adapter: new PrismaPg({
        connectionString,
        ...(max ? { max } : {}),
      }),
    });
    shared.accountDbPoolMax = max;
    shared.accountDbUrl = connectionString;
  }
  return shared.accountDb;
}
