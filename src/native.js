// Funkcje telefonu (Capacitor): motyw, przycisk wstecz, wibracje, kopia, aktualizacje, powiadomienia, skaner, internet.
// W przeglądarce te funkcje nic nie robią albo mają prosty zamiennik (np. wpisanie kodu zamiast skanera).
const capacitor = () => globalThis.Capacitor;
export const isNative = () => Boolean(capacitor()?.isNativePlatform?.());
const plugin = name => capacitor()?.Plugins?.[name] ?? null;

// Uzupełniane przy budowaniu APK (scripts/build-web.mjs).
const REPO = '__GITHUB_REPO__';
export const BUILD = /^\d+$/.test('__BUILD__') ? '__BUILD__' : '';

// ───────────── stan urządzenia (nie trafia do kopii) ─────────────
const KEY = 'kalorio-device';
function readState() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}
function writeState(change) {
  const state = {...readState(), ...change};
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* brak miejsca */ }
  return state;
}
export const deviceState = readState;

// ───────────── motyw ─────────────
const darkQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
export function theme() {
  const value = readState().theme;
  return ['light', 'dark'].includes(value) ? value : 'auto';
}
export function applyTheme() {
  const value = theme();
  const root = document.documentElement;
  if (value === 'auto') delete root.dataset.theme;
  else root.dataset.theme = value;
  const dark = value === 'dark' || (value === 'auto' && Boolean(darkQuery?.matches));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121212' : '#FFFFFF');
  plugin('SystemBars')?.setStyle?.({style:dark ? 'DARK' : 'LIGHT'})?.catch?.(() => {});
}
export function setTheme(value) {
  writeState({theme:value});
  applyTheme();
}
darkQuery?.addEventListener?.('change', applyTheme);

// ───────────── wstecz, powrót do aplikacji ─────────────
export function setupApp({onBack, onResume}) {
  const app = plugin('App');
  if (!app) return;
  app.addListener('backButton', () => onBack(() => app.exitApp()));
  app.addListener('resume', onResume);
}

export function vibrate(kind) {
  const haptics = plugin('Haptics');
  if (!haptics) return;
  const call = kind === 'error' ? haptics.notification?.({type:'ERROR'}) : haptics.impact?.({style:'LIGHT'});
  call?.catch?.(() => {});
}

// ───────────── kopia przez „Udostępnij” ─────────────
export async function shareBackup(name, json) {
  const files = plugin('Filesystem');
  const share = plugin('Share');
  if (!files || !share) {
    // przeglądarka: zwykłe pobranie pliku
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json], {type:'application/json'}));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return true;
  }
  let saved;
  try {
    saved = await files.writeFile({path:name, data:json, directory:'CACHE', encoding:'utf8'});
  } catch (error) {
    throw Object.assign(new Error('Nie udało się przygotować kopii.'), {code:'prepare', cause:error});
  }
  try {
    await share.share({title:'Kopia zapasowa Kalorio', dialogTitle:'Zapisz albo wyślij kopię', files:[saved.uri]});
  } catch (error) {
    if (/cancel/i.test(error?.message ?? '')) return false;
    throw Object.assign(new Error('Nie udało się udostępnić kopii.'), {code:'share', cause:error});
  }
  return true;
}

// ───────────── kopia automatyczna do Dokumenty/Kalorio (co 7 dni, 4 ostatnie pliki) ─────────────
export const AUTO_FOLDER = 'Kalorio';
const AUTO_KEEP = 4;
const AUTO_EVERY = 7;

export async function autoBackup(json, today, {force = false} = {}) {
  const files = plugin('Filesystem');
  if (!isNative() || !files) return null;
  const previous = readState().autoBackup ?? {};
  if (!force) {
    if (previous.ok && previous.last && (Date.parse(today) - Date.parse(previous.last)) / 86400000 < AUTO_EVERY) return null;
    if (!previous.ok && previous.tried === today) return null;
  }
  const now = new Date();
  const name = 'kalorio-auto-' + today + '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0') + '.json';
  let result;
  try {
    await files.writeFile({path:AUTO_FOLDER + '/' + name, data:json, directory:'DOCUMENTS', encoding:'utf8', recursive:true});
    try {
      const listing = await files.readdir({path:AUTO_FOLDER, directory:'DOCUMENTS'});
      const names = (listing.files ?? []).map(file => typeof file === 'string' ? file : file.name)
        .filter(file => /^kalorio-auto-.*\.json$/.test(file)).sort();
      for (const old of names.slice(0, Math.max(0, names.length - AUTO_KEEP))) {
        try { await files.deleteFile({path:AUTO_FOLDER + '/' + old, directory:'DOCUMENTS'}); } catch { /* zostaje */ }
      }
    } catch { /* sprzątanie nieobowiązkowe */ }
    result = {last:today, ok:true, tried:today, file:name};
  } catch (error) {
    result = {last:previous.last ?? null, ok:false, tried:today, file:previous.file ?? null, error:error?.message ?? ''};
  }
  writeState({autoBackup:result});
  return result;
}

// ───────────── nowa wersja na GitHubie ─────────────
function parseVersion(text) {
  const match = String(text ?? '').match(/^v?(\d+)\.(\d+)\.(\d+)(?:-(\d+))?/);
  return match ? {parts:[1, 2, 3].map(i => Number(match[i])), build:match[4] ? Number(match[4]) : null} : null;
}
export function isNewer(tag, current, build = BUILD) {
  const remote = parseVersion(tag), mine = parseVersion(current);
  if (!remote || !mine) return false;
  for (let i = 0; i < 3; i += 1) if (remote.parts[i] !== mine.parts[i]) return remote.parts[i] > mine.parts[i];
  return remote.build != null && /^\d+$/.test(String(build)) && remote.build > Number(build);
}
export const canCheckUpdates = () => isNative() && /^[\w.-]+\/[\w.-]+$/.test(REPO);
export async function checkUpdate({force = false} = {}) {
  if (!canCheckUpdates()) return null;
  const previous = readState().update ?? {};
  if (!force && previous.checked && Date.now() - Date.parse(previous.checked) < 12 * 3600000) return previous;
  const response = await httpGet('https://api.github.com/repos/' + REPO + '/releases/latest', {Accept:'application/vnd.github+json'});
  if (response.status !== 200) throw new Error('GitHub ' + response.status);
  const release = response.json;
  return writeState({update:{checked:new Date().toISOString(), tag:release?.tag_name ?? '',
    url:release?.html_url ?? 'https://github.com/' + REPO + '/releases/latest'}}).update;
}
export function updateInfo(current) {
  const update = readState().update;
  if (!isNative() || !update?.tag || !isNewer(update.tag, current)) return null;
  return {version:parseVersion(update.tag).parts.join('.'), url:update.url};
}

// ───────────── internet (Open Food Facts, GitHub) ─────────────
// W aplikacji przez CapacitorHttp (można ustawić własny User-Agent), w przeglądarce zwykły fetch.
export async function httpGet(url, headers = {}, timeout = 10000) {
  const http = plugin('CapacitorHttp');
  if (isNative() && http) {
    const response = await http.get({url, headers, connectTimeout:timeout, readTimeout:timeout});
    let json = response.data;
    if (typeof json === 'string') { try { json = JSON.parse(json); } catch { json = null; } }
    return {status:response.status, json};
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const browserHeaders = {...headers};
    delete browserHeaders['User-Agent'];
    const response = await fetch(url, {headers:browserHeaders, signal:controller.signal});
    let json = null;
    try { json = await response.json(); } catch { /* nie JSON */ }
    return {status:response.status, json};
  } finally {
    clearTimeout(timer);
  }
}

// ───────────── skaner kodów ─────────────
// Zwraca kod, null przy anulowaniu. Bez skanera (przeglądarka) – null, a ekran pyta o kod.
export const canScan = () => isNative() && Boolean(plugin('CapacitorBarcodeScanner'));
export async function scanCode() {
  const scanner = plugin('CapacitorBarcodeScanner');
  if (!scanner) return null;
  try {
    const result = await scanner.scanBarcode({hint:17, scanInstructions:'Skieruj aparat na kod kreskowy', scanButton:false,
      cameraDirection:1, scanOrientation:1, android:{scanningLibrary:'mlkit'}});
    const code = String(result?.ScanResult ?? '').trim();
    return code || null;
  } catch (error) {
    if (/cancel|anulow/i.test(error?.message ?? '')) return null;
    throw error;
  }
}

// ───────────── widżety na ekranie głównym ─────────────
// Natywna część: android-extra/ (kopiowana do projektu Androida przy budowaniu).
let widgetPlugin;
let lastWidget = '';
export async function updateWidget(snapshot) {
  if (!isNative()) return;
  widgetPlugin ??= plugin('KalorioWidget') ?? capacitor()?.registerPlugin?.('KalorioWidget') ?? null;
  const json = JSON.stringify(snapshot);
  if (!widgetPlugin || json === lastWidget) return;
  try {
    await widgetPlugin.update({snapshot:json});
    lastWidget = json;
  } catch { /* widżet zostaje z poprzednimi danymi */ }
}

// Dotknięcie widżetu otwiera aplikację adresem kalorio://today, kalorio://add albo kalorio://water.
// Zimny start: adres z getLaunchUrl. Aplikacja w tle: zdarzenie appUrlOpen.
const widgetRoute = url => {
  const match = /^kalorio:\/\/([a-z]+)/.exec(String(url ?? ''));
  return match && ['today', 'add', 'water'].includes(match[1]) ? match[1] : null;
};
export async function onWidgetTap(callback) {
  const app = plugin('App');
  if (!app) return;
  try {
    app.addListener('appUrlOpen', event => { const target = widgetRoute(event?.url); if (target) callback(target); });
    const target = widgetRoute((await app.getLaunchUrl())?.url);
    if (target && target !== 'today') callback(target);
  } catch { /* bez widżetu */ }
}

// ───────────── powiadomienia ─────────────
const CHANNEL = 'przypomnienia';
const ICON = {smallIcon:'ic_stat_kalorio', iconColor:'#141414'};

export async function permissionState() {
  const notifications = plugin('LocalNotifications');
  if (!notifications) return 'unavailable';
  try { return (await notifications.checkPermissions()).display; } catch { return 'unavailable'; }
}
export async function askPermission() {
  const notifications = plugin('LocalNotifications');
  if (!notifications) return 'unavailable';
  try { return (await notifications.requestPermissions()).display; } catch { return 'denied'; }
}

let channelReady = false;
async function ensureChannel(notifications) {
  if (channelReady) return;
  try {
    await notifications.createChannel({id:CHANNEL, name:'Przypomnienia', description:'Posiłki, woda, ważenie i kopia zapasowa', importance:4, visibility:1});
  } catch { /* kanał domyślny też zadziała */ }
  channelReady = true;
}

// plan z reminders.js: [{id, at: Date, title, body, route}]
export async function schedule(plan) {
  const notifications = plugin('LocalNotifications');
  if (!isNative() || !notifications) return;
  const pending = await notifications.getPending();
  if (pending.notifications?.length) await notifications.cancel({notifications:pending.notifications.map(row => ({id:row.id}))});
  if (!plan.length || await permissionState() !== 'granted') return;
  await ensureChannel(notifications);
  await notifications.schedule({notifications:plan.slice(0, 200).map(row => ({
    id:row.id, title:row.title, body:row.body, extra:{route:row.route}, schedule:{at:row.at, allowWhileIdle:true},
    channelId:CHANNEL, isExactNotification:false, ...ICON,
  }))});
}

export async function testNotification() {
  const notifications = plugin('LocalNotifications');
  if (!notifications) return false;
  await ensureChannel(notifications);
  await notifications.schedule({notifications:[{id:1, title:'Powiadomienie testowe', body:'Tak będą wyglądać przypomnienia.', channelId:CHANNEL, ...ICON,
    isExactNotification:false, extra:{route:'settings'}}]});
  return true;
}

export function onNotificationTap(callback) {
  try {
    plugin('LocalNotifications')?.addListener?.('localNotificationActionPerformed', action => callback(action?.notification?.extra ?? {}));
  } catch { /* bez powiadomień */ }
}
