import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

/**
 * GET /api/workouts
 * Returns all workout history for the authenticated user.
 * Used to hydrate the heatmap and streak counter.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("workouts")
    .select("*")
    .eq("user_id", userId)
    .order("date", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

/**
 * POST /api/workouts
 * Saves a completed workout session.
 * Body: { date, difficulty, calories }
 */
export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { date, difficulty, calories, completion } = await req.json();

  if (!date || !difficulty || calories === undefined) {
    return NextResponse.json(
      { error: "Missing required fields: date, difficulty, calories" },
      { status: 400 }
    );
  }

  const supabase = createServerSupabaseClient();

  // Upsert by user_id + date — prevents duplicates if completed twice in a day
  const { error } = await supabase.from("workouts").upsert(
    {
      user_id: userId,
      date,
      difficulty,
      calories,
      completion: completion ?? 1.0,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,date" }
  );

  if (error) {
    console.error("Supabase insert workout error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
