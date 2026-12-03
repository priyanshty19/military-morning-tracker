import { formatRoutineText, formatTarget, parseRoutineText } from './routines.js';

const $ = id => document.getElementById(id);
let state, revision, editing, selected, busy = false, pendingSet, pendingPlan;
const day = date => new Date(date).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
$('date').textContent = day(new Date());
function note(message='') { $('status').textContent = message; }
async function request(body) {
  const res = await fetch('/api/log',body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {});
  const result = await res.json();
  if (!res.ok) throw Object.assign(new Error(result.error || 'Could not open the log.'),{status:res.status});
  if (result.state) { state = result.state; revision = result.revision; }
  return result;
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.setAttribute('aria-busy','true');
  note('Working…');
  try { await fn(); }
  catch (err) {
    if (err.status === 409) { try { await request(); draw(); } catch {} }
    if (err.status === 401) signedOut();
    note(err.message || 'Connection interrupted. Try again.');
  } finally { busy = false; document.body.removeAttribute('aria-busy'); }
}
function signedOut() {
  state = null; selected = null; pendingSet = null;
  $('mobilelogin').reset(); $('login').reset();
  resetImport();
  if ($('sharedialog').open) $('sharedialog').close();
  $('sharetext').value = '';
  for (const id of ['book','logout']) $(id).hidden = true;
  $('welcome').hidden = false;
}
function openBook() {
  $('welcome').hidden = true;
  $('book').hidden = $('logout').hidden = false;
  editing = undefined; $('routineform').hidden = true;
  resetImport();
  tab('train'); draw(); note();
}
function tab(name) {
  for (const el of document.querySelectorAll('[data-tab]')) {
    const active = el.dataset.tab === name;
    el.setAttribute('aria-current',active ? 'page' : 'false'); $(el.dataset.tab).hidden = !active;
  }
}
document.querySelectorAll('[data-tab]').forEach(el => el.onclick = () => tab(el.dataset.tab));
$('mobilelogin').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  run(async () => {
    await request({action:'mobile-login',phone:form.elements.phone.value,otp:form.elements.otp.value});
    form.reset(); openBook();
  });
};
$('login').onsubmit = event => {
  event.preventDefault();
  run(async () => { await request({action:'login',key:$('login').elements.key.value.trim()}); $('login').reset(); openBook(); });
};
$('logout').onclick = () => run(async () => { await request({action:'logout'}); signedOut(); note(); });
function button(label, onClick, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.className = className;
  element.onclick = onClick;
  return element;
}
function train(routine) {
  selected = routine.id;
  $('setform').reset();
  tab('train');
  draw();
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
    heading.append(title, button('Share plan', () => openShare(group), 'secondary'));
    panel.append(heading);
    for (const routine of group) {
      const count = routine.exercises.length;
      const entry = row(group.length > 1 ? routine.name : '', count + (count === 1 ? ' exercise' : ' exercises'));
      const actions = document.createElement('div');
      actions.className = 'routine-actions';
      actions.append(button('Train', () => train(routine)), button('Edit', () => editor(routine)));
      entry.firstChild.append(actions);
      entry.firstChild.className = 'routine-title';
      panel.append(entry);
    }
    list.append(panel);
  }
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
$('setup').onclick = () => tab('routines');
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
    selected = id;
    $('routineform').hidden = true;
    draw();
    note('Routine saved.');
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
      detail.textContent = [routine.warmups[index] && 'Warm-up', formatTarget(routine.targets[index])].filter(Boolean).join(' · ');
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
    selected = result.routineId;
    resetImport();
    draw();
    note(plan.routines.length === 1 ? 'Routine ready.' : plan.routines.length + '-day plan ready.');
  });
};
function openShare(group) {
  $('sharetext').value = formatRoutineText(group);
  $('sharestatus').textContent = '';
  $('nativeshare').hidden = !navigator.share;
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
function drawTarget() {
  const root = $('target');
  const routine = state.routines.find(r => r.id === selected);
  const exercise = $('exercise').value;
  const index = routine?.exercises.indexOf(exercise);
  const target = routine?.targets?.[index];
  const prescription = formatTarget(target);
  const warmup = routine?.warmups?.[index];
  const today = day(new Date());
  const count = prescription ? state.sets.filter(set =>
    set.routine === selected && set.exercise === exercise && day(set.at) === today).length : 0;
  root.textContent = [warmup && 'Warm-up', prescription && prescription + ' reps',
    prescription && count + ' of ' + target.sets + ' sets logged today'].filter(Boolean).join(' · ');
  root.hidden = !root.textContent;
}
function options(el, values, value) {
  el.replaceChildren(...values.map(([id,text])=>new Option(text,id)));
  if (values.some(([id])=>id === value)) el.value = value;
}
function row(title, detail, value, remove) {
  const line = document.createElement('div'); line.className = 'row';
  const label = document.createElement('div'), strong = document.createElement('strong'), sub = document.createElement('small');
  strong.textContent = title; sub.textContent = detail; label.append(strong,sub); line.append(label);
  if (value) { const m = document.createElement('span'); m.className = 'measure'; m.textContent = value; line.append(m); }
  if (remove) { const b = document.createElement('button'); b.textContent = 'Remove'; b.onclick = remove; line.append(b); }
  return line;
}
function placeholder(el,text) { el.textContent = text; }
function draw() {
  const routine = state.routines.find(r=>r.id === selected) || state.routines[0];
  selected = routine?.id;
  $('training').hidden = !routine;
  $('emptytrain').hidden = Boolean(routine);
  renderRoutines();
  if (routine) {
    options($('routine'),state.routines.map(r=>[r.id,r.name]),selected);
    options($('exercise'),routine.exercises.map(x=>[x,x]),$('exercise').value);
    drawTarget();
  }
  const latest = [...state.sets].reverse();
  for (const id of ['today','historylist','recordlist']) $(id).replaceChildren();
  const records = new Map();
  let lastDay;
  for (const set of latest) {
    const when = day(set.at), load = set.kg ? set.kg + ' kg' : 'Bodyweight';
    const detail = set.reps + (set.reps === 1 ? ' rep' : ' reps') + ' · ' + load;
    if (when !== lastDay) { const h = document.createElement('h2'); h.textContent = when; $('historylist').append(h); lastDay = when; }
    $('historylist').append(row(set.exercise,detail,'',()=> {
      if (confirm('Remove this set of ' + set.exercise + '?')) run(async () => {
        await request({action:'remove',id:set.id,revision}); draw(); note('Set removed.');
      });
    }));
    if (when === day(new Date()) && set.routine === selected) $('today').append(row(set.exercise,load,set.reps + ' reps'));
    const key = set.exercise.toLowerCase();
    const record = records.get(key) || {name:set.exercise,heavy:set,best:set};
    if (set.kg > record.heavy.kg || (set.kg === record.heavy.kg && set.reps > record.heavy.reps)) record.heavy = set;
    if (set.reps > record.best.reps || (set.reps === record.best.reps && set.kg > record.best.kg)) record.best = set;
    records.set(key,record);
  }
  for (const r of Array.from(records.values()).sort((a,b)=>a.name.localeCompare(b.name))) {
    const h = document.createElement('h2'); h.textContent = r.name; $('recordlist').append(h);
    $('recordlist').append(row('Most reps',r.best.kg ? r.best.kg+' kg' : 'Bodyweight',r.best.reps+' reps'));
    if (r.heavy.kg) $('recordlist').append(row('Heaviest set',r.heavy.reps+' reps',r.heavy.kg+' kg'));
  }
  if (!$('today').children.length) placeholder($('today'),'Your next set starts today’s log.');
  if (!latest.length) { placeholder($('historylist'),'Log a set to start your history.'); placeholder($('recordlist'),'Your first set establishes a personal record.'); }
}
$('routine').onchange = () => { selected = $('routine').value; draw(); };
$('exercise').onchange = drawTarget;
$('setform').onsubmit = event => {
  event.preventDefault();
  const fields = event.target.elements;
  const data = {routine:selected,exercise:$('exercise').value,reps:Number(fields.reps.value),kg:Number(fields.kg.value)};
  const signature = JSON.stringify(data);
  if (pendingSet?.signature !== signature) pendingSet = {signature,id:crypto.randomUUID()};
  run(async () => {
    await request({action:'set',...data,id:pendingSet.id,revision}); pendingSet = null; draw(); note('Set saved.');
  });
};
run(async () => { try { await request(); openBook(); } catch (err) { if (err.status !== 401) throw err; signedOut(); note(); } });
