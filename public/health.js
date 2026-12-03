import { bmi, cmFrom, indiaDate, kgFrom, mealTotal } from './health-data.js';
import { estimateKatori } from './health-nutrition.js';

const MEALS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', other: 'Other' };
const CAPTURE_BYTES = 2_500_000;
const DRAFT_TEMPLATE = {
  meal: { name: '', portion: '', grams: null, kcal: null, source: 'unknown', meal: 'other' },
  weight: { kg: '' },
  height: { cm: '' }
};

let root, db, revision, date, today, aiAvailable, generation = 0;
let selectedPane = 'chat', busy = false, photo, recording, timer;
let captureRequest = 0, fieldOrdinal = 0;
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
const healthMarkup = `
  <div class="view-header health-header">
    <div><h1 id="healthtitle" tabindex="-1">Health</h1><p>Health beta. Use sample entries while sign-in uses a test code.</p></div>
  </div>
  <nav class="health-nav" aria-label="Health sections">
    <button type="button" data-health-pane="chat">Chat</button>
    <button type="button" data-health-pane="nutrition">Nutrition</button>
    <button type="button" data-health-pane="body">Body</button>
  </nav>
  <p class="health-notice" data-health-status role="status" hidden></p>
  <section data-health-view="chat" aria-labelledby="health-chat-heading">
    <div class="health-chat panel">
      <h2 id="health-chat-heading">Log with chat</h2>
      <p>Describe a meal or weigh-in, or ask what you’ve logged today.</p>
      <div class="health-conversation" aria-live="polite"></div>
      <form data-health-chat>
        <label for="health-message">Message</label>
        <textarea id="health-message" name="message" rows="3" maxlength="2000"
          placeholder="Two rotis and a bowl of dal for lunch"></textarea>
        <div class="health-composer-actions">
          <button class="secondary" type="button" data-health-pick="camera">Take photo</button>
          <button class="secondary" type="button" data-health-pick="photos">Choose photo</button>
          <button class="secondary" type="button" data-health-record>Record voice</button>
        </div>
        <input type="file" accept="image/*" capture="environment" data-health-photo="camera" tabindex="-1" hidden>
        <input type="file" accept="image/*" data-health-photo="photos" tabindex="-1" hidden>
        <div class="health-attachment" data-health-attachment hidden>
          <span>Meal photo attached</span>
          <button type="button" class="quiet" data-health-unattach>Remove photo</button>
        </div>
        <button type="submit" data-health-send>Review entries</button>
        <small data-health-ai-note>Chat sends the message, photo, or recording you submit to Groq to prepare a draft.</small>
      </form>
    </div>
    <div data-health-drafts></div>
  </section>
  <section data-health-view="nutrition" aria-labelledby="health-nutrition-heading" hidden>
    <div class="health-page-title">
      <h2 id="health-nutrition-heading">Nutrition diary</h2>
      <button type="button" data-health-manual="meal">Add food</button>
    </div>
    <div class="health-summary health-nutrition-summary">
      <label for="health-date">Diary date</label>
      <input type="date" id="health-date">
      <div data-health-calories></div>
    </div>
    <div data-health-nutrition-editor></div>
    <div class="health-records" data-health-meals></div>
    <small class="health-credit">Dish estimates use the <a href="https://getkatori.com/data" target="_blank" rel="noopener noreferrer">Katori Indian food nutrition dataset</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Recipes and portions vary.</small>
  </section>
  <section data-health-view="body" aria-labelledby="health-body-heading" hidden>
    <div class="health-page-title">
      <h2 id="health-body-heading">Body measurements</h2>
      <button type="button" data-health-manual="weight">Add weigh-in</button>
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

function status(message = '', error = false) {
  const element = $('[data-health-status]');
  if (!element) return;
  element.hidden = !message;
  element.classList.toggle('health-error', error);
  element.textContent = message;
}

async function api(path, body) {
  const multipart = body instanceof FormData;
  const response = await fetch(path, body ? {
    method: 'POST',
    headers: multipart ? {} : { 'Content-Type': 'application/json' },
    body: multipart ? body : JSON.stringify(body)
  } : {});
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
    control.disabled = value || !db || (control.matches('[data-health-pick]') && !aiAvailable);
  }
  $('[data-health-record]').disabled = value || !aiAvailable;
}

async function work(task) {
  if (busy) return;
  const current = generation;
  setBusy(true);
  status();
  try {
    await task(current);
  } catch (error) {
    if (current === generation) status(error.message, true);
  } finally {
    if (current === generation) setBusy(false);
  }
}

function acceptState(result) {
  db = result.state;
  revision = result.revision;
  aiAvailable = result.aiAvailable;
  today = result.today || indiaDate();
  date ||= today;
  $('[data-health-ai-note]').textContent = aiAvailable
    ? 'Chat sends the message, photo, or recording you submit to Groq to prepare a draft.'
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
  if (name !== 'chat') closeHealth();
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

function showConversation(message, reply) {
  const output = $('.health-conversation');
  output.replaceChildren();
  if (message) output.append(caption('p', message, 'health-message health-message-user'));
  if (reply) output.append(caption('p', reply, 'health-message'));
}

function draftFormData(text, image, audio) {
  const body = new FormData();
  if (text) body.append('text', text);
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
    drafts.replaceChildren();
    const entries = (result.entries || []).filter(entry => entry.type in DRAFT_TEMPLATE);
    const pending = entries.length ? 'Review the entries below before saving.' : 'Add more details, or use manual entry in Nutrition or Body.';
    showConversation(text || 'Meal photo', result.answer || result.question || pending);
    if (entries.length) renderEditor(drafts, entries.map(entry => ({ ...entry, id: crypto.randomUUID() })), true);
    status();
  });
}

function stopRecording() {
  if (recording?.recorder.state === 'recording') recording.recorder.stop();
}

export function closeHealth() {
  captureRequest += 1;
  if (!recording) return;
  const active = recording;
  recording = null;
  clearTimeout(timer);
  if (active.recorder.state === 'recording') active.recorder.stop();
  active.stream.getTracks().forEach(track => track.stop());
  const control = $('[data-health-record]');
  if (control) control.textContent = 'Record voice';
  status();
}

async function captureVoice() {
  const control = $('[data-health-record]');
  if (recording) return stopRecording();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status('Voice recording is unavailable. Type your message instead.', true);
    return;
  }
  const current = generation;
  const request = ++captureRequest;
  control.disabled = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (current !== generation || request !== captureRequest) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const mimeType = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('Unsupported recording format');
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
    recording = { recorder, stream };
    const chunks = [];
    recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
    recorder.addEventListener('error', () => {
      if (current === generation) status('The microphone stopped recording. Type your message instead.', true);
      stopRecording();
    }, { once: true });
    recorder.addEventListener('stop', async () => {
      stream.getTracks().forEach(track => track.stop());
      if (current !== generation || recording?.recorder !== recorder) return;
      clearTimeout(timer);
      recording = null;
      control.textContent = 'Record voice';
      const blob = new Blob(chunks, { type: recorder.mimeType });
      if (!blob.size || blob.size > CAPTURE_BYTES) {
        status('The recording could not be read. Try a shorter recording or type your message.', true);
        return;
      }
      await work(async activeGeneration => {
        status('Transcribing voice note…');
        const result = await api('/api/health-draft', draftFormData('', null, blob));
        if (generation !== activeGeneration) return;
        if (!result.transcript?.trim()) throw new Error('No speech was detected. Try again or type your message.');
        const input = $('#health-message');
        input.value = [input.value.trim(), result.transcript.trim()].filter(Boolean).join('\n').slice(0, 2000);
        input.focus();
        status('Review the transcript, then tap Review entries.');
      });
    }, { once: true });
    recorder.start();
    control.textContent = 'Stop recording';
    status('Recording voice note for up to 30 seconds.');
    timer = setTimeout(stopRecording, 30_000);
  } catch {
    stream?.getTracks().forEach(track => track.stop());
    if (current === generation && request === captureRequest) {
      recording = null;
      status('Microphone access is unavailable. Type your message instead.', true);
    }
  } finally {
    if (current === generation) control.disabled = false;
  }
}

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

function renderEditor(target, entries, review = false) {
  target.replaceChildren();
  const form = document.createElement('form');
  form.className = review ? 'health-review' : 'panel health-editor';
  const heading = caption('h3', review ? 'Review entries' : entries[0].type === 'meal' ? 'Food entry' : 'Body measurement');
  heading.tabIndex = -1;
  form.append(heading);
  const cards = document.createElement('div');
  cards.className = 'health-cards';
  form.append(cards);
  const readers = new Map();
  const labels = {
    meal: ['Nutrition', 'Food entry', mealFields],
    weight: ['Body', 'Weigh-in', weightFields],
    height: ['Body', 'Height', heightFields]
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
        if (!readers.size) target.replaceChildren();
      }, true));
    }
    card.append(top);
    const read = buildFields(card, entry);
    readers.set(entry.id, () => ({ type: entry.type, id: entry.id, ...read() }));
    cards.append(card);
  }
  const actions = document.createElement('div');
  actions.className = 'health-editor-actions';
  const submit = caption('button', review ? 'Save entries' : 'Save entry');
  submit.type = 'submit';
  submit.dataset.healthCommit = '';
  actions.append(button(review ? 'Discard draft' : 'Cancel', () => target.replaceChildren(), true), submit);
  form.append(actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    work(async () => {
      const confirmed = [...readers.values()].map(read => read());
      if (await save(confirmed)) {
        target.replaceChildren();
        status(review ? 'Entries saved to your diary.' : 'Entry saved.');
      }
    });
  });
  target.append(form);
  heading.focus();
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
  summary.append(caption('strong', hasCalories ? precise(kcal, 0) + ' kcal' : '— kcal'));
  summary.append(caption('small', unknown ? `Incomplete total · ${unknown} without calories` : entries.length ? 'Logged for this day' : 'No meals logged for this day'));
  const diary = $('[data-health-meals]');
  diary.replaceChildren();
  for (const [meal, title] of Object.entries(MEALS)) {
    const items = entries.filter(entry => (entry.meal || 'other') === meal);
    if (!items.length) continue;
    const group = document.createElement('article');
    group.className = 'panel health-meal-group';
    group.append(caption('h3', title));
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

function renderBody() {
  if (!db) return;
  const values = $('[data-health-body-values]');
  const list = $('[data-health-weights]');
  const weights = [...db.weights].reverse().sort((a, b) => b.date.localeCompare(a.date));
  const latest = weights[0];
  const previous = latest && weights.find(entry => entry.date < latest.date);
  const difference = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : null;
  const trend = difference === null ? 'Add weigh-ins on different days to see a trend.'
    : (difference > 0 ? '+' : '') + precise(difference) + ' kg since ' + dayLabel(previous.date);
  const result = latest && db.height ? bmi(latest.kg, db.height) : null;
  values.replaceChildren(
    tile('Latest weight', latest ? precise(latest.kg) + ' kg' : '—', trend),
    tile('Height', db.height ? precise(db.height) + ' cm' : '—', '', button(db.height ? 'Edit height' : 'Add height',
      () => manual('height', { cm: db.height ?? '' }), true)),
    tile('BMI', result ? precise(result.value) : '—', result ?
      (db.adult ? result.category : 'Confirm your age group for an interpretation.') : 'Add height and a weigh-in to see BMI.')
  );
  list.replaceChildren();
  if (!weights.length) list.append(caption('p', 'Add a weigh-in to start your history.', 'empty-copy'));
  for (const entry of weights) list.append(recordRow(dayLabel(entry.date), '', precise(entry.kg) + ' kg', 'weight', entry));
  $('[data-health-adult]').checked = db.adult === true;
}

function mount() {
  root = document.getElementById('health-diary');
  root.innerHTML = healthMarkup;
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

export function openHealth() {
  if (!root) mount();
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
  closeHealth();
  if (root) root.replaceChildren();
  root = db = revision = date = today = photo = null;
  selectedPane = 'chat';
  fieldOrdinal = 0;
  aiAvailable = busy = false;
}
