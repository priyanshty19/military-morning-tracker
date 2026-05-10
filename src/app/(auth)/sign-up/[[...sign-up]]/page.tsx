import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center"
      style={{ background: "#0a0a0a" }}>
      <div className="mb-8 text-center">
        <div className="text-5xl mb-3">🎖️</div>
        <h1 className="text-2xl font-black tracking-widest"
          style={{ fontFamily: "'Oswald', sans-serif", color: "#6B8E23" }}>
          REVEILLE
        </h1>
        <p className="text-xs font-mono mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>
          ENLIST. BEGIN YOUR PROTOCOL.
        </p>
      </div>
      <SignUp />
    </div>
  );
}
