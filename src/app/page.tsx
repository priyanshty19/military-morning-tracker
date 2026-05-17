import Link from "next/link";
import { SignedIn, SignedOut } from "@clerk/nextjs";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#0a0a0a", color: "#e5e2e1", backgroundImage: "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)", backgroundSize: "40px 40px" }}>

      {/* Nav */}
      <header className="fixed top-0 z-50 w-full border-b" style={{ background: "#0a0a0a", borderColor: "#444939" }}>
        <div className="flex justify-between items-center w-full px-4 sm:px-8 py-2 max-w-6xl mx-auto h-16">
          <span className="text-2xl font-bold tracking-widest" style={{ fontFamily: "'Oswald', sans-serif", color: "#add461" }}>
            🎖️ REVEILLE
          </span>
          <div className="flex items-center gap-3">
            <SignedOut>
              <Link href="/sign-in"
                className="text-sm px-4 py-2 border transition-colors hover:opacity-80"
                style={{ fontFamily: "'JetBrains Mono', monospace", color: "#add461", borderColor: "#add461", borderRadius: 2 }}>
                SIGN IN
              </Link>
              <Link href="/sign-up"
                className="text-sm font-bold px-4 py-2 transition-all hover:opacity-90 active:scale-95"
                style={{ fontFamily: "'JetBrains Mono', monospace", background: "#add461", color: "#243600", borderRadius: 2 }}>
                ENLIST
              </Link>
            </SignedOut>
            <SignedIn>
              <Link href="/dashboard"
                className="text-sm font-bold px-5 py-2"
                style={{ fontFamily: "'JetBrains Mono', monospace", background: "#add461", color: "#243600", borderRadius: 2 }}>
                DASHBOARD →
              </Link>
            </SignedIn>
          </div>
        </div>
      </header>

      <main className="pt-16">

        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-20 md:py-24 flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-8" style={{ background: "rgba(173,212,97,0.08)", border: "1px solid #444939", borderRadius: 2 }}>
            <span style={{ color: "#add461", fontSize: 10 }}>●</span>
            <span className="text-xs tracking-widest" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#e5e2e1" }}>15-MINUTE DAILY PROTOCOL</span>
          </div>
          <h1 className="font-black tracking-widest mb-2 uppercase leading-none" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "clamp(56px, 12vw, 96px)", color: "#e5e2e1" }}>
            FALL IN.
          </h1>
          <h2 className="font-black tracking-widest mb-8 uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: "clamp(36px, 7vw, 64px)", color: "#add461" }}>
            EXECUTE. REPEAT.
          </h2>
          <p className="text-lg max-w-xl mx-auto mb-12 leading-relaxed" style={{ fontFamily: "'Hanken Grotesk', sans-serif", color: "#c4c9b4" }}>
            Discipline is not a trait; it is a directive. REVEILLE transforms your morning into a high-intensity tactical briefing. No excuses. No delays. Just the protocol.
          </p>
          <SignedOut>
            <Link href="/sign-up"
              className="inline-flex items-center gap-2 px-6 sm:px-10 py-4 sm:py-5 font-bold text-lg sm:text-xl tracking-widest transition-all hover:brightness-110 active:scale-95 mb-4"
              style={{ fontFamily: "'Oswald', sans-serif", background: "#add461", color: "#243600", borderRadius: 2 }}>
              BEGIN PROTOCOL
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_forward</span>
            </Link>
            <p className="text-xs" style={{ fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.2)" }}>
              Free. No credit card. Just commitment.
            </p>
          </SignedOut>
          <SignedIn>
            <Link href="/dashboard"
              className="inline-flex items-center gap-2 px-6 sm:px-10 py-4 sm:py-5 font-bold text-lg sm:text-xl tracking-widest transition-all hover:brightness-110 active:scale-95"
              style={{ fontFamily: "'Oswald', sans-serif", background: "#add461", color: "#243600", borderRadius: 2 }}>
              GO TO DASHBOARD
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_forward</span>
            </Link>
          </SignedIn>
        </section>

        {/* Stats bar */}
        <section className="w-full border-y" style={{ background: "#0e0e0e", borderColor: "#444939" }}>
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 grid grid-cols-2 md:flex md:flex-row md:justify-between items-center gap-6 md:gap-8">
            {[
              { v: "15", l: "MINUTES" },
              { v: "28", l: "EXERCISES" },
              { v: "5", l: "PHASES" },
              { v: "READY", l: "FOR DEPLOYMENT" },
            ].map(({ v, l }) => (
              <div key={l} className="flex flex-col items-center md:items-start">
                <span className="font-bold" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 28, lineHeight: 1, color: v === "READY" ? "#e5e2e1" : "#add461" }}>{v}</span>
                <span className="text-xs uppercase mt-1" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#c4c9b4" }}>{l}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {[
              { icon: "timer", title: "REAL-TIME TIMER", desc: "Precision tracking with audio cues on every transition. Keep your focus on the movement, not the clock.", accent: false },
              { icon: "dashboard", title: "YOUR DASHBOARD", desc: "Comprehensive mission logs. Track consistency, intensity, and progression through a high-utility data interface.", accent: true },
              { icon: "bolt", title: "3 DIFFICULTY MODES", desc: "From Cadet to Operator. Adjust protocol intensity to match your readiness without sacrificing the 15-minute standard.", accent: false },
            ].map(({ icon, title, desc, accent }) => (
              <div key={title}
                className="flex flex-col p-5 sm:p-8 transition-colors"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid #444939",
                  borderLeft: accent ? "4px solid #add461" : "1px solid #444939",
                  borderRadius: 2,
                }}>
                <div className="w-12 h-12 flex items-center justify-center mb-6" style={{ background: "#2a2a2a", borderRadius: 2 }}>
                  <span className="material-symbols-outlined" style={{ color: "#add461" }}>{icon}</span>
                </div>
                <h3 className="font-bold mb-4 uppercase" style={{ fontFamily: "'Oswald', sans-serif", fontSize: 20, color: "#e5e2e1" }}>{title}</h3>
                <p className="leading-relaxed" style={{ fontFamily: "'Hanken Grotesk', sans-serif", fontSize: 15, color: "#c4c9b4" }}>{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-12 sm:py-20 px-4 sm:px-8" style={{ background: "#0e0e0e" }}>
          <div className="max-w-4xl mx-auto p-6 sm:p-12 text-center relative overflow-hidden" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid #444939", borderRadius: 2 }}>
            <div className="absolute top-0 left-0 w-full h-1" style={{ background: "#add461" }} />
            <h2 className="font-black mb-6 uppercase tracking-widest" style={{ fontFamily: "'Oswald', sans-serif", fontSize: 32, color: "#e5e2e1" }}>
              ZERO HOUR IS UPON YOU.
            </h2>
            <p className="text-lg mb-10 max-w-lg mx-auto" style={{ fontFamily: "'Hanken Grotesk', sans-serif", color: "#c4c9b4" }}>
              The most difficult part of the protocol is the first step. Commit to the 15 minutes. Own your morning.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <SignedOut>
                <Link href="/sign-up"
                  className="px-10 py-4 font-bold transition-all hover:brightness-110 active:scale-95"
                  style={{ fontFamily: "'JetBrains Mono', monospace", background: "#add461", color: "#243600", borderRadius: 2 }}>
                  ENLIST NOW
                </Link>
              </SignedOut>
              <SignedIn>
                <Link href="/dashboard"
                  className="px-10 py-4 font-bold transition-all hover:brightness-110 active:scale-95"
                  style={{ fontFamily: "'JetBrains Mono', monospace", background: "#add461", color: "#243600", borderRadius: 2 }}>
                  GO TO DASHBOARD
                </Link>
              </SignedIn>
            </div>
          </div>
        </section>

      </main>

      <footer className="py-8 px-8 text-center border-t" style={{ background: "#0e0e0e", borderColor: "#444939" }}>
        <div className="text-lg font-bold tracking-widest mb-2" style={{ fontFamily: "'Oswald', sans-serif", color: "#e5e2e1" }}>REVEILLE</div>
        <p className="text-sm mb-4" style={{ fontFamily: "'Hanken Grotesk', sans-serif", color: "#c4c9b4" }}>TRAIN HARD. FIGHT EASY.</p>
        <div className="flex flex-wrap justify-center gap-4 sm:gap-8 mb-4">
          {["Privacy Policy", "Terms of Service", "Contact Support"].map((l) => (
            <a key={l} href="#" className="text-xs underline hover:opacity-80 transition-opacity" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#8e9380" }}>{l}</a>
          ))}
        </div>
        <div className="text-xs" style={{ fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.15)" }}>
          © 2025 REVEILLE TACTICAL SYSTEMS. ALL RIGHTS RESERVED.
        </div>
      </footer>
    </div>
  );
}
