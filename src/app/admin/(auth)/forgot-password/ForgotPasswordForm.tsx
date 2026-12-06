'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Alert, Button, Input } from '@/components/admin/ui';
import { INITIAL_FORM_STATE } from '@/lib/auth/form-state';
import { forgotPasswordAction } from './actions';

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, INITIAL_FORM_STATE);

  if (state.message) {
    return (
      <div className="adm-stack">
        <Alert tone="success">{state.message}</Alert>
        <Link className="adm-link" href="/admin/login">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="adm-stack" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        required
        autoFocus
        defaultValue={state.values?.email ?? ''}
        error={state.fieldErrors?.email}
      />
      <Button type="submit" block loading={pending} loadingLabel="Sending…">
        Send reset link
      </Button>
      <div className="adm-auth-links">
        <Link className="adm-link" href="/admin/login">
          Back to sign in
        </Link>
      </div>
    </form>
  );
}
