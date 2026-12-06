'use client';

import { useActionState } from 'react';
import { Button, Input } from '@/components/admin/ui';
import { INITIAL_FORM_STATE } from '@/lib/auth/form-state';
import { verifyMfaAction } from './actions';

export function MfaForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(verifyMfaAction, INITIAL_FORM_STATE);
  return (
    <form action={formAction} className="adm-stack" noValidate>
      <input type="hidden" name="next" value={next} />
      <Input
        label="6-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={7}
        required
        autoFocus
        error={state.fieldErrors?.code}
      />
      <Button type="submit" block loading={pending} loadingLabel="Verifying…">
        Verify
      </Button>
    </form>
  );
}
