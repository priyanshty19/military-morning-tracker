"use client";

import { useWorkoutStore } from "@/store/workoutStore";
import { PHASE_COLORS } from "@/lib/workout";

/** Collapsible full workout exercise list with live progress highlighting. */
export function WorkoutList() {
  const workout = useWorkoutStore((s) => s.workout);
  const exerciseIdx = useWorkoutStore((s) => s.exerciseIdx);
  const theme = useWorkoutStore((s) => s.theme);

  const isDark = theme === "dark";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.1)";
  const textPrimary = isDark ? "#f5f5f0" : "#1a1a14";
  const textMuted = isDark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)";

  return (
    <details className="mb-6">
      <summary
        className="text-xs font-mono tracking-widest cursor-pointer py-2 select-none"
        style={{ color: "#6B8E23" }}
      >
        ▸ FULL MISSION BRIEFING ({workout.length} exercises)
      </summary>

      <div
        className="mt-3 rounded overflow-hidden"
        style={{ border: `1px solid ${cardBorder}` }}
      >
        {workout.map((ex, i) => {
          const phaseColor = PHASE_COLORS[ex.phase];
          const isActive = i === exerciseIdx;
          const isDone = i < exerciseIdx;

          return (
            <div
              key={ex.id}
              className="flex items-center justify-between px-3 py-2 text-sm transition-colors duration-300"
              style={{
                background: isActive
                  ? phaseColor.bg
                  : isDone
                  ? isDark ? "rgba(107,142,35,0.05)" : "rgba(107,142,35,0.08)"
                  : "transparent",
                borderBottom: `1px solid ${cardBorder}`,
                opacity: isDone ? 0.5 : 1,
              }}
            >
              {/* Left: index + name */}
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono w-5 text-right" style={{ color: textMuted }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: 14 }}>
                  {isDone ? "✓ " : isActive ? "→ " : ""}
                </span>
                <span
                  className="font-bold"
                  style={{
                    color: isActive ? phaseColor.accent : textPrimary,
                    fontFamily: "'Rajdhani', sans-serif",
                  }}
                >
                  {ex.name}
                </span>
              </div>

              {/* Right: phase + duration */}
              <div className="flex items-center gap-2">
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-mono font-bold tracking-wider"
                  style={{
                    background: phaseColor.bg,
                    color: phaseColor.accent,
                    border: `1px solid ${phaseColor.accent}40`,
                  }}
                >
                  {ex.phase}
                </span>
                <span className="text-xs font-mono" style={{ color: textMuted }}>
                  {ex.duration}s
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </details>
  );
}
