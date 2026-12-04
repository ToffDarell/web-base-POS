import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { hashPassword, username } from '../lib/account-security.ts';

config({ path: ['.env.local', '.env'], quiet: true });
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env.local first.');
if (!process.stdin.isTTY) throw new Error('Run this setup in an interactive terminal.');
let hidden = false;
const output = new Writable({ write(chunk, encoding, callback) { if (!hidden) process.stdout.write(chunk, encoding); callback(); } });
const prompt = createInterface({ input: process.stdin, output, terminal: true });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const name = username(await prompt.question('Admin username: '));
  const fullName = (await prompt.question('Full name: ')).trim();
  if (!fullName || fullName.length > 120) throw new Error('Full name must contain 1–120 characters.');
  process.stdout.write('Password (12–128 characters, hidden): ');
  hidden = true;
  const password = await prompt.question('');
  process.stdout.write('\nConfirm password: ');
  const confirm = await prompt.question('');
  hidden = false;
  process.stdout.write('\n');
  if (password !== confirm) throw new Error('Passwords do not match.');
  const passwordHash = await hashPassword(password);
  await db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(709513)`;
    if (await tx.user.count({ where: { role: 'ADMIN' } })) throw new Error('An Admin already exists. Sign in to manage accounts.');
    const user = await tx.user.create({ data: { username: name, fullName, role: 'ADMIN', passwordHash } });
    await tx.accountAudit.create({ data: { actorId: user.id, targetId: user.id, action: 'FIRST_ADMIN_CREATED' } });
  });
  console.log('Admin account created. Use your chosen credentials to sign in.');
} catch (error) {
  console.error(error?.code ? 'Setup failed. Check database connectivity, migrations, and username availability.' : error.message);
  process.exitCode = 1;
} finally {
  prompt.close();
  await db.$disconnect();
}
