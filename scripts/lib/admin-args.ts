/** Argument parsing for scripts/create-admin.ts. Pure, unit tested. */
export type AdminArgs = { email: string; name: string; role: 'admin' | 'content_editor' };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ADMIN_CREATE_USAGE =
  'Usage: npm run admin:create -- --email person@example.com --name "Full Name" --role admin|content_editor';

export function parseAdminArgs(argv: string[]): { ok: true; args: AdminArgs } | { ok: false; error: string } {
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) return { ok: false, error: `Unexpected argument "${token}".` };
    const body = token.slice(2);
    const eq = body.indexOf('=');
    const flag = eq === -1 ? body : body.slice(0, eq);
    const value = eq === -1 ? argv[++i] : body.slice(eq + 1);
    if (value === undefined || value.startsWith('--')) return { ok: false, error: `--${flag} needs a value.` };
    values[flag] = value;
  }
  const unknown = Object.keys(values).filter((k) => !['email', 'name', 'role'].includes(k));
  if (unknown.length) return { ok: false, error: `Unknown option --${unknown[0]}.` };

  const email = (values.email ?? '').trim().toLowerCase();
  const name = (values.name ?? '').trim();
  const role = values.role ?? '';
  if (!EMAIL.test(email)) return { ok: false, error: 'A valid --email is required.' };
  if (!name || name.length > 120) return { ok: false, error: '--name is required (up to 120 characters).' };
  if (role !== 'admin' && role !== 'content_editor') return { ok: false, error: '--role must be admin or content_editor.' };
  return { ok: true, args: { email, name, role } };
}
