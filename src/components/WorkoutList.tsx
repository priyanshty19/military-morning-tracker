"use client";

import { useWorkoutStore } from "@/store/workoutStore";
import { PHASE_COLORS } from "@/lib/workout";

/** Collapsible full workout exercise list — Stitch table layout. */
export function WorkoutList() {
  const workout = useWorkoutStore((s) => s.workout);
  const exerciseIdx = useWorkoutStore((s) => s.exerciseIdx);
  const theme = useWorkoutStore((s) => s.theme);

  const isDark = theme === "dark";
  const cardBorder = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.1)";

  return (
    <details className="mb-6">
      <summary
        className="text-xs tracking-widest cursor-pointer py-2 select-none"
        style={{ fontFamily: "'JetBrains Mono', monospace", color: "#add461" }}
      >
        ▸ FULL MISSION BRIEFING ({workout.length} exercises)
      </summary>

      <div className="mt-3 overflow-hidden" style={{ border: `1px solid ${cardBorder}`, borderRadius: 2 }}>
        {/* Header row */}
        <div className="flex items-center px-3 sm:px-4 py-2" style={{ background: "#1c1b1b", borderBottom: `1px solid ${cardBorder}` }}>
          <div className="w-6 sm:w-7" />
          <div className="flex-grow text-xs uppercase" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#8e9380" }}>EXERCISE</div>
          <div className="w-14 text-right text-xs uppercase" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#8e9380" }}>TIME</div>
          <div className="hidden sm:block w-20 text-right text-xs uppercase" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#8e9380" }}>ENERGY</div>
        </div>

        {workout.map((ex, i) => {
          const phaseColor = PHASE_COLORS[ex.phase];
          const isActive = i === exerciseIdx;
          const isDone = i < exerciseIdx;

          return (
            <div
              key={ex.id}
              className="flex items-center px-3 sm:px-4 py-3 transition-colors"
              style={{
                background: isActive
                  ? "rgba(255,255,255,0.08)"
                  : isDone
                  ? "transparent"
                  : "transparent",
                borderBottom: `1px solid ${cardBorder}`,
                borderLeft: isActive ? `4px solid ${phaseColor.accent}` : "4px solid transparent",
                opacity: isDone ? 0.45 : 1,
              }}
            >
              {/* Status icon */}
              <div className="w-6 sm:w-7 flex items-center shrink-0">
                {isDone ? (
                  <span className="material-symbols-outlined" style={{ fontSize: 16, color: "#add461", fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                ) : isActive ? (
                  <span className="material-symbols-outlined animate-pulse" style={{ fontSize: 16, color: phaseColor.accent }}>radio_button_checked</span>
                ) : (
                  <div className="w-4 h-4 border" style={{ borderColor: "#444939" }} />
                )}
              </div>

              {/* Phase dot + name */}
              <div className="flex-grow flex items-center gap-2">
                <div className="w-2 h-2 shrink-0" style={{ background: phaseColor.accent, borderRadius: 0 }} />
                <span
                  className="font-bold uppercase"
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    fontSize: isActive ? 16 : 14,
                    color: isActive ? phaseColor.accent : isDark ? "#e5e2e1" : "#1a1a14",
                  }}
                >
                  {ex.name}
                </span>
              </div>

              {/* Duration */}
              <div className="w-14 text-right text-xs shrink-0" style={{ fontFamily: "'JetBrains Mono', monospace", color: isActive ? phaseColor.accent : "#8e9380" }}>
                {String(Math.floor(ex.duration / 60)).padStart(2, "0")}:{String(ex.duration % 60).padStart(2, "0")}
              </div>

              {/* Calories — hidden on mobile */}
              <div className="hidden sm:block w-20 text-right text-xs shrink-0" style={{ fontFamily: "'JetBrains Mono', monospace", color: isActive ? phaseColor.accent : "#8e9380" }}>
                {ex.calories > 0 ? `${ex.calories} KCAL` : "—"}
              </div>
            </div>
          );
        })}
      </div>
    </details>
  );
}
