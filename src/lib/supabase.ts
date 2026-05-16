import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client — credentials loaded exclusively from environment variables.
 * Never hardcode keys here. Set them in .env.local for local dev,
 * and in Vercel's Environment Variables dashboard for production.
 */

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing Supabase environment variables. Check your .env.local file."
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ─── DATABASE TYPES ───────────────────────────────────────────────────────────

export interface DbUser {
  id: string;           // Clerk user_id (primary key)
  email: string;
  name: string | null;
  difficulty: string;
  sound_on: boolean;
  theme: string;
  created_at: string;
}

export interface DbWorkout {
  id: number;
  user_id: string;      // FK → users.id
  date: string;         // YYYY-MM-DD
  difficulty: string;
  calories: number;
  completion: number;   // 0.0–1.0: fraction of exercises not skipped (null for old rows → treat as 1)
  completed_at: string; // ISO timestamp
}
