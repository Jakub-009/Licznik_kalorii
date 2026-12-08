// Szkielet aplikacji: dane w pamięci, zapis z „Cofnij”, nawigacja (stos ekranów jak w Androidzie), arkusze, okna.
import {isoDate} from './calc.js';
import {loadData, openDatabase, saveData, stores} from './db.js';
import {encodeBackup} from './backup.js';
import * as native from './native.js';
import {reminderPlan} from './reminders.js';
import * as views from './views.js';
import * as forms from './forms.js';
import {html} from '../ui/components.js';
import {t} from '../ui/texts.js';

const version = '1.0.1';

const app = document.getElementById('app');
const snackbar = document.getElementById('snackbar');
const status = document.getElementById('status');
const undoButton = document.getElementById('undo');
const dialog = document.getElementById('dialog');

const routes = {
  today: views.today, progress: views.progress, products: views.products, settings: views.settings, backup: views.backup,
  add: forms.add, amount: forms.amount, entry: forms.entry, quick: forms.quick, product: forms.product,
  dish: forms.dish, set: forms.set, pick: forms.pick, water: forms.water, weigh: forms.weigh,
  goal: forms.goal, macros: forms.macros, 'water-goal': forms.waterGoal, reminders: forms.reminders, welcome: forms.welcome,
};
const TABS = ['today', 'progress', 'products'];

let db;
let data;
let stack = [];
let screen;
let dirty = false;
let saving = false;
let timer;
let undoAction;
let shownDate;
const drafts = {};

const route = () => stack[stack.length - 1];

// ───────────── snackbar i okna ─────────────
function notify(message, action) {
  clearTimeout(timer);
  if (!message) { snackbar.hidden = true; undoAction = undefined; return; }
  status.textContent = message;
  snackbar.hidden = false;
  undoButton.hidden = !action;
  undoAction = action;
  timer = setTimeout(() => { undoAction = undefined; snackbar.hidden = true; }, 5000);
}
undoButton.addEventListener('click', () => {
  const action = undoAction;
  undoAction = undefined;
  snackbar.hidden = true;
  action?.();
});

function openDialog(inner, focusSelector) {
  return new Promise(resolve => {
    if (dialog.open) { resolve(''); return; }
    dialog.innerHTML = inner;
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), {once:true});
    dialog.showModal();
    if (focusSelector) dialog.querySelector(focusSelector)?.focus();
  });
}

async function confirm(title, message, yes, no = 'Anuluj') {
  const answer = await openDialog(`<h2>${html(title)}</h2>${message ? `<p>${html(message)}</p>` : ''}
    <form class="dialog-actions" method="dialog"><button class="plain" value="no">${html(no)}</button><button class="primary" value="yes">${html(yes)}</button></form>`);
  return answer === 'yes';
}

// Wybór jednej z kilku opcji: [{value, label}]. Zwraca value albo null.
async function choose(title, options) {
  const answer = await openDialog(`<h2>${html(title)}</h2><form class="dialog-actions" method="dialog" style="flex-direction:column;align-items:stretch">
    ${options.map(option => `<button class="plain" value="${html(option.value)}" style="text-align:left">${html(option.label)}</button>`).join('')}
    <button value="" style="align-self:flex-end">Anuluj</button></form>`);
  return answer || null;
}

// Pytanie o tekst (np. nazwa zestawu, kod kreskowy w przeglądarce).
async function ask(title, label, value = '', inputmode = 'text') {
  const answer = await openDialog(`<h2>${html(title)}</h2><form method="dialog" id="ask-form">
    <label class="field"><span>${html(label)}</span><input id="ask-input" value="${html(value)}" inputmode="${inputmode}" autocomplete="off" maxlength="80"></label>
    <div class="dialog-actions"><button class="plain" value="">Anuluj</button><button class="primary" value="ok">OK</button></div></form>`, '#ask-input');
  const text = dialog.querySelector('#ask-input')?.value.trim() ?? '';
  return answer === 'ok' && text ? text : null;
}

// ───────────── rysowanie ─────────────
function context() {
  shownDate = isoDate();
  return {
    data, today:shownDate, version, drafts, native, route:route(),
    go, back, tab, replace, commit, notify, confirm, choose, ask, rerender:() => render(false),
    dirty:(value = true) => { dirty = value; },
    exportBackup, importBackup, reschedule,
  };
}

function build(target, ctx) {
  const [name, ...args] = target.split('/');
  return (routes[name] ?? views.missing)(ctx, ...args);
}

function render(focus = true) {
  // Szkice dania i zestawu żyją, dopóki ich ekran jest na stosie.
  if (drafts.dish && !stack.some(item => item.startsWith('dish/') || item.startsWith('pick/dish'))) drafts.dish = null;
  if (drafts.set && !stack.some(item => item.startsWith('set/') || item.startsWith('pick/set'))) drafts.set = null;
  if (drafts.prefill && !stack.some(item => item.startsWith('product/new'))) drafts.prefill = null;
  const ctx = context();
  screen?.unmount?.();
  screen = build(route(), ctx);
  let under = '';
  if (screen.sheet) {
    const parent = [...stack].slice(0, -1).reverse().find(item => !build(item, ctx).sheet);
    if (parent) {
      const behind = build(parent, ctx);
      under = `<div class="under" inert aria-hidden="true">${views.frame(behind, parent)}</div>`;
    }
    app.innerHTML = under + `<div class="scrim" data-back></div><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="handle"></div>${screen.html}</section>`;
  } else {
    app.innerHTML = views.frame(screen, route());
  }
  document.body.dataset.tabbed = screen.tab ? '1' : '';
  document.body.classList.remove('nav-away');
  lastScroll = 0;
  const root = screen.sheet ? app.querySelector('.sheet') : app.querySelector('.screen');
  screen.mount?.(root);
  document.title = screen.title ? screen.title + ' · ' + t.appName : t.appName;
  if (!screen.sheet && focus) window.scrollTo(0, 0);
  if (focus) (root.querySelector('[autofocus]') ?? root.querySelector('h1'))?.focus({preventScroll:true});
}

// ───────────── nawigacja ─────────────
async function leave() {
  if (!dirty) return true;
  const ok = await confirm(t.discardTitle, t.discardText, 'Odrzuć', 'Zostań');
  if (ok) dirty = false;
  return ok;
}

async function go(target) {
  if (!await leave()) return;
  if (TABS.includes(target)) return tab(target);
  stack.push(target);
  render();
}

function replace(target) {
  dirty = false;
  stack[stack.length - 1] = target;
  render();
}

async function back(steps = 1) {
  if (!await leave()) return;
  if (stack.length <= 1) return;
  stack.splice(Math.max(1, stack.length - steps));
  render();
}

async function tab(name) {
  if (!await leave()) return;
  stack = name === 'today' ? ['today'] : ['today', name];
  render();
}

// Pigułka nawigacji: chowa się przy przewijaniu w dół, wraca przy przewijaniu w górę, u góry i na końcu strony.
let lastScroll = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 8;
  if (y < 40 || atEnd || y < lastScroll - 6) document.body.classList.remove('nav-away');
  else if (y > lastScroll + 6) document.body.classList.add('nav-away');
  lastScroll = y;
}, {passive:true});

document.addEventListener('click', event => {
  const target = event.target.closest('[data-go],[data-back],[data-tab]');
  if (!target || !app.contains(target)) return;
  event.preventDefault();
  if (target.dataset.go) go(target.dataset.go);
  else if (target.dataset.tab) tab(target.dataset.tab);
  else back();
});

// ───────────── zapis z „Cofnij” ─────────────
function previousVersion(before, after) {
  const restored = structuredClone(before);
  for (const key of stores.filter(key => key !== 'settings')) {
    const ids = new Set(before[key].map(row => row.id));
    for (const row of after[key]) if (!ids.has(row.id)) restored[key].push({...row, deleted:true});
  }
  return restored;
}

async function write(update) {
  if (saving) return null;
  saving = true;
  const before = data;
  const after = structuredClone(before);
  try {
    const result = update(after);
    await saveData(db, before, after);
    data = after;
    rescheduleSoon();
    return {before, after, result};
  } catch (error) {
    if (error.conflict) data = await loadData(db);
    throw error.conflict ? error : new Error(t.saveFailed);
  } finally {
    saving = false;
  }
}

// then: 'back' (domyślnie) | 'stay' | liczba kroków wstecz | trasa do zastąpienia | funkcja(result)
async function commit(update, {message = t.saved, then = 'back', undo = true} = {}) {
  let saved;
  try {
    saved = await write(update);
  } catch (error) {
    native.vibrate('error');
    notify(error.message);
    if (error.conflict) render(false);
    return null;
  }
  if (!saved) return null;
  dirty = false;
  const {before, after, result} = saved;
  if (typeof then === 'function') then(result);
  else if (then === 'back') { stack.splice(Math.max(1, stack.length - 1)); render(false); }
  else if (typeof then === 'number') { stack.splice(Math.max(1, stack.length - then)); render(false); }
  else if (then === 'stay') render(false);
  else { stack[stack.length - 1] = then; render(false); }
  native.vibrate();
  notify(message, undo ? async () => {
    if (data !== after) return;
    try {
      const restored = previousVersion(before, after);
      await saveData(db, after, restored);
      data = restored;
      rescheduleSoon();
      dirty = false;
      render(false);
      native.vibrate();
      notify(t.undone);
    } catch {
      notify(t.saveFailed);
    }
  } : undefined);
  return result ?? true;
}

// ───────────── kopia ─────────────
async function exportBackup() {
  const today = isoDate();
  let json;
  await commit(next => { json = encodeBackup(next, today); next.settings[0].lastExport = today; }, {then:'stay', undo:false, message:'Kopia gotowa'});
  try {
    const shared = await native.shareBackup(`kalorio-kopia-${today}.json`, json);
    if (shared === false) notify('Kopia nie została zapisana.');
  } catch (error) {
    notify(error.message);
  }
}

async function importBackup(decoded) {
  const ok = await confirm('Wczytać kopię?', 'Obecne dane w aplikacji zostaną zastąpione danymi z pliku.', 'Wczytaj');
  if (!ok) return;
  await commit(next => {
    for (const key of stores) next[key] = key === 'settings'
      ? [{...decoded.settings[0], id:next.settings[0].id, revision:next.settings[0].revision}]
      : decoded[key];
  }, {then:() => { stack = ['today']; render(); }, message:'Wczytano kopię', undo:true});
}

// ───────────── przypomnienia i kopia automatyczna ─────────────
let scheduleTimer;
function rescheduleSoon() {
  clearTimeout(scheduleTimer);
  scheduleTimer = setTimeout(reschedule, 800);
}
async function reschedule() {
  try { await native.schedule(reminderPlan(data, isoDate())); } catch { /* bez powiadomień */ }
}

async function onResume() {
  if (isoDate() !== shownDate && !dirty) render(false);
  try {
    const fresh = await loadData(db);
    if (fresh.settings[0].revision !== data.settings[0].revision && !dirty) { data = fresh; render(false); }
  } catch { /* zostaje to, co jest */ }
  reschedule();
  native.autoBackup(encodeBackup(data, isoDate(), {auto:true}), isoDate());
}

// ───────────── start ─────────────
async function start() {
  native.applyTheme();
  try {
    db = await openDatabase();
    data = await loadData(db);
  } catch {
    app.innerHTML = '<main><p class="empty">Nie udało się otworzyć danych w telefonie. Zamknij aplikację i uruchom ją ponownie.</p></main>';
    return;
  }
  const first = location.hash.slice(1);
  stack = data.settings[0].history.length ? ['today'] : ['welcome'];
  if (first && stack[0] === 'today' && routes[first.split('/')[0]]) {
    if (TABS.includes(first)) stack = first === 'today' ? ['today'] : ['today', first];
    else stack.push(first);
  }
  render();
  native.setupApp({
    onBack: async exit => {
      if (dialog.open) { dialog.close(''); return; }
      if (stack.length > 1) back();
      else exit();
    },
    onResume,
  });
  native.onNotificationTap(({route:target}) => {
    if (!target || !data.settings[0].history.length) return;
    stack = ['today'];
    if (target !== 'today') stack.push(target);
    dirty = false;
    render();
  });
  reschedule();
  native.autoBackup(encodeBackup(data, isoDate(), {auto:true}), isoDate());
  native.checkUpdate().then(() => { if (route() === 'settings') render(false); }).catch(() => {});
}

start();
