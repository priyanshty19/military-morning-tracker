import { createHash } from 'node:crypto';
import { get } from '@vercel/blob';
import { canUseHealth, healthError } from './health-server.js';

export function workoutPath(key) {
  return 'accounts/' + createHash('sha256').update(key).digest('hex') + '.json';
}

export async function getWorkoutForGoku(req) {
  const key = req.cookies?.['__Host-reveille'] ?? req.headers.cookie?.match(/(?:^|;\s*)__Host-reveille=([^;]+)/)?.[1];
  if (!canUseHealth(key)) throw healthError(401, 'Sign in with your mobile number to use Goku.');
  const blob = await get(workoutPath(key), { access: 'private', useCache: false });
  if (!blob?.stream) throw healthError(401, 'Open your workout log again before using Goku.');
  const { routines, sets } = await new Response(blob.stream).json();
  return { routines, sets };
}
