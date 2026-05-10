# 🎖️ Military Morning Tracker

> A premium military-aesthetic fitness productivity app for daily 15-minute morning workouts.

![Military Morning Tracker](https://img.shields.io/badge/Next.js-14-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38bdf8?style=flat-square&logo=tailwindcss)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-11-FF0055?style=flat-square)

---

## ✨ Features

- **15-minute structured workout** with 5 phases: Warm-Up → Main → Conditioning → Core → Cooldown
- **Real-time countdown timer** with circular progress ring animation
- **3 difficulty modes**: Beginner (0.7×), Intermediate (1.0×), Advanced (1.4×)
- **Sound system**: Web Audio API beeps on transitions and 3-second warnings
- **Workout history** stored in localStorage with 6-week calendar heatmap
- **Day streak counter** tracking consecutive workout days
- **Calorie estimation** updating in real-time during workout
- **Skip + Pause + Reset** controls
- **Dark / Light theme** toggle
- **Mission complete celebration** animation on workout completion
- **Full exercise list** with live progress tracking
- **Mobile-first** responsive design

---

## 🏗️ Tech Stack

| Tool | Purpose |
|------|---------|
| **Next.js 14** (App Router) | Framework |
| **TypeScript** | Type safety |
| **Tailwind CSS** | Styling |
| **Framer Motion** | Animations |
| **Zustand** | State management |
| **Web Audio API** | Sound effects |
| **localStorage** | Workout history persistence |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm / yarn / pnpm

### Installation

```bash
# 1. Clone or extract the project
cd military-morning-tracker

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev

# 4. Open in browser
open http://localhost:3000
```

### Production Build

```bash
npm run build
npm start
```

---

## 📁 Project Structure

```
src/
├── app/
│   ├── layout.tsx          # Root layout with Google Fonts
│   ├── page.tsx            # Main dashboard page
│   └── globals.css         # Global styles + Tailwind
├── components/
│   ├── ProgressRing.tsx    # SVG circular timer ring
│   ├── CalendarHeatmap.tsx # 6-week activity heatmap
│   ├── WorkoutList.tsx     # Collapsible exercise list
│   └── Celebration.tsx     # Completion overlay animation
├── hooks/
│   └── useTimer.ts         # Interval-based countdown hook
├── lib/
│   ├── workout.ts          # Exercise data + types + helpers
│   ├── audio.ts            # Web Audio API beep functions
│   └── storage.ts          # localStorage read/write helpers
└── store/
    └── workoutStore.ts     # Zustand global state store
```

---

## 🏋️ Workout Structure

| Phase | Duration | Exercises |
|-------|----------|-----------|
| **WARM-UP** | 2 min | Jumping Jacks, Arm Circles, High Knees, Hip Rotations |
| **MAIN** | 6 min | Push-Ups, Squats, Mountain Climbers, Plank, Burpees, Jump Squats |
| **CONDITIONING** | 3.5 min | Jog in Place, High Knees, Shadow Boxing |
| **CORE** | 3 min | Bicycle Crunches, Leg Raises, Plank Hold |
| **COOLDOWN** | 1 min | Stretch & Breathe |

> Durations scale with difficulty multiplier: Beginner 0.7×, Intermediate 1.0×, Advanced 1.4×

---

## 🎨 Design System

| Token | Value |
|-------|-------|
| Background | `#0a0a0a` (dark) / `#f0ede8` (light) |
| Olive Accent | `#6B8E23` |
| Danger Red | `#8B0000` |
| Amber | `#B8860B` |
| Forest Green | `#2E8B57` |
| Steel Blue | `#4682B4` |
| Display Font | Oswald (900 weight) |
| Body Font | Rajdhani |

---

## 🔧 Customization

### Add exercises
Edit `src/lib/workout.ts` → `buildWorkout()` function

### Change difficulty multipliers
Edit `MULTIPLIERS` object in `src/lib/workout.ts`

### Add motivational quotes
Edit `MILITARY_QUOTES` array in `src/lib/workout.ts`

### Modify sounds
Edit `src/lib/audio.ts` — change frequency, duration, volume

---

## 📱 Browser Support

Works in all modern browsers supporting:
- Web Audio API (for beep sounds)
- CSS Grid + Flexbox
- localStorage
- ES2020+

---

*Built with discipline. Train hard. Fight easy.*
