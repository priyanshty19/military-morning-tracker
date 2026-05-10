import { useEffect } from "react";
import { useWorkoutStore } from "@/store/workoutStore";

/**
 * Drives the workout countdown timer.
 * Calls store.tick() every second when running.
 */
export function useTimer() {
  const running = useWorkoutStore((s) => s.running);
  const tick = useWorkoutStore((s) => s.tick);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [running, tick]);
}
