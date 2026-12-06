'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Alert, Button, Input } from '@/components/admin/ui';
import { INITIAL_FORM_STATE } from '@/lib/auth/form-state';
import { loginAction } from './actions';

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL_FORM_STATE);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="adm-stack" noValidate>
      {notice && !state.error && <Alert tone="info">{notice}</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="next" value={next} />
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        inputMode="email"
        required
        defaultValue={state.values?.email ?? ''}
        autoFocus
      />
      <Input
        label="Password"
        name="password"
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        required
        addon={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? 'Hide' : 'Show'}
          </Button>
        }
      />
      <Button type="submit" block loading={pending} loadingLabel="Signing in…">
        Sign in
      </Button>
      <div className="adm-auth-links">
        <Link className="adm-link" href="/admin/forgot-password">
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}
