// Szkielet aplikacji: dane w pamięci, zapis z „Cofnij”, nawigacja (stos ekranów jak w Androidzie), arkusze, okna.
import {isoDate} from './calc.js';
import {loadData, openDatabase, saveData, stores} from './db.js';
import {encodeBackup} from './backup.js';
import * as native from './native.js';
import {reminderPlan} from './reminders.js';
import {widgetSnapshot} from './widget.js';
import * as views from './views.js';
import * as forms from './forms.js';
import {html} from '../ui/components.js';
import {t} from '../ui/texts.js';
import * as f from '../ui/format.js';

const version = '1.6.0';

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

// danger: przycisk w kolorze ostrzegawczym (usuwanie, zastępowanie danych, odrzucanie zmian).
async function confirm(title, message, yes, no = 'Anuluj', {danger = false} = {}) {
  const answer = await openDialog(`<h2 id="dialog-title">${html(title)}</h2>${message ? `<p>${html(message)}</p>` : ''}
    <form class="dialog-actions" method="dialog"><button class="plain" value="no">${html(no)}</button><button class="${danger ? 'danger-btn' : 'primary'}" value="yes">${html(yes)}</button></form>`);
  return answer === 'yes';
}

// Wybór jednej z kilku opcji: [{value, label}]. Zwraca value albo null. message: opcjonalne zdanie pod tytułem.
async function choose(title, options, message = '') {
  const answer = await openDialog(`<h2 id="dialog-title">${html(title)}</h2>${message ? `<p>${html(message)}</p>` : ''}<form class="dialog-actions" method="dialog" style="flex-direction:column;align-items:stretch">
    ${options.map(option => `<button class="plain" value="${html(option.value)}" style="text-align:left">${html(option.label)}</button>`).join('')}
    <button value="" style="align-self:flex-end">Anuluj</button></form>`);
  return answer || null;
}

// Pytanie o tekst (np. kod kreskowy w przeglądarce, ilość wody). ok: nazwa przycisku akcji.
// remove: nazwa przycisku usuwania (ostrzegawczy) – wtedy wynik 'remove' oznacza usunięcie.
// Zwraca wpisany tekst, 'remove' albo null (anulowanie, puste pole).
async function ask(title, label, value = '', {inputmode = 'text', ok = 'Zapisz', remove = ''} = {}) {
  const answer = await openDialog(`<h2 id="dialog-title">${html(title)}</h2><form method="dialog" id="ask-form">
    <label class="field"><span>${html(label)}</span><input id="ask-input" value="${html(value)}" inputmode="${inputmode}" autocomplete="off" maxlength="80"></label>
    <div class="dialog-actions">${remove ? `<button class="danger-btn" value="remove" style="margin-right:auto">${html(remove)}</button>` : ''}<button class="plain" value="">Anuluj</button><button class="primary" value="ok">${html(ok)}</button></div></form>`, '#ask-input');
  if (answer === 'remove') return 'remove';
  const text = dialog.querySelector('#ask-input')?.value.trim() ?? '';
  return answer === 'ok' && text ? text : null;
}

// ───────────── rysowanie ─────────────
function context() {
  shownDate = isoDate();
  return {
    data, today:shownDate, version, drafts, native, route:route(),
    go, back, tab:name => tab(name, {reset:true}), replace, commit, notify, confirm, choose, ask, rerender:() => render(false),
    dirty:(value = true) => { dirty = value; },
    exportBackup, importBackup, reschedule,
  };
}

function build(target, ctx) {
  const [name, ...args] = target.split('/');
  return (routes[name] ?? views.missing)(ctx, ...args);
}

// Ostatnio pokazana trasa każdej zakładki (np. wybrany dzień, filtr produktów) – panele obok są gotowe do przesunięcia palcem.
const lastTab = {today:'today', progress:'progress', products:'products'};
// Przewinięcie ekranów: wraca po zamknięciu arkusza, formularza i po „Cofnij”.
const scrolls = new Map();

function saveScroll() {
  for (const panel of app.querySelectorAll('.pager .panel')) scrolls.set(panel.dataset.route, panel.scrollTop);
  const plain = app.querySelector(':scope > .screen');
  if (plain) scrolls.set(plain.dataset.route, window.scrollY);
}

function sheetHint() {
  try {
    if (localStorage.getItem('kalorio-sheet-hint')) return '';
    localStorage.setItem('kalorio-sheet-hint', '1');
  } catch { return ''; }
  return '<div class="drag-hint">Przeciągnij w dół, żeby zamknąć</div>';
}

function render(focus = true) {
  // Szkice dania i zestawu żyją, dopóki ich ekran jest na stosie.
  if (drafts.dish && !stack.some(item => item.startsWith('dish/') || item.startsWith('pick/dish'))) drafts.dish = null;
  if (drafts.set && !stack.some(item => item.startsWith('set/') || item.startsWith('pick/set'))) drafts.set = null;
  if (drafts.prefill && !stack.some(item => item.startsWith('product/new'))) drafts.prefill = null;
  saveScroll();
  if (stack.length === 1) forms.resetAdded();
  const ctx = context();
  screen?.unmount?.();
  screen = build(route(), ctx);
  let root;
  if (screen.sheet) {
    const parent = [...stack].slice(0, -1).reverse().find(item => !build(item, ctx).sheet);
    let under = '';
    let behind;
    if (parent) {
      behind = build(parent, ctx);
      under = `<div class="under" inert aria-hidden="true">${views.frame(behind, parent)}${behind.tab ? views.nav(behind.tab, parent) : ''}</div>`;
    }
    app.innerHTML = under + `<div class="scrim" data-back></div><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <div class="handle" aria-hidden="true"></div>${sheetHint()}${screen.html}</section>`;
    const underEl = app.querySelector('.under');
    // paint: rysunki, które powstają po wstawieniu ekranu (pierścień) – także pod arkuszem.
    if (underEl && parent) { behind.paint?.(underEl); underEl.scrollTop = scrolls.get(parent) ?? 0; }
    root = app.querySelector('.sheet');
    screen.mount?.(root);
  } else if (screen.tab) {
    lastTab[screen.tab] = route();
    const panels = TABS.map(name => {
      const target = name === screen.tab ? route() : lastTab[name];
      return {name, target, view:name === screen.tab ? screen : build(target, ctx)};
    });
    const index = TABS.indexOf(screen.tab);
    app.innerHTML = `<div class="pager"><div class="pager-track" style="--i:${index}">${panels.map(panel =>
      `<div class="panel" data-panel="${panel.name}" data-route="${html(panel.target)}" ${panel.name === screen.tab ? '' : 'inert'}>${views.frame(panel.view, panel.target)}</div>`).join('')}</div></div>${views.nav(screen.tab, route())}`;
    for (const panel of panels) {
      const element = app.querySelector(`.panel[data-panel="${panel.name}"]`);
      panel.view.mount?.(element.querySelector('.screen'));
      element.scrollTop = panel.name === screen.tab && focus ? 0 : scrolls.get(panel.target) ?? 0;
    }
    root = app.querySelector(`.panel[data-panel="${screen.tab}"] .screen`);
  } else {
    app.innerHTML = views.frame(screen, route());
    root = app.querySelector('.screen');
    screen.mount?.(root);
    window.scrollTo(0, focus ? 0 : scrolls.get(route()) ?? 0);
  }
  document.body.dataset.tabbed = screen.tab ? '1' : '';
  // Miejsce powiadomienia: nad pigułką, na dole (ekrany bez przycisków na dole) albo u góry (formularze, arkusze).
  document.body.dataset.snack = screen.tab ? '' : screen.snack ?? 'top';
  document.title = screen.title ? screen.title + ' · ' + t.appName : t.appName;
  if (focus) (root.querySelector('[autofocus]') ?? root.querySelector('h1'))?.focus({preventScroll:true});
}

// ───────────── nawigacja ─────────────
async function leave() {
  if (!dirty) return true;
  const ok = await confirm(t.discardTitle, t.discardText, 'Odrzuć', 'Wróć do edycji', {danger:true});
  if (ok) dirty = false;
  return ok;
}

async function go(target) {
  if (!await leave()) return;
  if (TABS.includes(target)) return tab(target, {reset:true});
  // Powiadomienie z poprzedniego ekranu („Dodano · Cofnij”) znika przy otwarciu następnego – inaczej przeskakuje na górę
  // i zasłania wyszukiwarkę (np. gdy zaraz po dodaniu produktu dodajesz kolejny).
  notify('');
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
  render(false);
}

// Zmiana zakładki. reset: Dziś wraca do dzisiejszego dnia (przycisk „Dziś”), bez resetu – do ostatnio oglądanego dnia.
async function tab(name, {reset = false, animate = true} = {}) {
  if (!await leave()) return;
  if (reset && name === 'today') lastTab.today = 'today';
  const current = screen?.tab && !screen.sheet ? screen.tab : null;
  if (current === name && !reset) {
    app.querySelector(`.panel[data-panel="${name}"]`)?.scrollTo({top:0, behavior:'smooth'});
    return;
  }
  const show = () => {
    stack = name === 'today' ? [lastTab.today] : [lastTab.today, lastTab[name]];
    render(false);
  };
  if (animate && current && current !== name) slideTo(TABS.indexOf(name), show);
  else show();
}

// Animacja przesunięcia paneli (po dotknięciu zakładki albo po puszczeniu palca).
function slideTo(index, done) {
  const pager = app.querySelector('.pager');
  if (!pager) { done(); return; }
  const track = pager.querySelector('.pager-track');
  const navEl = app.querySelector('.nav');
  track.classList.add('anim');
  navEl?.classList.remove('dragging');
  // Aktywna zakładka zmienia się od razu, razem z ruchem wskaźnika – inaczej stara ikona zostaje ciemna na ciemnym tle.
  for (const link of navEl?.querySelectorAll('a') ?? []) {
    if (link.dataset.tab === TABS[index]) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }
  track.style.transform = `translateX(${-index * pager.clientWidth}px)`;
  navEl?.style.setProperty('--pos', index);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(done, reduced ? 0 : 260);
}

// Przesuwanie palcem między zakładkami: panel i wskaźnik w pigułce jadą razem z palcem.
let swipe = null;
app.addEventListener('touchstart', event => {
  const pager = event.target.closest('.pager');
  if (!pager || event.touches.length !== 1 || event.target.closest('[data-noswipe], input, select, textarea')) { swipe = null; return; }
  const touch = event.touches[0];
  swipe = {x:touch.clientX, y:touch.clientY, time:Date.now(), dx:0, lock:null, pager, track:pager.querySelector('.pager-track'),
    index:TABS.indexOf(screen.tab), width:pager.clientWidth, nav:app.querySelector('.nav')};
}, {passive:true});
app.addEventListener('touchmove', event => {
  if (!swipe) return;
  const touch = event.touches[0];
  const dx = touch.clientX - swipe.x, dy = touch.clientY - swipe.y;
  if (!swipe.lock) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { swipe.lock = 'x'; swipe.x = touch.clientX; swipe.nav?.classList.add('dragging'); }
    else if (Math.abs(dy) > 10) swipe = null;
    return;
  }
  if (event.cancelable) event.preventDefault();
  let shift = touch.clientX - swipe.x;
  if ((swipe.index === 0 && shift > 0) || (swipe.index === TABS.length - 1 && shift < 0)) shift /= 3;
  swipe.dx = shift;
  swipe.track.style.transform = `translateX(${-swipe.index * swipe.width + shift}px)`;
  swipe.nav?.style.setProperty('--pos', swipe.index - shift / swipe.width);
}, {passive:false});
const endSwipe = () => {
  const done = swipe;
  swipe = null;
  if (!done || done.lock !== 'x') return;
  const speed = done.dx / Math.max(1, Date.now() - done.time);
  let index = done.index;
  if (done.dx < -done.width * 0.25 || speed < -0.4) index += 1;
  if (done.dx > done.width * 0.25 || speed > 0.4) index -= 1;
  index = Math.max(0, Math.min(TABS.length - 1, index));
  slideTo(index, () => {
    if (index !== done.index) tab(TABS[index], {animate:false});
    else { done.track.classList.remove('anim'); done.track.style.transform = ''; done.nav?.style.setProperty('--pos', index); }
  });
};
app.addEventListener('touchend', endSwipe);
app.addEventListener('touchcancel', endSwipe);

// Arkusz: przeciągnięcie w dół zamyka (gdy treść arkusza jest przewinięta do góry).
let drag = null;
app.addEventListener('touchstart', event => {
  const sheet = event.target.closest('.sheet');
  if (!sheet || event.touches.length !== 1) { drag = null; return; }
  if (sheet.scrollTop > 0 && !event.target.closest('.handle')) { drag = null; return; }
  const touch = event.touches[0];
  drag = {x:touch.clientX, y:touch.clientY, time:Date.now(), dy:0, active:false, sheet, scrim:app.querySelector('.scrim')};
}, {passive:true});
app.addEventListener('touchmove', event => {
  if (!drag) return;
  const touch = event.touches[0];
  const dx = touch.clientX - drag.x, dy = touch.clientY - drag.y;
  if (!drag.active) {
    if (dy > 8 && dy > Math.abs(dx) && drag.sheet.scrollTop <= 0) { drag.active = true; drag.y = touch.clientY; drag.sheet.classList.add('dragging'); document.activeElement?.blur?.(); }
    else if (dy < -4 || Math.abs(dx) > 8) drag = null;
    return;
  }
  if (event.cancelable) event.preventDefault();
  drag.dy = Math.max(0, touch.clientY - drag.y);
  drag.sheet.style.transform = `translateY(${drag.dy}px)`;
  if (drag.scrim) drag.scrim.style.opacity = String(Math.max(0, 1 - drag.dy / drag.sheet.offsetHeight));
}, {passive:false});
const endDrag = async () => {
  const done = drag;
  drag = null;
  if (!done?.active) return;
  const {sheet, scrim} = done;
  sheet.classList.remove('dragging');
  const speed = done.dy / Math.max(1, Date.now() - done.time);
  const reset = () => { sheet.style.transform = ''; if (scrim) scrim.style.opacity = ''; };
  if (done.dy > Math.min(120, sheet.offsetHeight * 0.3) || speed > 0.5) {
    sheet.style.transform = 'translateY(100%)';
    if (scrim) scrim.style.opacity = '0';
    const before = stack.length;
    await new Promise(resolve => setTimeout(resolve, 180));
    await back();
    if (stack.length === before && sheet.isConnected) reset();
  } else reset();
};
app.addEventListener('touchend', endDrag);
app.addEventListener('touchcancel', endDrag);

document.addEventListener('click', event => {
  const target = event.target.closest('[data-go],[data-back],[data-tab]');
  if (!target || !app.contains(target)) return;
  event.preventDefault();
  if (target.dataset.go) go(target.dataset.go);
  else if (target.dataset.tab) tab(target.dataset.tab, {reset:!target.closest('.nav')});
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
// Eksport: plik powstaje tutaj, a data eksportu zapisuje się dopiero po przekazaniu pliku (Udostępnij / pobranie).
// Anulowanie nie zmienia daty i nie pokazuje komunikatu. Android nie potwierdza, że plik trafił np. na Dysk –
// dlatego na ekranie jest „eksport”, a nie „kopia zapisana”.
async function exportBackup() {
  const today = isoDate();
  let json;
  try { json = encodeBackup(data, today); } catch (error) { console.error('Kopia:', error); notify('Nie udało się przygotować kopii.'); return; }
  let shared;
  try {
    shared = await native.shareBackup(`kalorio-kopia-${today}.json`, json);
  } catch (error) {
    console.error('Kopia:', error);
    notify(error.code === 'prepare' ? 'Nie udało się przygotować kopii.' : 'Nie udało się udostępnić kopii.');
    return;
  }
  if (shared === false) return;
  await commit(next => { next.settings[0].lastExport = today; }, {then:'stay', undo:false, message:'Kopia gotowa'});
}

const liveCount = rows => (rows ?? []).filter(row => !row.deleted).length;

async function importBackup(decoded) {
  const summary = `Kopia z ${f.shortDate(decoded.exportedAt)}: ${f.counted(liveCount(decoded.food), t.foodEntries)}, ${f.counted(liveCount(decoded.products), t.products)}, `
    + `${f.counted(liveCount(decoded.weights), t.weighings)}. Wszystkie dane, cel i przypomnienia zostaną zastąpione.`;
  const ok = await confirm('Zastąpić dane?', summary, 'Zastąp', 'Anuluj', {danger:true});
  if (!ok) return;
  await commit(next => {
    for (const key of stores) next[key] = key === 'settings'
      ? [{...decoded.settings[0], id:next.settings[0].id, revision:next.settings[0].revision}]
      : decoded[key];
  }, {then:() => { lastTab.today = 'today'; stack = ['today']; render(); }, message:'Wczytano kopię', undo:true});
}

// ───────────── przypomnienia i kopia automatyczna ─────────────
let scheduleTimer;
function rescheduleSoon() {
  clearTimeout(scheduleTimer);
  scheduleTimer = setTimeout(reschedule, 800);
}
async function reschedule() {
  native.updateWidget(widgetSnapshot(data, isoDate()));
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
    app.innerHTML = '<main><p class="empty">Nie udało się otworzyć danych. Zamknij aplikację i otwórz ją ponownie.</p></main>';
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
      else if (route() !== 'today') tab('today', {reset:true});
      else exit();
    },
    onResume,
  });
  native.onNotificationTap(({route:target}) => {
    if (!target || !data.settings[0].history.length) return;
    lastTab.today = 'today';
    stack = ['today'];
    if (target !== 'today') stack.push(target);
    dirty = false;
    render();
  });
  // Widżet: „Posiłek” i „Woda” otwierają formularz na dziś, reszta widżetu – ekran Dziś.
  // Niezapisany formularz – najpierw pytanie, jak przy zwykłym przejściu.
  native.onWidgetTap(async target => {
    if (!data.settings[0].history.length) return;
    if (dialog.open) dialog.close('');
    if (!await leave()) return;
    lastTab.today = 'today';
    stack = target === 'today' ? ['today'] : ['today', target];
    render();
  });
  reschedule();
  native.autoBackup(encodeBackup(data, isoDate(), {auto:true}), isoDate());
  native.checkUpdate().then(() => { if (route() === 'settings') render(false); }).catch(() => {});
}

start();
