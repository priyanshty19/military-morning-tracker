import { openMicrophone } from './microphone.js';
import { readAloud, summaryFor } from './readback.js';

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
  const repeat = byId('repeat');
  const repeatLabel = document.getElementById('repeat-label');
  const confirmStage = document.getElementById('confirm-stage');
  const spokenSummary = document.getElementById('confirm-summary');
  let operation, mic, tick, activeExercise, saving = false;
  let scrollY = 0, queue = [], voiceSave = false, wakeLock;
  let savedGroup = '';

  function message(text, error = false) {
    summary.hidden = !text;
    summary.textContent = text;
    summary.classList.toggle('health-error', error);
  }

  function state(phase) {
    sheet.dataset.phase = phase;
    const listening = phase === 'listening';
    const waiting = phase === 'waiting';
    const approval = ['readback', 'confirming', 'checking'].includes(phase);
    const editable = phase === 'edit' || phase === 'review' || approval;
    byId('capture').hidden = !listening && !waiting && phase !== 'requesting';
    byId('prompt').textContent = waiting ? 'Ready for the next set' : listening ? 'Listening…' : 'Allow microphone access';
    stop.disabled = !listening;
    time.hidden = !listening;
    byId('confirm').hidden = !approval;
    byId('compose').hidden = Boolean(savedGroup) || (!editable && phase !== 'drafting');
    input.readOnly = !editable;
    review.hidden = phase !== 'edit';
    byId('again').hidden = !editable;
    repeatLabel.hidden = !(activeExercise && mic?.canRepeat() && (waiting || listening || approval));
    if (!listening) {
      clearInterval(tick);
      stop.onclick = null;
    }
    if (approval) {
      confirmStage.textContent = { readback: 'Reading back…', confirming: 'Listening for your reply', checking: 'Checking your reply…' }[phase];
      document.getElementById('confirm-instruction').hidden = phase === 'checking';
    }
  }

  function cancelOperation() {
    clearInterval(tick);
    operation?.abort();
    operation = undefined;
    mic = undefined;
    queue = [];
    voiceSave = false;
    repeat.checked = false;
    repeatLabel.hidden = true;
    wakeLock?.release().catch(() => {});
    wakeLock = undefined;
  }

  function beginOperation() {
    cancelOperation();
    operation = new AbortController();
    return operation.signal;
  }

  function close() {
    if (saving) return;
    cancelOperation();
    drafts.replaceChildren();
    input.value = '';
    savedGroup = '';
    spokenSummary.textContent = '';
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
    if (value) {
      state('review');
      message('Saving entries…');
    }
    byId('close').disabled = value;
    byId('compose').inert = value;
    drafts.inert = value;
  }

  function manual(text, error = false) {
    cancelOperation();
    state(drafts.querySelector('form') ? 'review' : 'edit');
    message(savedGroup ? savedGroup + ' Remaining draft: ' + text : text, error);
  }

  function cleared(savedMessage, remaining) {
    const approved = voiceSave && savedMessage;
    voiceSave = false;
    if (approved) queue.shift();
    if (!remaining && savedMessage) {
      setSaving(false);
      if (approved && repeat.checked && mic?.canRepeat() && !document.hidden) {
        const signal = operation.signal;
        // Let the shared save handler finish before starting the next turn.
        queueMicrotask(() => { if (!signal.aborted) listen(true); });
        return;
      }
      close();
      notify(savedMessage);
      return;
    }
    if (remaining) {
      if (savedMessage) {
        savedGroup = savedMessage;
        byId('compose').hidden = true;
        input.value = '';
      }
      message(savedMessage || '');
      if (approved && queue.length) {
        const signal = operation.signal;
        setTimeout(() => {
          if (signal.aborted) return;
          ask(signal);
        }, 0);
      }
    } else if (savedGroup) {
      close();
    } else {
      manual('');
    }
    sheet.scrollTop = 0;
  }

  function fields(form) {
    return JSON.stringify(Array.from(form.elements, field => [field.name, field.value]));
  }

  async function ask(signal) {
    const group = queue[0];
    const { form, recap, snapshot } = group;
    function current() {
      if (signal.aborted || !sheet.open || saving) return false;
      if (!document.hidden && group === queue[0] && drafts.contains(form) && fields(form) === snapshot) return true;
      manual('Review the changes and save with the buttons.');
      return false;
    }
    try {
      if (!current()) return;
      spokenSummary.textContent = recap;
      state('readback');
      sheet.scrollTop = 0;
      await readAloud(recap, signal);
      if (!current()) return;
      state('confirming');
      const clip = await mic.capture({ kind: 'answer' });
      if (!current() || !clip) return;
      state('checking');
      const answer = await transcribe(clip, signal, true);
      if (!current()) return;
      if (!/^yes[.!]?$/i.test(answer)) {
        return manual(/^no[.!]?$/i.test(answer)
          ? 'Not saved. Edit the draft or discard it.'
          : 'No clear confirmation. Review and save with the buttons.');
      }
      // Submit exactly the unchanged form that was read aloud. The normal
      // validators, request IDs, revisions and error recovery still apply.
      const submit = form.querySelector('[data-health-commit]');
      if (!submit || submit.disabled || !form.checkValidity()) return manual('Check the draft before saving.');
      voiceSave = true;
      form.requestSubmit(submit);
    } catch (error) {
      if (!signal.aborted) manual(error.message || 'Review the draft and use the buttons.', true);
    }
  }

  async function prepare(fromVoice = false) {
    const text = input.value.trim();
    if (!text || saving) return input.focus();
    const signal = fromVoice ? operation.signal : beginOperation();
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
      const groups = render(drafts, result.entries || [], cleared);
      const reply = [result.answer, result.question].filter(Boolean).join(' ');
      sheet.scrollTop = 0;
      if (!groups.length) return manual(reply || 'Name an exercise with reps and weight, or describe a meal and portion.');
      const clean = fromVoice && mic?.automatic() && !result.question && !result.answer &&
        groups.every(({ form, rows }) => form.checkValidity() && summaryFor(rows));
      if (!clean) return manual(reply || 'Review and save with the buttons.');
      queue = groups.map(({ form, rows }) => ({ form, snapshot: fields(form), recap: summaryFor(rows) }));
      message('');
      await ask(signal);
    } catch (error) {
      if (!signal.aborted) manual(error.message || 'Couldn’t prepare your entry. Try again.', true);
    }
  }

  async function listen(next = false) {
    const signal = next ? operation.signal : beginOperation();
    input.value = '';
    savedGroup = '';
    drafts.replaceChildren();
    sheet.scrollTop = 0;
    byId('hint').textContent = next ? 'Start speaking when ready. Say your reps and weight.' : '';
    state(next ? 'waiting' : 'requesting');
    message('');
    if (!available()) return manual('Voice is unavailable. Type your entry below.', true);
    try {
      if (!next) {
        const opened = await openMicrophone(signal);
        if (signal.aborted) return;
        mic = opened;
      }
      const clip = await mic.capture({
        kind: next ? 'next' : 'entry',
        onStart(finish, automatic) {
          state('listening');
          byId('hint').textContent = automatic ? 'Pause when you’re done. I’ll read it back.' : 'Tap Stop when you finish.';
          const began = Date.now();
          time.textContent = '0:00 / 0:30';
          tick = setInterval(() => {
            const seconds = Math.min(30, Math.floor((Date.now() - began) / 1000));
            time.textContent = '0:' + String(seconds).padStart(2, '0') + ' / 0:30';
          }, 250);
          stop.onclick = () => { stop.disabled = true; finish(); };
        }
      });
      if (signal.aborted || !clip) return;
      state('transcribing');
      message('Transcribing your voice note…');
      const text = await transcribe(clip, signal);
      if (signal.aborted) return;
      input.value = text;
      await prepare(true);
    } catch (error) {
      if (!signal.aborted) manual(error.message || 'Try again or type below.', true);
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

  repeat.onchange = async () => {
    if (!repeat.checked) {
      wakeLock?.release().catch(() => {});
      wakeLock = undefined;
      if (sheet.dataset.phase === 'waiting') close();
      return;
    }
    const signal = operation.signal;
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (signal.aborted || !repeat.checked) await lock?.release();
      else wakeLock = lock;
    } catch { /* The user can keep the app in front without a wake lock. */ }
  };
  byId('type').onclick = () => {
    manual('');
    input.focus();
  };
  byId('again').onclick = () => {
    if (!input.value.trim() || confirm('Replace this draft with a new recording?')) listen();
  };
  input.oninput = () => {
    drafts.replaceChildren();
    manual('');
  };
  function disarm() {
    if (!saving && queue.length) manual('Voice confirmation paused. Review and save with the buttons.');
  }
  // Disarm before a button activates, without moving it out from under a tap.
  for (const event of ['input', 'change', 'click']) drafts.addEventListener(event, disarm, true);
  drafts.addEventListener('focusin', event => {
    if (!event.target.closest('button')) disarm();
  }, true);
  input.addEventListener('focus', disarm);
  byId('compose').onsubmit = event => {
    event.preventDefault();
    if (sheet.dataset.phase === 'edit') prepare();
  };
  byId('close').onclick = close;
  document.getElementById('confirm-manual').onclick = disarm;
  sheet.addEventListener('cancel', event => { event.preventDefault(); close(); });
  function background() {
    if (!sheet.open) return;
    if (saving) cancelOperation();
    else if (drafts.querySelector('form')) manual('Voice confirmation paused. Review before saving.');
    else close();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) background(); });
  window.addEventListener('pagehide', background);

  return {
    setSaving,
    error(text) { manual(text, true); sheet.scrollTop = 0; },
    reset() { setSaving(false); close(); }
  };
}
