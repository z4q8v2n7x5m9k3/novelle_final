import { z } from 'zod';

/**
 * Public (NEXT_PUBLIC_*) environment. Safe to import anywhere.
 * Values are read lazily so a missing variable fails at the call site with a clear message
 * instead of breaking pages that don't use Supabase.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default('https://novelle.ae'),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicSchema>;

export function getPublicEnv(): PublicEnv {
  // Next.js inlines NEXT_PUBLIC_* only when referenced literally.
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid public environment variables: ${missing}. See .env.example.`);
  }
  return parsed.data;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
