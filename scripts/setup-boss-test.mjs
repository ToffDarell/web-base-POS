import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from '../lib/account-security.ts';

const marker = 'BOSS_TEST_SETUP_V1';

export async function setupBossTest(db) {
  return db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(709513)`;
    if (await tx.accountAudit.findFirst({ where: { action: marker } })) return { skipped: true };
    const branches = [];
    for (let index = 1; index <= 4; index++) {
      branches.push(await tx.branch.upsert({
        where: { code: `BOSS-BR-${index}` }, update: {},
        create: { code: `BOSS-BR-${index}`, name: `Branch ${index}` },
      }));
    }
    if (branches.some(branch => !branch.isActive)) throw new Error('A setup branch is inactive. Restore it before running setup.');
    const supplier = await tx.supplier.upsert({
      where: { code: 'BOSS-SUP-1' }, update: {},
      create: { code: 'BOSS-SUP-1', name: 'Test Supplier', terms: 'CONS', paymentTiming: 'BI_MONTHLY' },
    });
    if (!supplier.isActive) throw new Error('The setup supplier is inactive. Restore it before running setup.');
    let admin = await tx.user.findFirst({ where: { role: 'ADMIN', isActive: true, branchId: null, supplierId: null } });
    const accounts = [];
    const definitions = [
      ...(!admin ? [{ username: 'boss.admin', fullName: 'Test Administrator', role: 'ADMIN' }] : []),
      { username: 'boss.manager', fullName: 'Test Branch Manager', role: 'MANAGER', branchId: branches[0].id },
      { username: 'boss.cashier', fullName: 'Test Cashier', role: 'CASHIER', branchId: branches[0].id },
      { username: 'boss.supplier', fullName: 'Test Supplier', role: 'SUPPLIER', supplierId: supplier.id },
    ];
    for (const definition of definitions) {
      const password = randomBytes(18).toString('base64url');
      const user = await tx.user.create({ data: { ...definition, passwordHash: await hashPassword(password) } });
      if (definition.role === 'ADMIN') admin = user;
      accounts.push({ username: user.username, role: user.role, password });
    }
    await tx.accountAudit.create({ data: { actorId: admin.id, targetId: admin.id, action: marker } });
    return { skipped: false, adminUsername: admin.username, branches: branches.map(branch => branch.name), accounts };
  }, { timeout: 60000 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  config({ path: ['.env.local', '.env'], quiet: true });
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the intended test database first.');
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    console.log(JSON.stringify(await setupBossTest(db), null, 2));
    console.log('Save newly generated passwords privately. Existing Admin credentials are unchanged.');
  } catch (error) {
    console.error(error?.code ? 'Setup failed. Check migrations and reserved BOSS usernames/codes. No partial setup was saved.' : error.message);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
