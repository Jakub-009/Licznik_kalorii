// Pamięć telefonu (IndexedDB). Całe dane są w pamięci aplikacji; zapis porównuje stan przed i po i zapisuje tylko zmiany.
import {legacyTime} from './calc.js';
export const stores = ['settings', 'products', 'sets', 'food', 'water', 'weights'];
const NAME = 'kalorio';
const VERSION = 1;

export const defaultReminders = {
  // Jedzenie: przypomnienie, gdy od „gap” godzin nic nie wpisano, w godzinach od–do.
  meals: {on:true, from:9, to:21, gap:4},
  water: {on:true, from:10, to:20, every:2},
  weigh: {on:true, weekday:1, time:'07:30'},
  backup: {on:true},
};

export function record(fields) {
  const now = new Date().toISOString();
  return {id:crypto.randomUUID(), createdAt:now, updatedAt:now, deleted:false, ...fields};
}

export function emptyData() {
  return {
    settings: [record({revision:0, history:[], reminders:structuredClone(defaultReminders), lastExport:null})],
    products: [], sets: [], food: [], water: [], weights: [],
  };
}

// Uzupełnia brakujące pola (dane z kopii lub starszej wersji).
export function normalizeData(data) {
  for (const name of stores) data[name] ??= [];
  if (!data.settings.length) data.settings = emptyData().settings;
  const settings = data.settings[0];
  settings.history ??= [];
  settings.reminders = {...structuredClone(defaultReminders), ...(settings.reminders ?? {})};
  for (const key of Object.keys(defaultReminders)) settings.reminders[key] = {...defaultReminders[key], ...settings.reminders[key]};
  for (const key of ['breakfast', 'lunch', 'dinner']) delete settings.reminders.meals[key];
  // Wersja 1.1: wpis ma godzinę zamiast posiłku.
  for (const row of data.food) if (!row.time) row.time = legacyTime(row);
  settings.revision ??= 0;
  settings.lastExport ??= null;
  return data;
}

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = event => {
      const db = request.result;
      const initial = event.oldVersion === 0 ? emptyData() : {};
      for (const name of stores) {
        if (db.objectStoreNames.contains(name)) continue;
        const store = db.createObjectStore(name, {keyPath:'id'});
        for (const row of initial[name] ?? []) store.add(row);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

export const openDatabase = open;

export function loadData(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readonly');
    const data = {};
    for (const name of stores) {
      const request = tx.objectStore(name).getAll();
      request.onsuccess = () => { data[name] = request.result; };
    }
    tx.oncomplete = () => resolve(normalizeData(data));
    tx.onabort = () => reject(tx.error);
  });
}

// Zapis różnic. Numer rewizji chroni przed nadpisaniem danych z drugiego okna.
export function saveData(db, previous, next) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    const request = tx.objectStore('settings').getAll();
    let conflict = false;
    request.onsuccess = () => {
      const before = previous.settings[0];
      const current = request.result[0];
      if (current && (current.id !== before.id || current.revision !== before.revision)) {
        conflict = true;
        tx.abort();
        return;
      }
      next.settings[0].revision = before.revision + 1;
      for (const name of stores) {
        const store = tx.objectStore(name);
        const old = new Map(previous[name].map(row => [row.id, row]));
        for (const row of next[name]) {
          if (JSON.stringify(old.get(row.id)) !== JSON.stringify(row)) store.put(row);
          old.delete(row.id);
        }
        for (const id of old.keys()) store.delete(id);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(conflict ? Object.assign(new Error('Dane zmieniły się w innym oknie. Wczytano aktualne dane.'), {conflict:true}) : tx.error);
  });
}
