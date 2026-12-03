const $ = id => document.getElementById(id);
let state, revision, editing, selected, busy = false, pendingSet;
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
  $('secret').value = ''; $('login').reset();
  for (const id of ['book','backup','logout']) $(id).hidden = true;
  $('welcome').hidden = false;
}
function openBook() {
  $('welcome').hidden = $('backup').hidden = true;
  $('book').hidden = $('logout').hidden = false;
  editing = undefined; $('routineform').hidden = true;
  tab('train'); draw(); note();
}
function tab(name) {
  for (const el of document.querySelectorAll('[data-tab]')) {
    const active = el.dataset.tab === name;
    el.setAttribute('aria-current',active ? 'page' : 'false'); $(el.dataset.tab).hidden = !active;
  }
}
document.querySelectorAll('[data-tab]').forEach(el => el.onclick = () => tab(el.dataset.tab));
$('create').onclick = () => run(async () => {
  const result = await request({action:'create'});
  $('welcome').hidden = true; $('backup').hidden = false; $('secret').value = result.key; note();
});
$('copy').onclick = () => run(async () => { await navigator.clipboard.writeText($('secret').value); note('Key copied. Save it in Passwords.'); });
$('ready').onclick = () => run(async () => { await request(); $('secret').value = ''; openBook(); });
$('login').onsubmit = event => {
  event.preventDefault();
  run(async () => { await request({action:'login',key:$('login').elements.key.value.trim()}); $('login').reset(); openBook(); });
};
$('logout').onclick = () => run(async () => { await request({action:'logout'}); signedOut(); note(); });
function editor(routine) {
  editing = routine?.id ?? null;
  $('routineform').hidden = false; $('training').hidden = true;
  $('editorTitle').textContent = routine ? 'Edit routine' : 'Create a routine';
  $('routineform').elements.name.value = routine?.name ?? '';
  $('routineform').elements.exercises.value = routine?.exercises.join('\n') ?? '';
  $('cancel').hidden = !state.routines.length;
}
$('edit').onclick = () => editor(state.routines.find(r => r.id === selected));
$('add').onclick = () => editor();
$('cancel').onclick = () => { editing = undefined; $('routineform').hidden = true; draw(); };
$('routineform').onsubmit = event => {
  event.preventDefault();
  const fields = event.target.elements;
  const id = editing || crypto.randomUUID();
  const exercises = fields.exercises.value.split('\n').map(s => s.trim()).filter(Boolean);
  run(async () => {
    await request({action:'routine',id,name:fields.name.value,exercises,revision});
    editing = undefined; selected = id; $('routineform').hidden = true; draw(); note('Routine saved.');
  });
};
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
  if (!routine && editing === undefined) editor();
  $('training').hidden = !routine || !$('routineform').hidden;
  if (routine) {
    options($('routine'),state.routines.map(r=>[r.id,r.name]),selected);
    options($('exercise'),routine.exercises.map(x=>[x,x]),$('exercise').value);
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
