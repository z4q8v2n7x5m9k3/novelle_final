/** Maps Supabase Auth password errors to plain-language messages. */
export function passwordUpdateError(error: { code?: string; message?: string }): string {
  switch (error.code) {
    case 'same_password':
      return 'Choose a password that is different from your current one.';
    case 'weak_password':
      return 'That password is too weak. Use at least 10 characters with letters and numbers.';
    case 'reauthentication_needed':
    case 'reauth_nonce_missing':
      return 'For security, sign out and sign in again, then change your password.';
    case 'insufficient_aal':
      return 'Complete two-step verification first, then change your password.';
    default:
      return 'Your password could not be changed. Please try again.';
  }
}
