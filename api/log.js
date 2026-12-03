import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { createHash, randomBytes } from 'node:crypto';

const cookie = '__Host-reveille';
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const idPattern = /^[a-f0-9-]{36}$/;
const pathFor = key => 'accounts/' + createHash('sha256').update(key).digest('hex') + '.json';
const options = { access: 'private', contentType: 'application/json', addRandomSuffix: false };
const empty = () => ({ routines: [], sets: [] });
function session(res, key, seconds) {
  res.setHeader('Set-Cookie', cookie + '=' + key + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seconds);
}
function apply(state, body) {
  if (body.action === 'routine') {
    if (!idPattern.test(body.id) || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80 ||
      !Array.isArray(body.exercises) || !body.exercises.length || body.exercises.length > 60 ||
      body.exercises.some(x => typeof x !== 'string' || !x.trim() || x.length > 80)) return false;
    const routine = {id: body.id, name: body.name.trim(), exercises: [...new Set(body.exercises.map(x => x.trim()))]};
    const index = state.routines.findIndex(x => x.id === routine.id);
    if (index < 0) state.routines.push(routine);
    else state.routines[index] = routine;
    return true;
  }
  if (body.action === 'set') {
    const routine = state.routines.find(x => x.id === body.routine);
    if (!idPattern.test(body.id) || !routine?.exercises.includes(body.exercise) || !Number.isInteger(body.reps) ||
      body.reps < 1 || body.reps > 9999 || !Number.isFinite(body.kg) || body.kg < 0 || body.kg > 2000) return false;
    if (!state.sets.some(x => x.id === body.id)) state.sets.push({id: body.id, routine: routine.id, exercise: body.exercise,
      reps: body.reps, kg: body.kg, at: new Date().toISOString()});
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
    const blob = await get(path,{access:'private',useCache:false});
    if (!blob) return error(401,'This sign-in key was not recognized.');
    const state = await new Response(blob.stream).json();
    if (login) session(res,key,60*60*24*90);
    if (!post || login) return res.json({state, revision:blob.blob.etag});
    if (body.revision !== blob.blob.etag) return error(409,'Your log changed on another device. Review it and save again.');
    if (!apply(state,body)) return error(400,'Check the routine, reps and weight before saving.');
    const saved = await put(path,JSON.stringify(state),{...options,allowOverwrite:true,ifMatch:blob.blob.etag});
    return res.json({state,revision:saved.etag});
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError) return error(409,'Your log changed. Review it and save again.');
    console.error('Training log request failed',err.name);
    return error(503,'Cloud storage is unavailable. Try again shortly.');
  }
}