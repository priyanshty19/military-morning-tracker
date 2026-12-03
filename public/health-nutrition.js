import { katoriHome } from './health-katori.js';

export const normalize = value => value.toLowerCase().trim().normalize('NFKC').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
export const aliases = new Map([
  ['rotis', 'roti'], ['chapati', 'roti'], ['chapatis', 'roti'], ['phulka', 'roti'],
  ['phulkas', 'roti'], ['idlis', 'idli'], ['dosas', 'dosa'], ['parathas', 'paratha'],
  ['samosas', 'samosa'], ['naan bread', 'naan'], ['plain rice', 'rice'], ['white rice', 'rice'],
  ['daal tadka', 'dal tadka'], ['daal makhani', 'dal makhani'], ['dahl tadka', 'dal tadka']
]);
export const byName = new Map(katoriHome.map(([name, slug, serving, servingGrams, kcal100g]) => [
  normalize(name), { name, slug, serving, servingGrams, kcal100g }
]));

export function findKatori(name) {
  const value = normalize(name);
  return byName.get(aliases.get(value) || value);
}

export function estimateKatori(name, grams) {
  const dish = findKatori(name);
  if (!dish || !Number.isFinite(grams) || grams < 1 || grams > 10000) {
    return { kcal: null, source: 'unknown' };
  }
  return { kcal: Math.round(dish.kcal100g * grams / 100), source: 'reference' };
}

