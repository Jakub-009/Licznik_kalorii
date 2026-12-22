// Ekrany główne: Dziś, Postępy, Produkty, Ustawienia, Kopia danych.
import {addDays, ageAt, balanceChange14, clockText, daysBetween, inGoal, isoDate, entryValues, legacyTime, matches, mealOf, parseDate, periodSummary, trendAt, validDate, weekStart, weightChange14} from './calc.js';
import {byId, copySources, currentConfig, daySummary, daysWithFood, frequentWater, goalAt, live, loggedDays, mealsOn, settingsOf, sortedWeights, useCounts, usualMeal, weightAt} from './model.js';
import {record} from './db.js';
import {decodeBackup} from './backup.js';
import {scanFlow} from './forms.js';
import {chips, html, bindChips, progressBar} from '../ui/components.js';
import {ringMarkup, showDay} from '../ui/ring.js';
import * as f from '../ui/format.js';
import {icon, filledStar} from '../ui/icons.js';
import {t} from '../ui/texts.js';

// Ramka ekranu. Pasek nawigacji rysuje app.js (jest wspólny dla trzech zakładek).
export function frame(screen, route) {
  return `<div class="screen${screen.tab ? ' tabbed' : ''}" data-route="${html(route)}">${screen.html}</div>`;
}

// Pigułka nawigacji: trzy równe pola, limonkowy wskaźnik przesuwa się pod ikonami (także razem z palcem).
// Obok duży „+”: na Dziś dodaje do oglądanego dnia, w Postępach na dziś, w Produktach – nowy produkt.
export const TAB_ICONS = {today:'house', progress:'chart', products:'apple'};
export function nav(active, route = '') {
  const names = Object.keys(TAB_ICONS);
  const date = active === 'today' ? route.split('/')[1] : '';
  const plus = active === 'products' ? ['product/new/list', 'Nowy produkt'] : ['add' + (validDate(date) ? '/' + date : ''), 'Dodaj posiłek'];
  return `<div class="nav-row"><nav class="nav" aria-label="Nawigacja główna" style="--pos:${names.indexOf(active)}"><span class="ind" aria-hidden="true"></span>${names.map(name =>
    `<a href="#" data-tab="${name}" ${name === active ? 'aria-current="page"' : ''}><span class="ic">${icon(TAB_ICONS[name])}</span><span class="label">${t.tabs[name]}</span></a>`).join('')}</nav>
    <button class="fab" data-go="${plus[0]}" aria-label="${plus[1]}">${icon('plus')}</button></div><div class="nav-fade"></div>`;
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

// Stan ekranu między narysowaniami: rozwinięte posiłki (data/posiłek) i otwarte ilości wody.
const openMeals = new Set();
let waterOpen = false;

export function today(ctx, requested = ctx.today) {
  const {data} = ctx;
  const date = validDate(requested) && requested <= ctx.today ? requested : ctx.today;
  const isToday = date === ctx.today;
  const day = daySummary(data, date);
  const goal = day.goal?.goal ?? 0;
  const targets = day.targets ?? {protein:0, carbs:0, fat:0};
  const title = dayTitle(date, ctx.today);
  const groups = mealsOn(day.entries);

  const header = `<header class="top"><h1 class="grow" tabindex="-1">${html(title)}</h1>
    ${isToday ? '' : '<button class="today-btn" data-tab="today">Dziś</button>'}${settingsButton}</header>${dayStrip(data, date, ctx.today)}`;

  // Liczby i pierścień rysuje ui/ring.js (razem z ruchem); czytnik ekranu dostaje gotowe zdanie.
  const balance = Math.round(goal - day.total.kcal);
  const spoken = `${goal ? f.kcal(Math.abs(balance)) + (balance < 0 ? ' ponad cel' : ' zostało') : 'Brak celu'}, zjedzone ${f.kcal(day.total.kcal)}, woda ${f.water(day.water)} z ${f.water(day.waterGoal)}`;
  const amounts = frequentWater(data, ctx.today);
  const hero = `<section class="hero" aria-label="Kalorie i woda">${ringMarkup()}
    <div class="hero-side"><p class="visually-hidden">${html(spoken)}</p>
      <div aria-hidden="true"><div class="big n" data-left></div><div class="unit" data-left-label></div><div class="s n" data-eaten></div></div>
      <button class="water-btn" data-water-toggle aria-expanded="false" aria-label="Dodaj wodę"><span>Woda</span>${icon('plus')}</button></div></section>
    <div class="fold water-fold" data-water-fold inert><div><div class="water-chips">${amounts.map(ml => `<button data-ml="${ml}" aria-label="Dodaj ${f.water(ml)} wody">${f.water(ml)}</button>`).join('')}
      <button data-go="water/${date}" aria-label="Inna ilość i wpisy wody">Inna</button></div></div></div>`;

  const ratio = (value, target) => target ? Math.min(1, value / target) : 0;
  const macro = (key, name) => `<div class="macro" style="--c:var(--x-${key})"><div class="name">${name}</div>
    <div class="n"><span class="v">${f.number(Math.round(day.total[key]))}</span><span class="s"> / ${f.grams(targets[key])}</span></div>${progressBar(ratio(day.total[key], targets[key]), 'thin')}</div>`;
  const macros = `<section class="macros" aria-label="Makroskładniki">${macro('protein', 'Białko')}${macro('carbs', 'Węglowodany')}${macro('fat', 'Tłuszcz')}</section>
    ${day.total.missingMacros ? `<p class="s" style="margin:-8px 6px 0">${f.counted(day.total.missingMacros, t.foodEntries)} bez makroskładników</p>` : ''}`;

  // Podpowiedź na teraz: tylko dziś i tylko, gdy posiłek naprawdę się powtarza.
  const usual = isToday ? usualMeal(data, ctx.today) : null;
  const rowName = row => row.name || 'Szybki wpis';
  const rowAmount = row => row.quick ? '' : row.pieces && row.portionName ? `${f.number(row.pieces, 1)} × ${row.portionName}` : f.amount(row.amount, row.unit);
  const usualText = usual && (usual.rows.length === 1 ? [rowName(usual.rows[0]), rowAmount(usual.rows[0])].filter(Boolean).join(', ') : usual.rows.map(rowName).join(', '));
  const tip = usual ? `<section class="tip" aria-label="Podpowiedź"><div class="grow"><div class="s">Zwykle ${t.mealsFor[usual.meal]}</div><div class="t">${html(usualText)}</div></div>
    <button class="pill-lime" data-usual aria-label="Dodaj ${t.mealsTo[usual.meal]}: ${html(usualText)}, ${f.kcal(usual.kcal)}">${icon('plus', 'sm')}${f.kcal(usual.kcal)}</button></section>` : '';

  const entryRow = row => {
    // Szybki wpis bez nazwy ma tytuł „Szybki wpis” – bez powtórzenia w podpisie.
    const sub = row.quick ? (row.name ? 'Szybki wpis' : '') : row.pieces && row.portionName ? `${rowAmount(row)} · ${f.amount(row.amount, row.unit)}` : rowAmount(row);
    return `<button class="row entry" data-go="entry/${row.id}"><div class="grow"><div class="t">${html(rowName(row))}</div>${sub ? `<div class="s n">${html(sub)}</div>` : ''}</div>
      <div class="right kc n">${f.kcalNumber(entryValues(row).kcal)}</div></button>`;
  };
  // Jeden wiersz na posiłek; dotknięcie rozwija wpisy. Pustych posiłków nie ma na liście.
  const list = groups.map(group => {
    const key = `${date}/${group.meal}`;
    const open = openMeals.has(key);
    return `<div class="meal${open ? ' open' : ''}" data-meal="${group.meal}" style="--c:var(--m-${group.meal})">
      <button class="mealh" data-toggle="${group.meal}" aria-expanded="${open}"><span class="mic">${icon(t.mealIcons[group.meal])}</span>
        <span class="grow"><span class="t b">${t.meals[group.meal]}</span><span class="s names">${html([...new Set(group.rows.map(rowName))].join(', '))}</span></span>
        <span class="kc n">${f.kcalNumber(group.kcal)}<span class="visually-hidden"> kcal</span></span></button>
      <div class="fold" ${open ? '' : 'inert'}><div>${group.rows.map(entryRow).join('')}
        <div class="meal-actions"><button data-go="add/${date}/${group.meal}" aria-label="Dodaj ${t.mealsTo[group.meal]}">${icon('plus', 'sm')}Dodaj</button>
          <button data-meal-menu="${group.meal}" aria-label="Więcej opcji: ${t.meals[group.meal]}">${icon('more', 'sm')}Więcej</button></div></div></div></div>`;
  }).join('');
  // Zawsze ta sama nazwa: akcja dopisuje wpisy z wybranego wcześniejszego dnia do oglądanego dnia.
  const canCopy = copySources(data, date, 1).length > 0;
  const tools = canCopy || groups.length ? `<div class="day-tools">${canCopy ? '<button class="link" data-copy>Kopiuj z innego dnia</button>' : ''}<span class="grow"></span>
    ${groups.length ? `<button class="ib" data-menu aria-label="Więcej opcji dnia">${icon('more')}</button>` : ''}</div>` : '';
  const meals = `<section class="meals" aria-label="Posiłki">${groups.length ? list : '<p class="empty">Brak wpisów.</p>'}${tools}</section>`;

  const shownDay = {
    date, goal, waterGoal:day.waterGoal, eaten:day.total.kcal, water:day.water,
    meals:Object.fromEntries(groups.map(group => [group.meal, group.kcal])),
    macros:['protein', 'carbs', 'fat'].map(key => ratio(day.total[key], targets[key])),
  };

  return {
    title, tab:'today',
    paint(root) { showDay(root.querySelector('.hero'), shownDay, {active:false}); },
    html: `${header}<main>${hero}${macros}${tip}${meals}</main>`,
    mount(root) {
      const active = ctx.route.split('/')[0] === 'today';
      const added = showDay(root.querySelector('.hero'), shownDay, {active, isToday});
      for (const meal of added) root.querySelector(`.meal[data-meal="${meal}"]`)?.classList.add('flash');

      const toggleFold = (fold, button, open) => { fold.inert = !open; button.setAttribute('aria-expanded', String(open)); };
      const waterButton = root.querySelector('[data-water-toggle]');
      const waterFold = root.querySelector('[data-water-fold]');
      const setWater = open => { waterOpen = open; waterFold.classList.toggle('open', open); waterButton.classList.toggle('open', open); toggleFold(waterFold, waterButton, open); };
      if (active && waterOpen) {
        // Po dodaniu wody ekran rysuje się od nowa – ilości zwijają się płynnie, a nie znikają.
        waterFold.classList.add('open'); waterButton.classList.add('open');
        void waterFold.offsetHeight;
        setWater(false);
      }
      waterButton.addEventListener('click', () => setWater(!waterOpen));
      for (const button of root.querySelectorAll('[data-ml]')) button.addEventListener('click', () => {
        const ml = Number(button.dataset.ml);
        ctx.commit(next => { next.water.push(record({date, time:isToday ? clockText() : '12:00', ml})); }, {then:'stay', message:`Dodano ${f.water(ml)} wody`});
      });
      root.querySelector('[data-usual]')?.addEventListener('click', () => {
        ctx.commit(next => {
          for (const row of usual.rows) {
            const {id, createdAt, updatedAt, ...rest} = row;
            next.food.push(record({...rest, meal:usual.meal, time:clockText(), date}));
          }
        }, {then:'stay', message:'Dodano ' + f.kcal(usual.kcal)});
      });
      for (const button of root.querySelectorAll('[data-toggle]')) button.addEventListener('click', () => {
        const meal = button.closest('.meal');
        const open = meal.classList.toggle('open');
        openMeals[open ? 'add' : 'delete'](`${date}/${button.dataset.toggle}`);
        toggleFold(meal.querySelector('.fold'), button, open);
      });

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
// Ostatnie 7 albo 14 zakończonych dni (dzisiejszy, niepełny, zaniżałby średnią); strzałki cofają o cały okres.
let shownBars = ''; // słupki rosną po wejściu na ekran i po zmianie okresu, nie przy każdym rysowaniu
export function progress(ctx, rangeText = '7', offsetText = '0') {
  const {data} = ctx;
  const range = rangeText === '14' ? 14 : 7;
  const offset = Math.min(0, Math.trunc(Number(offsetText)) || 0);
  const end = addDays(ctx.today, -1 + offset * range);
  const dates = Array.from({length:range}, (_, i) => addDays(end, i - range + 1));
  const days = loggedDays(data);
  const direction = currentConfig(data)?.plan.direction;
  const summary = periodSummary(dates, days, direction);
  const older = [...days.keys()].some(date => date < dates[0]);
  const goals = dates.map(date => days.get(date)?.goal ?? goalAt(data, date)?.goal ?? 0);
  const scale = Math.max(1, ...goals, ...dates.map(date => days.get(date)?.eaten ?? 0)) * 1.04;
  const height = value => (value / scale * 100).toFixed(2);
  const period = f.weekRange(dates[0], end);
  const bars = dates.map((date, i) => {
    const day = days.get(date);
    const label = `${t.weekdaysTitle[weekdayIndex(date)]}, ${f.dayMonth(date)}`;
    return `<button class="col" data-day="${date}" aria-pressed="false" aria-label="${html(label + ', ' + (day ? f.kcal(day.eaten) : 'bez wpisów'))}">
      <span class="plot"><i class="${day ? (inGoal(day, direction) ? '' : 'over') : 'none'}" style="${day ? `height:${height(day.eaten)}%;` : ''}animation-delay:${i * (range === 7 ? 40 : 22)}ms"></i></span>
      <span class="wd">${range === 7 ? t.weekdaysShort[weekdayIndex(date)] : Number(date.slice(8))}</span></button>`;
  }).join('');
  // Linia celu schodkowo: cel zmienia się razem z wagą i ustawieniami.
  const goalLine = goals.map((goal, i) => `${i ? 'V' : 'M0 '}${(100 - height(goal)).toFixed(2)}H${((i + 1) * 100 / range).toFixed(2)}`).join('');
  const first = !days.size || [...days.keys()].every(date => date >= ctx.today);
  const total = summary.logged ? {big:f.kcal(summary.average), text:`${offset ? period : 'Średnio dziennie'} · ${summary.hit} z ${f.counted(summary.logged, t.daysOf)} w celu`}
    : {big:'–', text:first ? 'Podsumowanie pojawi się jutro.' : `${period} · brak wpisów`};
  const kcalCard = `<section class="card pcard"><div class="phead"><div class="grow pbig n" data-big>${total.big}</div>
      <button class="ib" data-shift="-1" aria-label="Wcześniejsze dni" ${older ? '' : 'disabled'}>${icon('left')}</button>
      <button class="ib" data-shift="1" aria-label="Późniejsze dni" ${offset >= 0 ? 'disabled' : ''}>${icon('right')}</button></div><div class="s n ptext" aria-live="polite" data-text>${html(total.text)}</div>
    <div class="bars r${range}" data-bars>${bars}<svg class="goal" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${goalLine}" vector-effect="non-scaling-stroke"/></svg></div></section>`;

  const weights = sortedWeights(data);
  const latest = weights[weights.length - 1];
  const change = weightChange14(weights, ctx.today);
  const balance14 = balanceChange14(days, ctx.today);
  let chart = '';
  let weightText = latest ? `Ważenie: ${f.dayMonth(latest.date)}` : '';
  // Wykres od pierwszego ważenia, najwyżej pół roku.
  const shown = latest ? weights.filter(row => row.date >= addDays(latest.date, -182)) : [];
  if (shown.length >= 2) {
    const points = shown.map(row => ({x:daysBetween(shown[0].date, row.date), kg:trendAt(weights, row.date)}));
    const values = points.map(point => point.kg);
    const low = Math.min(...values), span = Math.max(0.6, Math.max(...values) - low);
    const x = point => point.x / points[points.length - 1].x * 332;
    const y = point => 14 + (low + span - point.kg) / span * 62;
    const line = points.map((point, i) => {
      if (!i) return `M0 ${y(point).toFixed(1)}`;
      const middle = ((x(points[i - 1]) + x(point)) / 2).toFixed(1);
      return `C${middle} ${y(points[i - 1]).toFixed(1)} ${middle} ${y(point).toFixed(1)} ${x(point).toFixed(1)} ${y(point).toFixed(1)}`;
    }).join('');
    weightText = `Średnia z 7 dni · ${f.signedKg(points[points.length - 1].kg - points[0].kg)} od ${f.dayMonth(shown[0].date)}`;
    chart = `<svg class="wchart" viewBox="0 0 332 116" preserveAspectRatio="none" role="img" aria-label="Waga od ${html(f.dayMonth(shown[0].date))}: z ${f.kg(points[0].kg)} do ${f.kg(points[points.length - 1].kg)}">
      <path class="area" d="${line}V116H0Z"/><path class="line" d="${line}" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const weightCard = `<section class="card pcard"><div class="phead"><div class="grow"><div class="pbig n">${latest ? f.kg(trendAt(weights, latest.date)) : 'Waga'}</div><div class="s n">${latest ? html(weightText) : 'Brak ważeń.'}</div></div>
      <button class="add" data-go="weigh" aria-label="Dodaj ważenie">${icon('plus')}</button></div>${chart || '<div style="height:18px"></div>'}</section>`;
  const tempo = `<section class="card tempo"><div class="s">Ostatnie 14 dni</div><div class="grid2">
    <div><div class="n t2">${change != null ? f.signedKg(change) : '–'}</div><div class="s">Zmiana wagi</div></div>
    <div><div class="n t2">${balance14 ? '≈ ' + f.signedKg(balance14.kg) : '–'}</div><div class="s">Szacunek z kalorii${balance14 ? ' · ' + f.counted(balance14.logged, t.days) + ' z wpisami' : ''}</div></div></div></section>`;

  return {
    title:'Postępy', tab:'progress',
    html:`<header class="top"><h1 class="grow" tabindex="-1">Postępy</h1><div class="range">${chips('range', [{value:7, label:'7 dni'}, {value:14, label:'14 dni'}], range, {seg:true})}</div>${settingsButton}</header>
    <main>${kcalCard}${weightCard}${tempo}</main>`,
    mount(root) {
      const box = root.querySelector('[data-bars]');
      const key = `${range}/${end}/${Math.round(summary.average ?? 0)}`;
      if (key !== shownBars) {
        if (ctx.route.split('/')[0] === 'progress') { shownBars = key; box.classList.add('grow-in'); } else box.classList.add('waiting');
      }
      bindChips(root, 'range', value => ctx.replace('progress/' + value));
      for (const button of root.querySelectorAll('[data-shift]')) button.addEventListener('click', () => ctx.replace(`progress/${range}/${offset + Number(button.dataset.shift)}`));
      box.addEventListener('click', event => {
        const column = event.target.closest('.col');
        if (!column) return;
        const on = column.getAttribute('aria-pressed') !== 'true';
        for (const other of box.querySelectorAll('.col')) other.setAttribute('aria-pressed', String(on && other === column));
        const date = column.dataset.day;
        const day = days.get(date);
        const name = `${t.weekdaysTitle[weekdayIndex(date)]}, ${f.dayMonth(date)}`;
        const left = day ? Math.round(day.goal) - Math.round(day.eaten) : 0;
        root.querySelector('[data-big]').textContent = on ? (day ? f.kcal(day.eaten) : '–') : total.big;
        root.querySelector('[data-text]').textContent = on ? `${name} · ${day ? (left ? f.number(Math.abs(left)) + (left > 0 ? ' poniżej celu' : ' ponad cel') : 'równo z celem') : 'bez wpisów'}` : total.text;
      });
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
    html:`<header class="top"><h1 class="grow" tabindex="-1">Produkty</h1>${settingsButton}</header>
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
