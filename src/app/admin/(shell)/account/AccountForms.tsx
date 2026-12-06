'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Badge, Button, Card, ConfirmDialog, Input, Table } from '@/components/admin/ui';
import { INITIAL_FORM_STATE, type FormState } from '@/lib/auth/form-state';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password';
import {
  changePasswordAction,
  removeFactorAction,
  startEnrolAction,
  updateNameAction,
  verifyEnrolAction,
  type EnrolState,
} from './actions';

function Feedback({ state }: { state: FormState }) {
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}

export function NameForm({ fullName }: { fullName: string }) {
  const [state, action, pending] = useActionState(updateNameAction, INITIAL_FORM_STATE);
  return (
    <form action={action} className="adm-stack" noValidate>
      <Feedback state={state} />
      <Input label="Full name" name="fullName" defaultValue={fullName} required maxLength={120} autoComplete="name" error={state.fieldErrors?.fullName} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save name
        </Button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, INITIAL_FORM_STATE);
  const [show, setShow] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // Clear the fields after a successful change.
  useEffect(() => {
    if (state.message) setFormKey((k) => k + 1);
  }, [state]);
  const type = show ? 'text' : 'password';

  return (
    <form key={formKey} action={action} className="adm-stack" noValidate>
      <Feedback state={state} />
      <Input
        label="Current password"
        name="currentPassword"
        type={type}
        autoComplete="current-password"
        required
        error={state.fieldErrors?.currentPassword}
        addon={
          <Button variant="ghost" size="sm" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
            {show ? 'Hide' : 'Show'}
          </Button>
        }
      />
      <Input
        label="New password"
        name="password"
        type={type}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters, with letters and numbers.`}
        error={state.fieldErrors?.password}
      />
      <Input label="Confirm new password" name="confirm" type={type} autoComplete="new-password" required error={state.fieldErrors?.confirm} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Change password
        </Button>
      </div>
    </form>
  );
}

type Factor = { id: string; name: string; createdAt: string };

export function TwoStepSection({ factors, aal2 }: { factors: Factor[]; aal2: boolean }) {
  const router = useRouter();
  const [enrol, setEnrol] = useState<EnrolState | null>(null);
  const [starting, startTransition] = useTransition();
  const [removeTarget, setRemoveTarget] = useState<Factor | null>(null);
  const [removeState, removeAction, removing] = useActionState(removeFactorAction, INITIAL_FORM_STATE);

  useEffect(() => {
    if (removeState.message) {
      setRemoveTarget(null);
      router.refresh();
    }
  }, [removeState, router]);

  const begin = () =>
    startTransition(async () => {
      setEnrol(await startEnrolAction());
    });

  return (
    <section id="two-step" className="adm-card" aria-labelledby="adm-two-step-title">
      <h2 className="adm-card-title" id="adm-two-step-title">
        Two-step verification {factors.length > 0 ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
      </h2>
      <p className="adm-muted">
        After your password, you also enter a 6-digit code from an authenticator app (Google Authenticator, Microsoft
        Authenticator, 1Password and similar). This stops someone who learns your password from signing in.
      </p>
      <Feedback state={removeState} />

      {factors.length > 0 ? (
        <>
          <Table
            caption="Authenticator apps"
            rows={factors}
            rowKey={(f) => f.id}
            columns={[
              { key: 'name', header: 'Authenticator', cell: (f) => f.name },
              { key: 'added', header: 'Added', cell: (f) => f.createdAt },
              {
                key: 'remove',
                header: 'Actions',
                srOnlyHeader: true,
                cell: (f) => (
                  <Button size="sm" variant="danger" onClick={() => setRemoveTarget(f)} disabled={!aal2}>
                    Remove
                  </Button>
                ),
              },
            ]}
          />
          {!aal2 && <p className="adm-hint">Sign in with your authenticator code to manage it.</p>}
        </>
      ) : enrol?.factorId && !enrol.done ? (
        <EnrolSteps enrol={enrol} onDone={() => { setEnrol(null); router.refresh(); }} onCancel={() => setEnrol(null)} />
      ) : (
        <div className="adm-stack">
          {enrol?.error && <Alert tone="error">{enrol.error}</Alert>}
          <div>
            <Button onClick={begin} loading={starting} loadingLabel="Preparing…">
              Set up two-step verification
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={removeTarget !== null}
        title="Remove this authenticator?"
        confirmLabel="Remove"
        tone="danger"
        busy={removing}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (!removeTarget) return;
          const fd = new FormData();
          fd.set('factorId', removeTarget.id);
          startTransition(() => removeAction(fd));
        }}
      >
        Two-step verification will be turned off for your account until you set it up again.
      </ConfirmDialog>
    </section>
  );
}

function EnrolSteps({ enrol, onDone, onCancel }: { enrol: EnrolState; onDone: () => void; onCancel: () => void }) {
  const [state, action, pending] = useActionState(verifyEnrolAction, enrol);
  useEffect(() => {
    if (state.done) onDone();
  }, [state, onDone]);

  return (
    <form action={action} className="adm-stack" noValidate>
      <ol className="adm-list">
        <li>Open your authenticator app and add a new account.</li>
        <li>Scan this QR code, or type the key below.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      {state.qrCode && (
        // The QR is an inline SVG data URL from Supabase; next/image adds nothing for it.
        <img className="adm-qr" src={state.qrCode} alt="QR code for your authenticator app" width={200} height={200} />
      )}
      <p>
        Key: <code className="adm-code" data-testid="totp-secret">{state.secret}</code>
      </p>
      <input type="hidden" name="factorId" value={state.factorId ?? ''} />
      <input type="hidden" name="qrCode" value={state.qrCode ?? ''} />
      <input type="hidden" name="secret" value={state.secret ?? ''} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Input
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        error={state.fieldErrors?.code}
      />
      <div className="adm-row">
        <Button type="submit" loading={pending} loadingLabel="Checking…">
          Turn on
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
