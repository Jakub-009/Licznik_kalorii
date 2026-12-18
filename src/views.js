// Ekrany główne: Dziś, Postępy, Produkty, Ustawienia, Kopia danych.
import {addDays, ageAt, balanceChange14, isoDate, dayBalance, entryValues, legacyTime, matches, mealOf, parseDate, trendAt, validDate, weekStart, weekSummary, weightChange14} from './calc.js';
import {byId, copySources, currentConfig, daySummary, daysWithFood, goalAt, live, loggedDays, mealsOn, settingsOf, sortedWeights, useCounts, weightAt} from './model.js';
import {record} from './db.js';
import {decodeBackup} from './backup.js';
import {scanFlow} from './forms.js';
import {chips, html, bindChips, progressBar} from '../ui/components.js';
import * as f from '../ui/format.js';
import {icon, filledStar} from '../ui/icons.js';
import {t} from '../ui/texts.js';

// Ramka ekranu. Pasek nawigacji rysuje app.js (jest wspólny dla trzech zakładek).
export function frame(screen, route) {
  return `<div class="screen${screen.tab ? ' tabbed' : ''}" data-route="${html(route)}">${screen.html}</div>`;
}

// Pigułka nawigacji: trzy równe pola, limonkowy wskaźnik przesuwa się pod ikonami (także razem z palcem).
export const TAB_ICONS = {today:'house', progress:'chart', products:'apple'};
export function nav(active) {
  const names = Object.keys(TAB_ICONS);
  return `<nav class="nav" aria-label="Nawigacja główna" style="--pos:${names.indexOf(active)}"><span class="ind" aria-hidden="true"></span>${names.map(name =>
    `<a href="#" data-tab="${name}" ${name === active ? 'aria-current="page"' : ''}><span class="ic">${icon(TAB_ICONS[name])}</span><span class="label">${t.tabs[name]}</span></a>`).join('')}</nav><div class="nav-fade"></div>`;
}

export function missing() {
  return {title:'Nie ma takiego ekranu', html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Nie ma takiego ekranu</h1></header>`};
}

const settingsButton = '<button class="ib" data-go="settings" aria-label="Ustawienia">' + icon('settings') + '</button>';
const weekdayIndex = date => (parseDate(date).getUTCDay() + 6) % 7;

// Tytuł dnia: Dziś, Wczoraj, nazwa dnia z ostatniego tygodnia, starsze – data.
export function dayTitle(date, today) {
  if (date === today) return 'Dziś';
  if (date === addDays(today, -1)) return 'Wczoraj';
  if (date > addDays(today, -7)) return t.weekdaysTitle[weekdayIndex(date)];
  return f.dayMonth(date);
}
const dayLabel = (date, today) => date === addDays(today, -1) ? 'Wczoraj' : `${t.weekdaysTitle[weekdayIndex(date)]}, ${f.dayMonth(date)}`;

// ───────────── Dziś ─────────────
function dayStrip(data, date, today) {
  const start = weekStart(date);
  const end = addDays(start, 6);
  const logged = daysWithFood(data, start, end);
  const cells = Array.from({length:7}, (_, i) => {
    const day = addDays(start, i);
    const future = day > today;
    // Zaznaczone są tylko braki: miniony dzień bez wpisów ma przygaszony numer.
    const gap = day < today && !logged.has(day);
    return `<button class="day${day === date ? ' on' : ''}${day === today ? ' is-today' : ''}${gap ? ' gap' : ''}" data-day="${day}" ${future ? 'disabled' : ''} aria-pressed="${day === date}"
      aria-label="${html(t.weekdaysTitle[i] + ', ' + f.dayMonth(day) + (gap ? ', bez wpisów' : ''))}"><span class="wd">${t.weekdaysShort[i]}</span><span class="num n">${Number(day.slice(8))}</span></button>`;
  }).join('');
  return `<div class="days" data-noswipe><button class="visually-hidden" data-week="-1">Poprzedni tydzień</button>
    <div class="days-row">${cells}</div>
    <button class="visually-hidden" data-week="1" ${end >= today ? 'disabled' : ''}>Następny tydzień</button></div>`;
}

export function today(ctx, requested = ctx.today) {
  const {data} = ctx;
  const date = validDate(requested) && requested <= ctx.today ? requested : ctx.today;
  const isToday = date === ctx.today;
  const day = daySummary(data, date);
  const goal = day.goal?.goal ?? 0;
  const eaten = day.total.kcal;
  const balance = dayBalance(goal, eaten);
  const targets = day.targets ?? {protein:0, carbs:0, fat:0};
  const title = dayTitle(date, ctx.today);

  const header = `<header class="top"><h1 class="grow" tabindex="-1">${html(title)}</h1>
    ${isToday ? '' : '<button class="today-btn" data-tab="today">Dziś</button>'}${settingsButton}</header>${dayStrip(data, date, ctx.today)}`;

  const hero = `<section class="hero${balance.over ? ' over' : ''}" aria-label="Kalorie dnia">
    <div class="big-line"><span class="big n">${f.kcalNumber(balance.shown)}</span><span class="unit">${balance.over ? 'kcal ponad cel' : 'kcal zostało'}</span></div>
    ${progressBar(goal ? eaten / goal : 0)}
    <div class="pair2"><div><div class="v n">${f.kcal(eaten)}</div><div class="s">Zjedzone</div></div>
      <div><div class="v n">${f.kcal(goal)}</div><div class="s">Cel dzienny</div></div></div></section>`;

  const macro = (value, target, name) => `<div class="card macro"><div class="v n">${f.number(Math.round(value))} g</div>
    <div class="s n">z ${f.number(target)} g</div><div class="name">${name}</div>${progressBar(target ? value / target : 0, 'thin')}</div>`;
  const macros = `<section class="macros" aria-label="Makroskładniki">${macro(day.total.protein, targets.protein, 'Białko')}
    ${macro(day.total.carbs, targets.carbs, 'Węglowodany')}${macro(day.total.fat, targets.fat, 'Tłuszcz')}</section>
    ${day.total.missingMacros ? `<p class="s" style="margin:-4px 4px 0">${f.counted(day.total.missingMacros, t.foodEntries)} bez makroskładników</p>` : ''}`;

  const water = `<section class="water" aria-label="Woda"><div class="line">${icon('drop', 'drop')}
    <div class="grow"><span class="v n">${f.water(day.water)}</span><span class="of n"> z ${f.water(day.waterGoal)}</span></div>
    <button class="pill-lime water-accent" data-go="water/${date}">${icon('plus', 'sm')}Dodaj</button></div>
    ${progressBar(day.waterGoal ? day.water / day.waterGoal : 0, 'track')}</section>`;

  const rows = day.entries;
  const canCopy = copySources(data, date, 1).length > 0;
  // Zawsze ta sama nazwa: akcja dopisuje wpisy z wybranego wcześniejszego dnia do oglądanego dnia.
  const copyLink = canCopy ? '<button class="link" data-copy>Kopiuj z innego dnia</button>' : '';
  const entryRow = row => {
    // Szybki wpis bez nazwy ma tytuł „Szybki wpis” – bez powtórzenia w podpisie.
    const sub = row.quick ? (row.name ? 'Szybki wpis' : '') : row.pieces && row.portionName ? `${f.number(row.pieces, 1)} × ${row.portionName} · ${f.amount(row.amount, row.unit)}` : f.amount(row.amount, row.unit);
    return `<button class="row entry" data-go="entry/${row.id}"><div class="grow"><div class="t">${html(row.name || 'Szybki wpis')}</div>${sub ? `<div class="s n">${html(sub)}</div>` : ''}</div>
      <div class="right kc n">${f.kcalNumber(entryValues(row).kcal)} <small>kcal</small></div></button>`;
  };
  // Tylko posiłki z wpisami – pustych nie ma na liście. Nazwa posiłku otwiera jego menu, „+” dodaje do niego.
  const list = mealsOn(rows).map(group => `<div class="meal"><div class="mealh">
      <button class="mname" data-meal-menu="${group.meal}">${icon(t.mealIcons[group.meal], 'sm')}<span class="grow">${t.meals[group.meal]}</span><span class="s n">${f.kcal(group.kcal)}</span></button>
      <button class="mplus" data-go="add/${date}/${group.meal}" aria-label="Dodaj ${t.mealsTo[group.meal]}">${icon('plus', 'sm')}</button></div>
    ${group.rows.map(entryRow).join('')}</div>`).join('');
  const meals = `<section class="card meals" aria-label="Posiłki"><div class="mh"><span class="t name grow">Posiłki</span>${copyLink}
      ${rows.length ? `<button class="ib more" data-menu aria-label="Więcej opcji">${icon('more')}</button><button class="add" data-go="add/${date}" aria-label="Dodaj posiłek">${icon('plus')}</button>` : ''}</div>
    ${rows.length ? list : `<div class="first-add"><button class="sec-btn dark" data-go="add/${date}">${icon('plus', 'sm')}Dodaj posiłek</button></div>`}</section>`;

  return {
    title, tab:'today',
    html: `${header}<main>${hero}${macros}${water}${meals}</main>`,
    mount(root) {
      const show = value => { if (value === ctx.today) ctx.tab('today'); else ctx.replace('today/' + value); };
      root.querySelector('.days-row').addEventListener('click', event => {
        const button = event.target.closest('[data-day]');
        if (button && !button.disabled && button.dataset.day !== date) show(button.dataset.day);
      });
      const shiftWeek = weeks => {
        const target = addDays(date, weeks * 7);
        if (weeks > 0 && weekStart(target) > weekStart(ctx.today)) return;
        show(target > ctx.today ? ctx.today : target);
      };
      for (const button of root.querySelectorAll('[data-week]')) button.addEventListener('click', () => shiftWeek(Number(button.dataset.week)));
      // Przesunięcie paska dni palcem zmienia tydzień.
      const strip = root.querySelector('.days');
      let startX = null, startY = 0;
      strip.addEventListener('touchstart', event => { startX = event.touches[0].clientX; startY = event.touches[0].clientY; }, {passive:true});
      strip.addEventListener('touchend', event => {
        if (startX == null) return;
        const dx = event.changedTouches[0].clientX - startX;
        const dy = event.changedTouches[0].clientY - startY;
        startX = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftWeek(dx > 0 ? -1 : 1);
      });
      root.querySelector('[data-copy]')?.addEventListener('click', () => copyDay(ctx, date));
      root.querySelector('[data-menu]')?.addEventListener('click', () => dayMenu(ctx, date));
      for (const button of root.querySelectorAll('[data-meal-menu]')) button.addEventListener('click', () => mealMenu(ctx, date, button.dataset.mealMenu));
    },
  };
}

function copyRows(next, rows, date) {
  for (const row of rows) {
    const {id, createdAt, updatedAt, ...rest} = row;
    next.food.push(record({...rest, meal:mealOf(row), time:legacyTime(row), date}));
  }
}

async function copyDay(ctx, date) {
  const sources = copySources(ctx.data, date);
  if (!sources.length) return;
  const hasRows = daySummary(ctx.data, date).entries.length > 0;
  const choice = await ctx.choose('Kopiuj z innego dnia', sources.map(source => ({value:source.date,
    label:`${dayLabel(source.date, ctx.today)} · ${f.kcal(source.kcal)}`})), hasRows ? 'Wpisy zostaną dodane do tych, które już są w tym dniu.' : '');
  const source = sources.find(item => item.date === choice);
  if (!source) return;
  ctx.commit(next => copyRows(next, source.rows, date), {then:'stay', message:'Skopiowano ' + f.counted(source.rows.length, t.foodEntries)});
}

async function dayMenu(ctx, date) {
  const rows = daySummary(ctx.data, date).entries;
  if (!rows.length) return;
  const options = [];
  if (date !== ctx.today) options.push({value:'today', label:'Kopiuj na dziś'});
  options.push({value:'clear', label:'Usuń wpisy z posiłków'});
  const choice = await ctx.choose(dayTitle(date, ctx.today), options);
  if (choice === 'today') {
    ctx.commit(next => copyRows(next, rows, ctx.today), {then:'stay', message:`Skopiowano ${f.counted(rows.length, t.foodEntries)} na dziś`});
  } else if (choice === 'clear') {
    // Usuwa tylko jedzenie – woda i ważenia zostają.
    if (!await ctx.confirm('Usunąć wszystkie wpisy z posiłków?', `${f.dayMonth(date)} · ${f.counted(rows.length, t.foodEntries)}`, 'Usuń', 'Anuluj', {danger:true})) return;
    ctx.commit(next => { for (const row of next.food) if (rows.some(item => item.id === row.id)) row.deleted = true; }, {then:'stay', message:t.deleted});
  }
}

// Menu posiłku (dotknięcie nazwy): dodaj, kopiuj na dziś, usuń wpisy posiłku.
async function mealMenu(ctx, date, meal) {
  const rows = daySummary(ctx.data, date).entries.filter(row => mealOf(row) === meal);
  if (!rows.length) return;
  const options = [{value:'add', label:'Dodaj ' + t.mealsTo[meal]}];
  if (date !== ctx.today) options.push({value:'today', label:'Kopiuj na dziś'});
  options.push({value:'clear', label:'Usuń wpisy'});
  const choice = await ctx.choose(t.meals[meal], options);
  if (choice === 'add') ctx.go(`add/${date}/${meal}`);
  else if (choice === 'today') ctx.commit(next => copyRows(next, rows, ctx.today), {then:'stay', message:`Skopiowano ${f.counted(rows.length, t.foodEntries)} na dziś`});
  else if (choice === 'clear') {
    const kcal = rows.reduce((sum, row) => sum + entryValues(row).kcal, 0);
    if (!await ctx.confirm(`Usunąć wpisy ${t.mealsFrom[meal]}?`, `${f.counted(rows.length, t.foodEntries)} · ${f.kcal(kcal)}`, 'Usuń', 'Anuluj', {danger:true})) return;
    ctx.commit(next => { for (const row of next.food) if (rows.some(item => item.id === row.id)) row.deleted = true; }, {then:'stay', message:t.deleted});
  }
}

// ───────────── Postępy ─────────────
export function progress(ctx, offsetText = '0') {
  const {data} = ctx;
  const offset = Math.min(0, Number(offsetText) || 0);
  const start = addDays(weekStart(ctx.today), offset * 7);
  const end = addDays(start, 6);
  const days = loggedDays(data);
  const week = weekSummary(start, days, ctx.today);
  const scale = Math.max(2400, ...week.dates.map(date => Math.max(days.get(date)?.eaten ?? 0, days.get(date)?.goal ?? 0))) * 1.05;
  const px = value => Math.round(value / scale * 120);
  const bars = week.dates.map((date, i) => {
    const day = days.get(date);
    const goal = date <= ctx.today ? goalAt(data, date)?.goal : null;
    const isToday = date === ctx.today;
    const bar = day
      ? `<div class="bar-v${day.eaten > day.goal ? ' over' : ''}${isToday ? ' today' : ''}" style="height:${Math.max(3, px(day.eaten))}px"></div>`
      : '<div class="bar-v none"></div>';
    const limit = goal ? `<div class="lim" style="bottom:${px(goal)}px"></div>` : '';
    return `<div class="col${isToday ? ' is-today' : ''}"><div class="plot">${bar}${limit}</div><span class="s">${t.weekdaysShort[i]}</span></div>`;
  }).join('');
  const over = week.balance < 0;
  const stats = week.finished
    ? `<div><div class="n b${over ? ' warn' : ''}" style="font-size:18px">${week.logged ? f.kcalNumber(Math.abs(week.balance)) : '–'}</div><div class="s">${over ? 'Powyżej celu (kcal)' : 'Poniżej celu (kcal)'}</div></div>
       <div><div class="n b" style="font-size:18px">${week.average == null ? '–' : f.kcalNumber(week.average)}</div><div class="s">Średnio dziennie (kcal)</div></div>
       <div><div class="n b" style="font-size:18px">${week.logged} z ${week.finished}</div><div class="s">Dni z wpisami</div></div>`
    : '<p class="s" style="grid-column:1/-1">Podsumowanie pojawi się jutro.</p>';

  const weights = sortedWeights(data);
  const trend = trendAt(weights, ctx.today);
  const latest = weights[weights.length - 1];
  const change = weightChange14(weights, ctx.today);
  const balance14 = balanceChange14(days, ctx.today);
  const chartFrom = addDays(ctx.today, -55);
  const shown = weights.filter(row => row.date >= chartFrom);
  let chart = '';
  if (shown.length >= 2) {
    const values = shown.map(row => row.kg);
    const min = Math.min(...values) - 0.5, max = Math.max(...values) + 0.5;
    const x = date => 8 + (55 + (Date.parse(date) - Date.parse(ctx.today)) / 86400000) / 55 * 310;
    const y = kg => 10 + (max - kg) / (max - min) * 120;
    const dots = shown.map(row => `<circle cx="${x(row.date).toFixed(1)}" cy="${y(row.kg).toFixed(1)}" r="3"/>`).join('');
    const line = shown.map(row => `${x(row.date).toFixed(1)},${y(trendAt(weights, row.date)).toFixed(1)}`).join(' ');
    chart = `<svg class="chart" viewBox="0 0 326 140" role="img" aria-label="Waga z 8 tygodni"><line x1="0" y1="130" x2="326" y2="130" stroke="var(--track)"/>
      <g fill="var(--muted)" opacity=".55">${dots}</g><polyline points="${line}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <div class="s" style="display:flex;justify-content:space-between;margin-top:6px"><span>${f.shortDate(chartFrom)}</span><span>${f.shortDate(ctx.today)}</span></div>`;
  }
  const weightCard = `<section class="card" style="padding:18px">
    ${latest ? `<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px"><div><div class="n b" style="font-size:30px;line-height:36px">${f.kg(trend ?? latest.kg)}</div>
      <div class="s">${trend != null ? 'Średnia z 7 dni · ostatnie ważenie ' + f.kg(latest.kg) : 'Ostatnie ważenie: ' + html(f.shortDate(latest.date))}</div></div>
      ${change != null ? `<span class="badge n" style="margin-bottom:22px" aria-label="Zmiana wagi w 14 dni: ${f.signedKg(change)}">${f.signedKg(change)}</span>` : ''}</div>${chart}`
      : '<p class="s">Brak ważeń.</p>'}
    <button class="sec-btn raised" data-go="weigh" style="margin-top:14px;width:100%">${icon('scale', 'sm')}Dodaj ważenie</button></section>`;
  const tempo = `<section class="inv-card"><div class="s" style="margin-bottom:8px">Ostatnie 14 dni</div>
    <div class="grid2"><div><div class="n b" style="font-size:20px;line-height:28px">${change != null ? f.signedKg(change) : '–'}</div><div class="s">Zmiana wagi</div></div>
    <div><div class="n b" style="font-size:20px;line-height:28px;color:var(--lime)">${balance14 ? '≈ ' + f.signedKg(balance14.kg) : '–'}</div><div class="s">Szacunek z kalorii${balance14 ? ' · ' + f.counted(balance14.logged, t.days) + ' z wpisami' : ''}</div></div></div></section>`;

  return {
    title:'Postępy', tab:'progress',
    html:`<header class="top"><h1 class="grow" tabindex="-1">Postępy</h1>${settingsButton}</header>
    <main><section class="card" style="padding:12px 18px 20px">
      <div style="display:flex;align-items:center;margin:0 -10px 10px"><button class="ib" data-week="${offset - 1}" aria-label="Poprzedni tydzień">${icon('left')}</button>
      <div class="grow b" style="text-align:center">${html(f.weekRange(start, end))}</div>
      <button class="ib" data-week="${offset + 1}" aria-label="Następny tydzień" ${offset >= 0 ? 'disabled' : ''}>${icon('right')}</button></div>
      <div class="week" role="img" aria-label="Kalorie w dniach tygodnia na tle celu">${bars}</div>
      <div class="pair" style="margin-top:18px">${stats}</div></section>
      ${weightCard}${tempo}</main>`,
    mount(root) {
      for (const button of root.querySelectorAll('[data-week]')) button.addEventListener('click', () => ctx.replace('progress/' + button.dataset.week));
    },
  };
}

// ───────────── Produkty ─────────────
let productsQuery = '';
export function productRow(product, {go, sub, right} = {}) {
  const kcal100 = f.kcalNumber(product.per100.kcal);
  const defaultSub = product.source === 'dish'
    ? 'Danie · ' + f.counted(product.dish?.ingredients?.length ?? 0, t.ingredients)
    : [product.brand, product.portion ? `${product.portion.name} · ${f.amount(product.portion.size, product.unit)}` : ''].filter(Boolean).join(' · ');
  return `<li><button class="row" style="min-height:56px" data-go="${html(go)}"><div class="grow"><div class="t" style="display:flex;align-items:center;gap:6px">${html(product.name)}${product.favorite ? filledStar : ''}</div>
    <div class="s">${html(sub ?? defaultSub)}</div></div><div class="right"><div class="t n b">${right ?? kcal100}</div><div class="s">${right ? 'kcal' : 'kcal w 100 ' + product.unit}</div></div></button></li>`;
}
export function setRow(set, go) {
  const kcal = set.items.reduce((sum, item) => sum + item.per100.kcal * item.amount / 100, 0);
  return `<li><button class="row" style="min-height:56px" data-go="${html(go)}"><div class="grow"><div class="t">${html(set.name)}</div>
    <div class="s">Zestaw · ${f.counted(set.items.length, t.products)}</div></div><div class="right"><div class="t n b">${f.kcalNumber(kcal)}</div><div class="s">kcal</div></div></button></li>`;
}

// Lista produktów: wyszukiwarka przyklejona u góry; A–Z z literami, Często (ostatnie 90 dni) albo Ulubione.
const firstLetter = name => {
  const letter = name.trim().charAt(0).toLocaleUpperCase('pl');
  return /\p{L}/u.test(letter) ? letter : '#';
};
export function products(ctx, requested = 'az') {
  const {data} = ctx;
  const mode = ['az', 'often', 'favorites'].includes(requested) ? requested : 'az';
  const all = live(data.products).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const sets = live(data.sets).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const go = row => row.source === 'dish' ? 'dish/' + row.id : 'product/' + row.id + '/list';
  const rowsOf = (rows, options = () => ({})) => rows.map(row => productRow(row, {go:go(row), ...options(row)})).join('');
  const group = (label, inner) => `<div class="group">${label ? `<div class="letter">${html(label)}</div>` : ''}<ul class="list card">${inner}</ul></div>`;
  const empty = text => `<p class="empty">${text}</p>`;
  const list = () => {
    const query = productsQuery.trim();
    if (query) {
      const found = all.filter(row => matches(query, row.name, row.brand));
      return found.length ? group('', rowsOf(found)) : empty('Brak wyników. Zeskanuj kod albo dodaj produkt.');
    }
    if (!all.length) return empty('Brak produktów. Zeskanuj kod albo dodaj nowy.');
    if (mode === 'favorites') {
      const rows = all.filter(row => row.favorite);
      return rows.length ? group('', rowsOf(rows)) : empty('Brak ulubionych. Oznacz produkt gwiazdką.');
    }
    if (mode === 'often') {
      const counts = useCounts(data, ctx.today);
      const rows = all.filter(row => counts.has(row.id)).sort((a, b) => counts.get(b.id) - counts.get(a.id) || a.name.localeCompare(b.name, 'pl'));
      return rows.length ? group('', rowsOf(rows, row => ({sub:'Użyto ' + f.counted(counts.get(row.id), t.times) + ' w ostatnich 90 dniach'}))) : empty('Brak wpisów z ostatnich 90 dni.');
    }
    const letters = new Map();
    for (const row of all) letters.set(firstLetter(row.name), (letters.get(firstLetter(row.name)) ?? []).concat(row));
    // Stare zestawy (z wersji 1.1) zostają widoczne, żeby można je było usunąć.
    return [...letters].map(([letter, rows]) => group(letter, rowsOf(rows))).join('')
      + (sets.length ? group('Zestawy', sets.map(row => setRow(row, 'set/' + row.id)).join('')) : '');
  };
  return {
    title:'Produkty', tab:'products',
    html:`<header class="top"><h1 class="grow" tabindex="-1">Produkty</h1><button class="add" data-go="product/new/list" aria-label="Nowy produkt" style="margin-right:4px">${icon('plus')}</button>${settingsButton}</header>
    <main><div class="sticky-search"><label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${html(productsQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod kreskowy">${icon('scan')}</button></label>
      ${chips('mode', [{value:'az', label:'A–Z'}, {value:'often', label:'Często'}, {value:'favorites', label:'Ulubione'}], mode)}</div>
      <div data-list class="groups">${list()}</div></main>`,
    mount(root) {
      const input = root.querySelector('input[type="search"]');
      input.addEventListener('input', () => { productsQuery = input.value; root.querySelector('[data-list]').innerHTML = list(); });
      bindChips(root, 'mode', value => { productsQuery = ''; ctx.replace('products/' + value); });
      root.querySelector('[data-scan]').addEventListener('click', () => scanFlow(ctx, {kind:'products'}));
    },
  };
}

// ───────────── Ustawienia ─────────────
export function settings(ctx) {
  const {data} = ctx;
  const config = currentConfig(data);
  const goal = goalAt(data, ctx.today);
  const weight = weightAt(data, ctx.today);
  const reminders = settingsOf(data).reminders;
  const row = (label, sub, go, extra = '') => `<button class="row" style="min-height:56px;padding-right:10px" ${go ? `data-go="${go}"` : ''} ${extra}>
    <div class="grow"><div class="t">${html(label)}</div><div class="s n">${html(sub)}</div></div>${icon('right', 'sm', 'color:var(--muted)')}</button>`;
  const age = config ? ageAt(config.profile.birth, ctx.today) : 0;
  // Te same słowa co w formularzu celu: to cel, a nie osiągnięte tempo.
  const planText = !config ? '' : config.plan.direction === 'keep' ? 'Utrzymać wagę' : `${t.goalDirection[config.plan.direction]} ${f.number(config.plan.rate, 2)} kg tygodniowo`;
  const reminderText = [reminders.meals.on && 'posiłki', reminders.water.on && 'woda', reminders.weigh.on && 'ważenie', reminders.backup.on && 'kopia zapasowa'].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) || 'Wyłączone';
  const update = ctx.native.updateInfo(ctx.version);
  const themeName = {auto:'Systemowy', light:'Jasny', dark:'Ciemny'}[ctx.native.theme()];
  return {
    title:'Ustawienia', snack:'bottom',
    html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Ustawienia</h1></header>
    <main>
      ${update ? `<a class="banner" href="${html(update.url)}" target="_blank" rel="noopener">${icon('refresh', 'sm')}<span class="grow">Nowa wersja ${html(update.version)} – pobierz</span></a>` : ''}
      <section class="inv-card" style="display:flex;align-items:flex-start;gap:8px;padding-right:12px"><div class="grow"><div class="s">Cel dzienny</div>
        <div class="n b" style="font-size:32px;line-height:40px">${goal ? f.kcalNumber(goal.goal) : '–'} <span style="font-size:18px;font-weight:400" class="s">kcal</span></div>
        <div class="s n">${goal?.manual ? 'Cel wpisany ręcznie' : html(planText)}${goal?.tdee ? ' · zapotrzebowanie ' + f.kcal(goal.tdee) : ''}</div></div>
        <button class="pill-lime" data-go="goal" style="padding:0 14px">Zmień</button></section>
      <section class="card">${row('Profil', config ? `${t.sex[config.profile.sex]} · ${f.counted(age, t.years)} · ${config.profile.height} cm${weight ? ' · ' + f.kg(weight) : ''}` : '', 'goal')}
        ${row('Aktywność', config ? t.activity[config.activity].join(' · ') : '', 'goal')}</section>
      <section class="card">${row('Makroskładniki', config ? `Białko ${f.number(config.macros.proteinPerKg, 1)} g na kg · tłuszcz ${config.macros.fatPercent}% kalorii` : '', 'macros')}
        ${row('Woda', 'Cel ' + f.water(daySummary(data, ctx.today).waterGoal) + (config?.waterGoal ? ' · wpisany ręcznie' : ''), 'water-goal')}
        ${row('Przypomnienia', reminderText, 'reminders')}
        ${row('Motyw', themeName, '', 'data-theme-pick')}
        ${row('Kopia zapasowa', settingsOf(data).lastExport ? 'Ostatni eksport: ' + f.shortDate(settingsOf(data).lastExport) : 'Brak eksportu', 'backup')}
        ${ctx.native.canCheckUpdates() ? row('Aktualizacje', update ? `Nowa wersja ${update.version} – pobierz` : updateChecked(ctx), '', 'data-update') : ''}</section>
      <p class="s n" style="text-align:center">Kalorio ${ctx.version}${ctx.native.isNative() ? ' · Android' : ''}${ctx.native.BUILD ? ' (' + ctx.native.BUILD + ')' : ''}</p></main>`,
    mount(root) {
      root.querySelector('[data-update]')?.addEventListener('click', async () => {
        if (update) { window.open(update.url, '_blank'); return; }
        ctx.notify('Sprawdzanie…');
        try {
          await ctx.native.checkUpdate({force:true});
          const found = ctx.native.updateInfo(ctx.version);
          ctx.notify(found ? `Nowa wersja ${found.version}` : 'Masz najnowszą wersję');
        } catch (error) {
          console.error('Aktualizacje:', error);
          ctx.notify('Nie udało się sprawdzić aktualizacji');
        }
        ctx.rerender();
      });
      root.querySelector('[data-theme-pick]').addEventListener('click', async () => {
        const value = await ctx.choose('Motyw', [{value:'auto', label:'Systemowy'}, {value:'light', label:'Jasny'}, {value:'dark', label:'Ciemny'}]);
        if (value) { ctx.native.setTheme(value); ctx.rerender(); }
      });
    },
  };
}

function updateChecked(ctx) {
  const checked = ctx.native.deviceState().update?.checked;
  if (!checked) return 'Sprawdź aktualizacje';
  const date = new Date(checked);
  return `Aktualna wersja · sprawdzono ${f.shortDate(isoDate(date))}, ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// ───────────── Kopia danych ─────────────
export function backup(ctx) {
  const auto = ctx.native.deviceState().autoBackup;
  const last = settingsOf(ctx.data).lastExport;
  return {
    title:'Kopia zapasowa',
    html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Kopia zapasowa</h1></header>
    <main><section class="card" style="padding:18px"><p class="t">Zapisz kopię poza telefonem, np. na Dysku Google.</p>
      <p class="s" style="margin-top:8px">${last ? 'Ostatni eksport: ' + html(f.shortDate(last)) : 'Brak eksportu'}</p>
      <button class="main-btn" data-export style="margin-top:16px">Zrób kopię</button>
      <label class="sec-btn raised" style="margin-top:10px">Wczytaj kopię<input type="file" accept="application/json,.json" data-import hidden></label></section>
      ${ctx.native.isNative() ? `<section class="card" style="padding:18px"><p class="t b">Kopia automatyczna</p><p class="s" style="margin-top:4px">Co 7 dni przy otwarciu aplikacji. Folder: Dokumenty/Kalorio. Zostają 4 ostatnie kopie. Nie chroni przed utratą telefonu.</p>
        <p class="s" style="margin-top:8px">${auto?.ok ? 'Ostatnia: ' + html(f.shortDate(auto.last)) : auto ? 'Nie udało się zapisać kopii automatycznej.' : 'Brak kopii.'}</p></section>` : ''}</main>`,
    mount(root) {
      root.querySelector('[data-export]').addEventListener('click', () => ctx.exportBackup());
      root.querySelector('[data-import]').addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const decoded = decodeBackup(await file.text());
          await ctx.importBackup(decoded);
        } catch (error) {
          ctx.notify(error.message);
        }
        event.target.value = '';
      });
    },
  };
}

export {byId};
