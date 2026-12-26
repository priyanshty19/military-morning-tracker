import { initVoice, closeHealth, openHealth, resetHealth } from './health.js';
import { exerciseAt, formatRoutineText, formatTarget, parseRoutineText } from './routines.js';

const $ = id => document.getElementById(id);
let state, revision, editing, selected, activeExercise, pendingSet, pendingPlan;
let busy = false;
let healthAllowed = false;
let destinationAfterSignIn;
let logMode = 'weight';
let statusTimer;
const day = date => new Date(date).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
function note(message = '', duration = 0) {
  clearTimeout(statusTimer);
  $('status').textContent = message;
  statusTimer = duration ? setTimeout(() => note(), duration) : undefined;
}
async function request(body) {
  const res = await fetch('/api/log',body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  const result = await res.json();
  if (!res.ok) throw Object.assign(new Error(result.error || 'Could not open the log.'),{status:res.status});
  if (result.state) { state = result.state; revision = result.revision; }
  return result;
}
async function run(fn, pending = 'Working…') {
  if (busy) return;
  busy = true;
  document.body.setAttribute('aria-busy','true');
  note(pending);
  try { await fn(); }
  catch (err) {
    if (err.status === 409) { try { await request(); draw(); } catch {} }
    if (err.status === 401) signedOut();
    note(err.message || 'Connection interrupted. Try again.');
  } finally { busy = false; document.body.removeAttribute('aria-busy'); }
}
function setHealthAvailable(enabled) {
  healthAllowed = enabled;
  $('goku-fab').hidden = !enabled;
  $('health-diary').hidden = !enabled;
  $('health-signin-panel').hidden = enabled;
  $('goku-chat').hidden = !enabled;
  $('goku-signin-panel').hidden = enabled;
}
function signedOut() {
  resetHealth();
  destinationAfterSignIn = undefined;
  setHealthAvailable(false);
  state = null; selected = null; activeExercise = null; pendingSet = null;
  $('setform').reset();
  $('mobilelogin').reset(); $('login').reset();
  resetImport();
  if ($('sharedialog').open) $('sharedialog').close();
  $('sharetext').value = '';
  $('book').hidden = true;
  $('welcome').hidden = false;
  window.scrollTo(0, 0);
}
function openBook({ healthEnabled = false } = {}) {
  setHealthAvailable(healthEnabled === true);
  $('welcome').hidden = true;
  $('book').hidden = false;
  editing = undefined; $('routineform').hidden = true;
  resetImport();
  const destination = healthAllowed && destinationAfterSignIn ? destinationAfterSignIn : 'train';
  destinationAfterSignIn = undefined;
  tab(destination); draw(); note();
  window.scrollTo(0, 0);
}
async function saveGokuWorkout(entries) {
  try {
    await request({action:'goku-batch', entries, revision});
    draw();
  } catch (error) {
    if (error.status === 409) {
      await request();
      draw();
      throw new Error('Your workout log changed. Review the entries and try saving again.');
    }
    if (error.status === 401) signedOut();
    throw error;
  }
}
const goku = {
  getWorkout: () => ({ routines: state?.routines || [], selected, activeExercise: !$('train').hidden ? activeExercise : null }),
  saveWorkout: saveGokuWorkout,
  navigate(destination) {
    if (['nutrition', 'body'].includes(destination)) tab('health', true, destination);
    else if (['train', 'routines', 'history', 'records'].includes(destination)) tab(destination, true);
  }
};
initVoice(goku, message => note(message, 2200));

function tab(name, focus = false, pane) {
  for (const el of document.querySelectorAll('[data-tab]')) {
    const active = el.dataset.tab === name;
    el.setAttribute('aria-current',active ? 'page' : 'false'); $(el.dataset.tab).hidden = !active;
  }
  if (name !== 'goku') closeHealth();
  if ((name === 'health' || name === 'goku') && healthAllowed) openHealth(goku, pane);
  const visibleView = name === 'health' ? $(healthAllowed ? 'health-diary' : 'health-signin-panel')
    : name === 'goku' ? $(healthAllowed ? 'goku-chat' : 'goku-signin-panel') : $(name);
  if (focus) {
    if (statusTimer) note();
    visibleView.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
document.querySelectorAll('[data-tab]').forEach(el => el.onclick = () => tab(el.dataset.tab, true));
$('mobilelogin').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  run(async () => {
    const session = await request({action:'mobile-login',phone:form.elements.phone.value,otp:form.elements.otp.value});
    form.reset(); openBook(session);
  });
};
$('login').onsubmit = event => {
  event.preventDefault();
  run(async () => { const session = await request({action:'login',key:$('login').elements.key.value.trim()}); $('login').reset(); openBook(session); });
};
document.querySelectorAll('[data-signout]').forEach(control => {
  control.onclick = () => run(async () => { await request({action:'logout'}); signedOut(); note(); });
});
document.querySelectorAll('[data-mobile-destination]').forEach(control => {
  control.onclick = () => run(async () => {
    await request({action:'logout'});
    signedOut();
    destinationAfterSignIn = control.dataset.mobileDestination;
    $('mobilelogin').elements.phone.focus();
    note();
  });
});
function button(label, onClick, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.onclick = onClick;
  return element;
}
function chooseRoutine(id) {
  if (selected !== id) {
    selected = id;
    activeExercise = null;
    if (statusTimer) note();
    $('setform').reset();
  }
  draw();
}
function train(routine) {
  chooseRoutine(routine.id);
  tab('train', true);
}
function symbol(path) {
  const ns = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(ns, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.classList.add('symbol');
  const stroke = document.createElementNS(ns, 'path');
  stroke.setAttribute('d', path);
  icon.append(stroke);
  return icon;
}
function renderRoutines() {
  const list = $('routinelist');
  list.replaceChildren();
  const groups = new Map();
  for (const routine of state.routines) {
    const key = routine.programId || routine.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(routine);
  }
  for (const group of groups.values()) {
    const panel = document.createElement('div');
    panel.className = 'panel plan-group';
    const heading = document.createElement('div');
    heading.className = 'plan-heading';
    const title = document.createElement('h2');
    title.textContent = group.length > 1 ? group.length + '-day plan' : group[0].name;
    const share = button('Share plan', event => openShare(group, event), 'secondary');
    share.prepend(symbol('M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3'));
    heading.append(title, share);
    panel.append(heading);
    for (const routine of group) {
      const count = routine.exercises.length;
      const entry = row(group.length > 1 ? routine.name : '', count + (count === 1 ? ' exercise' : ' exercises'));
      const actions = document.createElement('div');
      actions.className = 'routine-actions';
      const trainButton = button('Train', () => train(routine), 'primary');
      const editButton = button('Edit', () => editor(routine), 'secondary');
      trainButton.setAttribute('aria-label', 'Train ' + routine.name);
      editButton.setAttribute('aria-label', 'Edit ' + routine.name);
      actions.append(trainButton, editButton);
      trainButton.append(symbol('M4 12h16m-6-6 6 6-6 6'));
      entry.append(actions);
      entry.firstChild.className = 'routine-title';
      panel.append(entry);
    }
    list.append(panel);
  }
  if (!list.childElementCount) list.append(emptyState('No saved routines', 'Paste a workout plan or create a routine to get started.'));
  list.hidden = !$('routineform').hidden || !$('importpanel').hidden;
}
function editor(routine) {
  resetImport();
  editing = routine?.id ?? null;
  $('routineform').hidden = false;
  $('routinelist').hidden = true;
  $('editorTitle').textContent = routine ? 'Edit routine' : 'Create a routine';
  const fields = $('routineform').elements;
  fields.name.value = routine?.name ?? '';
  fields.exercises.value = routine ? formatRoutineText([routine]).split('\n').slice(1).join('\n') : '';
  fields.name.focus();
}
$('setup').onclick = () => tab('routines', true);
$('add').onclick = () => editor();
$('cancel').onclick = () => {
  editing = undefined;
  $('routineform').hidden = true;
  $('routinelist').hidden = false;
};
$('routineform').onsubmit = event => {
  event.preventDefault();
  const fields = event.currentTarget.elements;
  const { routines, errors } = parseRoutineText('# ' + fields.name.value.trim() + '\n' + fields.exercises.value);
  if (errors.length || routines.length !== 1) return note(errors[0] || 'Enter exercises for just this routine.');
  const id = editing || crypto.randomUUID();
  run(async () => {
    await request({action:'routine',id,...routines[0],revision});
    editing = undefined;
    $('routineform').hidden = true;
    chooseRoutine(id);
    note('Routine saved.', 2400);
  });
};
function resetImport() {
  pendingPlan = null;
  $('importform').reset();
  $('importpanel').hidden = true;
  $('preview').hidden = true;
  $('previewlist').replaceChildren();
}
$('pasteplan').onclick = () => {
  resetImport();
  editing = undefined;
  $('routineform').hidden = true;
  $('routinelist').hidden = true;
  $('importpanel').hidden = false;
  $('plantext').focus();
  note();
};
$('closeimport').onclick = () => { resetImport(); $('routinelist').hidden = false; note(); };
$('plantext').oninput = () => { pendingPlan = null; $('preview').hidden = true; note(); };
$('importform').onsubmit = event => {
  event.preventDefault();
  const { routines, errors } = parseRoutineText($('plantext').value);
  $('preview').hidden = true;
  pendingPlan = null;
  if (errors.length) return note(errors[0]);
  pendingPlan = { programId: crypto.randomUUID(), routines: routines.map(r => ({...r,id:crypto.randomUUID()})) };
  const list = $('previewlist');
  list.replaceChildren();
  for (const routine of routines) {
    const title = document.createElement('h4');
    title.textContent = routine.name;
    const exercises = document.createElement('ul');
    routine.exercises.forEach((exercise, index) => {
      const item = document.createElement('li');
      const detail = document.createElement('small');
      detail.textContent = exerciseDetail(exerciseAt(routine, index));
      item.append(exercise, detail);
      exercises.append(item);
    });
    list.append(title, exercises);
  }
  $('preview').hidden = false;
  $('previewtitle').focus();
  note();
};
$('saveplan').onclick = () => {
  if (!pendingPlan) return;
  const plan = pendingPlan;
  run(async () => {
    const result = await request({action:'import-routines', ...plan, revision});
    resetImport();
    chooseRoutine(result.routineId);
    note(plan.routines.length === 1 ? 'Routine ready.' : plan.routines.length + '-day plan ready.', 2400);
  });
};
function openShare(group, event) {
  $('sharetext').value = formatRoutineText(group);
  $('sharestatus').textContent = '';
  $('nativeshare').hidden = !navigator.share;
  $('sharedialog').classList.toggle('pointer-open', event.detail > 0);
  $('sharedialog').showModal();
}
$('nativeshare').onclick = async () => {
  try { await navigator.share({text: $('sharetext').value}); }
  catch (error) {
    if (error.name !== 'AbortError') $('sharestatus').textContent = 'Use Copy plan to share the text.';
  }
};
$('copyplan').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('sharetext').value);
    $('sharestatus').textContent = 'Plan copied.';
  } catch {
    $('sharetext').select();
    $('sharestatus').textContent = 'Select and copy the plan text.';
  }
};
function quantity(value, unit) {
  return value + ' ' + unit + (value === 1 ? '' : 's');
}
function exerciseDetail({ mode, target, warmup }) {
  const unit = mode === 'seconds' ? 'sec' : 'reps';
  const kind = { seconds: 'Timed hold', completion: 'Completion', assisted: 'Assistance', bodyweight: 'Bodyweight' }[mode];
  return [warmup && 'Warm-up', target && formatTarget(target) + ' ' + unit, kind].filter(Boolean).join(' · ');
}
function logLabel() {
  return logMode === 'completion' ? 'Mark complete' : logMode === 'seconds' ? 'Log hold' : 'Log set';
}
function showMetrics(mode) {
  logMode = mode;
  const timed = mode === 'seconds';
  const completion = mode === 'completion';
  const assisted = mode === 'assisted';
  const load = assisted || mode === 'weight';
  const reps = !timed && !completion;
  for (const [field, visible] of [['reps', reps], ['kg', load], ['seconds', timed]]) {
    $(field + 'metric').hidden = !visible;
    $('setform').elements[field].disabled = !visible;
  }
  $('metrics').hidden = completion;
  $('metrics').classList.toggle('single-metric', !load);
  $('loadlabel').textContent = assisted ? 'Assistance (kg)' : 'Weight (kg)';
  $('lessload').setAttribute('aria-label', assisted ? 'Decrease assistance' : 'Decrease weight');
  $('moreload').setAttribute('aria-label', assisted ? 'Increase assistance' : 'Increase weight');
  $('weighthint').hidden = !load;
  $('weighthint').textContent = assisted ? 'Enter the assistance setting in kg if known.' : 'Leave weight blank for bodyweight.';
  $('logger').dataset.mode = mode;
  if (!$('logset').disabled) $('logset').lastElementChild.textContent = logLabel();
}
function countDescription(count, mode) {
  if (!count) return '';
  if (mode === 'completion') return 'Completed today';
  return quantity(count, mode === 'seconds' ? 'hold' : 'set') + ' logged';
}
function renderQueue(routine, counts) {
  const queue = $('exercisequeue');
  queue.replaceChildren();
  const progress = $('sessionprogress');
  progress.replaceChildren();
  let completed = 0;
  const selectExercise = exercise => {
    if (!exercise || activeExercise === exercise || busy) return;
    if (statusTimer) note();
    activeExercise = exercise;
    $('setform').reset();
    drawTarget(routine, counts);
    if ($('logger').getBoundingClientRect().top < 0) {
      $('exercisename').focus({ preventScroll: true });
      $('logger').scrollIntoView({ block: 'start' });
    }
  };
  $('exercise-nav').hidden = routine.exercises.length < 2;
  $('previous').onclick = () => selectExercise(routine.exercises[routine.exercises.indexOf(activeExercise) - 1]);
  $('next').onclick = () => selectExercise(routine.exercises[(routine.exercises.indexOf(activeExercise) + 1) % routine.exercises.length]);
  let workingIndex = 0;
  for (const [index, exercise] of routine.exercises.entries()) {
    const info = exerciseAt(routine, index);
    const { mode, target, warmup } = info;
    const count = counts.get(exercise) ?? 0;
    const detail = exerciseDetail(info);
    const done = count >= (target?.sets ?? 1);
    if (done) completed++;
    const segment = document.createElement('span');
    if (done) segment.className = 'done';
    else if (count) segment.className = 'started';
    progress.append(segment);
    const control = button('', () => selectExercise(exercise), 'queue-button');
    control.classList.toggle('done', done);
    control.dataset.exercise = exercise;
    const rank = document.createElement('span');
    rank.className = 'queue-index';
    rank.setAttribute('aria-hidden', 'true');
    if (!warmup) workingIndex++;
    if (done) rank.append(symbol('m5 12 4 4 10-10'));
    else if (warmup) rank.append(symbol('M14 2 4.5 14H11l-1 8 9.5-12H13l1-8z'));
    else rank.textContent = String(workingIndex).padStart(2, '0');
    const copy = document.createElement('span');
    copy.className = 'queue-copy';
    const title = document.createElement('strong');
    title.textContent = exercise;
    copy.append(title);
    if (detail) {
      const meta = document.createElement('small');
      meta.textContent = detail;
      copy.append(meta);
    }
    control.append(rank, copy);
    if (target || count) {
      const progress = document.createElement('span');
      progress.className = 'queue-count';
      progress.textContent = target ? count + '/' + target.sets : mode === 'completion' ? 'Done' : quantity(count, mode === 'seconds' ? 'hold' : 'set');
      progress.setAttribute('aria-label', target ? count + ' of ' + quantity(target.sets, mode === 'seconds' ? 'hold' : 'set') + ' logged' : countDescription(count, mode));
      if (target && count >= target.sets) progress.classList.add('complete');
      copy.append(progress);
    }
    const item = document.createElement('li');
    item.className = 'queue-item';
    item.append(control);
    queue.append(item);
  }
  $('exercisecount').textContent = completed + ' of ' + routine.exercises.length + ' done';
}
function drawTarget(routine, counts) {
  const index = routine.exercises.indexOf(activeExercise);
  const info = exerciseAt(routine, index);
  const { mode, target } = info;
  showMetrics(mode);
  const count = counts.get(activeExercise) ?? 0;
  $('exercisename').textContent = activeExercise;
  $('exercisename').classList.toggle('long-name', activeExercise.length >= 16);
  $('exerciseposition').textContent = 'Exercise ' + (index + 1) + ' / ' + routine.exercises.length;
  $('previous').disabled = index === 0;
  const next = routine.exercises[index + 1];
  $('nextlabel').textContent = next ? 'Next' : 'First';
  $('nextname').textContent = next ?? routine.exercises[0];
  $('next').setAttribute('aria-label', (next ? 'Next exercise, ' : 'Back to first exercise, ') + $('nextname').textContent);
  const detail = [exerciseDetail(info), target ? count + ' of ' + quantity(target.sets, mode === 'seconds' ? 'hold' : 'set') + ' logged' : countDescription(count, mode)].filter(Boolean);
  $('target').textContent = detail.join(' · ');
  $('target').hidden = !detail.length;
  const pips = $('setpips');
  pips.replaceChildren();
  pips.hidden = !target || target.sets > 12;
  if (!pips.hidden) {
    for (let i = 0; i < target.sets; i++) {
      const pip = document.createElement('span');
      if (i < count) pip.className = 'done';
      pips.append(pip);
    }
  }
  for (const control of $('exercisequeue').querySelectorAll('button')) {
    control.setAttribute('aria-current', control.dataset.exercise === activeExercise ? 'true' : 'false');
  }
}
function drawTraining(routine, counts) {
  $('training').hidden = !routine;
  $('emptytrain').hidden = Boolean(routine);
  $('routinecontrol').hidden = !routine;
  const nameParts = routine?.name.match(/^day\s+(\d+)\s*[—–:\-]\s*(.+)$/i);
  $('sessiontitle').textContent = nameParts?.[2] ?? routine?.name ?? 'Train';
  $('sessionday').textContent = nameParts ? 'Day ' + nameParts[1] : 'Routine';
  if (!routine) return;
  options($('routine'), state.routines.map(r => [r.id, r.name]), routine.id);
  if (!routine.exercises.includes(activeExercise)) activeExercise = routine.exercises[0];
  renderQueue(routine, counts);
  drawTarget(routine, counts);
}
function fitValue(field) {
  field.classList.toggle('long-value', field.value.length > 4);
}
$('setform').oninput = event => fitValue(event.target);
$('setform').onreset = () => {
  for (const field of $('setform').querySelectorAll('.long-value')) field.classList.remove('long-value');
};
document.querySelectorAll('[data-adjust]').forEach(control => {
  control.onclick = () => {
    if (busy) return;
    const field = $('setform').elements[control.dataset.input];
    const delta = Number(control.dataset.adjust);
    if (field.disabled || (!field.value && delta < 0)) return;
    const value = Math.round(((Number(field.value) || 0) + delta) * 1000) / 1000;
    field.value = Math.min(Number(field.max), Math.max(Number(field.min), value));
    fitValue(field);
  };
});
function options(el, values, value) {
  el.replaceChildren(...values.map(([id,text])=>new Option(text,id)));
  if (values.some(([id])=>id === value)) el.value = value;
}
function row(title, detail, value, remove) {
  const line = document.createElement('div'); line.className = 'row';
  const label = document.createElement('div'), strong = document.createElement('strong'), sub = document.createElement('small');
  strong.textContent = title; sub.textContent = detail; label.append(strong,sub); line.append(label);
  if (value) { const m = document.createElement('span'); m.className = 'measure'; m.textContent = value; line.append(m); }
  if (remove) {
    const control = button('', remove, 'quiet');
    control.append(symbol('M3.5 6h17M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'));
    control.title = 'Remove set';
    control.setAttribute('aria-label', 'Remove set of ' + title);
    line.append(control);
  }
  return line;
}
function emptyState(title, detail, asPanel = true) {
  const element = document.createElement('div');
  element.className = asPanel ? 'panel empty-state' : 'empty-state';
  const heading = document.createElement('h2');
  const description = document.createElement('p');
  heading.textContent = title;
  description.textContent = detail;
  element.append(heading, description);
  return element;
}
function describeEntry(set) {
  if (set.mode === 'seconds') return ['Timed hold', set.seconds + ' sec'];
  if (set.mode === 'completion') return ['Warm-up', 'Completed'];
  if (set.mode === 'assisted') {
    const help = set.assistanceKg === null ? 'Assistance unspecified' : set.assistanceKg + ' kg assistance';
    return [help, quantity(set.reps, 'rep')];
  }
  return [set.kg ? set.kg + ' kg' : 'Bodyweight', quantity(set.reps, 'rep')];
}
function updateRecords(records, set) {
  if (set.mode === 'completion') return;
  // Time, assistance and reps/load are separate comparisons; legacy entries keep their recorded units.
  const mode = set.mode === 'bodyweight' ? 'weight' : set.mode || 'weight';
  const key = set.exercise.toLowerCase() + ':' + mode;
  const record = records.get(key) || { name: set.exercise, mode, best: set, other: null };
  if (mode === 'seconds') {
    if (set.seconds > record.best.seconds) record.best = set;
  } else if (mode === 'assisted') {
    if (set.reps > record.best.reps || (set.reps === record.best.reps &&
        (set.assistanceKg ?? Infinity) < (record.best.assistanceKg ?? Infinity))) record.best = set;
    if (set.assistanceKg !== null && (!record.other || set.assistanceKg < record.other.assistanceKg ||
        (set.assistanceKg === record.other.assistanceKg && set.reps > record.other.reps))) record.other = set;
  } else {
    if (set.reps > record.best.reps || (set.reps === record.best.reps && (set.kg ?? 0) > (record.best.kg ?? 0))) record.best = set;
    if (set.kg && (!record.other || set.kg > record.other.kg ||
        (set.kg === record.other.kg && set.reps > record.other.reps))) record.other = set;
  }
  records.set(key, record);
}
function recordCard(record) {
  const { name, mode, best, other } = record;
  const card = document.createElement('article');
  card.className = 'panel record-card';
  const heading = document.createElement('h2');
  heading.textContent = name;
  heading.prepend(symbol('M6 4h12v4c0 4-2 7-6 7s-6-3-6-7zM6 6H3v1c0 3 1 5 4.5 5M18 6h3v1c0 3-1 5-4.5 5M12 15v5M8 21h8'));
  card.append(heading);
  if (mode === 'seconds') {
    card.append(row('Longest hold', 'Duration', best.seconds + ' sec'));
  } else {
    const [detail, metric] = describeEntry(best);
    card.append(row('Most reps', detail, metric));
    if (other) {
      const assisted = mode === 'assisted';
      const load = assisted ? other.assistanceKg : other.kg;
      card.append(row(assisted ? 'Least assistance' : 'Heaviest set', quantity(other.reps, 'rep'), load + ' kg'));
    }
  }
  return card;
}
function draw() {
  const routine = state.routines.find(r => r.id === selected) || state.routines[0];
  selected = routine?.id;
  renderRoutines();
  const latest = [...state.sets].reverse();
  const today = day(new Date());
  $('date').textContent = today;
  const counts = new Map();
  const modes = new Map(routine?.exercises.map((name, index) => [name, exerciseAt(routine, index).mode]));
  for (const id of ['today','historylist','recordlist']) $(id).replaceChildren();
  const records = new Map();
  let historyDay, lastDay;
  for (const set of latest) {
    const when = day(set.at);
    const [detail, metric] = describeEntry(set);
    if (when !== lastDay) {
      const heading = document.createElement('h2');
      heading.textContent = when;
      heading.prepend(symbol('M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7 3v4m10-4v4M3 10h18'));
      historyDay = document.createElement('article');
      historyDay.className = 'panel history-day';
      historyDay.append(heading);
      $('historylist').append(historyDay);
      lastDay = when;
    }
    historyDay.append(row(set.exercise, detail, metric, () => {
      if (confirm('Remove this set of ' + set.exercise + '?')) run(async () => {
        await request({action:'remove',id:set.id,revision}); draw(); note('Set removed.', 3200);
      });
    }));
    if (when === today && set.routine === selected) {
      $('today').append(row(set.exercise, detail, metric));
      const currentMode = modes.get(set.exercise);
      const loggedMode = set.mode ?? 'weight';
      if (currentMode === loggedMode || (currentMode === 'bodyweight' && !set.mode && set.kg === 0)) {
        counts.set(set.exercise, (counts.get(set.exercise) ?? 0) + 1);
      }
    }
    updateRecords(records, set);
  }
  for (const record of Array.from(records.values()).sort((a, b) => a.name.localeCompare(b.name))) {
    $('recordlist').append(recordCard(record));
  }
  $('historysummary').textContent = latest.length ? quantity($('historylist').childElementCount, 'training day') : '';
  $('recordsummary').textContent = records.size ? quantity(records.size, 'exercise') : '';
  const todayCount = $('today').childElementCount;
  $('todaycount').textContent = todayCount + (todayCount === 1 ? ' entry' : ' entries');
  if (!todayCount) {
    const empty = document.createElement('p');
    empty.className = 'empty-copy';
    empty.append(symbol('M5 4h14v16H5zM9 9h6m-6 4h6m-6 4h3'), 'Your first entry for this routine will appear here.');
    $('today').append(empty);
  }
  if (!latest.length) {
    $('historylist').append(emptyState('No sets logged yet', 'Your completed sets will appear here by date.'));
  }
  if (!records.size) $('recordlist').append(emptyState('No personal records yet', 'Log a set or hold to establish your first record.'));
  drawTraining(routine, counts);
}
$('routine').onchange = () => chooseRoutine($('routine').value);
$('setform').onsubmit = event => {
  event.preventDefault();
  if (busy) return;
  const fields = event.currentTarget.elements;
  const mode = logMode;
  const data = { routine: selected, exercise: activeExercise, mode };
  if (!fields.reps.disabled) data.reps = Number(fields.reps.value);
  if (!fields.seconds.disabled) data.seconds = Number(fields.seconds.value);
  if (mode === 'weight') data.kg = Number(fields.kg.value);
  if (mode === 'assisted') data.assistanceKg = fields.kg.value === '' ? null : Number(fields.kg.value);
  const signature = JSON.stringify(data);
  if (pendingSet?.signature !== signature) pendingSet = {signature,id:crypto.randomUUID()};
  const submit = $('logset');
  submit.disabled = true;
  submit.lastElementChild.textContent = 'Saving…';
  run(async () => {
    await request({action:'set',...data,id:pendingSet.id,revision});
    pendingSet = null;
    draw();
    note(mode === 'seconds' ? 'Hold saved.' : mode === 'completion' ? 'Warm-up complete.' : 'Set saved.', 1800);
  }, '').finally(() => {
    submit.disabled = false;
    submit.lastElementChild.textContent = logLabel();
  });
};
run(async () => { try { openBook(await request()); } catch (err) { if (err.status !== 401) throw err; signedOut(); note(); } });
