// ─── TYPES ────────────────────────────────────────────────────────────────────

export type Phase = "WARM-UP" | "MAIN" | "CONDITIONING" | "CORE" | "COOLDOWN";
export type Difficulty = "Beginner" | "Intermediate" | "Advanced";
export type Theme = "dark" | "light";

export interface Exercise {
  id: number;
  phase: Phase;
  name: string;
  duration: number;  // seconds
  isRest: boolean;
  calories: number;  // kcal per second estimate
  desc: string;
}

export interface WorkoutDay {
  completed: boolean;
  calories: number;
  difficulty: Difficulty;
}

export interface WorkoutHistory {
  [date: string]: WorkoutDay;
}

// ─── PHASE CONFIG ─────────────────────────────────────────────────────────────

export const PHASE_COLORS: Record<Phase, { accent: string; bg: string }> = {
  "WARM-UP":      { accent: "#6B8E23", bg: "rgba(107,142,35,0.15)"  },
  "MAIN":         { accent: "#8B0000", bg: "rgba(139,0,0,0.15)"     },
  "CONDITIONING": { accent: "#B8860B", bg: "rgba(184,134,11,0.15)"  },
  "CORE":         { accent: "#2E8B57", bg: "rgba(46,139,87,0.15)"   },
  "COOLDOWN":     { accent: "#4682B4", bg: "rgba(70,130,180,0.15)"  },
};

// ─── DIFFICULTY MULTIPLIERS ───────────────────────────────────────────────────

const MULTIPLIERS: Record<Difficulty, number> = {
  Beginner: 0.7,
  Intermediate: 1.0,
  Advanced: 1.4,
};

// ─── WORKOUT BUILDER ──────────────────────────────────────────────────────────

/**
 * Builds a full workout array for a given difficulty.
 * Durations are scaled by difficulty multiplier.
 */
export function buildWorkout(difficulty: Difficulty): Exercise[] {
  const m = MULTIPLIERS[difficulty];
  const s = (sec: number) => Math.round(sec * m);

  const rest20: Omit<Exercise, "id"> = {
    phase: "MAIN", name: "Rest", duration: s(20), isRest: true, calories: 0.02, desc: "Recover. Breathe.",
  };
  const rest15: Omit<Exercise, "id"> = {
    phase: "CONDITIONING", name: "Rest", duration: s(15), isRest: true, calories: 0.01, desc: "Recover. Breathe.",
  };

  const raw: Omit<Exercise, "id">[] = [
    // WARM-UP
    { phase: "WARM-UP", name: "Jumping Jacks",     duration: s(30), isRest: false, calories: 0.12, desc: "Full body cardio activation" },
    { phase: "WARM-UP", name: "Arm Circles",       duration: s(30), isRest: false, calories: 0.06, desc: "Shoulder mobility drill" },
    { phase: "WARM-UP", name: "High Knees",        duration: s(30), isRest: false, calories: 0.10, desc: "Hip flexor activation" },
    { phase: "WARM-UP", name: "Hip Rotations",     duration: s(30), isRest: false, calories: 0.06, desc: "Core mobility prep" },
    // MAIN
    { phase: "MAIN", name: "Push-Ups",             duration: s(40), isRest: false, calories: 0.22, desc: "Chest, shoulders, triceps" },
    { ...rest20 },
    { phase: "MAIN", name: "Squats",               duration: s(40), isRest: false, calories: 0.20, desc: "Quads, glutes, hamstrings" },
    { ...rest20 },
    { phase: "MAIN", name: "Mountain Climbers",    duration: s(40), isRest: false, calories: 0.28, desc: "Core + cardio combo" },
    { ...rest20 },
    { phase: "MAIN", name: "Plank",                duration: s(40), isRest: false, calories: 0.15, desc: "Full core engagement" },
    { ...rest20 },
    { phase: "MAIN", name: "Burpees",              duration: s(40), isRest: false, calories: 0.35, desc: "Full body explosive power" },
    { ...rest20 },
    { phase: "MAIN", name: "Jump Squats",          duration: s(40), isRest: false, calories: 0.26, desc: "Explosive leg power" },
    { ...rest20 },
    // CONDITIONING
    { phase: "CONDITIONING", name: "Jog in Place", duration: s(45), isRest: false, calories: 0.18, desc: "Active cardio burn" },
    { ...rest15 },
    { phase: "CONDITIONING", name: "High Knees",   duration: s(45), isRest: false, calories: 0.22, desc: "Max HR elevation" },
    { ...rest15 },
    { phase: "CONDITIONING", name: "Shadow Boxing",duration: s(45), isRest: false, calories: 0.20, desc: "Upper body + coordination" },
    { ...rest15 },
    // CORE
    { phase: "CORE", name: "Bicycle Crunches",     duration: s(40), isRest: false, calories: 0.14, desc: "Obliques + rectus abdominis" },
    { phase: "CORE", name: "Rest",                 duration: s(20), isRest: true,  calories: 0.02, desc: "Recover. Breathe." },
    { phase: "CORE", name: "Leg Raises",           duration: s(40), isRest: false, calories: 0.12, desc: "Lower abs isolation" },
    { phase: "CORE", name: "Rest",                 duration: s(20), isRest: true,  calories: 0.02, desc: "Recover. Breathe." },
    { phase: "CORE", name: "Plank Hold",           duration: s(60), isRest: false, calories: 0.18, desc: "Max core endurance" },
    // COOLDOWN
    { phase: "COOLDOWN", name: "Stretch & Breathe",duration: s(60), isRest: false, calories: 0.05, desc: "Recovery. Mission complete soon." },
  ];

  return raw.map((ex, i) => ({ ...ex, id: i + 1 }));
}

// ─── MOTIVATIONAL QUOTES ──────────────────────────────────────────────────────

export const MILITARY_QUOTES = [
  "Pain is weakness leaving the body.",
  "The more you sweat in training, the less you bleed in battle.",
  "Discipline is the soul of an army.",
  "Get comfortable being uncomfortable.",
  "Hard training, easy combat. Easy training, hard combat.",
  "No pain. No gain. Shut up and train.",
  "Earned, not given.",
  "Do what is right, not what is easy.",
  "Suffer the pain of discipline or the pain of regret.",
  "Train hard. Fight easy.",
  "First in, last out.",
  "The body achieves what the mind believes.",
  "Results happen over time, not overnight. Work hard, stay consistent.",
  "Obstacles don't have to stop you. If you run into a wall, find a way through.",
];

// ─── DATE HELPERS ─────────────────────────────────────────────────────────────

export const todayKey = (): string => {
  try {
    return new Date().toISOString().split("T")[0];
  } catch {
    return "";
  }
};

export const getStreak = (history?: WorkoutHistory | null): number => {
  if (!history || typeof history !== "object") return 0;
  let streak = 0;
  const d = new Date();
  while (true) {
    const k = d.toISOString().split("T")[0];
    if (history[k]) { streak++; d.setDate(d.getDate() - 1); }
    else break;
  }
  return streak;
};
