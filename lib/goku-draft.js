import { indiaDate } from '../public/health-data.js';
import { exerciseAt, parseRoutineText } from '../public/routines.js';

const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sameName = (a, b) => normalize(a) === normalize(b);
const integer = (value, max) => Number.isInteger(value) && value > 0 && value <= max;
const load = value => Number.isFinite(value) && value >= 0 && value <= 2000;
const writeWords = /\b(?:log|logged|record|recorded|save|add|did|completed|finished|held|lifted|pressed|sets?|reps?|seconds?|minutes?)\b/i;
const hypothetical = /\b(?:should i|what if|could i|can i|how (?:do|should)|if i|planning to|want to|will|did not|didn't|don't|do not)\b/i;

export function appDestination(text) {
  const match = text.trim().match(/^(?:please\s+)?(?:open|go to|take me to|show(?: me)?|view)\s+(?:my\s+|the\s+)?(train(?:ing)?|workouts?|(?:workout )?routines?|(?:workout )?history|(?:personal )?records?|prs|nutrition|(?:food |meal )?diary|body(?: measurements)?|health|measurements?)\s*[.!?]*$/i);
  if (!match) return null;
  const area = normalize(match[1]);
  if (/^train|^workouts?$/.test(area)) return 'train';
  if (area.includes('routine')) return 'routines';
  if (area.includes('history')) return 'history';
  if (area.includes('record') || area === 'prs') return 'records';
  if (area.includes('diary') || area === 'nutrition') return 'nutrition';
  return 'body';
}

export function routineDraft(text) {
  const command = /^(?:please\s+)?(?:import|save|add|create)\s+(?:(?:this|my|a|the)\s+)?(?:workout\s+)?(?:routines?|plan)\s*:?[ \t]*\n/i;
  const inline = text.match(/^(?:please\s+)?(?:create|save|add|import)\s+(?:(?:my|a|the)\s+)?(?:workout\s+)?routine\s+(?:called|named)\s+(.{1,80}?)\s+with\s+(.+?)[.!]?$/i);
  if (inline) {
    const list = inline[2].split(/\s*(?:,|;|\band\b)\s*/i).filter(Boolean);
    text = '# ' + inline[1] + '\n' + list.map((name, i) => (i + 1) + '. ' + name).join('\n');
  }
  const stripped = text.replace(command, '').trim();
  const looksLikePlan = /^day\s+\d+\b/i.test(stripped) ||
    (/^#{1,6}\s+/.test(stripped) && /\n\s*(?:\d+[.)]|[-*•])\s+/.test(stripped));
  if (stripped === text.trim() && !looksLikePlan) {
    return /^(?:please\s+)?(?:import|save|add|create)\s+(?:(?:this|my|a|the)\s+)?(?:workout\s+)?(?:routine|plan)\b/i.test(text)
      ? { entries: [], question: 'Paste the routine with a title such as “Day 1 — Upper body”, followed by one exercise per line.' }
      : null;
  }
  const result = parseRoutineText(stripped);
  if (result.errors.length) return { entries: [], question: result.errors[0] };
  if (!result.routines.length) return { entries: [], question: 'Add a title and list the exercises one per line.' };
  return { entries: [{ type: 'import-routines', routines: result.routines }] };
}

function compatibleNames(exercise) {
  const canonical = normalize(exercise);
  return [...new Set([canonical, canonical.replace(/\b(hangs|planks|sits|presses|raises|curls|pushups|pullups)$/, (word) => word === 'presses' ? 'press' : word.slice(0, -1))])];
}

function exactExercise(input, exercise) {
  const label = normalize(input);
  return compatibleNames(exercise).includes(label) || compatibleNames(input).includes(normalize(exercise));
}

export function workoutPromptContext(state, routineId) {
  const selection = state.routines.find(routine => routine.id === routineId);
  const routines = selection ? [selection, ...state.routines.filter(r => r !== selection)] : state.routines;
  return routines.slice(0, 18).map(routine => ({
    routine: routine.name,
    selected: routine === selection,
    exercises: routine.exercises.slice(0, 25).map((name, index) => ({
      name, mode: exerciseAt(routine, index).mode
    }))
  }));
}

function pickExercise(input, state, selectedId, explicitRoutine) {
  if (typeof input !== 'string' || !input.trim()) return { error: 'Name an exercise from your saved routines.' };
  const available = state.routines.flatMap(routine => routine.exercises.map((exercise, index) => ({
    routine, exercise, mode: exerciseAt(routine, index).mode
  })).filter(({ exercise }) => exactExercise(input, exercise)));
  if (explicitRoutine) {
    const matched = available.filter(({ routine }) => sameName(routine.name, explicitRoutine) ||
      (/^day \d+$/i.test(explicitRoutine) && normalize(routine.name).startsWith(normalize(explicitRoutine) + ' ')));
    if (matched.length === 1) return matched[0];
    if (!matched.length) return { error: 'I couldn’t find that exercise in the routine you named. Use the names shown under Routines.' };
  } else {
    const selected = available.find(({ routine }) => routine.id === selectedId);
    if (selected) return selected;
    if (available.length === 1) return available[0];
  }
  if (!available.length) return { error: 'I couldn’t match that exercise to your routines. Use its saved name or import a routine first.' };
  return { error: 'That exercise is in multiple routines. Name the routine, or select it in Train before logging.' };
}

function explicitOldDate(text) {
  return /\b(?:yesterday|last (?:night|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d+ days? ago|tomorrow)\b/i.test(text) ||
    (text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? indiaDate()) !== indiaDate();
}

export function normalizeSet(item, state, selectedId) {
  if (item.date && item.date !== indiaDate()) return { error: 'Chat can draft workout sets for today. Open History to review older sets.' };
  const match = pickExercise(item.name, state, selectedId, item.routine);
  if (match.error) return match;
  const { routine, exercise, mode } = match;
  const entry = { type: 'set', routine: routine.id, routineName: routine.name, exercise, mode };
  const count = item.count ?? 1;
  if (!integer(count, 20)) return { error: 'Log at most 20 workout sets in one message.' };
  if (mode === 'completion') return { entries: Array.from({ length: count }, () => ({ ...entry })) };
  if (mode === 'seconds') {
    if (!integer(item.seconds, 9999)) return { error: 'How long was each hold? Include seconds or minutes.' };
    entry.seconds = item.seconds;
  } else {
    if (!integer(item.reps, 9999)) return { error: 'How many reps did you do per set?' };
    entry.reps = item.reps;
    if (mode === 'weight') {
      if (!load(item.kg)) return { error: 'What weight did you use? Say kg or lb, or say “no added weight”.' };
      entry.kg = item.kg;
    } else if (mode === 'assisted') {
      if (item.assistanceKg != null && !load(item.assistanceKg)) return { error: 'How much assistance did you use?' };
      entry.assistanceKg = item.assistanceKg ?? null;
    } else if (item.kg || item.assistanceKg) {
      return { error: 'That exercise is set to log bodyweight reps. Choose the weighted version of the exercise if you used added weight.' };
    }
  }
  return { entries: Array.from({ length: count }, () => ({ ...entry })) };
}

function routineMention(text, state) {
  const label = normalize(text);
  return state.routines.find(routine => (' ' + label + ' ').includes(' ' + normalize(routine.name) + ' '))?.name ||
    text.match(/\b(?:on|in|for)\s+(day\s+\d+)\b/i)?.[1] || null;
}

function detectExercise(text, state) {
  const phrase = ' ' + normalize(text) + ' ';
  const names = [...new Set(state.routines.flatMap(routine => routine.exercises))];
  const matches = names.filter(name => compatibleNames(name).some(label => phrase.includes(' ' + label + ' ')));
  return matches.filter(name => !matches.some(other => name !== other && (' ' + normalize(other) + ' ').includes(' ' + normalize(name) + ' ')));
}

export function workoutMentioned(text, state) {
  return /\b(?:reps?|sets?|workout|exercise|lifted|assistance|press|pull ups?|push ups?|squat|plank|hangs?)\b/i.test(text) ||
    detectExercise(text, state).length > 0;
}

export function fallbackWorkout(text, state, selectedId) {
  const entries = [], errors = [];
  if (!writeWords.test(text) || hypothetical.test(text) || /\?\s*$/.test(text)) return { entries, errors };
  const clauses = text.split(/[;,\n]|\s+and\s+(?=(?:i\s|log(?:ged)?\b|held\b|did\b|save\b|completed\b|finished\b|record\b|weighed\b|ate\b|had\b))/i);
  for (const clause of clauses) {
    const names = detectExercise(clause, state);
    if (!names.length || !writeWords.test(clause)) continue;
    if (names.length !== 1) { errors.push('Give each exercise its own line with its sets and reps.'); continue; }
    if (explicitOldDate(clause)) { errors.push('Chat can draft workout sets for today. Open History to review older sets.'); continue; }
    const routine = routineMention(clause, state) || routineMention(text, state);
    const match = pickExercise(names[0], state, selectedId, routine);
    if (match.error) { errors.push(match.error); continue; }
    const compact = clause.match(/\b(\d+)\s*[×x]\s*(\d+)(?:\s*(seconds?|secs?|s|minutes?|mins?|m)\b)?/i);
    const volume = clause.match(/\b(\d+)\s+sets?\s+of\s+(\d+)(?:\s*(seconds?|secs?|s|minutes?|mins?|m)\b)?/i);
    const pair = compact || volume;
    const count = pair ? Number(pair[1]) : Number(clause.match(/\b(\d+)\s+sets?\b/i)?.[1] ?? 1);
    const reps = pair && !pair[3] ? Number(pair[2]) : Number(clause.match(/\b(\d+)\s*reps?\b/i)?.[1] ?? NaN);
    const hold = pair?.[3] ? [null, pair[2], pair[3]] : clause.match(/\b(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m)\b/i);
    const seconds = hold ? Math.round(Number(hold[1]) * (/^m/i.test(hold[2]) ? 60 : 1)) : null;
    const weight = clause.match(/\b(\d+(?:\.\d+)?)\s*(kg|kilograms?|lbs?|pounds?)\b/i);
    const kg = weight ? Math.round(Number(weight[1]) * (/^lb|^pound/i.test(weight[2]) ? 0.45359237 : 1) * 100) / 100
      : /\b(?:unweighted|bodyweight|no added weight|without weight)\b/i.test(clause) ? 0 : null;
    const result = normalizeSet({ name: match.exercise, routine, count, reps, seconds,
      kg: match.mode === 'assisted' ? null : kg, assistanceKg: match.mode === 'assisted' ? kg : null }, state, selectedId);
    if (result.error) errors.push(result.error);
    else if (entries.length + result.entries.length > 20) errors.push('Log at most 20 workout sets in one message.');
    else entries.push(...result.entries);
  }
  return { entries, errors };
}

export function workoutQuery(text, state) {
  const match = /\b(?:workout (?:history|summary|log)|sets? (?:did i|i) log|training (?:history|summary)|how many sets)\b/i.test(text);
  const best = /\b(?:best|heaviest|personal record|my pr|longest hold|least assistance)\b/i.test(text) &&
    (/\?\s*$/.test(text) || /\b(?:what|show|tell)\b/i.test(text));
  if (!match && !best) return null;
  if (writeWords.test(text) && !/^(?:how|what|when|did|show|tell|give|open|my\b)/i.test(text)) return null;
  const names = detectExercise(text, state);
  if (best) {
    if (names.length !== 1) return { navigate: 'records', answer: 'Open Records for your personal bests. Name an exercise if you want its numbers here.' };
    const name = names[0];
    const sets = state.sets.filter(set => sameName(set.exercise, name));
    if (!sets.length) return { navigate: 'records', answer: 'No sets are saved for ' + name + ' yet.' };
    const reps = Math.max(...sets.map(set => Number(set.reps) || 0));
    const weight = Math.max(...sets.map(set => Number(set.kg) || 0));
    const seconds = Math.max(...sets.map(set => Number(set.seconds) || 0));
    const assistance = Math.min(...sets.map(set => set.assistanceKg ?? Infinity));
    const details = [
      reps && reps + ' reps',
      weight && weight + ' kg heaviest',
      seconds && seconds + ' seconds longest hold',
      Number.isFinite(assistance) && assistance + ' kg least assistance'
    ].filter(Boolean);
    return { navigate: 'records', answer: name + ': ' + (details.join(', ') || 'completion logged') + '.' };
  }
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const date = explicit || (/(?:yesterday|last night)/i.test(text) ? indiaDate(-1) : indiaDate());
  const count = state.sets.filter(set => Number.isFinite(Date.parse(set.at)) &&
    indiaDate(0, new Date(set.at)) === date && (!names.length || names.some(name => sameName(name, set.exercise)))).length;
  const detail = names.length === 1 ? ' for ' + names[0] : '';
  const label = explicit ? 'on ' + explicit : date === indiaDate() ? 'today' : 'yesterday';
  return { navigate: 'history', answer: 'You logged ' + count + (count === 1 ? ' set' : ' sets') + detail + ' ' + label + '.' };
}
