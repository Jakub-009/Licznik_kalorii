// Wszystkie obliczenia aplikacji (specyfikacja funkcjonalna, sekcja 7). Czyste funkcje, bez DOM – łatwe do testów.

// Posiłki (wersja 1.2). Klucze breakfast, lunch, dinner, snacks są te same co w wersji 1.0.
export const MEALS = ['breakfast', 'brunch', 'lunch', 'tea', 'dinner', 'snacks'];
export const ACTIVITY = {low: 1.2, light: 1.375, moderate: 1.55, high: 1.725};
export const KCAL_PER_KG = 7700;

// ───────────── daty (tekst RRRR-MM-DD, liczone w UTC, żeby nie przeszkadzał czas letni) ─────────────
export function isoDate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
export const parseDate = value => new Date(value + 'T00:00:00Z');
export function addDays(value, days) {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export const daysBetween = (from, to) => Math.round((parseDate(to) - parseDate(from)) / 86400000);
// Poniedziałek tygodnia, w którym jest dany dzień.
export function weekStart(value) {
  const weekday = (parseDate(value).getUTCDay() + 6) % 7;
  return addDays(value, -weekday);
}
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(parseDate(value).getTime()) &&
    parseDate(value).toISOString().slice(0, 10) === value;
}

// Pełne lata w danym dniu.
export function ageAt(birth, date) {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [y, m, d] = date.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

// ───────────── zaokrąglenia ─────────────
// Zaokrąglenie do 10 kcal po wartości bezwzględnej (połówki w górę), znak zostaje.
export function round10(value) {
  const sign = value < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(value) / 10 + 1e-9) * 10;
}
export const round250 = value => Math.round(value / 250 + 1e-9) * 250;
export const roundHalfUp = value => Math.sign(value) * Math.round(Math.abs(value) + 1e-9);

// ───────────── 7.1 zapotrzebowanie i cel ─────────────
export function bmr({sex, weight, height, age}) {
  return 10 * weight + 6.25 * height - 5 * age + (sex === 'female' ? -161 : 5);
}

export const minimumGoal = sex => sex === 'female' ? 1200 : 1500;

// Zmiana dzienna: ujemna przy chudnięciu, dodatnia przy tyciu.
export function dailyChange(plan) {
  if (!plan || plan.direction === 'keep') return 0;
  const change = round10(KCAL_PER_KG * plan.rate / 7);
  return plan.direction === 'lose' ? -change : change;
}

// profile: {sex, birth, height}, activity: klucz z ACTIVITY, plan: {direction, rate}, manualGoal: liczba albo null.
export function goalFor({profile, activity, plan, manualGoal}, weight, date) {
  if (!profile || !Number.isFinite(weight)) return null;
  const base = bmr({sex:profile.sex, weight, height:profile.height, age:ageAt(profile.birth, date)});
  const tdee = round10(base * (ACTIVITY[activity] ?? ACTIVITY.low));
  const change = dailyChange(plan);
  const minimum = minimumGoal(profile.sex);
  const computed = Math.max(tdee + change, minimum);
  return {
    bmr: base, tdee, change, computed,
    floored: tdee + change < minimum,
    goal: Number.isFinite(manualGoal) && manualGoal > 0 ? manualGoal : computed,
    manual: Number.isFinite(manualGoal) && manualGoal > 0,
  };
}

// ───────────── 7.3 makro ─────────────
export function macroTargets(goal, weight, {proteinPerKg = 1.6, fatPercent = 30} = {}) {
  const protein = roundHalfUp(proteinPerKg * weight);
  const fat = roundHalfUp(goal * fatPercent / 100 / 9);
  const carbs = Math.max(0, roundHalfUp((goal - protein * 4 - fat * 9) / 4));
  return {protein, fat, carbs};
}

// ───────────── 7.4 woda ─────────────
export const waterGoal = weight => round250(35 * weight);

// ───────────── 7.2 dzień ─────────────
// Wartości jednego wpisu. Wpis z produktu: per100 × ilość / 100. Szybki wpis: wartości wprost.
// Makro, którego nie ma, zostaje null (brak danych, nie 0).
export function entryValues(entry) {
  if (entry.quick) {
    return {kcal:entry.kcal, protein:entry.protein ?? null, carbs:entry.carbs ?? null, fat:entry.fat ?? null};
  }
  const factor = entry.amount / 100;
  const per100 = entry.per100;
  const part = value => value == null ? null : value * factor;
  return {kcal:per100.kcal * factor, protein:part(per100.protein), carbs:part(per100.carbs), fat:part(per100.fat)};
}

export function sumEntries(entries) {
  const total = {kcal:0, protein:0, carbs:0, fat:0, missingMacros:0, count:entries.length};
  for (const entry of entries) {
    const values = entryValues(entry);
    total.kcal += values.kcal;
    if (values.protein == null || values.carbs == null || values.fat == null) total.missingMacros += 1;
    total.protein += values.protein ?? 0;
    total.carbs += values.carbs ?? 0;
    total.fat += values.fat ?? 0;
  }
  return total;
}

// Zostało albo ponad limit.
export function dayBalance(goal, eaten) {
  const left = goal - eaten;
  return {left, over: left < 0, shown: Math.abs(roundHalfUp(left))};
}

// ───────────── godzina wpisu (wersja 1.1: jedna lista zamiast posiłków) ─────────────
export const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const clockText = (date = new Date()) => String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
export const minutesOf = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeFromMinutes = minutes => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
export const MEAL_TIMES = {breakfast:'08:00', brunch:'10:30', lunch:'13:00', tea:'16:30', dinner:'18:00', snacks:'16:00'};

// Wpisy z wersji 1.0 nie mają godziny: godzina dodania, jeśli wpis dodano tego samego dnia, inaczej typowa godzina posiłku.
export function legacyTime(row) {
  if (validTime(row.time)) return row.time;
  const created = row.createdAt ? new Date(row.createdAt) : null;
  if (created && !Number.isNaN(created.getTime()) && isoDate(created) === row.date) return clockText(created);
  return MEAL_TIMES[row.meal] ?? '12:00';
}

// ───────────── posiłek wpisu (wersja 1.2) ─────────────
// Posiłek z godziny: do 10:00 śniadanie, do 12:00 II śniadanie, do 16:00 obiad, do 18:00 podwieczorek, do 22:00 kolacja, później przekąski.
export function mealForTime(time) {
  const minutes = validTime(time) ? minutesOf(time) : 12 * 60;
  if (minutes < 4 * 60) return 'snacks';
  if (minutes < 10 * 60) return 'breakfast';
  if (minutes < 12 * 60) return 'brunch';
  if (minutes < 16 * 60) return 'lunch';
  if (minutes < 18 * 60) return 'tea';
  if (minutes < 22 * 60) return 'dinner';
  return 'snacks';
}
// Wpisy z wersji 1.1 nie mają posiłku – liczony z godziny.
export const mealOf = row => MEALS.includes(row.meal) ? row.meal : mealForTime(legacyTime(row));

// ───────────── 7.5 tydzień, trend, tempo ─────────────
// days: Map data → {eaten, goal, tdee} tylko dla dni z wpisami jedzenia. Zakończone dni = przed dzisiaj.
export function weekSummary(start, days, today) {
  const dates = Array.from({length:7}, (_, i) => addDays(start, i));
  const finished = dates.filter(date => date < today);
  const logged = finished.filter(date => days.has(date));
  const balance = logged.reduce((sum, date) => sum + days.get(date).goal - days.get(date).eaten, 0);
  const average = logged.length ? logged.reduce((sum, date) => sum + days.get(date).eaten, 0) / logged.length : null;
  return {dates, finished:finished.length, logged:logged.length, balance, average};
}

// Podsumowanie wybranych dni (Postępy). „W celu”: nie więcej niż cel, a przy tyciu – nie mniej.
export const inGoal = (day, direction) => direction === 'gain'
  ? roundHalfUp(day.eaten) >= roundHalfUp(day.goal) : roundHalfUp(day.eaten) <= roundHalfUp(day.goal);
export function periodSummary(dates, days, direction = 'lose') {
  const logged = dates.filter(date => days.has(date));
  return {
    logged:logged.length,
    hit:logged.filter(date => inGoal(days.get(date), direction)).length,
    average:logged.length ? logged.reduce((sum, date) => sum + days.get(date).eaten, 0) / logged.length : null,
  };
}

// Trend wagi w dniu: średnia ważeń z 7 dni (date−6 … date). weights: [{date, kg}].
export function trendAt(weights, date) {
  const from = addDays(date, -6);
  const inWindow = weights.filter(row => row.date >= from && row.date <= date);
  if (!inWindow.length) return null;
  return inWindow.reduce((sum, row) => sum + row.kg, 0) / inWindow.length;
}

export function weightChange14(weights, today) {
  const now = trendAt(weights, today);
  const before = trendAt(weights, addDays(today, -14));
  return now == null || before == null ? null : now - before;
}

// Tempo z bilansu z 14 dni przed dzisiaj: −Σ(TDEE − zjedzone) / 7700. days jak w weekSummary.
export function balanceChange14(days, today) {
  let deficit = 0;
  let logged = 0;
  for (let i = 1; i <= 14; i += 1) {
    const day = days.get(addDays(today, -i));
    if (!day) continue;
    deficit += day.tdee - day.eaten;
    logged += 1;
  }
  return logged ? {kg: -deficit / KCAL_PER_KG, logged} : null;
}

// ───────────── 7.8 przelicznik i dania ─────────────
export function per100FromAmount(values, amount) {
  if (!(amount > 0)) throw new RangeError('amount');
  const scale = value => value == null ? null : value * 100 / amount;
  return {kcal:scale(values.kcal), protein:scale(values.protein), carbs:scale(values.carbs), fat:scale(values.fat)};
}

// ingredients: [{amount, per100}], cooked: masa gotowego dania albo null.
export function dishPer100(ingredients, cooked) {
  if (!ingredients.length) return null;
  const total = {kcal:0, protein:0, carbs:0, fat:0};
  let raw = 0;
  for (const item of ingredients) {
    raw += item.amount;
    const factor = item.amount / 100;
    total.kcal += item.per100.kcal * factor;
    for (const key of ['protein', 'carbs', 'fat']) total[key] += (item.per100[key] ?? 0) * factor;
  }
  const mass = cooked > 0 ? cooked : raw;
  if (!(mass > 0)) return null;
  const incomplete = ingredients.some(item => ['protein', 'carbs', 'fat'].some(key => item.per100[key] == null));
  const per100 = {kcal: total.kcal * 100 / mass};
  for (const key of ['protein', 'carbs', 'fat']) per100[key] = incomplete ? null : total[key] * 100 / mass;
  return {per100, total, raw, mass, weighed: cooked > 0, missingMacros: ingredients.filter(item =>
    ['protein', 'carbs', 'fat'].some(key => item.per100[key] == null)).length};
}

// Porcja dania z liczby sztuk, np. kanapki: masa dania (po ugotowaniu albo surowa) / liczba sztuk.
export function pieceSize(mass, pieces) {
  return mass > 0 && pieces > 0 ? mass / pieces : null;
}

// Zmiana jednostki ilości: gramy ↔ sztuki (porcje). Sztuki zaokrąglane do połówek, najmniej ½.
export function toPieces(amount, size) {
  return Math.max(0.5, Math.round(amount / size * 2) / 2);
}

// Podpowiedź „Sprawdź wartości”: kcal różni się od 4B + 4W + 9T o więcej niż 25%.
export function macroKcal({protein, carbs, fat}) {
  return 4 * protein + 4 * carbs + 9 * fat;
}
export function suspiciousValues(values) {
  if (![values.kcal, values.protein, values.carbs, values.fat].every(Number.isFinite)) return false;
  const fromMacros = macroKcal(values);
  if (!(values.kcal > 0) && !(fromMacros > 0)) return false;
  return Math.abs(values.kcal - fromMacros) > 0.25 * Math.max(values.kcal, 1);
}

// ───────────── 7.6 Open Food Facts ─────────────
const offNumber = value => {
  const number = typeof value === 'string' ? Number(value.replace(',', '.')) : value;
  return Number.isFinite(number) && number >= 0 ? number : null;
};

export function fromOpenFoodFacts(json, code) {
  const product = json?.product;
  if (!product || (json.status !== 1 && json.status !== 'success' && json.status !== undefined)) return null;
  const nutriments = product.nutriments ?? {};
  let kcal = offNumber(nutriments['energy-kcal_100g']);
  if (kcal == null) {
    const kj = offNumber(nutriments['energy-kj_100g']);
    if (kj != null) kcal = kj / 4.184;
  }
  const name = String(product.product_name_pl || product.product_name || '').trim();
  const brand = String(product.brands || '').split(',')[0].trim();
  const quantity = String(product.quantity || '').trim().toLowerCase();
  const unit = /\d\s*(ml|l|cl)\b/.test(quantity) ? 'ml' : 'g';
  const serving = offNumber(product.serving_quantity);
  return {
    name: name.slice(0, 80), brand: brand.slice(0, 60), unit, barcode: code, source:'off',
    per100: {kcal, protein:offNumber(nutriments.proteins_100g), carbs:offNumber(nutriments.carbohydrates_100g), fat:offNumber(nutriments.fat_100g)},
    portion: serving > 0 ? {name: String(product.serving_size || '').replace(/\(.*\)/, '').trim().slice(0, 30) || 'porcja', size: serving} : null,
  };
}

// ───────────── wyszukiwanie: bez wielkości liter i bez polskich znaków ─────────────
export function searchKey(text) {
  return String(text ?? '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}
export function matches(query, ...fields) {
  const words = searchKey(query).split(/\s+/).filter(Boolean);
  const haystack = searchKey(fields.join(' '));
  return words.every(word => haystack.includes(word));
}

// ───────────── liczby wpisywane przez użytkownika ─────────────
// „72,5”, „72.5”, „72 g” → 72.5; pusty tekst → null; śmieci → NaN.
export function parseNumber(text) {
  const clean = String(text ?? '').trim().replace(/\s/g, '').replace(/(kcal|kg|ml|g|l)$/i, '').replace(',', '.');
  if (!clean) return null;
  return /^-?\d*\.?\d+$/.test(clean) ? Number(clean) : NaN;
}
