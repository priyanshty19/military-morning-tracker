import { timingSafeEqual } from 'node:crypto';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { indiaDate } from '../public/health-data.js';

const cookieName = '__Host-reveille';
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const diaryPath = 'health-live/v1/diary.json';
const quotaPath = 'health-live/v1/groq-quota.json';
const options = { access: 'private', contentType: 'application/json', addRandomSuffix: false };

function limit(name, fallback, maximum) {
  const value = process.env[name];
  if (!value) return fallback;
  return /^\d+$/.test(value) ? Math.min(Number(value), maximum) : 0;
}

function dailyLimit() {
  return limit('HEALTH_AI_DAILY_LIMIT', 20, 120);
}

function totalLimit() {
  return limit('HEALTH_AI_TOTAL_LIMIT', 100, 500);
}

export function healthAIAvailable() {
  return Boolean(process.env.GROQ_API_KEY?.trim() && dailyLimit() && totalLimit());
}

function healthFeatureEnabled() {
  return process.env.HEALTH_ENABLED === 'true';
}

export function canUseHealth(key) {
  if (!healthFeatureEnabled() || typeof key !== 'string' || !keyPattern.test(key)) return false;
  let expected;
  try {
    expected = JSON.parse(process.env.MOCK_MOBILE_LOGIN || 'null')?.key;
  } catch {
    return false;
  }
  return typeof expected === 'string' && keyPattern.test(expected) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(key));
}

export function requireHealthSession(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!healthFeatureEnabled()) {
    res.status(404).json({ error: 'Health is unavailable on this deployment.' });
    return false;
  }
  if (req.method === 'POST' && req.headers.origin !== 'https://' + req.headers.host) {
    res.status(403).json({ error: 'Open Reveille and try again.' });
    return false;
  }
  const supplied = req.cookies?.[cookieName] ?? req.headers.cookie?.match(/(?:^|;\s*)__Host-reveille=([^;]+)/)?.[1];
  if (!canUseHealth(supplied)) {
    res.status(401).json({ error: 'Sign in with your mobile number to use Health.' });
    return false;
  }
  return true;
}

export function healthError(status, message) {
  return Object.assign(new Error(message), { status });
}

function revisionOf(etag) {
  return etag.replace(/^W\//, '');
}

async function readDocument(path) {
  const result = await get(path, { access: 'private', useCache: false });
  if (!result) return null;
  if (result.statusCode !== 200 || !result.stream || !result.blob?.etag) throw new Error('Unreadable health data');
  const document = await new Response(result.stream).json();
  return { document, revision: revisionOf(result.blob.etag) };
}

async function writeDocument(path, document, revision) {
  try {
    const result = await put(path, JSON.stringify(document), {
      ...options,
      ...(revision ? { allowOverwrite: true, ifMatch: revision } : { allowOverwrite: false })
    });
    return revisionOf(result.etag);
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) return null;
    // The SDK reports a competing first creation as a generic Blob error.
    if (!revision && await readDocument(path)) return null;
    throw error;
  }
}

function sampleState(today) {
  const now = new Date(today + 'T00:00:00.000Z');
  return {
    height: 175,
    adult: true,
    weights: [
      { id: 'a1000000-0000-4000-8000-000000000001', type: 'weight', kg: 77.2, date: indiaDate(-6, now) },
      { id: 'a1000000-0000-4000-8000-000000000002', type: 'weight', kg: 76.4, date: today }
    ],
    meals: [
      { id: 'b1000000-0000-4000-8000-000000000001', type: 'meal', name: 'Sample lunch · dal', portion: '1 bowl', grams: null, kcal: null, meal: 'lunch', date: today, source: 'unknown' },
      { id: 'b1000000-0000-4000-8000-000000000002', type: 'meal', name: 'Sample yogurt', portion: '1 single-serve cup', grams: 100, kcal: 80, meal: 'snack', date: today, source: 'label' }
    ]
  };
}

export async function readHealth(today = indiaDate()) {
  const saved = await readDocument(diaryPath);
  if (saved) return { ...saved.document, revision: saved.revision, persisted: true };
  return { state: sampleState(today), receipts: [], revision: 'sample:' + today, persisted: false };
}

export async function writeHealth(document, current) {
  return writeDocument(diaryPath, document, current.persisted ? current.revision : null);
}

export async function reserveDraftCall() {
  if (!healthAIAvailable()) throw healthError(503, 'AI is unavailable for Health. You can still add entries manually.');
  const today = indiaDate();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const saved = await readDocument(quotaPath);
    const previous = saved?.document;
    const daily = previous?.date === today ? previous.daily : 0;
    const total = previous?.total ?? 0;
    if (daily >= dailyLimit() || total >= totalLimit()) {
      throw healthError(429, 'The AI test limit has been reached. You can still add entries manually.');
    }
    const revision = await writeDocument(quotaPath, { date: today, daily: daily + 1, total: total + 1 }, saved?.revision);
    if (revision) return;
  }
  throw healthError(503, 'AI is busy. Try again shortly or add entries manually.');
}
