// Kopia danych: jeden plik JSON. Wczytanie sprawdza strukturę, żeby zły plik nie zepsuł danych.
import {normalizeData, stores} from './db.js';
import {validDate, validTime} from './calc.js';

const FORMAT = 'kalorio-backup';
const VERSION = 1;
export const BAD_BACKUP = 'Ten plik nie jest kopią Kalorio albo jest uszkodzony.';

export function encodeBackup(data, today, {auto = false} = {}) {
  const saved = structuredClone(data);
  if (!auto) saved.settings[0].lastExport = today;
  return JSON.stringify({format:FORMAT, version:VERSION, exportedAt:today, data:saved}, null, 1);
}

const isId = value => typeof value === 'string' && value.length >= 8 && value.length <= 64;
const isNumber = (value, min = 0, max = 1e7) => Number.isFinite(value) && value >= min && value <= max;
const optional = (value, check) => value == null || check(value);
const isText = (value, max = 200) => typeof value === 'string' && value.length <= max;
const per100 = value => value && isNumber(value.kcal, 0, 10000) &&
  ['protein', 'carbs', 'fat'].every(key => optional(value[key], v => isNumber(v, 0, 1000)));

function check(condition) {
  if (!condition) throw new Error(BAD_BACKUP);
}

export function decodeBackup(raw) {
  let source;
  try { source = JSON.parse(raw); } catch { throw new Error(BAD_BACKUP); }
  check(source?.format === FORMAT && source.version === VERSION && source.data && validDate(source.exportedAt));
  const data = {};
  for (const name of stores) {
    const rows = source.data[name] ?? [];
    check(Array.isArray(rows) && rows.every(row => row && isId(row.id) && typeof row.deleted === 'boolean'));
    check(new Set(rows.map(row => row.id)).size === rows.length);
    data[name] = rows;
  }
  check(data.settings.length === 1 && Array.isArray(data.settings[0].history));
  check(data.products.every(row => isText(row.name, 80) && ['g', 'ml'].includes(row.unit) && per100(row.per100)));
  check(data.food.every(row => validDate(row.date) && (validTime(row.time) || ['breakfast', 'lunch', 'dinner', 'snacks'].includes(row.meal)) &&
    (row.quick ? isNumber(row.kcal, 0, 50000) : isNumber(row.amount, 0, 100000) && per100(row.per100))));
  check(data.water.every(row => validDate(row.date) && isNumber(row.ml, 1, 10000)));
  check(data.weights.every(row => validDate(row.date) && isNumber(row.kg, 20, 400)));
  check(data.sets.every(row => isText(row.name, 80) && Array.isArray(row.items)));
  const result = normalizeData(data);
  // Data kopii do okna „Zastąpić dane?” – niewyliczalna, żeby nie trafiła do zapisanych danych.
  Object.defineProperty(result, 'exportedAt', {value:source.exportedAt, enumerable:false});
  return result;
}
