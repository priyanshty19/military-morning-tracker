const dayHeading = /^day\s+\d+(?:\s*(?:[—–:\-]\s*|\s+).*)?$/i;
const listMarker = /^(?:(\d{1,3})[.)]\s*|[-*•]\s+)/;
const target = /\s+(?:[—–:\-]\s*)?(\d+)\s*[×x]\s*(\d+)(?:\s*[—–\-]\s*(\d+))?(?:\s*(reps?|s|secs?|seconds?))?\s*$/i;
const looksLikeTarget = /\s+(?:[—–:\-]\s*)?\d+\s*(?:×|x(?=\s|\d|$))/i;

export const routineLimits = Object.freeze({ text: 12000, name: 80, exercises: 60, routines: 20 });

const explicitMode = /\s+\[(seconds|completion|bodyweight|assisted|weight)\]$/i;
const modes = ['seconds', 'completion', 'bodyweight', 'assisted', 'weight'];

export function validMode(mode) {
  return modes.includes(mode);
}

export function exerciseMode(name, override) {
  if (validMode(override)) return override;
  const label = name.toLowerCase().replace(/[–—-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\bweighted\b/.test(label)) return 'weight';
  if (/\bassisted\b/.test(label)) return 'assisted';
  if (/^(?:(?:dead|active|passive|bar) hangs?|hangs?|(?:front |side |forearm |high |low )?planks?|wall sits?|(?:isometric )?holds?)$/.test(label)) return 'seconds';
  if (/^(?:hip (?:movements?|mobility)|warm up|mobility)$/.test(label)) return 'completion';
  if (/^(?:bodyweight\b.*|push\s?ups?|pull\s?ups?|chin\s?ups?|dips?)$/.test(label)) return 'bodyweight';
  return 'weight';
}

export function exerciseAt(routine, index) {
  const name = routine.exercises[index];
  const target = routine.targets?.[index];
  const inferred = exerciseMode(name, routine.modes?.[index]);
  const mode = inferred === 'completion' && target ? 'bodyweight' : inferred;
  return { mode, target, warmup: routine.warmups?.[index] };
}

export function validTarget(value) {
  return Number.isInteger(value?.sets) && value.sets >= 1 && value.sets <= 99 &&
    Number.isInteger(value.min) && value.min >= 1 && value.min <= 9999 &&
    Number.isInteger(value.max) && value.max >= value.min && value.max <= 9999;
}

export function parseRoutineText(text) {
  const routines = [];
  const errors = [];
  if (typeof text !== 'string' || !text.trim()) return { routines, errors: ['Enter your routine text.'] };
  if (text.length > routineLimits.text) return { routines, errors: ['The routine text is too long. Split it into smaller imports.'] };
  let current;
  let recognizedHeadings = 0;
  const names = new Set();

  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim().replace(/^(\*\*|__)(.+)\1$/, '$2');
    if (!line) continue;
    const problem = message => errors.push(`Line ${index + 1}. ${message}`);
    const markdown = /^(?:#{1,6}\s+|routine\s*:\s*)(.*)$/i.exec(line);
    if (markdown || dayHeading.test(line)) {
      const name = (markdown?.[1] ?? line).trim();
      recognizedHeadings += 1;
      current = undefined;
      if (!name || name.length > routineLimits.name) {
        problem(`Use a routine name up to ${routineLimits.name} characters.`);
      } else if (recognizedHeadings > routineLimits.routines) {
        problem(`Import up to ${routineLimits.routines} routines at once.`);
      } else if (names.has(name.toLowerCase())) {
        problem(`“${name}” already appears in this import.`);
      } else {
        current = { name, exercises: [], targets: [], warmups: [], modes: [] };
        routines.push(current);
        names.add(name.toLowerCase());
      }
      continue;
    }
    if (!current) {
      if (!recognizedHeadings) problem('Start with a day heading or a title beginning with “# ”.');
      continue;
    }
    const marker = listMarker.exec(line);
    let exercise = line.slice(marker?.[0].length ?? 0).trim();
    const warmupLabel = /^warm[\s-]?up\s*:\s*/i;
    const warmup = marker?.[1] === '0' || warmupLabel.test(exercise);
    exercise = exercise.replace(warmupLabel, '');
    const match = target.exec(exercise);
    let prescription = null;
    let unit;
    if (match) {
      prescription = { sets: Number(match[1]), min: Number(match[2]), max: Number(match[3] ?? match[2]) };
      unit = match[4]?.toLowerCase();
      exercise = exercise.slice(0, match.index).trim();
      if (!validTarget(prescription)) {
        problem('Check the set count and rep range.');
        continue;
      }
    } else if (looksLikeTarget.test(exercise) || /\s[—–:]\s*$/.test(exercise)) {
      problem('Use a target like “3 × 6–10” or “3 × 10”.');
      continue;
    }

    const tag = explicitMode.exec(exercise);
    if (tag) exercise = exercise.slice(0, tag.index).trim();
    let mode = tag?.[1].toLowerCase();
    if (unit && !unit.startsWith('rep')) {
      if (mode && mode !== 'seconds') {
        problem('A seconds target needs a timed exercise.');
        continue;
      }
      mode = 'seconds';
    } else if (unit && exerciseMode(exercise, mode) === 'seconds') {
      if (mode) {
        problem('Use seconds for a timed exercise.');
        continue;
      }
      mode = 'bodyweight';
    }
    if (mode === 'completion' && prescription) {
      problem('A completion-only exercise cannot have a set and rep target.');
      continue;
    }

    if (!exercise || exercise.length > routineLimits.name || /^[—–*•:#-]+$/.test(exercise)) {
      problem(`Enter an exercise name up to ${routineLimits.name} characters.`);
      continue;
    }
    if (current.exercises.length >= routineLimits.exercises) {
      problem(`Use up to ${routineLimits.exercises} exercises in “${current.name}”.`);
      continue;
    }
    if (current.exercises.some(name => name.toLowerCase() === exercise.toLowerCase())) {
      problem(`“${exercise}” is listed twice in “${current.name}”.`);
      continue;
    }
    current.exercises.push(exercise);
    current.targets.push(prescription);
    current.warmups.push(warmup);
    current.modes.push(mode ?? null);
  }
  for (const routine of routines) {
    if (!routine.exercises.length) errors.push(`Add at least one exercise to “${routine.name}”.`);
  }
  return { routines, errors };
}

export function formatTarget(value) {
  if (!validTarget(value)) return '';
  const reps = value.min === value.max ? value.min : `${value.min}–${value.max}`;
  return `${value.sets} × ${reps}`;
}

export function formatRoutineText(routines) {
  return routines.map(routine => {
    const heading = dayHeading.test(routine.name) ? routine.name : `# ${routine.name}`;
    let number = 0;
    const exercises = routine.exercises.map((exercise, index) => {
      const { mode, target, warmup } = exerciseAt(routine, index);
      const prescription = formatTarget(target);
      const changed = mode !== exerciseMode(exercise) && routine.modes?.[index] && !(mode === 'seconds' && prescription);
      return `${warmup ? 0 : ++number}. ${exercise}${changed ? ` [${mode}]` : ''}${prescription ? ` — ${prescription}${mode === 'seconds' ? ' sec' : ''}` : ''}`;
    });
    return [heading, ...exercises].join('\n');
  }).join('\n\n');
}
