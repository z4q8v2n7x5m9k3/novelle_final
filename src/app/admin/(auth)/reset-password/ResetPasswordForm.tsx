'use client';

import { useActionState, useState } from 'react';
import { Alert, Button, Input } from '@/components/admin/ui';
import { INITIAL_FORM_STATE } from '@/lib/auth/form-state';
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password';
import { resetPasswordAction } from './actions';

export function ResetPasswordForm() {
  const [state, formAction, pending] = useActionState(resetPasswordAction, INITIAL_FORM_STATE);
  const [show, setShow] = useState(false);
  const toggle = (
    <Button variant="ghost" size="sm" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
      {show ? 'Hide' : 'Show'}
    </Button>
  );

  return (
    <form action={formAction} className="adm-stack" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Input
        label="New password"
        name="password"
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`At least ${PASSWORD_MIN_LENGTH} characters, with letters and numbers.`}
        error={state.fieldErrors?.password}
        addon={toggle}
        autoFocus
      />
      <Input
        label="Confirm new password"
        name="confirm"
        type={show ? 'text' : 'password'}
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirm}
      />
      <Button type="submit" block loading={pending} loadingLabel="Saving…">
        Save password
      </Button>
    </form>
  );
}
