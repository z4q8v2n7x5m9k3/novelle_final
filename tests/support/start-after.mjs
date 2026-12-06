/**
 * Starts a second `next start` on the same production build once the first test server is up
 * (so the build has finished): `node tests/support/start-after.mjs <waitUrl> <port>`.
 * Env (VERCEL_ENV=preview, RESEND_* …) comes from the Playwright webServer entry.
 */
import { spawn } from 'node:child_process';

const [waitUrl, port] = process.argv.slice(2);
const deadline = Date.now() + 10 * 60_000;

async function ready() {
  try {
    const res = await fetch(waitUrl);
    return res.status < 500;
  } catch {
    return false;
  }
}

while (!(await ready())) {
  if (Date.now() > deadline) {
    process.stderr.write(`[start-after] ${waitUrl} never came up\n`);
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 1000));
}
const child = spawn('npx', ['next', 'start', '-p', port], { stdio: 'inherit', env: process.env });
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
