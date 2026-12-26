// The chat composer and the floating sheet share a recorder. Only Stop (or the
// time limit) produces a clip. Cancel also covers a pending permission prompt.
const limit = 30;
export async function recordNote(signal, onStart) {
  const mimeType = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
    .find(type => window.MediaRecorder?.isTypeSupported(type));
  if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Recording is unavailable here. Type your entry instead.');
  }

  let stream, recorder, timeout, abort;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (signal.aborted) return;
    recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
    const chunks = [];
    const blob = await new Promise((resolve, reject) => {
      let stopped = false;
      function stop() {
        if (stopped || recorder.state !== 'recording') return;
        stopped = true;
        recorder.stop();
      }
      abort = () => resolve();
      signal.addEventListener('abort', abort, { once: true });
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('error', () => reject(new Error('Recording interrupted.')), { once: true });
      recorder.addEventListener('stop', () => {
        if (!stopped) return reject(new Error('Recording interrupted.'));
        resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
      }, { once: true });
      recorder.start();
      timeout = setTimeout(stop, limit * 1000);
      onStart(stop);
    });
    if (signal.aborted) return;
    if (!blob?.size || blob.size > 2_500_000) throw new Error('Empty or oversized recording.');
    return blob;
  } catch (error) {
    if (signal.aborted) return;
    throw new Error(error.name === 'NotAllowedError'
      ? 'Microphone access was denied. Allow it in your browser settings or type below.'
      : 'Couldn’t record your voice. Try again or type below.');
  } finally {
    clearTimeout(timeout);
    if (abort) signal.removeEventListener('abort', abort);
    stream?.getTracks().forEach(track => track.stop());
    if (recorder?.state === 'recording') recorder.stop();
  }
}

// Whisper sometimes spells out short counts and loads.
function spokenNumbers(text) {
  const units = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  return text.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?\b/gi,
    (_, ten, unit) => String((2 + tens.indexOf(ten.toLowerCase())) * 10 + (unit ? units.indexOf(unit.toLowerCase()) : 0)))
    .replace(/\b[a-z]+\b/gi, word => {
      const value = units.indexOf(word.toLowerCase());
      return value < 0 ? word : String(value);
    });
}

// Short, stand-alone set descriptions can use the exercise on screen. A meal,
// weigh-in, question or named exercise always goes through Goku unchanged.
export function withExercise(text, context) {
  if (!context) return text;
  const { name, mode } = context;
  const phrase = spokenNumbers(text).trim().replace(/[.!]+$/, '').replace(/^(?:i (?:did|held)|log|record|add)\s+/i, '')
    .replace(/,\s*/g, ' ').replace(/\s+/g, ' ').replace(/\b(?:kilos?|kilograms?|kgs?)\b/gi, 'kg');
  if (mode === 'seconds' && /^(?:for )?\d+(?:\.\d+)?\s*(?:seconds?|secs?|s|minutes?|mins?)$/i.test(phrase)) {
    return 'I held ' + name + ' ' + phrase;
  }
  if (mode === 'completion' && /^(?:done|completed|finished)(?: the warm[- ]?up)?$/i.test(phrase)) {
    return 'I completed ' + name;
  }
  const reps = phrase.match(/^((?:\d+ sets? of )?\d+\s*reps?)(?: (?:at |with |using )?(\d+(?:\.\d+)?)\s*(kg|lbs?|pounds?)(?: (?:of )?(assistance|assisted))?)?$/i);
  if (!reps || !['weight', 'assisted', 'bodyweight'].includes(mode)) return text;
  if ((reps[4] && mode !== 'assisted') || (reps[2] && mode === 'bodyweight')) return text;
  const load = reps[2] ? ' at ' + reps[2] + ' ' + reps[3] + (mode === 'assisted' ? ' assistance' : '') : '';
  return 'I did ' + name + ' ' + reps[1] + load;
}

export function createVoiceSheet({ context, available, transcribe, interpret, render, notify }) {
  const byId = id => document.getElementById('voice-' + id);
  const trigger = document.getElementById('goku-fab');
  const sheet = byId('sheet');
  const input = byId('text');
  const drafts = byId('drafts');
  const summary = byId('status');
  const stop = byId('stop');
  const review = byId('review');
  const time = byId('time');
  let operation, tick, activeExercise, saving = false;
  let scrollY = 0;

  function message(text, error = false) {
    summary.hidden = !text;
    summary.textContent = text;
    summary.classList.toggle('health-error', error);
  }

  function state(phase) {
    sheet.dataset.phase = phase;
    const listening = phase === 'listening';
    const waiting = phase === 'requesting';
    const editable = phase === 'edit' || phase === 'review';
    byId('capture').hidden = !listening && !waiting;
    byId('prompt').textContent = waiting ? 'Allow microphone access' : 'Listening…';
    stop.disabled = !listening;
    time.hidden = waiting;
    byId('compose').hidden = !editable && phase !== 'drafting';
    input.readOnly = !editable;
    review.hidden = phase !== 'edit';
    byId('again').hidden = !editable;
    if (!listening) {
      clearInterval(tick);
      stop.onclick = null;
    }
  }

  function beginOperation() {
    cancelOperation();
    operation = new AbortController();
    return operation.signal;
  }

  function cancelOperation() {
    clearInterval(tick);
    operation?.abort();
    operation = undefined;
  }

  function close() {
    if (saving) return;
    cancelOperation();
    drafts.replaceChildren();
    input.value = '';
    message('');
    stop.onclick = null;
    activeExercise = undefined;
    if (sheet.open) {
      document.documentElement.classList.remove('voice-open');
      sheet.close();
      window.scrollTo(0, scrollY);
    }
  }

  function setSaving(value) {
    saving = value;
    if (value) message('Saving entries…');
    byId('close').disabled = value;
    byId('compose').inert = value;
    drafts.inert = value;
  }

  function cleared(savedMessage, remaining) {
    if (!remaining && savedMessage) {
      setSaving(false);
      close();
      notify(savedMessage);
      return;
    }
    if (remaining) {
      // Prevent re-sending the already saved half of a mixed draft.
      if (savedMessage) byId('compose').hidden = true;
      message(savedMessage || '');
    } else if (byId('compose').hidden) {
      close();
    } else {
      state('edit');
      message('');
    }
    sheet.scrollTop = 0;
  }

  function failure(error) {
    state('edit');
    message(error.message || 'Couldn’t prepare this entry. Check your connection and try again.', true);
  }

  async function prepare() {
    const text = input.value.trim();
    if (!text || saving) return input.focus();
    const signal = beginOperation();
    state('drafting');
    message('Preparing your entries…');
    try {
      const request = withExercise(text, activeExercise);
      const result = await interpret(request, signal);
      if (signal.aborted) return;
      if (request !== text) {
        result.entries = (result.entries || []).filter(row => row.type === 'set' &&
          row.exercise === activeExercise.name && row.routine === activeExercise.routine);
      }
      render(drafts, result.entries || [], cleared);
      const hasEntries = drafts.childElementCount > 0;
      state(hasEntries ? 'review' : 'edit');
      const reply = [result.answer, result.question].filter(Boolean).join(' ');
      message(reply || (hasEntries ? '' : 'Name an exercise with reps and weight, or describe a meal and portion.'));
      sheet.scrollTop = 0;
    } catch (error) {
      if (!signal.aborted) failure(error);
    }
  }

  async function listen() {
    const signal = beginOperation();
    input.value = '';
    drafts.replaceChildren();
    sheet.scrollTop = 0;
    state('requesting');
    message('');
    if (!available()) return failure(new Error('Voice is unavailable. Type your entry below.'));
    try {
      const clip = await recordNote(signal, finish => {
        state('listening');
        const began = Date.now();
        time.textContent = '0:00 / 0:30';
        tick = setInterval(() => {
          const seconds = Math.min(limit, Math.floor((Date.now() - began) / 1000));
          time.textContent = '0:' + String(seconds).padStart(2, '0') + ' / 0:30';
        }, 250);
        stop.onclick = () => { stop.disabled = true; finish(); };
      });
      if (signal.aborted || !clip) return;
      state('transcribing');
      message('Transcribing your voice note…');
      const text = await transcribe(clip, signal);
      if (signal.aborted) return;
      input.value = text;
      await prepare();
    } catch (error) {
      if (!signal.aborted) failure(error);
    }
  }

  trigger.addEventListener('click', event => {
    if (sheet.open || trigger.hidden || trigger.disabled) return;
    activeExercise = context();
    byId('context').textContent = activeExercise
      ? 'Current exercise · ' + activeExercise.name
      : 'Name a workout set or describe a meal.';
    scrollY = window.scrollY;
    sheet.classList.toggle('pointer-open', event.detail > 0);
    sheet.showModal();
    document.documentElement.classList.add('voice-open');
    listen();
  });
  byId('type').onclick = () => {
    cancelOperation();
    state('edit');
    message('');
    input.focus();
  };
  byId('again').onclick = () => {
    if (!input.value.trim() || confirm('Replace this draft with a new recording?')) listen();
  };
  input.oninput = () => {
    drafts.replaceChildren();
    state('edit');
    message('');
  };
  byId('compose').onsubmit = event => {
    event.preventDefault();
    if (sheet.dataset.phase === 'edit') prepare();
  };
  byId('close').onclick = close;
  sheet.addEventListener('cancel', event => { event.preventDefault(); close(); });
  function background() {
    if (sheet.open && ['requesting', 'listening'].includes(sheet.dataset.phase)) close();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) background(); });
  window.addEventListener('pagehide', background);

  return {
    setSaving,
    error(text) { message(text, true); sheet.scrollTop = 0; },
    reset() { setSaving(false); close(); }
  };
}
