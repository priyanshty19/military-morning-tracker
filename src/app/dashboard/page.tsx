"use client";

import { useEffect, useState, useCallback } from "react";
import { useUser, UserButton } from "@clerk/nextjs";
import { motion, AnimatePresence } from "framer-motion";
import { useWorkoutStore } from "@/store/workoutStore";
import { useTimer } from "@/hooks/useTimer";
import { ProgressRing } from "@/components/ProgressRing";
import { WorkoutList } from "@/components/WorkoutList";
import { Celebration } from "@/components/Celebration";
import { PHASE_COLORS, getStreak, todayKey, MILITARY_QUOTES, type Difficulty } from "@/lib/workout";
import type { DbWorkout } from "@/lib/supabase";

// ─── CALENDAR HEATMAP ────────────────────────────────────────────────────────

function completionColor(pct: number): string {
  // pct: 0.0–1.0 → rgba olive green, alpha from 0.15 (barely done) to 1.0 (fully done)
  const alpha = (0.15 + pct * 0.85).toFixed(2);
  return `rgba(173, 212, 97, ${alpha})`;
}

function CalendarHeatmap({ workouts }: { workouts: DbWorkout[] }) {
  const today = todayKey();
  const datesSet = new Set(workouts.map((w) => w.date));
  const calorieMap: Record<string, number> = {};
  const completionMap: Record<string, number> = {};
  workouts.forEach((w) => {
    calorieMap[w.date] = w.calories;
    completionMap[w.date] = w.completion ?? 1.0;
  });

  const days: { key: string; done: boolean; calories: number; completion: number }[] = [];
  const now = new Date();
  for (let i = 41; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().split("T")[0];
    days.push({ key, done: datesSet.has(key), calories: calorieMap[key] ?? 0, completion: completionMap[key] ?? 1.0 });
  }

  const firstDay = new Date(now);
  firstDay.setDate(now.getDate() - 41);
  const startOffset = firstDay.getDay(); // 0=Sun … 6=Sat

  return (
    <div>
      <p className="text-xs font-mono tracking-widest mb-3" style={{ color: "#add461" }}>
        ACTIVITY LOG — 6 WEEKS
      </p>
      <div className="grid gap-1 mb-1" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {["SUN","MON","TUE","WED","THU","FRI","SAT"].map((d) => (
          <div key={d} className="text-center text-xs font-mono" style={{ color: "rgba(255,255,255,0.2)" }}>{d}</div>
        ))}
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {Array.from({ length: startOffset }).map((_, i) => (
          <div key={`empty-${i}`} className="aspect-square" />
        ))}
        {days.map(({ key, done, calories, completion }) => (
          <div key={key}
            title={done ? `${key} — ${Math.round(completion * 100)}% complete · ${calories} kcal` : key}
            className="rounded aspect-square cursor-default hover:opacity-80 transition-opacity"
            style={{
              background: done ? completionColor(completion) : "rgba(255,255,255,0.05)",
              opacity: done ? 1 : 0.5,
              border: key === today ? "1.5px solid #add461" : "1px solid transparent",
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user } = useUser();

  // Randomize quote on client only — prevents SSR/client HTML mismatch
  useEffect(() => {
    useWorkoutStore.setState({
      quote: MILITARY_QUOTES[Math.floor(Math.random() * MILITARY_QUOTES.length)],
    });
  }, []);

  useTimer();

  const workout = useWorkoutStore((s) => s.workout);
  const exerciseIdx = useWorkoutStore((s) => s.exerciseIdx);
  const timeLeft = useWorkoutStore((s) => s.timeLeft);
  const running = useWorkoutStore((s) => s.running);
  const started = useWorkoutStore((s) => s.started);
  const completed = useWorkoutStore((s) => s.completed);
  const totalCalories = useWorkoutStore((s) => s.totalCalories);
  const quote = useWorkoutStore((s) => s.quote);
  const soundOn = useWorkoutStore((s) => s.soundOn);
  const theme = useWorkoutStore((s) => s.theme);
  const difficulty = useWorkoutStore((s) => s.difficulty);
  const setDifficulty = useWorkoutStore((s) => s.setDifficulty);
  const setTheme = useWorkoutStore((s) => s.setTheme);
  const toggleSound = useWorkoutStore((s) => s.toggleSound);
  const start = useWorkoutStore((s) => s.start);
  const pause = useWorkoutStore((s) => s.pause);
  const reset = useWorkoutStore((s) => s.reset);
  const skip = useWorkoutStore((s) => s.skip);

  // Workout history from Supabase
  const [workouts, setWorkouts] = useState<DbWorkout[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Ensure user exists in Supabase on first load
  useEffect(() => {
    if (!user) return;
    fetch("/api/user", { method: "POST" }).catch(console.error);
  }, [user]);

  // Load workout history from Supabase
  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/workouts");
      console.log("fetchHistory status:", res.status);
      const data = await res.json();
      console.log("fetchHistory data:", data);
      if (res.ok) {
        setWorkouts(Array.isArray(data) ? data : []);
      } else {
        console.error("fetchHistory error response:", data);
      }
    } catch (e) {
      console.error("fetchHistory exception:", e);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  // Save preferences to Supabase when they change
  useEffect(() => {
    if (!user) return;
    fetch("/api/user", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ difficulty, theme, sound_on: soundOn }),
    }).catch(console.error);
  }, [difficulty, theme, soundOn, user]);

  // Derived state
  const exercise = workout[exerciseIdx];
  const totalTime = workout.reduce((a, e) => a + e.duration, 0);
  const elapsed = workout.slice(0, exerciseIdx).reduce((a, e) => a + e.duration, 0)
    + (exercise.duration - timeLeft);
  const overallPct = Math.min(100, (elapsed / totalTime) * 100);
  const exercisePct = exercise.duration > 0
    ? ((exercise.duration - timeLeft) / exercise.duration) * 100 : 100;
  const phaseColor = PHASE_COLORS[exercise.phase];
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const runningCalories = Math.round(totalCalories + exercise.calories * (exercise.duration - timeLeft));

  // Build history map for streak calculation
  const safeWorkouts = Array.isArray(workouts) ? workouts : [];
  const historyMap = Object.fromEntries(
    safeWorkouts.map((w) => [
      w.date,
      { completed: true, calories: w.calories, difficulty: w.difficulty as Difficulty },
    ])
  );
  const streak = getStreak(historyMap);
  const totalWorkouts = safeWorkouts.length;

  const isDark = theme === "dark";
  const bg = isDark ? "#0a0a0a" : "#f0ede8";
  const card = isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.1)";
  const textPrimary = isDark ? "#f5f5f0" : "#1a1a14";
  const textMuted = isDark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)";

  return (
    <div className="min-h-screen" style={{ background: bg, color: textPrimary, fontFamily: "'Rajdhani', sans-serif", transition: "background 0.3s" }}>
      {/* Grid texture */}
      <div className="fixed inset-0 pointer-events-none" style={{
        backgroundImage: `linear-gradient(${isDark ? "rgba(107,142,35,0.03)" : "rgba(107,142,35,0.06)"} 1px, transparent 1px), linear-gradient(90deg, ${isDark ? "rgba(107,142,35,0.03)" : "rgba(107,142,35,0.06)"} 1px, transparent 1px)`,
        backgroundSize: "40px 40px",
      }} />

      {/* Celebration */}
      <AnimatePresence>
        {completed && (
          <Celebration onReset={() => {
            reset();
            fetchHistory();
          }} />
        )}
      </AnimatePresence>

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-6 pb-24">

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full transition-all duration-500"
                style={{ background: running ? "#add461" : started ? "#B8860B" : "rgba(255,255,255,0.2)", boxShadow: running ? "0 0 10px #add461" : "none" }} />
              <span className="text-xs font-mono tracking-widest" style={{ color: textMuted }}>
                {running ? "ACTIVE" : started ? "PAUSED" : "STANDBY"}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xl">🎖️</span>
              <h1 className="text-xl font-black tracking-widest" style={{ fontFamily: "'Oswald', sans-serif" }}>
                REVEILLE
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Greeting */}
            <span className="text-xs font-mono hidden sm:block" style={{ color: textMuted }}>
              {user?.firstName?.toUpperCase() ?? "SOLDIER"}
            </span>
            <button onClick={toggleSound}
              className="w-9 h-9 rounded flex items-center justify-center text-sm transition-all hover:scale-105"
              style={{ background: card, border: `1px solid ${cardBorder}` }}>
              {soundOn ? "🔊" : "🔇"}
            </button>
            <button onClick={() => setTheme(isDark ? "light" : "dark")}
              className="w-9 h-9 rounded flex items-center justify-center text-sm transition-all hover:scale-105"
              style={{ background: card, border: `1px solid ${cardBorder}` }}>
              {isDark ? "☀️" : "🌑"}
            </button>
            {/* Clerk user button — handles sign out */}
            <UserButton afterSignOutUrl="/" />
          </div>
        </div>

        {/* ── QUOTE ──────────────────────────────────────────────────── */}
        <motion.div key={quote} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="mb-6 px-4 py-3 rounded"
          style={{ background: card, border: `1px solid ${cardBorder}`, borderLeft: "3px solid #add461" }}>
          <p className="text-sm font-mono italic" style={{ color: textMuted }}>"{quote}"</p>
        </motion.div>

        {/* ── DIFFICULTY ─────────────────────────────────────────────── */}
        <div className="flex gap-2 mb-6">
          {(["Beginner", "Intermediate", "Advanced"] as const).map((d) => (
            <button key={d}
              onClick={() => !started && setDifficulty(d)}
              className="flex-1 py-2 rounded text-xs font-mono font-bold tracking-wider transition-all duration-200"
              style={{
                background: difficulty === d ? "#add461" : card,
                color: difficulty === d ? "#0a0a0a" : textMuted,
                border: `1px solid ${difficulty === d ? "#add461" : cardBorder}`,
                opacity: started && difficulty !== d ? 0.4 : 1,
                cursor: started ? "not-allowed" : "pointer",
              }}>
              {d.toUpperCase()}
            </button>
          ))}
        </div>

        {/* ── EXERCISE CARD ──────────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          <motion.div key={exerciseIdx}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="relative rounded-lg overflow-hidden pt-8 pb-6 px-6 mb-4"
            style={{ background: exercise.isRest ? (isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)") : phaseColor.bg, border: `1px solid ${phaseColor.accent}30` }}>

            {/* Phase badge — solid top strip */}
            <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-1"
              style={{ background: phaseColor.accent }}>
              <span className="text-xs font-bold tracking-widest" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#0a0a0a" }}>
                PHASE: {exercise.phase}
              </span>
              <span className="text-xs font-bold" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#0a0a0a" }}>
                {exerciseIdx + 1} / {workout.length}
              </span>
            </div>
            <div className="mt-6" />

            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <ProgressRing radius={68} stroke={6} progress={exercisePct}
                color={exercise.isRest ? "rgba(255,255,255,0.15)" : phaseColor.accent}>
                <div className="text-center">
                  <div className="font-black" style={{ fontFamily: "'Oswald', sans-serif", fontSize: 34, color: exercise.isRest ? textMuted : phaseColor.accent, lineHeight: 1 }}>
                    {String(mins).padStart(2,"0")}:{String(secs).padStart(2,"0")}
                  </div>
                  <div className="text-xs font-mono mt-1" style={{ color: textMuted }}>
                    {timeLeft <= 3 && running ? "⚡ NEXT" : "LEFT"}
                  </div>
                </div>
              </ProgressRing>

              <div className="flex-1 text-center sm:text-left">
                <h2 className="text-2xl sm:text-3xl font-black tracking-wide mb-1"
                  style={{ fontFamily: "'Oswald', sans-serif", color: exercise.isRest ? textMuted : textPrimary }}>
                  {exercise.isRest ? "REST" : exercise.name.toUpperCase()}
                </h2>
                <p className="text-sm font-mono mb-3" style={{ color: textMuted }}>{exercise.desc}</p>
                {exerciseIdx + 1 < workout.length && (
                  <div className="text-xs font-mono" style={{ color: textMuted }}>
                    NEXT → <span style={{ color: phaseColor.accent }}>{workout[exerciseIdx + 1].name.toUpperCase()}</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* ── OVERALL PROGRESS ───────────────────────────────────────── */}
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono mb-2" style={{ color: textMuted }}>
            <span>TOTAL PROGRESS</span><span>{Math.round(overallPct)}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)" }}>
            <motion.div className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, #add461, ${phaseColor.accent})` }}
              animate={{ width: `${overallPct}%` }} transition={{ duration: 0.5 }} />
          </div>
        </div>

        {/* ── CONTROLS ───────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-3 mb-6">
          {!running ? (
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={() => {
            start();
          }}
              className="flex-1 basis-full sm:basis-auto py-4 rounded font-black text-lg tracking-widest"
              style={{ fontFamily: "'Oswald', sans-serif", background: "#add461", color: "#243600" }}>
              {started ? "▶ RESUME" : "▶ EXECUTE"}
            </motion.button>
          ) : (
            <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={pause}
              className="flex-1 basis-full sm:basis-auto py-4 rounded font-black text-lg tracking-widest"
              style={{ fontFamily: "'Oswald', sans-serif", background: "#B8860B", color: "#0a0a0a" }}>
              ⏸ PAUSE
            </motion.button>
          )}
          <motion.button whileHover={{ opacity: 0.8 }} whileTap={{ scale: 0.97 }} onClick={skip}
            className="flex items-center gap-1 px-3 py-4 text-sm tracking-widest transition-opacity"
            style={{ fontFamily: "'JetBrains Mono', monospace", color: textMuted, background: "transparent", border: "none" }}>
            SKIP <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_forward</span>
          </motion.button>
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={reset}
            className="px-5 py-4 rounded font-bold text-sm tracking-widest"
            style={{ background: card, color: textMuted, border: `1px solid ${cardBorder}` }}>
            ↺
          </motion.button>
        </div>

        {/* ── STATS ──────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: "CALORIES",  value: runningCalories, sub: "kcal",     color: "#8B0000" },
            { label: "WORKOUTS",  value: totalWorkouts,   sub: "total",    color: "#add461" },
            { label: "STREAK",    value: streak,          sub: "days 🔥",  color: "#B8860B" },
          ].map(({ label, value, sub, color }) => (
            <div key={label} className="rounded p-3 text-center" style={{ background: card, border: `1px solid ${cardBorder}` }}>
              <div className="text-2xl font-black" style={{ fontFamily: "'Oswald', sans-serif", color }}>{value}</div>
              <div className="text-xs font-mono" style={{ color: textMuted }}>{label}</div>
              <div className="text-xs font-mono" style={{ color: `${color}70` }}>{sub}</div>
            </div>
          ))}
        </div>

        {/* ── WORKOUT LIST ───────────────────────────────────────────── */}
        <WorkoutList />

        {/* ── HEATMAP ────────────────────────────────────────────────── */}
        <div className="rounded-lg p-5" style={{ background: card, border: `1px solid ${cardBorder}` }}>
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="font-bold tracking-widest leading-none" style={{ fontFamily: "'Oswald', sans-serif", fontSize: 22, color: "#e5e2e1" }}>FIELD RECORD</h2>
              <p className="text-xs mt-1 uppercase" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#c4c9b4" }}>{totalWorkouts} missions completed</p>
            </div>
            <div className="text-right">
              <div className="flex items-center justify-end gap-1">
                <span className="font-black leading-none" style={{ fontFamily: "'Oswald', sans-serif", fontSize: 44, color: "#add461" }}>{streak}</span>
                <span className="material-symbols-outlined" style={{ fontSize: 30, color: "#add461", fontVariationSettings: "'FILL' 1" }}>local_fire_department</span>
              </div>
              <p className="text-xs font-bold uppercase tracking-wider" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#add461" }}>DAY STREAK</p>
            </div>
          </div>
          {loadingHistory ? (
            <div className="text-xs font-mono text-center py-2" style={{ color: textMuted }}>
              LOADING INTEL...
            </div>
          ) : (
            <CalendarHeatmap workouts={safeWorkouts} />
          )}

          {/* Completion legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <span className="text-xs uppercase" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#c4c9b4", fontSize: 10 }}>Efficiency Level</span>
            <div className="flex flex-wrap items-center gap-2">
              {[{ pct: "0%", bg: "rgba(255,255,255,0.05)" }, { pct: "25%", bg: "rgba(173,212,97,0.36)" }, { pct: "50%", bg: "rgba(173,212,97,0.58)" }, { pct: "75%", bg: "rgba(173,212,97,0.79)" }, { pct: "100%", bg: "#add461" }].map(({ pct, bg }) => (
                <div key={pct} className="flex items-center gap-1">
                  <div className="w-2 h-2" style={{ background: bg }} />
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "rgba(196,201,180,0.6)" }}>{pct}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
