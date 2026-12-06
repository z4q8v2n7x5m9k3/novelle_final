/** User-facing auth copy shared by Server Functions and tests. */

/** Identical for known, unknown and deactivated emails (A-03: no account enumeration). */
export const RESET_SENT_MESSAGE =
  'If an account exists for that email, we have sent a link to reset the password. Check your inbox and spam folder.';

/** One message for every credential failure (A-02). */
export const LOGIN_GENERIC_ERROR = 'Email or password is incorrect.';
