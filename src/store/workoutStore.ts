import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import {
  buildWorkout,
  MILITARY_QUOTES,
  type Difficulty,
  type Theme,
  type Exercise,
} from "@/lib/workout";
import { playTransitionBeep, playWarningBeep } from "@/lib/audio";

// ─── STATE SHAPE ──────────────────────────────────────────────────────────────

interface WorkoutState {
  // Settings
  difficulty: Difficulty;
  theme: Theme;
  soundOn: boolean;

  // Workout
  workout: Exercise[];
  exerciseIdx: number;
  timeLeft: number;
  running: boolean;
  started: boolean;
  completed: boolean;

  // Stats (session only — persisted via Supabase API from dashboard)
  totalCalories: number;
  skippedCount: number;
  quote: string;

  // Actions
  setDifficulty: (d: Difficulty) => void;
  setTheme: (t: Theme) => void;
  toggleSound: () => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  tick: () => void;
  skip: () => void;
  nextExercise: (skipped?: boolean) => void;
}

const randomQuote = () => MILITARY_QUOTES[Math.floor(Math.random() * MILITARY_QUOTES.length)];

const initialWorkout = buildWorkout("Intermediate");

export const useWorkoutStore = create<WorkoutState>()(
  subscribeWithSelector((set, get) => ({
  difficulty: "Intermediate",
  theme: "dark",
  soundOn: true,
  workout: initialWorkout,
  exerciseIdx: 0,
  timeLeft: initialWorkout[0].duration,
  running: false,
  started: false,
  completed: false,
  totalCalories: 0,
  skippedCount: 0,
  quote: MILITARY_QUOTES[0],

  setDifficulty(d) {
    const w = buildWorkout(d);
    set({ difficulty: d, workout: w, exerciseIdx: 0, timeLeft: w[0].duration, running: false, started: false, completed: false, totalCalories: 0 });
  },

  setTheme(t) {
    set({ theme: t });
  },

  toggleSound() {
    set((s) => ({ soundOn: !s.soundOn }));
  },

  start() {
    const { exerciseIdx, workout, timeLeft } = get();
    set({ running: true, started: true, timeLeft: timeLeft || workout[exerciseIdx].duration });
  },

  pause() { set({ running: false }); },

  reset() {
    const { workout } = get();
    set({ running: false, started: false, completed: false, exerciseIdx: 0, timeLeft: workout[0].duration, totalCalories: 0, skippedCount: 0, quote: randomQuote() });
  },

  tick() {
    const { timeLeft, running, soundOn } = get();
    if (!running) return;
    if (timeLeft <= 4 && timeLeft > 1 && soundOn) playWarningBeep();
    if (timeLeft <= 1) { get().nextExercise(); }
    else { set({ timeLeft: timeLeft - 1 }); }
  },

  skip() { get().nextExercise(true); },

  nextExercise(skipped = false) {
    const { exerciseIdx, workout, totalCalories, skippedCount, timeLeft, soundOn } = get();
    const ex = workout[exerciseIdx];
    const timeSpent = skipped ? 0 : ex.duration - timeLeft;
    const earned = totalCalories + ex.calories * timeSpent;
    const newSkippedCount = skippedCount + (skipped ? 1 : 0);
    if (soundOn) playTransitionBeep();
    const next = exerciseIdx + 1;
    if (next >= workout.length) {
      console.log("Workout complete! Setting completed=true, saving...");
      const completion = parseFloat(((workout.length - newSkippedCount) / workout.length).toFixed(2));
      set({ running: false, completed: true, totalCalories: earned, skippedCount: newSkippedCount });

      // Save directly from store — no React lifecycle dependency
      const today = new Date().toISOString().split("T")[0];
      fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: today,
          difficulty: get().difficulty,
          calories: Math.round(earned),
          completion,
        }),
      })
        .then(async (res) => {
          const body = await res.json();
          console.log("Store save result:", res.status, JSON.stringify(body));
        })
        .catch((e) => console.error("Store save error:", e));

      return;
    }
    set({ exerciseIdx: next, timeLeft: workout[next].duration, totalCalories: earned, skippedCount: newSkippedCount });
  },
  }))
);
