import { createHash } from 'node:crypto';
import { indiaDate, mealTypes, validHealthDate } from '../public/health-data.js';
import { estimateKatori } from '../lib/health-food.js';
import { healthAIAvailable, readHealth, requireHealthSession, writeHealth } from '../lib/health-server.js';

const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const types = ['meal', 'weight', 'height', 'adult'];
const sources = ['reference', 'label', 'unknown'];
const recordLists = { meal: 'meals', weight: 'weights' };
const isId = value => typeof value === 'string' && idPattern.test(value);
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const roundMetric = value => Math.round(value * 100) / 100;
const cleanText = (value, max) => typeof value === 'string' && value.length <= max && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : null;

export function cleanHealthEntry(input, today) {
  if (!input || !types.includes(input.type) || !isId(input.id)) return null;
  const { type, id } = input;
  if (type === 'height') {
    return inRange(input.cm, 30, 300) ? { type, id, cm: roundMetric(input.cm) } : null;
  }
  if (type === 'adult') {
    return typeof input.adult === 'boolean' ? { type, id, adult: input.adult } : null;
  }
  if (!validHealthDate(input.date, today)) return null;
  const date = input.date;
  if (type === 'weight') {
    return inRange(input.kg, 1, 700) ? { date, type, id, kg: roundMetric(input.kg) } : null;
  }

  const name = cleanText(input.name, 120);
  const portion = cleanText(input.portion ?? '', 100);
  const rawGrams = input.grams ?? null;
  if (!name || portion === null || (rawGrams !== null && !inRange(rawGrams, 1, 10000)) ||
      !mealTypes.includes(input.meal) || !sources.includes(input.source)) return null;
  const grams = rawGrams === null ? null : roundMetric(rawGrams);
  let { kcal, source } = input;
  if (source === 'reference') ({ kcal, source } = estimateKatori(name, grams));
  if (source === 'unknown') kcal = null;
  if (source === 'label' && !inRange(kcal, 0, 20000)) return null;
  return { id, type, name, portion, grams, kcal: kcal === null ? null : Math.round(kcal), meal: input.meal, date, source };
}

function entityKey({ type, id }) {
  return recordLists[type] ? type + ':' + id.toLowerCase() : type;
}

export function cleanHealthBatch(body, today) {
  if (!body || body.action !== 'save' || typeof body.revision !== 'string' || body.revision.length > 200) return null;
  const raw = body.entries ?? [];
  const rawDeletes = body.deletes ?? [];
  if (!Array.isArray(raw) || !Array.isArray(rawDeletes) || raw.length + rawDeletes.length < 1 || raw.length + rawDeletes.length > 30) return null;
  const entries = raw.map(input => cleanHealthEntry(input, today));
  const deletes = rawDeletes.map(input => {
    if (!input || !types.includes(input.type) || !isId(input.id)) return null;
    return { type: input.type, id: input.id };
  });
  const changes = [...entries, ...deletes];
  if (changes.some(entry => !entry) || new Set(changes.map(entityKey)).size !== changes.length) return null;
  const serialized = JSON.stringify({ revision: body.revision, entries, deletes });
  return { entries, deletes, receipt: createHash('sha256').update(serialized).digest('hex') };
}

export function applyHealthBatch(current, batch) {
  const state = structuredClone(current);
  for (const entry of batch.entries) {
    const { type, id } = entry;
    if (type === 'height') state.height = entry.cm;
    else if (type === 'adult') state.adult = entry.adult;
    else {
      const list = state[recordLists[type]];
      const index = list.findIndex(saved => saved.id.toLowerCase() === id.toLowerCase());
      if (index < 0) list.push(entry);
      else list[index] = entry;
    }
  }
  for (const { type, id } of batch.deletes) {
    if (type === 'height') state.height = null;
    else if (type === 'adult') state.adult = false;
    else {
      const list = recordLists[type];
      state[list] = state[list].filter(saved => saved.id.toLowerCase() !== id.toLowerCase());
    }
  }
  return state;
}

export default async function handler(req, res) {
  if (!requireHealthSession(req, res)) return;
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'Unsupported method.' });
  if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) {
    return res.status(415).json({ error: 'Send a JSON health entry.' });
  }
  const today = indiaDate();
  const response = ({ state, revision }) => res.json({ state, revision, today, aiAvailable: healthAIAvailable() });
  const conflict = () => res.status(409).json({ error: 'Your health log changed. Review the latest entries and try again.' });
  try {
    if (req.method === 'GET') return response(await readHealth(today));

    const batch = cleanHealthBatch(req.body, today);
    if (!batch) return res.status(400).json({ error: 'Check the entry dates, portions, and measurements.' });
    const current = await readHealth(today);
    if (current.receipts.includes(batch.receipt)) return response(current);
    if (req.body.revision !== current.revision) return conflict();

    const state = applyHealthBatch(current.state, batch);
    if (state.meals.length > 2500 || state.weights.length > 1200) {
      return res.status(409).json({ error: 'This test log is full. Delete an older entry and try again.' });
    }
    const receipts = [...current.receipts.slice(-249), batch.receipt];
    const revision = await writeHealth({ state, receipts }, current);
    if (revision) return response({ state, revision });
    const newest = await readHealth(today);
    return newest.receipts.includes(batch.receipt) ? response(newest) : conflict();
  } catch (error) {
    console.error('Health log failed', error.name);
    return res.status(503).json({ error: 'The health log is unavailable. Try again shortly.' });
  }
}
