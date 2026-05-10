import Link from "next/link";
import { SignedIn, SignedOut } from "@clerk/nextjs";

export default function LandingPage() {
  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "#0a0a0a", fontFamily: "'Rajdhani', sans-serif", color: "#f5f5f0" }}
    >
      {/* Grid texture */}
      <div className="fixed inset-0 pointer-events-none" style={{
        backgroundImage: `linear-gradient(rgba(107,142,35,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(107,142,35,0.04) 1px, transparent 1px)`,
        backgroundSize: "40px 40px",
      }} />

      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-5 max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🎖️</span>
          <span className="text-xl font-black tracking-widest" style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}>
            REVEILLE
          </span>
        </div>
        <div className="flex items-center gap-3">
          <SignedOut>
            <Link href="/sign-in" className="text-sm font-mono tracking-wider px-4 py-2 rounded transition-all hover:opacity-80"
              style={{ color: "rgba(255,255,255,0.5)", border: "1px solid rgba(255,255,255,0.1)" }}>
              SIGN IN
            </Link>
            <Link href="/sign-up" className="text-sm font-mono tracking-wider px-4 py-2 rounded transition-all hover:opacity-90"
              style={{ background: "#6B8E23", color: "#0a0a0a" }}>
              ENLIST
            </Link>
          </SignedOut>
          <SignedIn>
            <Link href="/dashboard" className="text-sm font-mono tracking-wider px-5 py-2 rounded"
              style={{ background: "#6B8E23", color: "#0a0a0a" }}>
              DASHBOARD →
            </Link>
          </SignedIn>
        </div>
      </nav>

      {/* Hero */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 py-16">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono tracking-widest mb-8"
          style={{ background: "rgba(107,142,35,0.12)", border: "1px solid rgba(107,142,35,0.35)", color: "#6B8E23" }}>
          ● 15-MINUTE DAILY PROTOCOL
        </div>

        <h1 className="text-7xl sm:text-9xl font-black tracking-widest mb-3 leading-none"
          style={{ fontFamily: "'Oswald', sans-serif" }}>
          FALL IN.
        </h1>
        <h2 className="text-3xl sm:text-5xl font-black tracking-widest mb-8"
          style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}>
          EXECUTE. REPEAT.
        </h2>

        <p className="text-lg max-w-lg mx-auto mb-12 leading-relaxed"
          style={{ color: "rgba(255,255,255,0.4)" }}>
          Military-grade morning workout protocol. Track your streak, own your day.
          No excuses. No equipment. Just discipline.
        </p>

        <SignedOut>
          <Link href="/sign-up"
            className="inline-block px-14 py-5 font-black text-xl tracking-widest transition-all hover:scale-105 active:scale-95 mb-4"
            style={{ fontFamily: "'Oswald', sans-serif", background: "#6B8E23", color: "#0a0a0a", borderRadius: 4 }}>
            BEGIN PROTOCOL
          </Link>
          <p className="text-xs font-mono" style={{ color: "rgba(255,255,255,0.2)" }}>
            Free. No credit card. Just commitment.
          </p>
        </SignedOut>
        <SignedIn>
          <Link href="/dashboard"
            className="inline-block px-14 py-5 font-black text-xl tracking-widest transition-all hover:scale-105"
            style={{ fontFamily: "'Oswald', sans-serif", background: "#6B8E23", color: "#0a0a0a", borderRadius: 4 }}>
            GO TO DASHBOARD →
          </Link>
        </SignedIn>

        {/* Stats */}
        <div className="flex gap-16 mt-20">
          {[{ v: "15", l: "MINUTES" }, { v: "28", l: "EXERCISES" }, { v: "5", l: "PHASES" }].map(({ v, l }) => (
            <div key={l} className="text-center">
              <div className="text-4xl font-black" style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}>{v}</div>
              <div className="text-xs font-mono mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>{l}</div>
            </div>
          ))}
        </div>
      </main>

      {/* Features */}
      <section className="relative z-10 max-w-5xl mx-auto w-full px-6 py-16"
        style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-10">
          {[
            { icon: "⚡", title: "REAL-TIME TIMER", desc: "Countdown ring with auto-advance and sound alerts on every transition." },
            { icon: "📊", title: "YOUR DASHBOARD", desc: "Streak, heatmap, calories — synced to your account across all devices." },
            { icon: "🎯", title: "3 DIFFICULTY MODES", desc: "Beginner, Intermediate, Advanced. Every duration scales with your level." },
          ].map(({ icon, title, desc }) => (
            <div key={title} className="flex flex-col gap-3">
              <span className="text-3xl">{icon}</span>
              <h3 className="font-black tracking-wider" style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}>{title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.35)" }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative z-10 text-center py-5 text-xs font-mono"
        style={{ color: "rgba(255,255,255,0.15)", borderTop: "1px solid rgba(255,255,255,0.04)" }}>
        REVEILLE — TRAIN HARD. FIGHT EASY.
      </footer>
    </div>
  );
}
