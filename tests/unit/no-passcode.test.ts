import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// A-09: the shared-passcode system is gone. docs/ may quote the old name in acceptance criteria.
describe('no passcode remnants (A-09)', () => {
  it('finds no passcode references outside docs/', () => {
    const root = path.resolve(__dirname, '..', '..');
    let out = '';
    try {
      out = execFileSync(
        'git',
        ['grep', '--untracked', '-n', '-I', '-i', '-E', 'novelle2026|ADMIN_PASSCODE|admin-passcode|adminPasscode|passcode', '--', '.', ':!docs/', ':!tests/unit/no-passcode.test.ts'],
        { cwd: root, encoding: 'utf8' },
      );
    } catch (err) {
      // git grep exits 1 when nothing matches.
      if ((err as { status?: number }).status === 1) out = '';
      else throw err;
    }
    expect(out).toBe('');
  });
});
