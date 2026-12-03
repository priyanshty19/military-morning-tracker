const dayHeading = /^day\s+\d+(?:\s*(?:[—–:\-]\s*|\s+).*)?$/i;
const listMarker = /^(?:(\d{1,3})[.)]\s*|[-*•]\s+)/;
const target = /\s+(?:[—–:\-]\s*)?(\d+)\s*[×x]\s*(\d+)(?:\s*[—–\-]\s*(\d+))?(?:\s+reps?)?\s*$/i;
const looksLikeTarget = /\s+(?:[—–:\-]\s*)?\d+\s*(?:×|x(?=\s|\d|$))/i;

export const routineLimits = Object.freeze({ text: 12000, name: 80, exercises: 60, routines: 20 });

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
        current = { name, exercises: [], targets: [], warmups: [] };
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
    if (match) {
      prescription = { sets: Number(match[1]), min: Number(match[2]), max: Number(match[3] ?? match[2]) };
      exercise = exercise.slice(0, match.index).trim();
      if (!validTarget(prescription)) {
        problem('Check the set count and rep range.');
        continue;
      }
    } else if (looksLikeTarget.test(exercise) || /\s[—–:]\s*$/.test(exercise)) {
      problem('Use a target like “3 × 6–10” or “3 × 10”.');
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
      const prescription = formatTarget(routine.targets?.[index]);
      return `${routine.warmups?.[index] ? 0 : ++number}. ${exercise}${prescription ? ` — ${prescription}` : ''}`;
    });
    return [heading, ...exercises].join('\n');
  }).join('\n\n');
}
