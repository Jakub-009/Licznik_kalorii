// Jedyne miejsce formatowania liczb i dat (specyfikacja 7.7).
const locale = 'pl-PL';
const formats = new Map();

export function number(value, digits = 0) {
  if (!formats.has(digits)) {
    formats.set(digits, new Intl.NumberFormat(locale, {maximumFractionDigits:digits, minimumFractionDigits:0, useGrouping:'always'}));
  }
  // −0 wyglądałoby dziwnie
  const result = formats.get(digits).format(value);
  return result === '-0' ? '0' : result.replace('-', '−');
}

// kcal: liczba całkowita, połówki w górę (95 z 94,5).
export const kcalNumber = value => number(Math.sign(value) * Math.round(Math.abs(value) + 1e-9));
export const kcal = value => kcalNumber(value) + ' kcal';
export const grams = value => number(Math.round(value + 1e-9)) + ' g';
export const amount = (value, unit = 'g') => number(value, 1) + ' ' + unit;
export const per100Value = value => value == null ? '–' : number(value, 1) + ' g';
export const kg = value => number(value, 1) + ' kg';
export const signedKg = value => (value > 0 ? '+' : '') + number(value, 1) + ' kg';
export const water = ml => ml < 1000 ? number(Math.round(ml)) + ' ml' : number(ml / 1000, 2) + ' l';
export const litres = ml => number(ml / 1000, 2) + ' l';

// Do pól formularzy: bez odstępów tysięcy, z przecinkiem.
export function editable(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return '';
  return new Intl.NumberFormat(locale, {maximumFractionDigits:digits, useGrouping:false}).format(value);
}

const dates = {
  heading: new Intl.DateTimeFormat(locale, {weekday:'long', day:'numeric', month:'long', timeZone:'UTC'}),
  headingYear: new Intl.DateTimeFormat(locale, {weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}),
  dayMonth: new Intl.DateTimeFormat(locale, {day:'numeric', month:'long', timeZone:'UTC'}),
  short: new Intl.DateTimeFormat(locale, {day:'numeric', month:'numeric', timeZone:'UTC'}),
  weekday: new Intl.DateTimeFormat(locale, {weekday:'short', timeZone:'UTC'}),
};
const asDate = value => new Date(value + 'T00:00:00Z');

export const headingDate = (value, today) => (value.slice(0, 4) === today.slice(0, 4) ? dates.heading : dates.headingYear).format(asDate(value));
export const dayMonth = value => dates.dayMonth.format(asDate(value));
export const shortDate = value => dates.short.format(asDate(value));

// „30 listopada – 6 grudnia”
export function weekRange(start, end) {
  const a = asDate(start), b = asDate(end);
  if (a.getUTCMonth() === b.getUTCMonth()) return a.getUTCDate() + '–' + dates.dayMonth.format(b);
  return dates.dayMonth.format(a) + ' – ' + dates.dayMonth.format(b);
}

const plural = new Intl.PluralRules(locale);
export function counted(value, forms) {
  return number(value) + ' ' + forms[plural.select(value)];
}
