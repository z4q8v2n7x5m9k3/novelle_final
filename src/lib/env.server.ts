import 'server-only';
import { z } from 'zod';
import { getPublicEnv } from './env';

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

/** Server-only secrets. Never import from a client component. Values are never logged. */
export function getServiceRoleKey(): string {
  const parsed = serverSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!parsed.success) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY. See .env.example.');
  }
  return parsed.data.SUPABASE_SERVICE_ROLE_KEY;
}

export { getPublicEnv };
