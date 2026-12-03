import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { createHash, randomBytes } from 'node:crypto';
import { exerciseAt, formatRoutineText, routineLimits, validMode, validTarget } from '../public/routines.js';

const cookie = '__Host-reveille';
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const idPattern = /^[a-f0-9-]{36}$/;
const pathFor = key => 'accounts/' + createHash('sha256').update(key).digest('hex') + '.json';
const options = { access: 'private', contentType: 'application/json', addRandomSuffix: false };
const empty = () => ({ routines: [], sets: [] });
async function loadWorkout(path, demo) {
  const read = () => get(path, { access: 'private', useCache: false });
  const existing = await read();
  if (existing || !demo) return existing;
  const sample = empty();
  sample.routines.push({
    id: '8f876305-2d1f-4abc-a6d7-66263174afd8',
    name: 'Day 1 — Sample strength session',
    exercises: ['Dead Hangs', 'Incline Smith Press', 'Leg Press'],
    warmups: [true, false, false],
    targets: [null, { sets: 3, min: 6, max: 10 }, { sets: 3, min: 8, max: 12 }]
  });
  try {
    await put(path, JSON.stringify(sample), options);
  } catch (error) {
    const concurrent = await read();
    if (!concurrent) throw error;
    return concurrent;
  }
  return read();
}
function session(res, key, seconds) {
  res.setHeader('Set-Cookie', cookie + '=' + key + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seconds);
}
function cleanRoutine(input) {
  if (!input || typeof input.id !== 'string' || !idPattern.test(input.id) ||
      typeof input.name !== 'string' || !input.name.trim() || input.name.length > routineLimits.name ||
      /[\r\n]/.test(input.name) || !Array.isArray(input.exercises) ||
      !input.exercises.length || input.exercises.length > routineLimits.exercises ||
      input.exercises.some(x => typeof x !== 'string' || !x.trim() || x.length > routineLimits.name || /[\r\n]/.test(x))) return null;

  const exercises = input.exercises.map(x => x.trim());
  const { targets = exercises.map(() => null), warmups = exercises.map(() => false), modes = exercises.map(() => null) } = input;
  if (!Array.isArray(targets) || targets.length !== exercises.length ||
      !Array.isArray(warmups) || warmups.length !== exercises.length ||
      warmups.some(value => typeof value !== 'boolean') ||
      !Array.isArray(modes) || modes.length !== exercises.length ||
      modes.some((value, index) => value !== null && (!validMode(value) || (value === 'completion' && targets[index])))) return null;

  if (targets.some(target => target !== null && !validTarget(target))) return null;

  // Older clients may repeat exercise names in a routine. Keep the first entry.
  const first = exercises.map((name, index) => exercises.indexOf(name) === index);
  return {
    id: input.id, name: input.name.trim(), exercises: exercises.filter((_, i) => first[i]),
    targets: targets.filter((_, i) => first[i]).map(target => target && ({
      sets: target.sets, min: target.min, max: target.max
    })),
    warmups: warmups.filter((_, i) => first[i]),
    modes: modes.filter((_, i) => first[i])
  };
}
function saveImport(state, body) {
  if (typeof body.programId !== 'string' || !idPattern.test(body.programId) ||
      !Array.isArray(body.routines) || !body.routines.length || body.routines.length > routineLimits.routines) return false;
  const routines = body.routines.map(cleanRoutine);
  if (routines.some(routine => !routine) || new Set(routines.map(r => r.id)).size !== routines.length) return false;

  const existingGroups = new Map();
  for (const routine of state.routines) {
    const key = routine.programId || routine.id;
    if (!existingGroups.has(key)) existingGroups.set(key, []);
    existingGroups.get(key).push(routine);
  }
  const text = formatRoutineText(routines);
  for (const group of existingGroups.values()) {
    if (formatRoutineText(group) === text) return { routineId: group[0].id, unchanged: true };
  }
  if (existingGroups.has(body.programId) || routines.some(r => state.routines.some(saved => saved.id === r.id))) return false;
  state.routines.push(...routines.map(routine => ({ ...routine, programId: body.programId })));
  return { routineId: routines[0].id };
}
function validReps(reps) {
  return Number.isInteger(reps) && reps >= 1 && reps <= 9999;
}
function validKg(kg) {
  return Number.isFinite(kg) && kg >= 0 && kg <= 2000;
}
function setMetrics(body, mode) {
  const { reps, kg, seconds, assistanceKg } = body;
  if ((body.mode ?? 'weight') !== mode) return null;
  if (mode === 'seconds') {
    return reps === undefined && kg === undefined && assistanceKg === undefined &&
      Number.isInteger(seconds) && seconds >= 1 && seconds <= 9999 ? { mode, seconds } : null;
  }
  if (mode === 'completion') {
    return [reps, kg, seconds, assistanceKg].every(value => value === undefined) ? { mode } : null;
  }
  if (!validReps(reps) || seconds !== undefined) return null;
  if (mode === 'assisted') {
    return kg === undefined && (assistanceKg === null || validKg(assistanceKg)) ? { mode, reps, assistanceKg } : null;
  }
  if (assistanceKg !== undefined) return null;
  if (mode === 'bodyweight') return kg === undefined ? { mode, reps } : null;
  return validKg(kg) ? { reps, kg } : null;
}
function apply(state, body) {
  if (body.action === 'import-routines') return saveImport(state, body);
  if (body.action === 'routine') {
    const routine = cleanRoutine(body);
    if (!routine) return false;
    const index = state.routines.findIndex(x => x.id === routine.id);
    if (index < 0) state.routines.push(routine);
    else {
      const programId = state.routines[index].programId;
      state.routines[index] = programId ? { ...routine, programId } : routine;
    }
    return true;
  }
  if (body.action === 'set') {
    const routine = state.routines.find(x => x.id === body.routine);
    const index = routine?.exercises.indexOf(body.exercise) ?? -1;
    if (typeof body.id !== 'string' || !idPattern.test(body.id) || index < 0) return false;
    if (state.sets.some(x => x.id === body.id)) return { unchanged: true };
    const metrics = setMetrics(body, exerciseAt(routine, index).mode);
    if (!metrics) return false;
    state.sets.push({ id: body.id, routine: routine.id, exercise: body.exercise, ...metrics, at: new Date().toISOString() });
    return true;
  }
  if (body.action === 'remove' && idPattern.test(body.id)) {
    state.sets = state.sets.filter(x => x.id !== body.id);
    return true;
  }
  return false;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control','private, no-store');
  const error = (code, message) => res.status(code).json({ error: message });
  if (!['GET','POST'].includes(req.method)) return error(405,'Unsupported method.');
  const post = req.method === 'POST';
  if (post && (req.headers.origin !== 'https://' + req.headers.host || !req.headers['content-type']?.startsWith('application/json'))) return error(403,'Open the log and try again.');
  const body = post ? req.body || {} : {};
  try {
    if (post && body.action === 'create') {
      if (process.env.HEALTH_TEST_ENABLED === 'true') return error(403, 'Use the mock mobile login for this test.');
      const key = randomBytes(32).toString('base64url');
      await put(pathFor(key), JSON.stringify(empty()), options);
      session(res,key,60*60*24*90);
      return res.json({ key });
    }
    if (post && body.action === 'logout') {
      session(res,'',0);
      return res.json({ok:true});
    }
    const mobile = post && body.action === 'mobile-login';
    const login = mobile || (post && body.action === 'login');
    let key = login ? body.key : req.cookies?.[cookie];
    if (process.env.HEALTH_TEST_ENABLED === 'true' && login && !mobile) return error(403, 'Use the mock mobile login for this test.');
    if (mobile) {
      const config = JSON.parse(process.env.MOCK_MOBILE_LOGIN || 'null');
      if (!config || !keyPattern.test(config.key)) return error(503,'Mobile sign-in is unavailable.');
      const number = typeof body.phone === 'string'
        ? body.phone.replace(/[\s()-]/g,'').replace(/^\+91/,'') : '';
      if (number !== config.phone || body.otp !== config.otp) return error(403,'Check your mobile number and four-digit code.');
      key = config.key;
    }
    if (typeof key !== 'string' || !keyPattern.test(key)) return error(401,'Use your sign-in key to open your log.');
    const path = pathFor(key);
    const blob = await loadWorkout(path, mobile && process.env.HEALTH_TEST_ENABLED === 'true');
    if (!blob) return error(401,'This sign-in key was not recognized.');
    const state = await new Response(blob.stream).json();
    if (login) session(res,key,60*60*24*90);
    if (!post || login) return res.json({state, revision:blob.blob.etag});
    if (body.revision !== blob.blob.etag) return error(409,'Your log changed on another device. Review it and save again.');
    const result = apply(state,body);
    if (!result) return error(400,'Check the exercise and its logging units before saving.');
    const { routineId, unchanged } = result;
    if (unchanged) return res.json({ state, revision: blob.blob.etag, routineId });
    const saved = await put(path,JSON.stringify(state),{...options,allowOverwrite:true,ifMatch:blob.blob.etag});
    return res.json({state,revision:saved.etag,routineId});
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError) return error(409,'Your log changed. Review it and save again.');
    console.error('Training log request failed',err.name);
    return error(503,'Cloud storage is unavailable. Try again shortly.');
  }
}