import { checkSupplierCoverage } from './supplier-coverage-checks.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword, newToken } from '../lib/account-security.ts';

// Uses Prisma CLI's bundled development database; no persistent account data is touched.
const require = createRequire(import.meta.url);
const prismaRequire = createRequire(require.resolve('prisma/package.json'));
const { startPrismaDevServer } = prismaRequire('@prisma/dev');
const basePort = 54000 + Math.floor(Math.random() * 1000) * 5;
let server, app, db, sql;
let logs = '';
try {
  server = await startPrismaDevServer({ name: 'accounts-integration', persistenceMode: 'stateless', port: basePort, databasePort: basePort + 1, shadowDatabasePort: basePort + 2, streamsPort: basePort + 3 });
  const connectionString = server.database.connectionString;
  sql = new pg.Client({ connectionString });
  await sql.connect();
  for (const folder of (await readdir(new URL('../prisma/migrations/', import.meta.url))).filter(name => /^\d/.test(name)).sort()) {
    await sql.query(await readFile(new URL(`../prisma/migrations/${folder}/migration.sql`, import.meta.url), 'utf8'));
  }
  db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const password = newToken();
  await db.user.create({ data: { username: 'test.admin', fullName: 'Integration Admin', role: 'ADMIN', passwordHash: await hashPassword(password) } });
  const branch = await db.branch.create({ data: { code: 'TEST', name: 'Integration branch' } });
  const origin = `http://127.0.0.1:${basePort + 4}`;
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(basePort + 4)], {
    env: { ...process.env, DATABASE_URL: connectionString, APP_ORIGIN: origin }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  app.stdout.on('data', b => { logs += b; });
  app.stderr.on('data', b => { logs += b; });
  for (let n = 0; n < 60; n++) {
    try { if ((await fetch(`${origin}/api/auth/me`)).status === 401) break; } catch {}
    if (n === 59 || app.exitCode !== null) throw new Error('Test app did not become ready.');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const call = async (path, method = 'GET', body, cookie, source = origin) => {
    const result = await fetch(`${origin}/api/auth/${path}`, { method, headers: { origin: source, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: result.status, body: await result.json(), cookie: result.headers.get('set-cookie')?.split(';')[0], headers: result.headers };
  };
  assert.equal((await call('me')).status, 401);
  assert.equal((await call('login', 'POST', { username: 'test.admin', password }, undefined, 'https://other.example')).status, 403);
  const admin = await call('login', 'POST', { username: 'TEST.ADMIN', password });
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(admin.headers.get('set-cookie'), /Secure/i);
  assert.equal(admin.body.user.passwordHash, undefined);
  assert.equal((await call('me', 'GET', undefined, admin.cookie)).body.user.role, 'ADMIN');
  assert.equal((await call('users', 'POST', { username: 'test.cashier', fullName: 'Cashier', password, role: 'CASHIER' }, admin.cookie)).status, 400);
  const cashier = await call('users', 'POST', { username: 'test.cashier', fullName: 'Cashier', password, role: 'CASHIER', branchId: branch.id }, admin.cookie);
  assert.equal(cashier.status, 201);
  const login = await call('login', 'POST', { username: 'test.cashier', password });
  assert.equal(login.status, 200);
  assert.equal((await call('users', 'GET', undefined, login.cookie)).status, 403);
  assert.equal((await call('users', 'POST', { username: 'bad.admin', password, fullName: 'Forbidden', role: 'ADMIN' }, login.cookie)).status, 403);
  assert.equal((await call(`users/${cashier.body.user.id}`, 'PATCH', { isActive: false }, admin.cookie)).status, 200);
  assert.equal((await call('me', 'GET', undefined, login.cookie)).status, 401);
  assert.equal((await call('login', 'POST', { username: 'test.cashier', password })).status, 401);
  const nextPassword = newToken();
  assert.equal((await call(`users/${cashier.body.user.id}`, 'PATCH', { isActive: true, password: nextPassword }, admin.cookie)).status, 200);
  assert.equal((await call('login', 'POST', { username: 'test.cashier', password })).status, 401);
  const resetLogin = await call('login', 'POST', { username: 'test.cashier', password: nextPassword });
  assert.equal(resetLogin.status, 200);
  assert.equal((await call('password', 'POST', { currentPassword: nextPassword, password: newToken() }, resetLogin.cookie)).status, 200);
  assert.equal((await call('me', 'GET', undefined, resetLogin.cookie)).status, 401);
  for (let n = 0; n < 5; n++) assert.equal((await call('login', 'POST', { username: 'missing.user', password })).status, 401);
  assert.equal((await call('login', 'POST', { username: 'missing.user', password })).status, 429);
  assert.equal((await call(`users/${admin.body.user.id}`, 'PATCH', { isActive: false }, admin.cookie)).status, 400);
  await checkSupplierCoverage({ db, origin, cookie: admin.cookie, password });
  assert.equal((await call('logout', 'POST', {}, admin.cookie)).status, 200);
  assert.equal((await call('me', 'GET', undefined, admin.cookie)).status, 401);
  assert.ok(await db.accountAudit.count() >= 4);
  if (process.env.ACCOUNT_BROWSER_MODULE) {
    const { chromium } = await import(pathToFileURL(process.env.ACCOUNT_BROWSER_MODULE).href);
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const path of ['/', '/pos', '/supplier-portal']) {
        await page.goto(origin + path);
        await page.waitForURL(origin + '/login');
        assert.equal(await page.getByRole('heading', { name: 'Sign in to PASARABU' }).count(), 1);
      }
      await page.screenshot({ path: '.playwright-mcp/account-login.png' });
      await page.getByLabel('Username', { exact: true }).fill('test.admin');
      await page.getByLabel('Password', { exact: true }).fill('incorrect-password-test');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.getByRole('alert').waitFor();
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL(origin + '/');
      await page.getByText('Integration Admin', { exact: true }).first().waitFor();
      assert.equal(await page.getByLabel('Preview role', { exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Users & access', exact: true }).click();
      await page.getByRole('cell', { name: 'test.admin', exact: true }).waitFor();
      assert.equal(await page.getByRole('cell', { name: 'CASHIER2', exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await page.waitForURL(origin + '/login');
      await page.goto(origin + '/');
      await page.waitForURL(origin + '/login');
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      console.log('Browser checks passed: protected pages redirect, wrong password, Admin sign-in, real accounts table, no role switcher, logout, and mobile fit.');
    } finally { await browser.close(); }
  }
  console.log('Account integration passed: migration, login, cookies, roles, scopes, revocation, password reset/change, throttling, logout and audit.');
} finally {
  if (app && app.exitCode === null) { app.kill(); await once(app, 'exit'); }
  await db?.$disconnect();
  await sql?.end();
  await server?.close();
}
