import type { WorkoutHistory, Difficulty, Theme } from "./workout";

export interface AppSettings {
  difficulty: Difficulty;
  theme: Theme;
  soundOn: boolean;
}

const HISTORY_KEY = "mmt_history";
const SETTINGS_KEY = "mmt_settings";

export function loadHistory(): WorkoutHistory {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveHistory(history: WorkoutHistory): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

export function loadSettings(): Partial<AppSettings> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
