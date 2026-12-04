import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export const roles = ['ADMIN', 'MANAGER', 'CASHIER', 'SUPPLIER'] as const;
export type AccountRole = typeof roles[number];

export function username(value: unknown) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9._-]{3,64}$/.test(value)) throw new Error('Use a username of 3–64 letters, numbers, dots, hyphens or underscores.');
  return value.toLowerCase();
}

export function validatePassword(value: unknown): asserts value is string {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) throw new Error('Use a password of 12–128 characters.');
}

async function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  validatePassword(password);
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${(await derive(password, salt)).toString('hex')}`;
}

export async function verifyPassword(password: unknown, stored: string) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt ?? '') || !/^[a-f0-9]{128}$/.test(hash ?? '')) return false;
  return timingSafeEqual(await derive(password, salt), Buffer.from(hash, 'hex'));
}

export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');

export function validScope(role: AccountRole, branchId: string | null, supplierId: string | null) {
  if (role === 'ADMIN') return branchId === null && supplierId === null;
  if (role === 'SUPPLIER') return supplierId !== null && branchId === null;
  return branchId !== null && supplierId === null;
}

export function allowedOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const expected = process.env.APP_ORIGIN;
  if (expected) return origin === expected;
  if (process.env.NODE_ENV === 'production') return false;
  return origin === new URL(request.url).origin;
}
