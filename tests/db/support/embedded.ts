import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import pg from 'pg';

const ROOT = path.resolve(__dirname, '..', '..', '..');
export const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');
const SHIM = path.join(__dirname, 'supabase-shim.sql');

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (addr && typeof addr === 'object') {
        const { port } = addr;
        srv.close(() => resolve(port));
      } else reject(new Error('no port'));
    });
  });
}

export function migrationFiles(): string[] {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(MIGRATIONS_DIR, f));
}

export async function applySql(url: string, files: string[]) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    for (const file of files) {
      try {
        await client.query(fs.readFileSync(file, 'utf-8'));
      } catch (err) {
        throw new Error(`Failed applying ${path.basename(file)}: ${(err as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
}

export async function startEmbedded() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novelle-pg-'));
  const port = await freePort();
  const pgInstance = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    onLog: () => {},
  });
  await pgInstance.initialise();
  await pgInstance.start();
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
  await applySql(url, [SHIM, ...migrationFiles()]);
  return {
    url,
    stop: async () => {
      await pgInstance.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
