"use client";

import { todayKey, PHASE_COLORS } from "@/lib/workout";
import type { WorkoutHistory } from "@/lib/workout";

interface CalendarHeatmapProps {
  history: WorkoutHistory;
}

const DAY_LABELS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/**
 * 6-week calendar heatmap showing workout completion.
 */
export function CalendarHeatmap({ history }: CalendarHeatmapProps) {
  const today = todayKey();
  const days: { key: string; data: WorkoutHistory[string] | null }[] = [];

  const now = new Date();
  for (let i = 41; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().split("T")[0];
    days.push({ key, data: history[key] || null });
  }

  return (
    <div>
      <p
        className="text-xs font-mono tracking-widest mb-3"
        style={{ color: "#6B8E23" }}
      >
        ACTIVITY LOG — 6 WEEKS
      </p>

      {/* Day labels */}
      <div className="grid gap-1 mb-1" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {DAY_LABELS.map((d) => (
          <div
            key={d}
            className="text-center text-xs font-mono"
            style={{ color: "rgba(255,255,255,0.25)" }}
          >
            {d}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid gap-1" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {days.map(({ key, data }) => (
          <div
            key={key}
            title={data ? `${key} — ${data.calories} kcal (${data.difficulty})` : key}
            className="rounded aspect-square transition-all duration-200 cursor-default hover:opacity-80"
            style={{
              background: data
                ? PHASE_COLORS["MAIN"].accent
                : "rgba(255,255,255,0.05)",
              opacity: data ? 1 : 0.5,
              border: key === today
                ? "1.5px solid #6B8E23"
                : "1px solid transparent",
            }}
          />
        ))}
      </div>
    </div>
  );
}
