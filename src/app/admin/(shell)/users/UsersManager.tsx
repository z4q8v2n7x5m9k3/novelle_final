'use client';

import { useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, ConfirmDialog, Input, Select, Table, useToast } from '@/components/admin/ui';
import { ROLE_LABELS, type Role } from '@/lib/auth/roles';
import { formatDateTime } from '@/lib/admin/format';
import type { StaffMember } from '@/lib/admin/users';

type Pending =
  | { kind: 'deactivate' | 'reactivate' | 'remove' | 'reset-mfa'; user: StaffMember }
  | { kind: 'role'; user: StaffMember; role: Role }
  | null;

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));

const STATUS: Record<StaffMember['status'], { label: string; tone: 'success' | 'gold' | 'danger' }> = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invited', tone: 'gold' },
  deactivated: { label: 'Deactivated', tone: 'danger' },
};

async function call(url: string, init: RequestInit): Promise<{ ok: boolean; data: { user?: StaffMember; error?: string } }> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({ error: 'Unexpected response.' }));
  return { ok: res.ok, data };
}

export function UsersManager({ initialUsers, currentUserId }: { initialUsers: StaffMember[]; currentUserId: string }) {
  const [users, setUsers] = useState(initialUsers);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const replace = (user: StaffMember) => setUsers((all) => all.map((u) => (u.id === user.id ? user : u)));

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    const { user, kind } = pending;
    const url = `/api/admin/users/${user.id}`;
    const res =
      kind === 'remove'
        ? await call(url, { method: 'DELETE' })
        : await call(url, {
            method: 'PATCH',
            body: JSON.stringify(kind === 'role' ? { action: 'role', role: pending.role } : { action: kind }),
          });
    setBusy(false);
    setPending(null);
    if (!res.ok) {
      setError(res.data.error ?? 'The change could not be saved.');
      return;
    }
    if (kind === 'remove') {
      setUsers((all) => all.filter((u) => u.id !== user.id));
      toast.show(`${user.email} was removed.`);
    } else if (res.data.user) {
      replace(res.data.user);
      toast.show('Saved.');
    }
  }

  const dialogCopy = (() => {
    if (!pending) return { title: '', body: '', label: '', tone: 'primary' as const };
    const who = pending.user.fullName || pending.user.email;
    switch (pending.kind) {
      case 'role':
        return { title: `Make ${who} ${ROLE_LABELS[pending.role].toLowerCase()}?`, body: pending.role === 'admin' ? 'Admins can manage users and every setting.' : 'Content editors can manage content but not users or site settings.', label: 'Change role', tone: 'primary' as const };
      case 'deactivate':
        return { title: `Deactivate ${who}?`, body: 'They will be signed out within an hour and cannot sign in until reactivated. Their content stays.', label: 'Deactivate', tone: 'danger' as const };
      case 'reactivate':
        return { title: `Reactivate ${who}?`, body: 'They will be able to sign in again.', label: 'Reactivate', tone: 'primary' as const };
      case 'reset-mfa':
        return { title: `Reset two-step verification for ${who}?`, body: 'Their authenticator app will stop working for this account. They can set it up again from Account.', label: 'Reset', tone: 'danger' as const };
      case 'remove':
        return { title: `Remove ${who}?`, body: 'This deletes the account permanently. Content they wrote stays, without their name attached. This cannot be undone.', label: 'Remove user', tone: 'danger' as const };
    }
  })();

  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      <InviteForm onInvited={(u) => setUsers((all) => [...all, u])} />
      <Card title="Staff accounts" labelledBy="adm-staff-title">
        <Table
          caption="Staff accounts"
          rows={users}
          rowKey={(u) => u.id}
          columns={[
            {
              key: 'name',
              header: 'Name',
              cell: (u) => (
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {u.fullName || '—'} {u.id === currentUserId && <span className="adm-muted">(you)</span>}
                  </div>
                  <div className="adm-muted">{u.email}</div>
                </div>
              ),
            },
            {
              key: 'role',
              header: 'Role',
              cell: (u) => (
                <Select
                  label={`Role for ${u.email}`}
                  hideLabel
                  value={u.role}
                  options={ROLE_OPTIONS}
                  onChange={(e) => {
                    const role = e.target.value as Role;
                    if (role !== u.role) setPending({ kind: 'role', user: u, role });
                  }}
                />
              ),
            },
            { key: 'status', header: 'Status', cell: (u) => <Badge tone={STATUS[u.status].tone}>{STATUS[u.status].label}</Badge> },
            { key: 'mfa', header: 'Two-step', cell: (u) => (u.mfaEnabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>) },
            { key: 'last', className: 'adm-col-nowrap', header: 'Last sign-in', cell: (u) => formatDateTime(u.lastSignInAt) },
            {
              key: 'actions',
              header: 'Actions',
              srOnlyHeader: true,
              cell: (u) =>
                u.id === currentUserId ? null : (
                  <div className="adm-row" style={{ flexWrap: 'nowrap' }}>
                    {u.mfaEnabled && (
                      <Button size="sm" variant="ghost" onClick={() => setPending({ kind: 'reset-mfa', user: u })}>
                        Reset 2FA
                      </Button>
                    )}
                    {u.status === 'deactivated' ? (
                      <Button size="sm" variant="secondary" onClick={() => setPending({ kind: 'reactivate', user: u })}>
                        Reactivate
                      </Button>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setPending({ kind: 'deactivate', user: u })}>
                        Deactivate
                      </Button>
                    )}
                    <Button size="sm" variant="danger" onClick={() => setPending({ kind: 'remove', user: u })}>
                      Remove
                    </Button>
                  </div>
                ),
            },
          ]}
        />
      </Card>
      <ConfirmDialog
        open={pending !== null}
        title={dialogCopy.title}
        confirmLabel={dialogCopy.label}
        tone={dialogCopy.tone}
        busy={busy}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      >
        {dialogCopy.body}
      </ConfirmDialog>
    </>
  );
}

function InviteForm({ onInvited }: { onInvited: (u: StaffMember) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setError(null);
    const res = await call('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({ email: fd.get('email'), fullName: fd.get('fullName'), role: fd.get('role') }),
    });
    setBusy(false);
    if (!res.ok || !res.data.user) {
      setError(res.data.error ?? 'The invitation could not be sent.');
      return;
    }
    onInvited(res.data.user);
    form.reset();
    toast.show(`Invitation sent to ${res.data.user.email}.`);
  }

  return (
    <Card title="Invite a user" labelledBy="adm-invite-title">
      <form onSubmit={submit} className="adm-stack" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="adm-grid">
          <Input label="Full name" name="fullName" required maxLength={120} autoComplete="off" />
          <Input label="Email" name="email" type="email" required autoComplete="off" />
          <Select label="Role" name="role" defaultValue="content_editor" options={ROLE_OPTIONS} />
        </div>
        <p className="adm-hint">They receive an email with a link to set their password. The link expires after 1 hour. If it runs out, remove them and invite them again.</p>
        <div>
          <Button type="submit" loading={busy} loadingLabel="Sending…">
            Send invitation
          </Button>
        </div>
      </form>
    </Card>
  );
}
