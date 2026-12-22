// Dane aplikacji widziane „po ludzku”: cel w danym dniu, wpisy dnia, tydzień. Czyste funkcje (bez DOM i bazy).
import {addDays, clockText, entryValues, goalFor, legacyTime, macroTargets, MEALS, mealForTime, mealOf, searchKey, sumEntries, waterGoal} from './calc.js';

export const live = rows => rows.filter(row => !row.deleted);
export const byId = (rows, id) => rows.find(row => row.id === id && !row.deleted) ?? null;

export const settingsOf = data => data.settings[0];

// Ustawienia celu obowiązujące w danym dniu (historia, żeby zmiana celu nie przeliczała przeszłości).
export function configAt(data, date) {
  const history = settingsOf(data).history ?? [];
  if (!history.length) return null;
  let found = history[0];
  for (const row of history) if (row.from <= date) found = row;
  return found;
}
export const currentConfig = data => {
  const history = settingsOf(data).history ?? [];
  return history[history.length - 1] ?? null;
};

export function sortedWeights(data) {
  return live(data.weights).slice().sort((a, b) => a.date.localeCompare(b.date));
}

// Ostatnie ważenie do danego dnia; przed pierwszym ważeniem – pierwsze.
export function weightAt(data, date) {
  const weights = sortedWeights(data);
  if (!weights.length) return null;
  let found = weights[0];
  for (const row of weights) if (row.date <= date) found = row;
  return found.kg;
}

export function goalAt(data, date) {
  const config = configAt(data, date);
  const weight = weightAt(data, date);
  return config ? goalFor(config, weight, date) : null;
}

export function macroTargetsAt(data, date) {
  const goal = goalAt(data, date);
  const config = configAt(data, date);
  const weight = weightAt(data, date);
  return goal ? macroTargets(goal.goal, weight, config.macros) : null;
}

export function waterGoalAt(data, date) {
  const config = configAt(data, date);
  if (config?.waterGoal > 0) return config.waterGoal;
  const weight = weightAt(data, date);
  return weight ? waterGoal(weight) : 2500;
}

// Wpisy dnia: według posiłku (śniadanie → przekąski), w posiłku w kolejności dodania.
export const foodOn = (data, date) => live(data.food).filter(row => row.date === date)
  .sort((a, b) => MEALS.indexOf(mealOf(a)) - MEALS.indexOf(mealOf(b)) || legacyTime(a).localeCompare(legacyTime(b)) || a.createdAt.localeCompare(b.createdAt));

// Posiłki dnia, tylko te z wpisami: [{meal, rows, kcal}].
export function mealsOn(entries) {
  return MEALS.map(meal => {
    const rows = entries.filter(row => mealOf(row) === meal);
    return {meal, rows, kcal:rows.reduce((sum, row) => sum + entryValues(row).kcal, 0)};
  }).filter(group => group.rows.length);
}

// Posiłek proponowany przy nowym wpisie. Kilka produktów pod rząd (do 45 minut) trafia do tego samego posiłku;
// poza tym na dziś – z godziny, na wcześniejszy dzień – posiłek ostatnio dodanego wpisu tego dnia albo śniadanie.
export function suggestedMeal(data, date, today, now = new Date()) {
  const rows = live(data.food).filter(row => row.date === date).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const last = rows[0];
  if (last && now - new Date(last.createdAt) < 45 * 60000) return mealOf(last);
  if (date === today) return mealForTime(clockText(now));
  return last ? mealOf(last) : 'breakfast';
}
// Co zwykle o tej porze: podpowiedź na Dziś. Patrzy na 10 ostatnich dni tego samego rodzaju (dni robocze albo weekend),
// w których ten posiłek był wpisany. Najpierw szuka zestawu, który się powtarza, potem produktów obecnych prawie zawsze.
// Bez wyraźnego wzorca (najmniej 3 razy) zwraca null – lepiej nic nie pokazać niż zgadywać.
const isWeekend = date => [0, 6].includes(new Date(date + 'T00:00:00Z').getUTCDay());
const foodKey = row => row.productId ?? (row.name ? 'q:' + searchKey(row.name) : null);
export function usualMeal(data, today, now = new Date()) {
  const meal = mealForTime(clockText(now));
  if (foodOn(data, today).some(row => mealOf(row) === meal)) return null;
  const byDate = new Map();
  const oldest = addDays(today, -42);
  for (const row of live(data.food)) {
    if (row.date >= today || row.date < oldest || mealOf(row) !== meal || !foodKey(row) || isWeekend(row.date) !== isWeekend(today)) continue;
    byDate.set(row.date, (byDate.get(row.date) ?? []).concat(row));
  }
  const days = [...byDate].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10).map(([, rows]) => rows);
  const sets = new Map();
  const single = new Map();
  for (const rows of days) {
    const keys = [...new Set(rows.map(foodKey))].sort();
    const set = keys.join('|');
    sets.set(set, {rows:sets.get(set)?.rows ?? rows, count:(sets.get(set)?.count ?? 0) + 1});
    for (const key of keys) single.set(key, {row:single.get(key)?.row ?? rows.find(row => foodKey(row) === key), count:(single.get(key)?.count ?? 0) + 1});
  }
  let best = null;
  for (const set of sets.values()) if (set.count > (best?.count ?? 0)) best = set;
  let rows = best && best.count >= 3 && best.count >= days.length * 0.4 ? best.rows : null;
  rows ??= [...single.values()].filter(item => item.count >= 3 && item.count >= days.length * 0.6).map(item => item.row);
  if (!rows.length) return null;
  return {meal, rows, kcal:rows.reduce((sum, row) => sum + entryValues(row).kcal, 0)};
}

// Ilość do szybkiego dodania („+” na liście): ostatnia, a przy nowym produkcie – porcja. null: trzeba wpisać.
export function quickAmount(data, product) {
  const last = lastUse(data, product.id);
  const portion = product.portion;
  if (portion && (last?.pieces || (!last && product.dish?.pieces))) { const pieces = last?.pieces ?? 1; return {amount:pieces * portion.size, pieces}; }
  if (last) return {amount:last.amount, pieces:null};
  return portion ? {amount:portion.size, pieces:null} : null;
}

export const waterOn = (data, date) => live(data.water).filter(row => row.date === date)
  .sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt));

export function daySummary(data, date) {
  const entries = foodOn(data, date);
  const total = sumEntries(entries);
  const goal = goalAt(data, date);
  const water = waterOn(data, date).reduce((sum, row) => sum + row.ml, 0);
  return {date, entries, total, goal, targets:macroTargetsAt(data, date), water, waterGoal:waterGoalAt(data, date)};
}

// Dni z wpisami jedzenia: data → {eaten, goal, tdee}.
export function loggedDays(data) {
  const eaten = new Map();
  for (const row of live(data.food)) {
    eaten.set(row.date, (eaten.get(row.date) ?? []).concat(row));
  }
  const days = new Map();
  for (const [date, rows] of eaten) {
    const goal = goalAt(data, date);
    if (!goal) continue;
    days.set(date, {eaten:sumEntries(rows).kcal, goal:goal.goal, tdee:goal.tdee});
  }
  return days;
}

// „Kopiuj z innego dnia”: wcześniejsze dni z wpisami (najdalej 60 dni wstecz, najwyżej 10), od najnowszego.
export function copySources(data, date, limit = 10) {
  const result = [];
  for (let i = 1; i <= 60 && result.length < limit; i += 1) {
    const day = addDays(date, -i);
    const rows = foodOn(data, day);
    if (rows.length) result.push({date:day, rows, kcal:sumEntries(rows).kcal});
  }
  return result;
}

// Dni z wpisami jedzenia (kropki na pasku dni).
export function daysWithFood(data, from, to) {
  return new Set(live(data.food).filter(row => row.date >= from && row.date <= to).map(row => row.date));
}

// Ostatnio używane produkty (do listy „Ostatnie”): od najnowszego wpisu, bez powtórzeń.
export function recentProducts(data, limit = 30) {
  const products = new Map(live(data.products).map(row => [row.id, row]));
  const seen = new Set();
  const result = [];
  const entries = live(data.food).filter(row => row.productId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const row of entries) {
    if (seen.has(row.productId) || !products.has(row.productId)) continue;
    seen.add(row.productId);
    result.push(products.get(row.productId));
    if (result.length >= limit) break;
  }
  return result;
}

// Ile razy produkt był wpisany w ostatnich dniach (do listy „Często”): productId → liczba wpisów.
export function useCounts(data, today, days = 90) {
  const from = addDays(today, -days);
  const counts = new Map();
  for (const row of live(data.food)) if (row.productId && row.date >= from) counts.set(row.productId, (counts.get(row.productId) ?? 0) + 1);
  return counts;
}

// Ostatni wpis produktu: ilość (g) i ewentualnie liczba sztuk.
export function lastUse(data, productId) {
  const rows = live(data.food).filter(row => row.productId === productId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return rows[0] ?? null;
}
export function lastAmount(data, productId) {
  return lastUse(data, productId)?.amount ?? null;
}

// Najczęstsze ilości wody z 30 dni (do 4); na start 200 / 330 / 500 / 750.
export function frequentWater(data, today) {
  const from = addDays(today, -30);
  const counts = new Map();
  for (const row of live(data.water)) {
    if (row.date < from) continue;
    counts.set(row.ml, (counts.get(row.ml) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4).map(([ml]) => ml);
  for (const ml of [200, 330, 500, 750]) if (top.length < 4 && !top.includes(ml)) top.push(ml);
  return top.sort((a, b) => a - b);
}

export function lastWater(data) {
  const rows = live(data.water).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return rows[0]?.ml ?? 250;
}

// Wpis do dziennika z produktu: kopia wartości z chwili dodania (zasada 3.2).
// pieces: liczba sztuk, gdy ilość wpisano w porcjach (np. 2 × kanapka) – wtedy amount = sztuki × waga porcji.
export function entryFromProduct(product, amount, time, date, pieces = null, meal = mealForTime(time)) {
  return {
    date, time, meal, productId:product.id, name:product.name, brand:product.brand ?? '', unit:product.unit,
    amount, per100:{...product.per100}, quick:false,
    pieces:pieces > 0 && product.portion ? pieces : null, portionName:pieces > 0 && product.portion ? product.portion.name : null,
  };
}
