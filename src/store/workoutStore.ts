import { create } from "zustand";
import {
  buildWorkout,
  MILITARY_QUOTES,
  todayKey,
  type Difficulty,
  type Theme,
  type Exercise,
  type WorkoutHistory,
} from "@/lib/workout";
import { loadHistory, loadSettings, saveHistory, saveSettings } from "@/lib/storage";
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

  // Stats
  history: WorkoutHistory;
  totalCalories: number;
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
  nextExercise: () => void;
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

const randomQuote = () => MILITARY_QUOTES[Math.floor(Math.random() * MILITARY_QUOTES.length)];

// ─── STORE ────────────────────────────────────────────────────────────────────

const savedSettings = loadSettings();
const initialDifficulty: Difficulty = savedSettings.difficulty || "Intermediate";
const initialWorkout = buildWorkout(initialDifficulty);

export const useWorkoutStore = create<WorkoutState>((set, get) => ({
  // Settings (hydrated from localStorage)
  difficulty: initialDifficulty,
  theme: savedSettings.theme || "dark",
  soundOn: savedSettings.soundOn !== undefined ? savedSettings.soundOn : true,

  // Workout state
  workout: initialWorkout,
  exerciseIdx: 0,
  timeLeft: initialWorkout[0].duration,
  running: false,
  started: false,
  completed: false,

  // Stats
  history: loadHistory(),
  totalCalories: 0,
  quote: randomQuote(),

  // ─── SETTINGS ACTIONS ──────────────────────────────────────────────────────

  setDifficulty(d) {
    const w = buildWorkout(d);
    set({ difficulty: d, workout: w, exerciseIdx: 0, timeLeft: w[0].duration, running: false, started: false, completed: false, totalCalories: 0 });
    saveSettings({ difficulty: d, theme: get().theme, soundOn: get().soundOn });
  },

  setTheme(t) {
    set({ theme: t });
    saveSettings({ difficulty: get().difficulty, theme: t, soundOn: get().soundOn });
    // Apply dark class to html element
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", t === "dark");
    }
  },

  toggleSound() {
    const soundOn = !get().soundOn;
    set({ soundOn });
    saveSettings({ difficulty: get().difficulty, theme: get().theme, soundOn });
  },

  // ─── WORKOUT ACTIONS ───────────────────────────────────────────────────────

  start() {
    const { started, exerciseIdx, workout, timeLeft } = get();
    set({ running: true, started: true, timeLeft: timeLeft || workout[exerciseIdx].duration });
  },

  pause() {
    set({ running: false });
  },

  reset() {
    const { workout } = get();
    set({
      running: false, started: false, completed: false,
      exerciseIdx: 0, timeLeft: workout[0].duration,
      totalCalories: 0, quote: randomQuote(),
    });
  },

  /** Called every second by the timer hook */
  tick() {
    const { timeLeft, running, soundOn } = get();
    if (!running) return;

    // Last 3 seconds warning
    if (timeLeft <= 4 && timeLeft > 1 && soundOn) {
      playWarningBeep();
    }

    if (timeLeft <= 1) {
      get().nextExercise();
    } else {
      set({ timeLeft: timeLeft - 1 });
    }
  },

  skip() {
    get().nextExercise();
  },

  nextExercise() {
    const { exerciseIdx, workout, totalCalories, soundOn, difficulty } = get();
    const ex = workout[exerciseIdx];
    const earnedCalories = totalCalories + ex.calories * ex.duration;

    if (soundOn) playTransitionBeep();

    const next = exerciseIdx + 1;

    if (next >= workout.length) {
      // Workout complete!
      const history = loadHistory();
      history[todayKey()] = {
        completed: true,
        calories: Math.round(earnedCalories),
        difficulty,
      };
      saveHistory(history);
      set({ running: false, completed: true, history, totalCalories: earnedCalories });
      return;
    }

    set({
      exerciseIdx: next,
      timeLeft: workout[next].duration,
      totalCalories: earnedCalories,
    });
  },
}));
