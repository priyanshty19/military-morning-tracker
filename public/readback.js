import { indiaDate } from './health-data.js';

function describe(item) {
  const when = item.date && item.date !== indiaDate() ? ' on ' + item.date : '';
  if (item.type === 'meal') {
    const serving = [item.portion, item.name].filter(Boolean).join(' ');
    const meal = item.meal && item.meal !== 'other' ? ' for ' + item.meal : '';
    const energy = item.kcal == null ? 'calories unknown' : item.kcal + ' calories';
    return serving + meal + when + ', ' + energy;
  }
  if (item.type === 'weight') return 'Body weight, ' + item.kg + ' kilograms' + when;
  if (item.type === 'height') return 'Height, ' + item.cm + ' centimeters';
  if (item.type !== 'set') return '';
  const day = item.routineName?.match(/^day\s+\d+/i)?.[0];
  const name = [day, item.exercise].filter(Boolean).join(', ');
  if (item.mode === 'completion') return name + ' complete';
  if (item.mode === 'seconds') return name + ', ' + item.seconds + ' seconds';
  const reps = name + ', ' + item.reps + (item.reps === 1 ? ' rep' : ' reps');
  if (item.mode === 'assisted') return reps + (item.assistanceKg == null ? ', assistance unspecified' :
    ' with ' + item.assistanceKg + ' kilograms of assistance');
  return reps + (item.kg ? ' at ' + item.kg + ' kilograms' : ', bodyweight');
}

export function summaryFor(rows) {
  const lines = rows.map(describe);
  if (!lines.length || lines.some(line => !line)) return '';
  const identical = rows.length > 1 && rows.every((row, i) => row.type === 'set' &&
    row.routine === rows[0].routine && lines[i] === lines[0]);
  const text = identical ? rows.length + ' sets of ' + lines[0] : lines.join('. ');
  // Long plans, ambiguous summaries and arbitrary routine imports need the editor.
  return text.length <= 300 ? text : '';
}

export function readAloud(summary, signal) {
  return new Promise((resolve, reject) => {
    const synth = window.speechSynthesis;
    const fail = () => reject(new Error('Readback unavailable. Review and save with the buttons.'));
    if (!synth || !window.SpeechSynthesisUtterance || signal.aborted) return fail();
    // Never include the trigger word in the prompt. The mic is muted until
    // playback completes and echoes have had time to settle.
    const utterance = new SpeechSynthesisUtterance(summary + '. Save this?');
    const voices = synth.getVoices().filter(v => v.localService && /^en[-_]/.test(v.lang));
    const voice = voices.find(v => v.lang === 'en-IN') || voices.find(v => v.default) || voices[0];
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-IN';
    utterance.rate = 1;
    const timeout = setTimeout(() => finish(false), 35000);
    function abort() { finish(false); }
    function finish(success) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      utterance.onend = utterance.onerror = null;
      if (!success) {
        synth.cancel();
        fail();
      } else {
        setTimeout(resolve, 240);
      }
    }
    utterance.onend = () => finish(true);
    utterance.onerror = abort;
    signal.addEventListener('abort', abort, { once: true });
    try { synth.speak(utterance); }
    catch { abort(); }
  });
}
