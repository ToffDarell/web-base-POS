import { createRequire } from 'node:module';
import { readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const DB_NAME = 'pos-web-local';
const DB_PORT = 54342;

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function getPrismaDevDataRoot() {
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'prisma-dev-nodejs', 'Data');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'prisma-dev-nodejs');
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, 'prisma-dev-nodejs');
}

async function clearStaleLocksOnly() {
  // Only remove lock/status files (NEVER touch .pglite database data).
  const root = getPrismaDevDataRoot();
  const staleFiles = [
    path.join(root, DB_NAME, '.lock'),
    path.join(root, DB_NAME, 'server.json'),
    path.join(root, 'durable-streams', DB_NAME, 'server.lock'),
    path.join(root, 'durable-streams', DB_NAME, 'server.lock.lock'),
    path.join(root, 'durable-streams', DB_NAME, 'server.json')
  ];
  for (const file of staleFiles) {
    await rm(file, { recursive: true, force: true }).catch(() => {});
  }
}

const require = createRequire(import.meta.url);
const prismaRequire = createRequire(require.resolve('prisma/package.json'));
const { startPrismaDevServer, ServerAlreadyRunningError } = prismaRequire('@prisma/dev');

const serverOpts = {
  name: DB_NAME,
  persistenceMode: 'stateful',
  port: 54341,
  databasePort: DB_PORT,
  shadowDatabasePort: 54343,
  streamsPort: 54344
};

// Prisma's local development database persists between restarts; do not use it for production.
let server;
try {
  server = await startPrismaDevServer(serverOpts);
} catch (error) {
  const isStaleLock =
    error instanceof ServerAlreadyRunningError ||
    error?.name === 'ServerAlreadyRunningError';
  if (isStaleLock && !(await isPortOpen(DB_PORT))) {
    console.log('Detected stale local database lock from an earlier exit — recovering cleanly...');
    await clearStaleLocksOnly();
    server = await startPrismaDevServer(serverOpts);
  } else {
    throw error;
  }
}

try {
  let env = await readFile('.env.local', 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  if (!/^DATABASE_URL\s*=/m.test(env)) {
    env += `\nDATABASE_URL=${JSON.stringify(server.database.connectionString)}\n`;
    if (!/^APP_ORIGIN\s*=/m.test(env)) env += 'APP_ORIGIN=http://localhost:3000\n';
    if (!/^SEED_ADMIN_USERNAME\s*=/m.test(env)) env += 'SEED_ADMIN_USERNAME=admin\n';
    if (!/^SEED_ADMIN_PASSWORD\s*=/m.test(env)) {
      env += `SEED_ADMIN_PASSWORD=${randomBytes(24).toString('base64url')}\n`;
    }
    await writeFile('.env.local', env, { mode: 0o600 });
    console.log('Local database configured. Admin seed credentials are in the ignored .env.local file.');
  }
  console.log('Local development database running. Keep this terminal open. Restart with pnpm db:local.');
} catch (error) {
  await server.close();
  throw error;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
}
