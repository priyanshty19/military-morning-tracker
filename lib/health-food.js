import { aliases, byName, findKatori, normalize } from '../public/health-nutrition.js';
export { estimateKatori, findKatori } from '../public/health-nutrition.js';

const counts = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5 };
const amount = '([0-9]+(?:\\.[0-9]+)?|' + Object.keys(counts).join('|') + ')';
const genericFoods = ['dal', 'daal', 'dahl', 'salad', 'curd', 'yogurt', 'milk', 'rice', 'banana', 'apple', 'egg', 'sandwich', 'chicken', 'broccoli', 'oats', 'porridge', 'fruit', 'thali', 'pasta', 'coffee'];
const terms = [...new Set([...byName.keys(), ...aliases.keys(), ...genericFoods])].sort((a, b) => b.length - a.length);
const escapeRegex = value => value.replace(/[|\\{}()[\]^$+*?.-]/g, '\\$&');
const dishPattern = new RegExp('\\b(?:' + terms.map(escapeRegex).join('|') + ')\\b', 'gi');
const statedPortion = new RegExp(
  '\\b' + amount + '\\s*(?:(grams?|g|kgs?|kg|katoris?|bowls?|cups?|plates?|servings?|pieces?|slices?)\\s*(?:of\\s*)?)?(?:(small|medium|large)\\s+)?$',
  'i'
);

export function foodPhrases(text) {
  return [...text.matchAll(dishPattern)].map(match => {
    const before = text.slice(0, match.index).match(statedPortion);
    const after = text.slice(match.index + match[0].length).match(/^\s*\(?(\d+(?:\.\d+)?)\s*(g|grams?|kg)\b/i);
    const quantity = before ? counts[before[1].toLowerCase()] ?? Number(before[1]) : null;
    const unit = before?.[2]?.toLowerCase();
    const size = before?.[3]?.toLowerCase();
    const dish = findKatori(match[0]);
    const name = dish?.name ?? match[0].trim();
    let grams = null;

    if (after) grams = Number(after[1]) * (after[2].toLowerCase() === 'kg' ? 1000 : 1);
    else if (quantity && unit && /^(?:grams?|g|kg|kgs)$/.test(unit)) grams = quantity * (unit.startsWith('k') ? 1000 : 1);
    else if (dish && quantity && (!size || size === 'medium') && !/\b(?:restaurant|dhaba|takeout|takeaway)\b/i.test(text)) {
      const reference = dish.serving.match(/^(\d+(?:\.\d+)?)\s+(.*?)(?:\s*\(|$)/);
      const expected = normalize(reference?.[2] || '').replace(/^(?:small|medium|large) /, '');
      const stated = (unit ?? normalize(match[0])).replace(/s$/, '');
      if (reference && (expected.replace(/s$/, '') === stated || (!unit && expected === normalize(dish.name)))) {
        grams = Math.round(dish.servingGrams * quantity / Number(reference[1]));
      }
    }
    const standardPortion = grams && before && (!unit || !/^(?:g|grams?|kgs?)$/.test(unit)) && !after;
    const portion = after ? grams + ' g' : before
      ? before[0].trim().replace(/\s+of$/, '') + (!unit ? ' ' + match[0] : '') + (standardPortion ? ' (~' + grams + ' g reference)' : '')
      : '';
    return { name, portion, grams: grams >= 1 && grams <= 10000 ? grams : null };
  });
}
