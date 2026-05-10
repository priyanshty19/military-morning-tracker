/**
 * Plays a beep using the Web Audio API.
 * Fails silently if AudioContext is unavailable.
 */
export function playBeep(freq = 880, dur = 0.15, vol = 0.3): void {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = freq;
    osc.type = "square";
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // AudioContext not available
  }
}

/** Double-beep for exercise transitions */
export function playTransitionBeep(): void {
  playBeep(660, 0.1, 0.25);
  setTimeout(() => playBeep(880, 0.18, 0.3), 130);
}

/** Warning beep for last 3 seconds */
export function playWarningBeep(): void {
  playBeep(440, 0.08, 0.15);
}
