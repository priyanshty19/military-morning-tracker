"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useWorkoutStore } from "@/store/workoutStore";
import { useTimer } from "@/hooks/useTimer";
import { ProgressRing } from "@/components/ProgressRing";
import { CalendarHeatmap } from "@/components/CalendarHeatmap";
import { WorkoutList } from "@/components/WorkoutList";
import { Celebration } from "@/components/Celebration";
import { PHASE_COLORS, getStreak } from "@/lib/workout";

export default function Home() {
  // Wire up the timer
  useTimer();

  const {
    workout, exerciseIdx, timeLeft, running, started, completed,
    history, totalCalories, quote, soundOn, theme,
    setDifficulty, setTheme, toggleSound, start, pause, reset, skip,
    difficulty,
  } = useWorkoutStore();

  const exercise = workout[exerciseIdx];
  const totalTime = workout.reduce((a, e) => a + e.duration, 0);
  const elapsed = workout.slice(0, exerciseIdx).reduce((a, e) => a + e.duration, 0)
    + (exercise.duration - timeLeft);
  const overallPct = Math.min(100, (elapsed / totalTime) * 100);
  const exercisePct = exercise.duration > 0
    ? ((exercise.duration - timeLeft) / exercise.duration) * 100
    : 100;
  const phaseColor = PHASE_COLORS[exercise.phase];

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const runningCalories = Math.round(
    totalCalories + exercise.calories * (exercise.duration - timeLeft)
  );
  const totalWorkouts = Object.keys(history).length;
  const streak = getStreak(history);

  const isDark = theme === "dark";
  const bg = isDark ? "#0a0a0a" : "#f0ede8";
  const card = isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.1)";
  const textPrimary = isDark ? "#f5f5f0" : "#1a1a14";
  const textMuted = isDark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)";

  // Apply theme class to root
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  return (
    <div
      className="min-h-screen"
      style={{
        background: bg,
        color: textPrimary,
        fontFamily: "'Rajdhani', sans-serif",
        transition: "background 0.3s, color 0.3s",
      }}
    >
      {/* Grid texture overlay */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(${isDark ? "rgba(107,142,35,0.03)" : "rgba(107,142,35,0.07)"} 1px, transparent 1px),
            linear-gradient(90deg, ${isDark ? "rgba(107,142,35,0.03)" : "rgba(107,142,35,0.07)"} 1px, transparent 1px)
          `,
          backgroundSize: "40px 40px",
        }}
      />

      {/* Celebration overlay */}
      <AnimatePresence>
        {completed && <Celebration onReset={reset} />}
      </AnimatePresence>

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-6 pb-24">

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div
                className="w-2 h-2 rounded-full transition-all duration-500"
                style={{
                  background: running ? "#6B8E23" : started ? "#B8860B" : "rgba(255,255,255,0.2)",
                  boxShadow: running ? "0 0 10px #6B8E23" : "none",
                }}
              />
              <span className="text-xs font-mono tracking-widest" style={{ color: textMuted }}>
                {running ? "ACTIVE" : started ? "PAUSED" : "STANDBY"}
              </span>
            </div>
            <h1
              className="text-2xl font-black tracking-widest"
              style={{ fontFamily: "'Oswald', sans-serif" }}
            >
              MORNING PROTOCOL
            </h1>
          </div>

          {/* Header controls */}
          <div className="flex gap-2 items-center">
            <button
              onClick={toggleSound}
              className="w-9 h-9 rounded flex items-center justify-center text-base transition-all hover:scale-105"
              style={{ background: card, border: `1px solid ${cardBorder}` }}
              title={soundOn ? "Mute sound" : "Enable sound"}
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="w-9 h-9 rounded flex items-center justify-center text-base transition-all hover:scale-105"
              style={{ background: card, border: `1px solid ${cardBorder}` }}
              title="Toggle theme"
            >
              {isDark ? "☀️" : "🌑"}
            </button>
          </div>
        </div>

        {/* ── MOTIVATIONAL QUOTE ──────────────────────────────────────── */}
        <motion.div
          key={quote}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 px-4 py-3 rounded"
          style={{
            background: card,
            border: `1px solid ${cardBorder}`,
            borderLeft: "3px solid #6B8E23",
          }}
        >
          <p className="text-sm font-mono italic" style={{ color: textMuted }}>
            "{quote}"
          </p>
        </motion.div>

        {/* ── DIFFICULTY ──────────────────────────────────────────────── */}
        <div className="flex gap-2 mb-6">
          {(["Beginner", "Intermediate", "Advanced"] as const).map((d) => (
            <button
              key={d}
              onClick={() => !started && setDifficulty(d)}
              className="flex-1 py-2 rounded text-xs font-mono font-bold tracking-wider transition-all duration-200 hover:scale-[1.02]"
              style={{
                background: difficulty === d ? "#6B8E23" : card,
                color: difficulty === d ? "#0a0a0a" : textMuted,
                border: `1px solid ${difficulty === d ? "#6B8E23" : cardBorder}`,
                opacity: started && difficulty !== d ? 0.4 : 1,
                cursor: started ? "not-allowed" : "pointer",
              }}
              title={started ? "Reset workout to change difficulty" : undefined}
            >
              {d.toUpperCase()}
            </button>
          ))}
        </div>

        {/* ── MAIN EXERCISE CARD ──────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          <motion.div
            key={exerciseIdx}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="rounded-lg p-6 mb-4 relative overflow-hidden"
            style={{
              background: exercise.isRest
                ? isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)"
                : phaseColor.bg,
              border: `1px solid ${phaseColor.accent}30`,
            }}
          >
            {/* Phase badge + counter */}
            <div className="flex items-center justify-between mb-6">
              <span
                className="px-3 py-1 rounded-full text-xs font-mono font-bold tracking-widest"
                style={{
                  background: phaseColor.bg,
                  color: phaseColor.accent,
                  border: `1px solid ${phaseColor.accent}40`,
                }}
              >
                {exercise.phase}
              </span>
              <span className="text-xs font-mono" style={{ color: textMuted }}>
                {exerciseIdx + 1} / {workout.length}
              </span>
            </div>

            <div className="flex items-center gap-6 sm:gap-10">
              {/* Timer ring */}
              <ProgressRing
                radius={68}
                stroke={6}
                progress={exercisePct}
                color={exercise.isRest ? "rgba(255,255,255,0.15)" : phaseColor.accent}
              >
                <div className="text-center">
                  <div
                    className="font-black"
                    style={{
                      fontFamily: "'Oswald', sans-serif",
                      fontSize: 34,
                      color: exercise.isRest ? textMuted : phaseColor.accent,
                      lineHeight: 1,
                    }}
                  >
                    {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                  </div>
                  <div className="text-xs font-mono mt-1" style={{ color: textMuted }}>
                    {timeLeft <= 3 && running ? "⚡ NEXT" : "LEFT"}
                  </div>
                </div>
              </ProgressRing>

              {/* Exercise info */}
              <div className="flex-1 min-w-0">
                <h2
                  className="text-2xl sm:text-3xl font-black tracking-wide mb-1 leading-tight"
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    color: exercise.isRest ? textMuted : textPrimary,
                  }}
                >
                  {exercise.isRest ? "REST" : exercise.name.toUpperCase()}
                </h2>
                <p className="text-sm font-mono mb-4" style={{ color: textMuted }}>
                  {exercise.desc}
                </p>

                {/* Next exercise preview */}
                {exerciseIdx + 1 < workout.length && (
                  <div className="text-xs font-mono" style={{ color: textMuted }}>
                    NEXT →{" "}
                    <span style={{ color: phaseColor.accent }}>
                      {workout[exerciseIdx + 1].name.toUpperCase()}
                    </span>{" "}
                    <span style={{ color: textMuted }}>
                      ({workout[exerciseIdx + 1].duration}s)
                    </span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* ── OVERALL PROGRESS BAR ────────────────────────────────────── */}
        <div className="mb-6">
          <div
            className="flex justify-between text-xs font-mono mb-2"
            style={{ color: textMuted }}
          >
            <span>TOTAL PROGRESS</span>
            <span>{Math.round(overallPct)}%</span>
          </div>
          <div
            className="h-2 rounded-full overflow-hidden"
            style={{ background: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)" }}
          >
            <motion.div
              className="h-full rounded-full"
              style={{ background: `linear-gradient(90deg, #6B8E23, ${phaseColor.accent})` }}
              animate={{ width: `${overallPct}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>

        {/* ── CONTROLS ───────────────────────────────────────────────── */}
        <div className="flex gap-3 mb-6">
          {!running ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={start}
              className="flex-1 py-4 rounded font-black text-lg tracking-widest"
              style={{
                fontFamily: "'Oswald', sans-serif",
                background: "#6B8E23",
                color: "#0a0a0a",
              }}
            >
              {started ? "▶ RESUME" : "▶ EXECUTE"}
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={pause}
              className="flex-1 py-4 rounded font-black text-lg tracking-widest"
              style={{ fontFamily: "'Oswald', sans-serif", background: "#B8860B", color: "#0a0a0a" }}
            >
              ⏸ PAUSE
            </motion.button>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={skip}
            className="px-5 py-4 rounded font-bold text-sm tracking-widest"
            style={{ background: card, color: textMuted, border: `1px solid ${cardBorder}` }}
            title="Skip to next exercise"
          >
            SKIP →
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={reset}
            className="px-5 py-4 rounded font-bold text-sm tracking-widest"
            style={{ background: card, color: textMuted, border: `1px solid ${cardBorder}` }}
            title="Reset workout"
          >
            ↺
          </motion.button>
        </div>

        {/* ── STATS ROW ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: "CALORIES",  value: runningCalories, suffix: "kcal", color: "#8B0000" },
            { label: "WORKOUTS",  value: totalWorkouts,   suffix: "done", color: "#6B8E23" },
            { label: "STREAK",    value: streak,          suffix: "days 🔥", color: "#B8860B" },
          ].map(({ label, value, suffix, color }) => (
            <div
              key={label}
              className="rounded p-3 text-center"
              style={{ background: card, border: `1px solid ${cardBorder}` }}
            >
              <div
                className="text-2xl font-black"
                style={{ fontFamily: "'Oswald', sans-serif", color }}
              >
                {value}
              </div>
              <div className="text-xs font-mono leading-tight" style={{ color: textMuted }}>
                {label}
              </div>
              <div className="text-xs font-mono" style={{ color: `${color}80` }}>
                {suffix}
              </div>
            </div>
          ))}
        </div>

        {/* ── WORKOUT LIST ────────────────────────────────────────────── */}
        <WorkoutList />

        {/* ── HEATMAP CARD ────────────────────────────────────────────── */}
        <div
          className="rounded-lg p-5"
          style={{ background: card, border: `1px solid ${cardBorder}` }}
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <p className="text-xs font-mono tracking-widest mb-1" style={{ color: "#6B8E23" }}>
                FIELD RECORD
              </p>
              <p className="text-xs font-mono" style={{ color: textMuted }}>
                {totalWorkouts} missions completed
              </p>
            </div>
            <div className="text-center">
              <div
                className="text-4xl font-black"
                style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}
              >
                {streak}
              </div>
              <div className="text-xs font-mono" style={{ color: textMuted }}>
                DAY STREAK 🔥
              </div>
            </div>
          </div>
          <CalendarHeatmap history={history} />
        </div>

      </div>
    </div>
  );
}
