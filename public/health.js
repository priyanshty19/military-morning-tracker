import { createVoiceSheet } from './voice.js';
import { recordNote } from './microphone.js';
import { bmi, cmFrom, indiaDate, kgFrom, mealTotal } from './health-data.js';
import { estimateKatori } from './health-nutrition.js';
import { exerciseAt, formatRoutineText, parseRoutineText } from './routines.js';

const MEALS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', other: 'Other' };
const CAPTURE_BYTES = 2_500_000;
const DRAFT_TEMPLATE = {
  meal: { name: '', portion: '', grams: null, kcal: null, source: 'unknown', meal: 'other' },
  weight: { kg: '' },
  height: { cm: '' }
};

let root, db, revision, date, today, aiAvailable, generation = 0;
let app, voice;
let selectedPane = 'nutrition', busy = false, photo, recording;
let fieldOrdinal = 0;
const $ = selector => root?.querySelector(selector);
const precise = (number, digits = 1) => Number(number).toLocaleString('en-IN', { maximumFractionDigits: digits });
const dayLabel = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric'
});
const caption = (tag, value, className) => {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
};
const button = (label, click, secondary = false) => {
  const result = caption('button', label, secondary ? 'secondary' : '');
  result.type = 'button';
  result.addEventListener('click', click);
  return result;
};
const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const betaNotice = '<small class="health-beta">Test sign-in · Use sample data only</small>';
const healthMarkup = `
  <div class="view-header health-header">
    <h1 id="healthtitle" tabindex="-1">Health</h1>${betaNotice}
  </div>
  <nav class="health-nav" aria-label="Health sections">
    <button type="button" data-health-pane="nutrition">${icon('M3 3v5c0 4 6 4 6 0V3M6 3v18M19 21V3c-3 1-5 6-5 11h5')}Nutrition</button>
    <button type="button" data-health-pane="body">${icon('M16 3h2a3 3 0 0 1 3 3v2M3 8V6a3 3 0 0 1 3-3h2M3 16v2a3 3 0 0 0 3 3h2m8 0h2a3 3 0 0 0 3-3v-2M3 12h5l2-4 4 8 2-4h5')}Body</button>
  </nav>
  <p class="health-notice" data-health-status role="status" hidden></p>
  <section data-health-view="nutrition" aria-labelledby="health-nutrition-heading" hidden>
    <div class="health-page-title">
      <h2 id="health-nutrition-heading">Nutrition diary</h2>
      <button type="button" data-health-manual="meal">${icon('M5 12h14M12 5v14')}Add food</button>
    </div>
    <div class="health-summary health-nutrition-summary">
      <div data-health-calories></div>
      <label for="health-date">Diary date<input type="date" id="health-date"></label>
    </div>
    <div data-health-nutrition-editor></div>
    <div class="health-records" data-health-meals></div>
    <small class="health-credit">Dish estimates use the <a href="https://getkatori.com/data" target="_blank" rel="noopener noreferrer">Katori Indian food nutrition dataset</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Recipes and portions vary.</small>
  </section>
  <section data-health-view="body" aria-labelledby="health-body-heading" hidden>
    <div class="health-page-title">
      <h2 id="health-body-heading">Measurements</h2>
      <button type="button" data-health-manual="weight">${icon('M5 12h14M12 5v14')}Add weigh-in</button>
    </div>
    <div class="health-body-values" data-health-body-values></div>
    <div data-health-body-editor></div>
    <div class="panel health-body-setting">
      <h3>BMI interpretation</h3>
      <p>BMI is a screening measure that can’t distinguish muscle from fat.</p>
      <label class="health-adult-check"><input type="checkbox" data-health-adult> I am 20 or older</label>
      <a href="https://www.cdc.gov/bmi/faq/index.html" target="_blank" rel="noopener noreferrer">About BMI</a>
    </div>
    <div class="panel health-body-records">
      <h3>Weigh-in history</h3>
      <div data-health-weights></div>
    </div>
  </section>
`;

const gokuMarkup = `
  <div class="view-header health-header">
    <h1 tabindex="-1">Goku</h1>${betaNotice}
  </div>
  <section class="goku-chat-view" aria-label="Goku chat">
    <div class="health-chat panel">
      <div data-goku-intro>
        <span class="goku-mark">${icon('M3 11v3m4-7v11m4-14v17m4-10v5m4-4v2M19 2l.9 2.1L22 5l-2.1.9L19 8l-.9-2.1L16 5l2.1-.9L19 2Z')}</span>
        <h2>What would you like to log?</h2>
        <p>Tell me about your day. You’ll review each entry before saving.</p>
        <div class="goku-examples" aria-label="Message ideas">
          <button type="button" data-goku-example="I ate two rotis and a bowl of dal for lunch">${icon('M3 11h18c0 6-4 8-9 8s-9-2-9-8Zm5 10h8M8 7c2-2-1-2 0-4m5 4c2-2-1-2 0-5m5 5c2-2-1-2 0-4')}Log lunch</button>
          <button type="button" data-goku-example="I did 8 reps of Leg Press at 50 kg">${icon('M2 10v4m3-8v12m14-12v12m3-8v4M5 12h14')}Log a set</button>
          <button type="button" data-goku-example="I weighed 76.4 kg this morning">${icon('M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4ZM7 9c3-3 7-3 10 0m-5 3 2-3')}Weigh in</button>
        </div>
      </div>
      <div class="health-conversation" aria-live="polite"></div>
      <p class="health-notice" data-health-status role="status" hidden></p>
      <form data-health-chat>
        <textarea id="health-message" name="message" rows="3" maxlength="2000"
          aria-label="Message Goku" placeholder="Message Goku or ask about your records…"></textarea>
        <input type="file" accept="image/*" capture="environment" data-health-photo="camera" tabindex="-1" hidden>
        <input type="file" accept="image/*" data-health-photo="photos" tabindex="-1" hidden>
        <div class="health-attachment" data-health-attachment hidden>
          <span>Meal photo attached</span>
          <button type="button" class="quiet" data-health-unattach>Remove photo</button>
        </div>
        <div class="health-composer-actions">
          <button type="button" data-health-pick="camera" aria-label="Take photo" title="Take photo">${icon('M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z')}</button>
          <button type="button" data-health-pick="photos" aria-label="Choose photo" title="Choose photo">${icon('M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 14 5-5 4 4 4-6 5 7M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z')}</button>
          <button type="button" data-health-record aria-label="Record voice" title="Record voice">${icon('M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6')}<span>Stop</span></button>
          <button type="submit" data-health-send aria-label="Review entries" title="Review entries"><span>Review entries</span>${icon('M12 20V4m-7 7 7-7 7 7')}</button>
        </div>
      </form>
      <small data-health-ai-note>Groq processes your text, photos and voice notes.</small>
    </div>
    <div data-health-drafts></div>
  </section>
`;

function status(message = '', error = false) {
  for (const element of root?.querySelectorAll('[data-health-status]') || []) {
    element.hidden = !message;
    element.classList.toggle('health-error', error);
    element.textContent = message;
  }
}

async function api(path, body, signal) {
  const multipart = body instanceof FormData;
  const response = await fetch(path, body ? {
    method: 'POST', signal,
    headers: multipart ? {} : { 'Content-Type': 'application/json' },
    body: multipart ? body : JSON.stringify(body)
  } : { signal });
  let result;
  try { result = await response.json(); } catch { result = {}; }
  if (!response.ok) {
    throw Object.assign(new Error(result.error || 'The request failed. Try again or use manual entry.'), { httpStatus: response.status });
  }
  return result;
}

function setBusy(value) {
  busy = value;
  for (const control of root.querySelectorAll('[data-health-send], [data-health-commit], [data-health-adult], [data-health-pick]')) {
    control.disabled = value || (!db && !control.closest('#voice-sheet')) || (control.matches('[data-health-pick]') && !aiAvailable);
  }
  $('[data-health-record]').disabled = value || !aiAvailable;
  $('#goku-fab').disabled = value || Boolean(recording);
}

async function work(task) {
  if (busy) return;
  const current = generation;
  const inSheet = $('#voice-sheet').open;
  setBusy(true);
  if (inSheet) voice.setSaving(true);
  else status();
  try {
    await task(current);
  } catch (error) {
    if (current === generation) {
      if (inSheet) voice.error(error.message);
      else status(error.message, true);
    }
  } finally {
    if (current === generation) {
      if (inSheet) voice.setSaving(false);
      setBusy(false);
    }
  }
}

function acceptState(result) {
  db = result.state;
  revision = result.revision;
  aiAvailable = result.aiAvailable;
  today = result.today || indiaDate();
  date ||= today;
  $('[data-health-ai-note]').textContent = aiAvailable
    ? 'Groq processes your text, photos and voice notes.'
    : 'Photo and voice are unavailable. Try a typed description, or enter details manually in Nutrition or Body.';
  renderNutrition();
  renderBody();
}

async function save(entries, deletes = []) {
  const current = generation;
  const data = { action: 'save', revision, entries, deletes };
  try {
    const result = await api('/api/health', data);
    if (current !== generation) return false;
    acceptState(result);
    return true;
  } catch (error) {
    if (current === generation && error.httpStatus === 409) {
      const latest = await api('/api/health');
      if (current !== generation) return false;
      acceptState(latest);
      throw new Error('The diary changed elsewhere. Review your entries and try saving again.');
    }
    throw error;
  }
}

function pane(name) {
  if (!busy) status();
  selectedPane = name;
  for (const section of root.querySelectorAll('[data-health-view]')) {
    const visible = section.dataset.healthView === name;
    section.hidden = !visible;
  }
  for (const control of root.querySelectorAll('[data-health-pane]')) {
    control.setAttribute('aria-current', String(control.dataset.healthPane === name));
  }
}

function attachment(file) {
  photo = file;
  $('[data-health-attachment]').hidden = !photo;
  $('[data-health-unattach]').disabled = !photo;
}

async function compressPhoto(file) {
  if (!file?.type.startsWith('image/')) throw new Error('Choose a photo from your camera or photo library.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * ratio);
    canvas.height = Math.round(image.naturalHeight * ratio);
    canvas.getContext('2d', { alpha: false }).drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(
      blob => blob && blob.size <= CAPTURE_BYTES
        ? resolve(blob) : reject(new Error('This photo is too large. Try a different photo.')),
      'image/jpeg', 0.82
    ));
  } catch (error) {
    throw new Error(error.message.includes('too large') ? error.message : 'This photo couldn’t be opened. Try taking a new photo or type the meal.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function showConversation(message, reply, destination) {
  const output = $('.health-conversation');
  const exchange = document.createElement('div');
  exchange.className = 'goku-exchange';
  if (message) exchange.append(caption('p', message, 'health-message health-message-user'));
  if (reply) exchange.append(caption('p', reply, 'health-message'));
  const titles = { train:'Train', routines:'Routines', history:'History', records:'Records', nutrition:'Nutrition', body:'Body' };
  if (Object.hasOwn(titles, destination)) exchange.append(button('Open ' + titles[destination], () => app.navigate(destination), true));
  $('[data-goku-intro]').hidden = true;
  output.append(exchange);
  if (output.childElementCount > 10) output.firstElementChild.remove();
  output.scrollTop = output.scrollHeight;
}

function draftFormData(text, image, audio) {
  const body = new FormData();
  if (text) {
    body.append('text', text);
    const active = app?.getWorkout().selected;
    if (active) body.append('routine', active);
  }
  if (image) body.append('photo', image, 'meal.jpg');
  if (audio) {
    const extension = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm';
    body.append('audio', audio, 'voice.' + extension);
  }
  return body;
}

async function draft(event) {
  event.preventDefault();
  if (recording) return;
  const text = $('#health-message').value.trim();
  const image = photo;
  if (!text && !image) {
    status('Type a message or attach a meal photo.');
    return;
  }
  if ($('[data-health-drafts]').childElementCount && !confirm('Replace the current unsaved draft?')) return;
  await work(async current => {
    status(image ? 'Reviewing photo…' : 'Preparing draft…');
    const result = await api('/api/health-draft', draftFormData(text, image));
    if (generation !== current) return;
    $('#health-message').value = '';
    attachment(null);
    const drafts = $('[data-health-drafts]');
    const entries = validDrafts(result.entries);
    if (!entries.length) drafts.replaceChildren();
    const pending = entries.length ? 'Review the entries below before saving.' : 'Tell me what to log or which screen to open.';
    const reply = [result.answer, result.question].filter(Boolean).join(' ') || pending;
    showConversation(text || 'Meal photo', reply, result.navigate);
    if (entries.length) {
      renderGroups(drafts, entries);
      const first = drafts.querySelector('h3');
      if (first && !$('#goku').hidden) {
        first.focus({ preventScroll: true });
        drafts.scrollIntoView({ block: 'start' });
      }
    } else if (result.navigate && (result.open === true || !result.answer) && !$('#goku').hidden) {
      app.navigate(result.navigate);
    }
    status();
  });
}

function validDrafts(entries) {
  return (entries || []).filter(entry => Object.hasOwn(DRAFT_TEMPLATE, entry.type) ||
    entry.type === 'set' || (entry.type === 'import-routines' && entry.routines?.length));
}

function renderGroups(drafts, entries, onClear) {
  drafts.replaceChildren();
  const groups = [];
  const workout = entries.filter(entry => ['set', 'import-routines'].includes(entry.type));
  const health = entries.filter(entry => !workout.includes(entry));
  if (health.length && workout.length) drafts.append(caption('p', 'Health and workout entries are saved separately.', 'goku-draft-note'));
  for (const [group, rows] of [['health', health], ['workout', workout]]) {
    if (!rows.length) continue;
    const holder = document.createElement('div');
    drafts.append(holder);
    const form = renderEditor(holder, rows.map(entry => ({ ...entry, id: crypto.randomUUID() })), group, onClear);
    groups.push({ form, rows });
  }
  return groups;
}

async function transcribe(blob, signal, confirmation = false) {
  const data = draftFormData('', null, blob);
  if (confirmation) data.append('confirmation', '1');
  const result = await api('/api/health-draft', data, signal);
  const text = result.transcript?.trim();
  if (confirmation) return text || '';
  if (!text) throw new Error('No speech detected. Try again or type your message.');
  return text;
}

export function initVoice(actions, notify) {
  voice = createVoiceSheet({
    context() {
      app = actions;
      if (!root) mount();
      const { routines, selected, activeExercise } = actions.getWorkout();
      const routine = routines.find(r => r.id === selected);
      const index = routine?.exercises.indexOf(activeExercise);
      if (!(index >= 0)) return null;
      return { name: activeExercise, mode: exerciseAt(routine, index).mode, routine: selected };
    },
    available: () => !db || aiAvailable,
    transcribe,
    async interpret(text, signal) {
      const result = await api('/api/health-draft', draftFormData(text), signal);
      if (signal.aborted) return;
      result.entries = validDrafts(result.entries);
      // Only diary cards need the diary and its current revision. Don't fetch
      // it on a microphone tap or make a workout wait for another service.
      if (!db && result.entries.some(entry => Object.hasOwn(DRAFT_TEMPLATE, entry.type))) {
        const data = await api('/api/health', null, signal);
        if (signal.aborted) return;
        acceptState(data);
        setBusy(false);
      }
      return result;
    },
    render: renderGroups,
    notify
  });
}

function voiceControl(control, active) {
  control.title = active ? 'Stop recording' : 'Record voice';
  control.setAttribute('aria-label', control.title);
  control.classList.toggle('is-recording', active);
  control.disabled = busy || !aiAvailable;
  $('#goku-fab').disabled = active || busy;
  $('[data-health-send]').disabled = active || busy || !db;
  for (const pick of root.querySelectorAll('[data-health-pick]')) pick.disabled = active || busy || !aiAvailable;
}

export function closeHealth() {
  if (!recording) return;
  recording.controller.abort();
  recording = null;
  voiceControl($('[data-health-record]'), false);
  status();
}

async function captureVoice() {
  const control = $('[data-health-record]');
  if (recording) return recording.stop?.();
  const capture = { controller: new AbortController() };
  const { signal } = capture.controller;
  recording = capture;
  voiceControl(control, true);
  control.disabled = true;
  try {
    const clip = await recordNote(signal, (stop, automatic) => {
      capture.stop = stop;
      control.disabled = false;
      status(automatic ? 'Listening. Pause to finish your note.' : 'Recording for up to 30 seconds. Tap Stop when finished.');
    });
    if (!clip || signal.aborted) return;
    control.disabled = true;
    status('Transcribing voice note…');
    const text = await transcribe(clip, signal);
    if (signal.aborted) return;
    const input = $('#health-message');
    input.value = [input.value.trim(), text].filter(Boolean).join('\n').slice(0, 2000);
    input.focus();
    status('Review the transcript, then send it for a draft.');
  } catch (error) {
    if (!signal.aborted) status(error.message, true);
  } finally {
    if (recording === capture) {
      recording = null;
      voiceControl(control, false);
    }
  }
}

document.addEventListener('visibilitychange', () => { if (document.hidden) closeHealth(); });
window.addEventListener('pagehide', closeHealth);

function field(container, labelText, config) {
  const label = document.createElement('label');
  const title = caption('span', labelText);
  title.id = 'health-field-' + ++fieldOrdinal;
  const input = document.createElement(config.options ? 'select' : 'input');
  if (config.options) {
    for (const [value, name] of Object.entries(config.options)) input.add(new Option(name, value));
  } else {
    input.type = config.type || 'text';
    if (input.type === 'number') input.inputMode = 'decimal';
    for (const name of ['step', 'min', 'max', 'maxLength', 'placeholder']) {
      if (config[name] != null) input[name] = config[name];
    }
  }
  input.required = Boolean(config.required);
  input.value = config.value ?? '';
  input.setAttribute('aria-labelledby', title.id);
  label.append(title, input);
  container.append(label);
  return input;
}

function mealFields(container, entry) {
  const name = field(container, 'Food', { value: entry.name, maxLength: 120, required: true });
  const split = document.createElement('div');
  split.className = 'health-form-grid';
  container.append(split);
  const meal = field(split, 'Meal', { value: entry.meal in MEALS ? entry.meal : 'other', options: MEALS });
  const dateField = field(split, 'Date', { value: entry.date || date, type: 'date', max: today, required: true });
  const portion = field(split, 'Portion', { value: entry.portion, maxLength: 100, placeholder: 'e.g. 1 bowl' });
  const grams = field(split, 'Grams (optional)', { value: entry.grams, min: 1, max: 10000, type: 'number', step: 'any' });
  const kcal = field(split, 'Calories (kcal)', { value: entry.kcal, min: 0, max: 20000, type: 'number', step: 'any', placeholder: 'Unknown' });
  const provenance = caption('small', '');
  split.append(provenance);
  let source = entry.source === 'reference' ? 'reference' : entry.kcal != null ? 'label' : 'unknown';
  function renderSource() {
    provenance.textContent = source === 'reference' ? 'Katori reference estimate for this portion.'
      : source === 'label' ? 'Calories entered manually or taken from a label.'
        : 'Leave calories blank if you don’t know them.';
  }
  renderSource();
  kcal.addEventListener('input', () => {
    source = kcal.value === '' ? 'unknown' : 'label';
    renderSource();
  });
  function refreshEstimate() {
    if (source === 'label') return;
    const estimate = estimateKatori(name.value, Number(grams.value));
    source = estimate.source;
    kcal.value = estimate.kcal ?? '';
    renderSource();
  }
  for (const input of [name, grams]) input.addEventListener('change', refreshEstimate);
  portion.addEventListener('change', () => {
    if (source !== 'reference') return;
    grams.value = '';
    refreshEstimate();
    provenance.textContent = 'Update the weight in grams to estimate the revised portion.';
  });
  return () => ({
    name: name.value.trim(), meal: meal.value, date: dateField.value,
    portion: portion.value.trim(), grams: grams.value === '' ? null : Number(grams.value),
    kcal: kcal.value === '' ? null : Number(kcal.value),
    source: source === 'reference' ? 'reference' : kcal.value === '' ? 'unknown' : 'label'
  });
}

function weightFields(container, entry) {
  const split = document.createElement('div');
  split.className = 'health-form-grid';
  container.append(split);
  const amount = field(split, 'Weight', { value: entry.kg, type: 'number', min: 0.01, step: 'any', required: true });
  const unit = field(split, 'Unit', { value: 'kg', options: { kg: 'kg', lb: 'lb' } });
  const dateField = field(split, 'Date', { value: entry.date || today, type: 'date', max: today, required: true });
  return () => ({ kg: kgFrom(Number(amount.value), unit.value), date: dateField.value });
}

function heightFields(container, entry) {
  const split = document.createElement('div');
  split.className = 'health-form-grid';
  container.append(split);
  const amount = field(split, 'Height', { value: entry.cm, type: 'number', min: 0.01, step: 'any', required: true });
  const unit = field(split, 'Unit', { value: 'cm', options: { cm: 'cm', m: 'm', ft: 'ft / in', in: 'in' } });
  const inches = field(split, 'Additional inches', { type: 'number', min: 0, max: 11.99, step: 'any', value: 0 });
  inches.parentElement.hidden = true;
  unit.addEventListener('change', () => { inches.parentElement.hidden = unit.value !== 'ft'; });
  return () => ({ cm: cmFrom(Number(amount.value), unit.value, Number(inches.value)) });
}

function setFields(container, entry) {
  const routines = app.getWorkout().routines;
  const options = Object.fromEntries(routines.map(routine => [routine.id, routine.name]));
  const routine = field(container, 'Routine', { value: entry.routine, options, required: true });
  const exercise = field(container, 'Exercise', { options: {}, required: true });
  const inputs = document.createElement('div');
  inputs.className = 'health-form-grid';
  container.append(inputs);
  let readMetrics;

  function metrics(values = {}) {
    inputs.replaceChildren();
    const selected = routines.find(item => item.id === routine.value);
    const index = selected?.exercises.indexOf(exercise.value);
    if (!(index >= 0)) {
      readMetrics = () => { throw new Error('Choose an exercise from a saved routine.'); };
      return;
    }
    const { mode } = exerciseAt(selected, index);
    const number = (label, key, min, max, step = 1, required = true) => field(inputs, label, {
      value: values[key], type: 'number', min, max, step, required
    });
    if (mode === 'completion') {
      inputs.append(caption('p', 'Mark this warm-up complete.'));
      readMetrics = () => ({ mode });
      return;
    }
    if (mode === 'seconds') {
      const seconds = number('Duration (seconds)', 'seconds', 1, 9999);
      readMetrics = () => ({ mode, seconds: Number(seconds.value) });
      return;
    }
    const reps = number('Reps', 'reps', 1, 9999);
    const assisted = mode === 'assisted';
    const key = assisted ? 'assistanceKg' : 'kg';
    const kg = mode === 'bodyweight' ? null
      : number(assisted ? 'Assistance (kg, optional)' : 'Weight (kg)', key, 0, 2000, 'any', !assisted);
    readMetrics = () => ({
      mode, reps: Number(reps.value),
      ...(kg && { [key]: assisted && kg.value === '' ? null : Number(kg.value) })
    });
  }

  function exercises(value, values) {
    const names = routines.find(item => item.id === routine.value)?.exercises || [];
    exercise.replaceChildren(...names.map(name => new Option(name, name)));
    if (names.includes(value)) exercise.value = value;
    metrics(values);
  }
  routine.addEventListener('change', () => exercises());
  exercise.addEventListener('change', () => metrics());
  exercises(entry.exercise, entry);
  return () => ({ routine: routine.value, exercise: exercise.value, ...readMetrics() });
}

function routineFields(container, entry) {
  const label = caption('label', 'Routine plan');
  const text = document.createElement('textarea');
  text.rows = 8;
  text.required = true;
  text.value = formatRoutineText(entry.routines);
  label.append(text);
  container.append(label);
  const programId = crypto.randomUUID();
  const ids = [];
  return () => {
    const { routines, errors } = parseRoutineText(text.value);
    if (errors.length || !routines.length) throw new Error(errors[0] || 'Add a routine before saving.');
    return {
      programId,
      routines: routines.map((routine, index) => ({ ...routine, id: ids[index] ||= crypto.randomUUID() }))
    };
  };
}

function renderEditor(target, entries, group, onClear) {
  const review = Boolean(group);
  target.replaceChildren();
  function clear(savedMessage = '') {
    if (review) {
      const drafts = target.parentElement;
      target.remove();
      if (drafts.childElementCount === 1) drafts.querySelector('.goku-draft-note')?.remove();
      if (onClear) return onClear(savedMessage, drafts.childElementCount > 0);
    } else {
      target.replaceChildren();
    }
    if (savedMessage) status(savedMessage);
  }
  const form = document.createElement('form');
  form.className = review ? 'health-review' : 'panel health-editor';
  const heading = caption('h3', review ? (group === 'workout' ? 'Review workout entries' : 'Review health entries') : ({meal:'Food entry', height:'Height', weight:'Weigh-in'})[entries[0].type]);
  heading.tabIndex = -1;
  form.append(heading);
  const cards = document.createElement('div');
  cards.className = 'health-cards';
  form.append(cards);
  const readers = new Map();
  const labels = {
    meal: ['Nutrition', 'Food entry', mealFields],
    weight: ['Body', 'Weigh-in', weightFields],
    height: ['Body', 'Height', heightFields],
    set: ['Train and History', 'Workout set', setFields],
    'import-routines': ['Routines', 'Workout plan', routineFields]
  };

  for (const entry of entries) {
    const [destination, title, buildFields] = labels[entry.type];
    const card = document.createElement('article');
    if (review) card.className = 'panel health-draft-card';
    const top = document.createElement('header');
    top.className = 'health-draft-title';
    const titleGroup = document.createElement('div');
    if (review) titleGroup.append(caption('small', destination));
    titleGroup.append(caption('h4', title));
    top.append(titleGroup);
    if (review) {
      top.append(button('Remove', () => {
        readers.delete(entry.id);
        card.remove();
        if (!readers.size) clear();
      }, true));
    }
    if (review) card.append(top);
    const read = buildFields(card, entry);
    readers.set(entry.id, () => ({ type: entry.type, id: entry.id, ...read() }));
    cards.append(card);
  }
  const actions = document.createElement('div');
  actions.className = 'health-editor-actions';
  const submit = caption('button', review ? (group === 'workout' ? 'Save workout entries' : 'Save health entries') : 'Save entry');
  submit.type = 'submit';
  submit.dataset.healthCommit = '';
  actions.append(button(review ? 'Discard draft' : 'Cancel', () => clear(), true), submit);
  form.append(actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    work(async () => {
      const confirmed = [...readers.values()].map(read => read());
      if (group === 'workout') {
        const current = generation;
        await app.saveWorkout(confirmed);
        if (current !== generation) return;
        clear('Workout entries saved.');
      } else if (await save(confirmed)) {
        clear(review ? 'Health entries saved.' : 'Entry saved.');
      }
    });
  });
  target.append(form);
  if (!review) heading.focus();
  return form;
}

function manual(type, entry) {
  const target = type === 'meal' ? $('[data-health-nutrition-editor]') : $('[data-health-body-editor]');
  renderEditor(target, [{ ...DRAFT_TEMPLATE[type], ...(type === 'meal' && { date }), ...entry,
    type, id: entry?.id || crypto.randomUUID() }]);
}

function removeEntry(type, id) {
  if (!confirm('Remove this entry from the diary?')) return;
  work(async () => {
    if (await save([], [{ type, id }])) status('Entry removed.');
  });
}

function recordRow(title, detail, value, type, entry) {
  const row = document.createElement('div');
  row.className = 'health-record';
  const text = document.createElement('div');
  text.append(caption('h4', title));
  if (detail) text.append(caption('small', detail));
  row.append(text);
  if (value) row.append(caption('strong', value));
  const controls = document.createElement('div');
  controls.className = 'health-row-actions';
  controls.append(button('Edit', () => manual(type, entry), true), button('Remove', () => removeEntry(type, entry.id), true));
  row.append(controls);
  return row;
}

function renderNutrition() {
  if (!db) return;
  const datePicker = $('#health-date');
  datePicker.max = today;
  datePicker.value = date;
  const entries = db.meals.filter(entry => entry.date === date);
  const { kcal, unknown } = mealTotal(entries);
  const summary = $('[data-health-calories]');
  summary.replaceChildren();
  const hasCalories = entries.length > unknown;
  summary.append(caption('span', 'Daily total'));
  summary.append(caption('strong', hasCalories ? precise(kcal, 0) + ' kcal' : '— kcal'));
  summary.append(caption('small', unknown ? `Incomplete total · ${unknown} without calories` : entries.length ? entries.length + (entries.length === 1 ? ' food logged' : ' foods logged') : 'No food logged'));
  const diary = $('[data-health-meals]');
  diary.replaceChildren();
  for (const [meal, title] of Object.entries(MEALS)) {
    const items = entries.filter(entry => (entry.meal || 'other') === meal);
    if (!items.length) continue;
    const group = document.createElement('article');
    group.className = 'panel health-meal-group';
    const head = caption('header', '', 'health-meal-title');
    head.append(caption('h3', title));
    const subtotal = mealTotal(items);
    if (items.length > 1 && !subtotal.unknown) head.append(caption('strong', precise(subtotal.kcal, 0) + ' kcal'));
    group.append(head);
    for (const item of items) {
      const source = item.source === 'reference' ? 'Katori estimate' : item.source === 'label' ? 'Label or manual entry' : 'Calories unknown';
      const detail = [item.portion, item.grams != null && precise(item.grams) + ' g', source].filter(Boolean).join(' · ');
      group.append(recordRow(item.name, detail, item.kcal != null ? precise(item.kcal, 0) + ' kcal' : '', 'meal', item));
    }
    diary.append(group);
  }
}

function tile(label, value, detail, action) {
  const card = document.createElement('div');
  card.className = 'health-summary health-stat';
  card.append(caption('span', label), caption('strong', value));
  if (detail) card.append(caption('small', detail));
  if (action) card.append(action);
  return card;
}

// Use the last weigh-in on each date and preserve gaps between dates.
function weightChart(card, weights) {
  const points = weights.filter((item, index) => item.date !== weights[index - 1]?.date).slice(0, 14).reverse();
  if (points.length < 3) return;
  const start = Date.parse(points[0].date);
  const end = Date.parse(points.at(-1).date);
  const values = points.map(item => item.kg);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const line = points.map(item => {
    const x = 5 + (Date.parse(item.date) - start) / (end - start) * 110;
    const y = 26 - (item.kg - (low + high) / 2) / Math.max(high - low, 1) * 40;
    return [x.toFixed(2), y.toFixed(2)];
  });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 52');
  svg.setAttribute('role', 'img');
  const summary = 'Weight from ' + dayLabel(points[0].date) + ' to ' + dayLabel(points.at(-1).date) +
    ', ranging from ' + precise(low) + ' to ' + precise(high) + ' kg';
  svg.setAttribute('aria-label', summary);
  const path = document.createElementNS(svg.namespaceURI, 'polyline');
  path.setAttribute('points', line.join(' '));
  const dot = document.createElementNS(svg.namespaceURI, 'circle');
  dot.setAttribute('cx', line.at(-1)[0]);
  dot.setAttribute('cy', line.at(-1)[1]);
  dot.setAttribute('r', '4');
  svg.append(path, dot);
  card.classList.add('health-trend');
  card.append(svg);
}

function renderBody() {
  if (!db) return;
  const values = $('[data-health-body-values]');
  const list = $('[data-health-weights]');
  const weights = [...db.weights].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const latest = weights[0];
  const previous = latest && weights.find(entry => entry.date < latest.date);
  const difference = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : null;
  const trend = difference === null ? 'Weigh in on two days to see a trend.'
    : (difference > 0 ? '+' : '') + precise(difference) + ' kg since ' + dayLabel(previous.date);
  const result = latest && db.height ? bmi(latest.kg, db.height) : null;
  values.replaceChildren(
    tile('Latest weight', latest ? precise(latest.kg) + ' kg' : '—', trend),
    tile('Height', db.height ? precise(db.height) + ' cm' : '—', '', button(db.height ? 'Edit height' : 'Add height',
      () => manual('height', { cm: db.height ?? '' }), true)),
    tile('BMI', result ? precise(result.value) : '—', result ?
      (db.adult ? result.category : 'Confirm your age group for an interpretation.') : 'Add height and a weigh-in to see BMI.')
  );
  weightChart(values.firstElementChild, weights);
  list.replaceChildren();
  if (!weights.length) list.append(caption('p', 'Add a weigh-in to start your history.', 'empty-copy'));
  for (const entry of weights) list.append(recordRow(dayLabel(entry.date), '', precise(entry.kg) + ' kg', 'weight', entry));
  $('[data-health-adult]').checked = db.adult === true;
}

function mount() {
  root = document.getElementById('book');
  $('#health-diary').innerHTML = healthMarkup;
  $('#goku-chat').innerHTML = gokuMarkup;
  root.querySelectorAll('[data-health-pane]').forEach(control =>
    control.addEventListener('click', () => pane(control.dataset.healthPane)));
  root.querySelectorAll('[data-health-manual]').forEach(control =>
    control.addEventListener('click', () => { if (db) manual(control.dataset.healthManual); }));
  root.querySelectorAll('[data-health-pick]').forEach(control => control.addEventListener('click', () => {
    if (!recording) $("[data-health-photo=" + control.dataset.healthPick + "]").click();
  }));
  root.querySelectorAll('[data-health-photo]').forEach(input => input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    work(async current => {
      const image = await compressPhoto(file);
      if (current === generation) attachment(image);
    });
  }));
  for (const example of root.querySelectorAll('[data-goku-example]')) {
    example.addEventListener('click', () => {
      const input = $('#health-message');
      if (!input.value.trim() || input.dataset.example === input.value) {
        input.value = input.dataset.example = example.dataset.gokuExample;
        input.select();
      }
      input.focus();
    });
  }
  $('[data-health-chat]').addEventListener('submit', draft);
  $('[data-health-record]').addEventListener('click', captureVoice);
  $('[data-health-unattach]').addEventListener('click', () => attachment(null));
  $('#health-date').addEventListener('change', event => {
    if (!event.target.value) { event.target.value = date; return; }
    date = event.target.value;
    $('[data-health-nutrition-editor]').replaceChildren();
    renderNutrition();
  });
  $('[data-health-adult]').addEventListener('change', event => {
    const control = event.currentTarget;
    const adult = control.checked;
    work(async () => {
      if (!await save([{ type: 'adult', id: crypto.randomUUID(), adult }])) control.checked = db?.adult === true;
    }).finally(() => { control.checked = db?.adult === true; });
  });
  pane(selectedPane);
}

export function openHealth(actions, view) {
  app = actions;
  if (!root) mount();
  if (!busy && !recording) status();
  if (view) pane(view);
  if (!db) work(async current => {
    status('Loading health diary…');
    const result = await api('/api/health');
    if (generation !== current) return;
    acceptState(result);
    status();
  });
}

export function resetHealth() {
  generation += 1;
  voice?.reset();
  closeHealth();
  document.getElementById('goku-fab').disabled = false;
  if (root) {
    $('#health-diary').replaceChildren();
    $('#goku-chat').replaceChildren();
  }
  root = db = revision = date = today = photo = null;
  selectedPane = 'nutrition';
  app = null;
  fieldOrdinal = 0;
  aiAvailable = busy = false;
}
