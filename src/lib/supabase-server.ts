import { createClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client using the service role key.
 * Only used in Next.js API routes (server-side) — never exposed to the browser.
 * The service role bypasses RLS, so all DB writes are safe and user-scoped
 * manually via the Clerk user_id passed from the API route.
 */
export function createServerSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env.local and Vercel env vars."
    );
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
}
