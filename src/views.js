// Ekrany główne: Dziś, Postępy, Produkty, Ustawienia, Kopia danych.
import {addDays, ageAt, balanceChange14, isoDate, dayBalance, entryValues, matches, MEALS, trendAt, weekStart, weekSummary, weightChange14} from './calc.js';
import {byId, copySource, currentConfig, daySummary, goalAt, live, loggedDays, settingsOf, sortedWeights, weightAt} from './model.js';
import {record} from './db.js';
import {decodeBackup} from './backup.js';
import {scanFlow} from './forms.js';
import {chips, html, bindChips, onHold, progressBar} from '../ui/components.js';
import * as f from '../ui/format.js';
import {icon, filledStar} from '../ui/icons.js';
import {t} from '../ui/texts.js';

// Ramka: ekran + pływający pasek nawigacji na ekranach głównych.
export function frame(screen, route) {
  const nav = screen.tab ? `<nav class="nav" aria-label="Nawigacja">${['today', 'progress', 'products'].map(name => {
    const current = name === screen.tab;
    const iconName = {today:'house', progress:'chart', products:'apple'}[name];
    return `<a href="#" data-tab="${name}" ${current ? 'aria-current="page"' : `aria-label="${t.tabs[name]}"`}>${icon(iconName)}<span class="label">${t.tabs[name]}</span></a>`;
  }).join('')}</nav><div class="nav-fade"></div>` : '';
  return `<div class="screen${screen.tab ? ' tabbed' : ''}" data-route="${html(route)}">${screen.html}</div>${nav}`;
}

export function missing() {
  return {title:'Nie ma takiego ekranu', html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Nie ma takiego ekranu</h1></header>`};
}

const settingsButton = '<button class="ib" data-go="settings" aria-label="Ustawienia">' + icon('settings') + '</button>';

// ───────────── Dziś ─────────────
export function today(ctx, date = ctx.today) {
  const {data} = ctx;
  const isToday = date === ctx.today;
  const day = daySummary(data, date);
  const goal = day.goal?.goal ?? 0;
  const eaten = day.total.kcal;
  const balance = dayBalance(goal, eaten);
  const targets = day.targets ?? {protein:0, carbs:0, fat:0};
  const weekday = f.headingDate(date, ctx.today).split(',')[0];

  const header = `<header class="top"><div class="grow"><div class="s">${isToday ? html(f.headingDate(date, ctx.today)) : html(weekday)}</div>
      <h1 tabindex="-1">${isToday ? 'Dziś' : html(f.dayMonth(date))}</h1></div>
    <button class="ib" data-go="today/${addDays(date, -1)}" aria-label="Poprzedni dzień">${icon('left')}</button>
    <button class="ib" data-next aria-label="Następny dzień" ${isToday ? 'disabled' : ''}>${icon('right')}</button>
    ${settingsButton}</header>`;

  const hero = `<section class="hero${balance.over ? ' over' : ''}" aria-label="Kalorie dnia">
    <div class="s label">${balance.over ? 'Ponad limit' : ''}</div>
    <div style="display:flex;align-items:baseline;gap:10px"><span class="big n">${f.kcalNumber(balance.shown)}</span><span class="unit">${balance.over ? 'kcal ponad cel' : 'kcal zostało'}</span></div>
    ${progressBar(goal ? eaten / goal : 0)}
    <div class="pair"><div><div class="v n">${f.kcalNumber(eaten)}</div><div class="s">Zjedzone</div></div>
      <div><div class="v n">${f.kcalNumber(goal)}</div><div class="s">Cel</div></div></div></section>`;

  const macro = (value, target, name) => `<div class="card macro"><div class="v n">${f.number(Math.round(value))}</div>
    <div class="s n">z ${f.number(target)} g</div><div class="name">${name}</div>${progressBar(target ? value / target : 0, 'thin')}</div>`;
  const macros = `<section class="macros" aria-label="Makroskładniki">${macro(day.total.protein, targets.protein, 'Białko')}
    ${macro(day.total.carbs, targets.carbs, 'Węglowodany')}${macro(day.total.fat, targets.fat, 'Tłuszcz')}</section>
    ${day.total.missingMacros ? `<p class="s" style="margin:-4px 4px 0">Makro bez ${f.counted(day.total.missingMacros, {one:'wpisu', few:'wpisów', many:'wpisów', other:'wpisu'})} (brak danych)</p>` : ''}`;

  const water = `<section class="water" aria-label="Woda"><div class="line">${icon('drop', 'drop')}
    <div class="grow"><span class="v n">${f.water(day.water)}</span><span class="of n"> z ${f.water(day.waterGoal)}</span></div>
    <button class="pill-lime" data-go="water/${date}">${icon('plus', 'sm')}Dodaj</button></div>
    ${progressBar(day.waterGoal ? day.water / day.waterGoal : 0, 'track')}</section>`;

  const meals = MEALS.map(meal => {
    const rows = day.meals[meal];
    const sum = rows.reduce((total, row) => total + entryValues(row).kcal, 0);
    const canCopy = !rows.length && copySource(data, date, meal);
    const head = `<div class="mh" data-meal="${meal}">${icon(t.mealIcons[meal])}<div class="grow"><span class="t name">${t.meals[meal]}</span>${rows.length
      ? `<span class="s n">  ·  ${f.kcal(sum)}</span>` : ''}</div>${canCopy ? `<button class="link" data-copy="${meal}">Kopiuj z ${canCopy.date === addDays(date, -1) ? 'wczoraj' : html(f.shortDate(canCopy.date))}</button>` : ''}
      <button class="add" data-go="add/${meal}/${date}" aria-label="Dodaj ${t.mealsTo[meal]}">${icon('plus')}</button></div>`;
    const list = rows.map(row => {
      const value = entryValues(row).kcal;
      const sub = row.quick ? 'Szybki wpis' : f.amount(row.amount, row.unit);
      return `<button class="row entry" data-go="entry/${row.id}"><div class="grow"><div class="t">${html(row.name || 'Szybki wpis')}</div><div class="s n">${html(sub)}</div></div>
        <div class="right kc n">${f.kcalNumber(value)} <small>kcal</small></div></button>`;
    }).join('');
    return `<section class="card meal" aria-label="${t.meals[meal]}">${head}${list}</section>`;
  }).join('');

  const backToday = isToday ? '' : `<div><button class="back-today" data-tab="today">Wróć do dziś</button></div>`;
  return {
    title: isToday ? 'Dziś' : f.dayMonth(date), tab:'today',
    html: `${header}<main>${backToday}${hero}${macros}${water}${meals}</main>`,
    mount(root) {
      root.querySelector('[data-next]')?.addEventListener('click', () => {
        const next = addDays(date, 1);
        if (next >= ctx.today) ctx.tab('today'); else ctx.replace('today/' + next);
      });
      for (const button of root.querySelectorAll('[data-copy]')) button.addEventListener('click', () => copyMeal(ctx, date, button.dataset.copy));
      for (const head of root.querySelectorAll('.mh[data-meal]')) onHold(head, () => mealMenu(ctx, date, head.dataset.meal));
    },
  };
}

function copyRows(next, rows, date, meal) {
  for (const row of rows) {
    const {id, createdAt, updatedAt, ...rest} = row;
    next.food.push(record({...rest, date, meal}));
  }
}

function copyMeal(ctx, date, meal) {
  const source = copySource(ctx.data, date, meal);
  if (!source) return;
  ctx.commit(next => copyRows(next, source.rows, date, meal), {then:'stay', message:'Skopiowano'});
}

async function mealMenu(ctx, date, meal) {
  const rows = daySummary(ctx.data, date).meals[meal];
  if (!rows.length) return;
  const options = [{value:'set', label:'Zapisz jako zestaw'}];
  if (date !== ctx.today) options.push({value:'today', label:'Kopiuj na dziś'});
  options.push({value:'clear', label:'Usuń wszystkie wpisy z posiłku'});
  const choice = await ctx.choose(t.meals[meal], options);
  if (choice === 'set') {
    const name = await ctx.ask('Nowy zestaw', 'Nazwa zestawu', t.meals[meal]);
    if (!name) return;
    ctx.commit(next => {
      next.sets.push(record({name, items:rows.filter(row => !row.quick).map(row => ({productId:row.productId, name:row.name, unit:row.unit, amount:row.amount, per100:{...row.per100}}))}));
    }, {then:'stay', message:'Zapisano zestaw'});
  } else if (choice === 'today') {
    ctx.commit(next => copyRows(next, rows, ctx.today, meal), {then:'stay', message:'Skopiowano na dziś'});
  } else if (choice === 'clear') {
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
    ? `<div><div class="n b${over ? ' warn' : ''}" style="font-size:18px">${week.logged ? f.kcalNumber(Math.abs(week.balance)) : '–'}</div><div class="s">${over ? 'Ponad limit kcal' : 'Zapas kcal'}</div></div>
       <div><div class="n b" style="font-size:18px">${week.average == null ? '–' : f.kcalNumber(week.average)}</div><div class="s">Średnio kcal</div></div>
       <div><div class="n b" style="font-size:18px">${week.logged} z ${week.finished}</div><div class="s">Dni z wpisami</div></div>`
    : '<p class="s" style="grid-column:1/-1">Podsumowanie pojawi się po pierwszym zakończonym dniu tygodnia.</p>';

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
      <div class="s">${trend != null ? 'Trend · ostatnie ważenie ' + f.kg(latest.kg) : 'Ostatnie ważenie ' + html(f.shortDate(latest.date))}</div></div>
      ${change != null ? `<span class="badge n" style="margin-bottom:22px">${f.signedKg(change)}</span>` : ''}</div>${chart}`
      : '<p class="s">Nie ma jeszcze ważeń.</p>'}
    <button class="sec-btn raised" data-go="weigh" style="margin-top:14px;width:100%">${icon('scale', 'sm')}Dodaj ważenie</button></section>`;
  const tempo = `<section class="inv-card"><div class="s" style="margin-bottom:8px">Ostatnie 14 dni</div>
    <div class="grid2"><div><div class="n b" style="font-size:20px;line-height:28px">${change != null ? f.signedKg(change) : '–'}</div><div class="s">Waga (trend)</div></div>
    <div><div class="n b" style="font-size:20px;line-height:28px;color:var(--lime)">${balance14 ? '≈ ' + f.signedKg(balance14.kg) : '–'}</div><div class="s">Z bilansu${balance14 ? ' · ' + f.counted(balance14.logged, {one:'dzień', few:'dni', many:'dni', other:'dnia'}) : ''}</div></div></div></section>`;

  return {
    title:'Postępy', tab:'progress',
    html:`<header class="top"><div class="grow"><div class="s">Tydzień i waga</div><h1 tabindex="-1">Postępy</h1></div>${settingsButton}</header>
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
    <div class="s">${html(sub ?? defaultSub)}</div></div><div class="right"><div class="t n b">${right ?? kcal100}</div><div class="s">${right ? 'kcal' : 'kcal/100 ' + product.unit}</div></div></button></li>`;
}
export function setRow(set, go) {
  const kcal = set.items.reduce((sum, item) => sum + item.per100.kcal * item.amount / 100, 0);
  return `<li><button class="row" style="min-height:56px" data-go="${html(go)}"><div class="grow"><div class="t">${html(set.name)}</div>
    <div class="s">Zestaw · ${f.counted(set.items.length, t.entries)}</div></div><div class="right"><div class="t n b">${f.kcalNumber(kcal)}</div><div class="s">kcal</div></div></button></li>`;
}

export function products(ctx, filter = 'products') {
  const {data} = ctx;
  const list = () => {
    const query = productsQuery.trim();
    const all = live(data.products).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    if (filter === 'sets') {
      const sets = live(data.sets).filter(row => !query || matches(query, row.name)).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      return sets.length ? sets.map(row => setRow(row, 'set/' + row.id)).join('') : '<li class="empty">Zestawy zapiszesz z posiłku w Dziś (przytrzymaj nazwę posiłku) albo tutaj.</li>';
    }
    const rows = all.filter(row => (filter === 'dishes') === (row.source === 'dish') && (!query || matches(query, row.name, row.brand)));
    if (!rows.length) return `<li class="empty">${query ? 'Nic nie znaleziono.' : filter === 'dishes' ? 'Danie to własny przepis: składniki i masa po przygotowaniu.' : 'Nie ma jeszcze produktów. Zeskanuj kod albo dodaj produkt.'}</li>`;
    return rows.map(row => productRow(row, {go: row.source === 'dish' ? 'dish/' + row.id : 'product/' + row.id + '/list'})).join('');
  };
  const newLabel = {products:'Nowy produkt', dishes:'Nowe danie', sets:'Nowy zestaw'}[filter];
  const newRoute = {products:'product/new/list', dishes:'dish/new', sets:'set/new'}[filter];
  return {
    title:'Produkty', tab:'products',
    html:`<header class="top"><div class="grow"><div class="s">Twoja baza</div><h1 tabindex="-1">Produkty</h1></div>${settingsButton}</header>
    <main><label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj" aria-label="Szukaj" value="${html(productsQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod">${icon('scan')}</button></label>
      ${chips('filter', [{value:'products', label:'Produkty'}, {value:'dishes', label:'Dania'}, {value:'sets', label:'Zestawy'}], filter)}
      <ul class="list" style="list-style:none;margin:0 -16px;padding:0">${list()}</ul>
      <button class="sec-btn dark" data-go="${newRoute}">${icon('plus', 'sm')}${newLabel}</button></main>`,
    mount(root) {
      const input = root.querySelector('input[type="search"]');
      input.addEventListener('input', () => { productsQuery = input.value; root.querySelector('.list').innerHTML = list(); });
      bindChips(root, 'filter', value => ctx.replace('products/' + value));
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
  const planText = !config ? '' : config.plan.direction === 'keep' ? 'Utrzymuję wagę' : `${t.direction[config.plan.direction]} ${f.number(config.plan.rate, 2)} kg/tydz.`;
  const reminderText = [reminders.meals.on && 'posiłki', reminders.water.on && 'woda', reminders.weigh.on && 'ważenie', reminders.backup.on && 'kopia'].filter(Boolean).join(' · ') || 'wyłączone';
  const update = ctx.native.updateInfo(ctx.version);
  const themeName = {auto:'Auto (jak telefon)', light:'Jasny', dark:'Ciemny'}[ctx.native.theme()];
  return {
    title:'Ustawienia',
    html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Ustawienia</h1></header>
    <main>
      ${update ? `<a class="banner" href="${html(update.url)}" target="_blank" rel="noopener">${icon('refresh', 'sm')}<span class="grow">Nowa wersja ${html(update.version)} – pobierz z GitHuba</span></a>` : ''}
      <section class="inv-card" style="display:flex;align-items:flex-start;gap:8px;padding-right:12px"><div class="grow"><div class="s">Cel dzienny</div>
        <div class="n b" style="font-size:32px;line-height:40px">${goal ? f.kcalNumber(goal.goal) : '–'} <span style="font-size:18px;font-weight:400" class="s">kcal</span></div>
        <div class="s n">${goal?.manual ? 'Ustawiony ręcznie' : html(planText)}${goal ? ' · zapotrzebowanie ' + f.kcalNumber(goal.tdee) : ''}</div></div>
        <button class="pill-lime" data-go="goal" style="padding:0 14px">Zmień</button></section>
      <section class="card">${row('Profil', config ? `${t.sex[config.profile.sex]} · ${f.counted(age, t.years)} · ${config.profile.height} cm${weight ? ' · ' + f.kg(weight) : ''}` : '', 'goal')}
        ${row('Aktywność', config ? t.activity[config.activity].join(' · ') : '', 'goal')}</section>
      <section class="card">${row('Makro', config ? `Białko ${f.number(config.macros.proteinPerKg, 1)} g/kg · tłuszcz ${config.macros.fatPercent}%` : '', 'macros')}
        ${row('Woda', 'Cel ' + f.water(daySummary(data, ctx.today).waterGoal) + (config?.waterGoal ? ' (ręcznie)' : ''), 'water-goal')}
        ${row('Przypomnienia', reminderText, 'reminders')}
        ${row('Motyw', themeName, '', 'data-theme-pick')}
        ${row('Kopia danych', settingsOf(data).lastExport ? 'Ostatnia ' + f.shortDate(settingsOf(data).lastExport) : 'Jeszcze nie było kopii', 'backup')}
        ${ctx.native.canCheckUpdates() ? row('Aktualizacja', update ? `Jest wersja ${update.version} – dotknij, aby pobrać` : updateChecked(ctx), '', 'data-update') : ''}</section>
      <p class="s n" style="text-align:center">Wersja ${ctx.version}${ctx.native.BUILD ? ' (' + ctx.native.BUILD + ')' : ''}</p></main>`,
    mount(root) {
      root.querySelector('[data-update]')?.addEventListener('click', async () => {
        if (update) { window.open(update.url, '_blank'); return; }
        ctx.notify('Sprawdzam…');
        try {
          await ctx.native.checkUpdate({force:true});
          const found = ctx.native.updateInfo(ctx.version);
          ctx.notify(found ? `Jest nowa wersja ${found.version}` : 'Masz najnowszą wersję');
        } catch {
          ctx.notify('Nie udało się sprawdzić. Brak internetu?');
        }
        ctx.rerender();
      });
      root.querySelector('[data-theme-pick]').addEventListener('click', async () => {
        const value = await ctx.choose('Motyw', [{value:'auto', label:'Auto (jak telefon)'}, {value:'light', label:'Jasny'}, {value:'dark', label:'Ciemny'}]);
        if (value) { ctx.native.setTheme(value); ctx.rerender(); }
      });
    },
  };
}

function updateChecked(ctx) {
  const checked = ctx.native.deviceState().update?.checked;
  if (!checked) return 'Dotknij, aby sprawdzić';
  const date = new Date(checked);
  return `Najnowsza · sprawdzono ${f.shortDate(isoDate(date))} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// ───────────── Kopia danych ─────────────
export function backup(ctx) {
  const auto = ctx.native.deviceState().autoBackup;
  const last = settingsOf(ctx.data).lastExport;
  return {
    title:'Kopia danych',
    html:`<header class="bar"><button class="ib" data-back aria-label="Wróć">${icon('back')}</button><h1 tabindex="-1">Kopia danych</h1></header>
    <main><section class="card" style="padding:18px"><p class="t">Kopia to jeden plik ze wszystkimi danymi. Zapisz go poza telefonem (Dysk, mail), żeby nie stracić danych.</p>
      <p class="s" style="margin-top:8px">${last ? 'Ostatnia kopia: ' + html(f.shortDate(last)) : 'Jeszcze nie było kopii.'}</p>
      <button class="main-btn" data-export style="margin-top:16px">Zrób kopię</button>
      <label class="sec-btn raised" style="margin-top:10px">Wczytaj kopię<input type="file" accept="application/json,.json" data-import hidden></label></section>
      ${ctx.native.isNative() ? `<section class="card" style="padding:18px"><p class="t b">Kopia automatyczna</p><p class="s" style="margin-top:4px">Co 7 dni do folderu Dokumenty/Kalorio w telefonie (4 ostatnie pliki). Nie chroni przed zgubieniem telefonu.</p>
        <p class="s" style="margin-top:8px">${auto?.ok ? 'Ostatnia: ' + html(f.shortDate(auto.last)) : auto ? 'Nie udało się zapisać kopii automatycznej.' : 'Jeszcze nie było.'}</p></section>` : ''}</main>`,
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
