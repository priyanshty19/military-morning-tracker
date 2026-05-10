"use client";

import { motion } from "framer-motion";
import { useWorkoutStore } from "@/store/workoutStore";
import { todayKey } from "@/lib/workout";

interface CelebrationProps {
  onReset: () => void;
}

/**
 * Full-screen celebration animation shown on workout completion.
 */
export function Celebration({ onReset }: CelebrationProps) {
  const history = useWorkoutStore((s) => s.history);
  const todayData = history[todayKey()];
  const totalWorkouts = Object.keys(history).length;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.93)" }}
    >
      <div className="text-center px-8 max-w-lg">
        {/* Medal */}
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ duration: 0.7, type: "spring", bounce: 0.4, delay: 0.1 }}
          className="text-8xl mb-6 select-none"
        >
          🎖️
        </motion.div>

        <motion.h1
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="text-5xl font-black mb-2 tracking-widest"
          style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}
        >
          MISSION COMPLETE
        </motion.h1>

        <motion.p
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="text-base font-mono mb-10"
          style={{ color: "rgba(255,255,255,0.45)" }}
        >
          Objective secured. Dismissed, soldier.
        </motion.p>

        {/* Stats */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.85 }}
          className="flex gap-8 justify-center mb-12"
        >
          {[
            { label: "CALORIES", value: todayData?.calories ?? 0, color: "#8B0000" },
            { label: "MINUTES",  value: "~15",                    color: "#6B8E23" },
            { label: "TOTAL",    value: totalWorkouts,             color: "#B8860B" },
          ].map(({ label, value, color }) => (
            <div key={label} className="text-center">
              <div
                className="text-4xl font-black"
                style={{ fontFamily: "'Oswald', sans-serif", color }}
              >
                {value}
              </div>
              <div className="text-xs font-mono mt-1" style={{ color: "rgba(255,255,255,0.35)" }}>
                {label}
              </div>
            </div>
          ))}
        </motion.div>

        {/* CTA */}
        <motion.button
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 1.05 }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.97 }}
          onClick={onReset}
          className="px-12 py-4 font-mono font-bold tracking-widest text-sm"
          style={{
            background: "#6B8E23",
            color: "#0a0a0a",
            borderRadius: 4,
            fontFamily: "'Rajdhani', sans-serif",
            fontSize: 15,
          }}
        >
          FALL IN TOMORROW
        </motion.button>
      </div>
    </motion.div>
  );
}
