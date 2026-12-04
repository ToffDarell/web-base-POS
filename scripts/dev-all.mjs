import net from 'node:net';
import { spawn } from 'node:child_process';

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

async function waitForPort(port, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

const children = [];
const cleanup = () => {
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
};
process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

const alreadyUp = await isPortOpen(DB_PORT);
if (!alreadyUp) {
  console.log('Starting local PostgreSQL database (port 54342)...');
  const dbProc = spawn(process.execPath, ['scripts/local-database.mjs'], {
    stdio: 'inherit'
  });
  children.push(dbProc);
  const ready = await waitForPort(DB_PORT);
  if (!ready) {
    console.error('Timed out waiting for local database on port 54342.');
    cleanup();
    process.exit(1);
  }
} else {
  console.log('Local PostgreSQL database already running on port 54342.');
}

const isWin = process.platform === 'win32';
const nextBin = isWin ? 'pnpm.cmd' : 'pnpm';
const nextProc = spawn(nextBin, ['exec', 'next', 'dev'], {
  stdio: 'inherit',
  shell: isWin
});
children.push(nextProc);
nextProc.on('exit', (code) => {
  cleanup();
  process.exit(code ?? 0);
});
