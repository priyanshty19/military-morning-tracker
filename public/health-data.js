const indiaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack', 'other'];

export function indiaDate(offset = 0, now = new Date()) {
  const date = new Date(now.getTime() + offset * 86400000);
  const parts = Object.fromEntries(indiaDateFormatter.formatToParts(date)
    .filter(part => part.type !== 'literal')
    .map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join('-');
}

export function validHealthDate(value, today = indiaDate()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > today || value < '1900-01-01') return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function kgFrom(value, unit = 'kg') {
  const number = Number(value);
  if (!(number > 0) || !Number.isFinite(number)) return null;
  const mode = String(unit).toLowerCase().trim();
  if (mode === 'kg') return number;
  if (['lb', 'lbs', 'pound', 'pounds'].includes(mode)) return number * 0.45359237;
  return null;
}

export function cmFrom(value, unit = 'cm', inches = 0) {
  const number = Number(value);
  if (!(number > 0) || !Number.isFinite(number)) return null;
  const mode = String(unit).toLowerCase().trim();
  if (mode === 'cm') return number;
  if (mode === 'm') return number * 100;
  if (['in', 'inch', 'inches'].includes(mode)) return number * 2.54;
  if (['ft', 'feet', 'ft/in'].includes(mode)) {
    const extra = Number(inches);
    return Number.isFinite(extra) && extra >= 0 && extra < 12 ? (number * 12 + extra) * 2.54 : null;
  }
  return null;
}

export function bmi(kg, cm) {
  if (!Number.isFinite(kg) || !Number.isFinite(cm) || kg <= 0 || cm <= 0) return null;
  const value = Math.round(kg / (cm / 100) ** 2 * 10) / 10;
  if (value < 18.5) return { value, category: 'Underweight' };
  if (value < 25) return { value, category: 'Healthy weight' };
  if (value < 30) return { value, category: 'Overweight' };
  return { value, category: 'Obesity' };
}

export function mealTotal(meals) {
  return meals.reduce((total, meal) => {
    if (Number.isFinite(meal.kcal) && meal.kcal >= 0) total.kcal += meal.kcal;
    else total.unknown += 1;
    return total;
  }, { kcal: 0, unknown: 0 });
}
