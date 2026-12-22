// Formularze i arkusze: Dodaj, Ilość, wpis, szybki wpis, produkt, danie, zestaw, wybór składnika, woda, ważenie, cel, makro,
// przypomnienia, kreator pierwszego uruchomienia.
import {ACTIVITY, ageAt, clockText, dishPer100, pieceSize, toPieces, entryValues, goalFor, legacyTime, macroTargets, matches, MEALS, MEAL_TIMES, mealOf, per100FromAmount, suspiciousValues, validDate, waterGoal} from './calc.js';
import {byId, currentConfig, daySummary, entryFromProduct, frequentWater, lastUse, lastWater, live, quickAmount, recentProducts, settingsOf, sortedWeights, suggestedMeal, waterOn, weightAt} from './model.js';
import {record} from './db.js';
import {lookupBarcode} from './off.js';
import {productRow, setRow} from './views.js';
import {amountField, bar, bindChips, chipValue, chips, field, focusFirstError, html, numberValue, readNumber, showError} from '../ui/components.js';
import * as f from '../ui/format.js';
import {filledStar, icon} from '../ui/icons.js';
import {t} from '../ui/texts.js';

const nowTime = () => clockText();
// Argumenty trasy w dowolnej kolejności: data, posiłek i reszta (id). Trasy z wersji 1.0 miały posiłek przed datą.
function routeArgs(args) {
  return {date:args.find(validDate), meal:args.find(arg => MEALS.includes(arg)) ?? null, rest:args.filter(arg => !validDate(arg) && !MEALS.includes(arg))};
}
const mealSuffix = meal => meal ? '/' + meal : '';

// Wybór posiłku (zamiast godziny): sześć przycisków w dwóch rzędach.
function mealField(meal) {
  return `<div class="meal-field"><span class="s">Posiłek</span>${chips('meal', MEALS.map(value => ({value, label:t.meals[value]})), meal)}</div>`;
}
// Godzina zapisywana przy wpisie (do przypomnień): na dziś bieżąca, na inny dzień – typowa godzina posiłku.
const entryTime = (ctx, date, meal) => date === ctx.today ? nowTime() : MEAL_TIMES[meal];
const touch = row => { row.updatedAt = new Date().toISOString(); return row; };

// ───────────── skaner: wspólny przebieg dla Dodaj, Produktów i składników ─────────────
// purpose: {kind:'add', date, meal} | {kind:'pick', target} | {kind:'products'}
export async function scanFlow(ctx, purpose) {
  let code;
  try {
    code = ctx.native.canScan() ? await ctx.native.scanCode() : await ctx.ask('Kod kreskowy', 'Wpisz cyfry spod kodu.', '', {inputmode:'numeric', ok:'Szukaj'});
  } catch {
    ctx.notify('Nie udało się uruchomić aparatu. Sprawdź uprawnienia w ustawieniach telefonu.');
    return;
  }
  if (!code) return;
  code = code.replace(/\s/g, '');
  const existing = live(ctx.data.products).find(row => row.barcode === code);
  const next = purpose.kind === 'add' ? `add~${purpose.date}${purpose.meal ? '~' + purpose.meal : ''}` : purpose.kind === 'pick' ? `pick~${purpose.target}` : 'list';
  if (existing) {
    if (purpose.kind === 'add') ctx.go(`amount/${existing.id}/${purpose.date}${mealSuffix(purpose.meal)}`);
    else if (purpose.kind === 'pick') { addToDraft(ctx, purpose.target, existing); ctx.back(); }
    else ctx.go(`product/${existing.id}/list`);
    return;
  }
  ctx.notify('Szukanie produktu…');
  let found = null;
  let offline = false;
  try { found = await lookupBarcode(code, ctx.version); } catch { offline = true; }
  ctx.notify('');
  ctx.drafts.prefill = found ?? {barcode:code, notFound:!offline, offline};
  ctx.go(`product/new/${next}`);
}

// „2 × kanapka” – liczba przed nazwą, bo dowolnej nazwy porcji nie da się odmienić.
export const piecesText = (pieces, name) => `${f.number(pieces, 1)} × ${name}`;

function addToDraft(ctx, target, product) {
  const draft = ctx.drafts[target];
  if (!draft) return;
  const last = lastUse(ctx.data, product.id);
  const portion = product.portion ? {...product.portion} : null;
  // Produkt z porcją (kromka, plaster, kanapka) dochodzi w sztukach, chyba że ostatnio był wpisany w gramach.
  const pieces = portion && (last?.pieces || !last) ? last?.pieces ?? 1 : null;
  draft.items.push({productId:product.id, name:product.name, unit:product.unit, per100:{...product.per100}, portion, pieces,
    amount:pieces ? pieces * portion.size : last?.amount ?? 100});
}

// Pozycje dania i zestawu: ilość w gramach albo w sztukach (gdy produkt ma porcję), przełączana przyciskiem jednostki.
function withPortions(ctx, items) {
  return structuredClone(items).map(item => ({...item, portion:item.portion ?? byId(ctx.data.products, item.productId)?.portion ?? null, pieces:item.pieces ?? null}));
}

function itemsEditor(draft, removeLabel, emptyText) {
  const sub = item => item.pieces && item.portion
    ? `${item.portion.name} · ${f.amount(item.amount, item.unit)} · ${f.kcal(item.per100.kcal * item.amount / 100)}`
    : f.kcal(item.per100.kcal * item.amount / 100);
  const markup = () => draft.items.length ? draft.items.map((item, i) => {
    const inPieces = Boolean(item.pieces && item.portion);
    return `<div class="ing card" data-i="${i}"><div class="grow"><div class="t">${html(item.name)}</div><div class="s n" data-sub>${html(sub(item))}</div></div>
      <div class="ing-amount"><input value="${f.editable(inPieces ? item.pieces : item.amount)}" inputmode="decimal" aria-label="Ilość: ${html(item.name)}" data-amount="${i}">
      ${item.portion ? `<button type="button" class="unit-btn" data-unit="${i}" aria-label="${inPieces ? 'Sztuki – zmień na ' + item.unit : 'Gramy – zmień na sztuki'}">${inPieces ? 'szt.' : item.unit}</button>`
        : `<span class="unit-txt">${item.unit}</span>`}</div>
      <button class="ib" data-remove="${i}" aria-label="${removeLabel}">${icon('x', 'sm')}</button></div>`;
  }).join('') : `<p class="empty" style="padding:8px">${emptyText}</p>`;
  const read = root => {
    for (const input of root.querySelectorAll('[data-amount]')) {
      const item = draft.items[Number(input.dataset.amount)];
      const value = Number(String(input.value).replace(',', '.').replace(/\s/g, ''));
      if (!(value > 0)) continue;
      if (item.pieces && item.portion) { item.pieces = value; item.amount = value * item.portion.size; } else item.amount = value;
    }
    for (const row of root.querySelectorAll('.ing')) row.querySelector('[data-sub]').textContent = sub(draft.items[Number(row.dataset.i)]);
  };
  // onChange: po zmianie ilości; redraw: po usunięciu albo zmianie jednostki.
  const bind = (root, onChange) => {
    const box = root.querySelector('[data-items]');
    box.addEventListener('click', event => {
      const remove = event.target.closest('[data-remove]');
      const unit = event.target.closest('[data-unit]');
      if (!remove && !unit) return;
      read(root);
      if (remove) draft.items.splice(Number(remove.dataset.remove), 1);
      else {
        const item = draft.items[Number(unit.dataset.unit)];
        if (item.pieces) item.pieces = null;
        else { item.pieces = toPieces(item.amount, item.portion.size); item.amount = item.pieces * item.portion.size; }
      }
      box.innerHTML = markup();
      onChange();
      if (unit) box.querySelector(`[data-amount="${unit.dataset.unit}"]`)?.focus();
    });
  };
  return {markup, read, bind};
}

// ───────────── Dodaj posiłek ─────────────
// Tylko produkty (dania z przepisów są tu zwykłymi produktami). „+” dodaje od razu ostatnią ilość i lista zostaje otwarta;
// dotknięcie nazwy otwiera arkusz z ilością. Posiłek wybiera się u góry (z „+” przy posiłku jest już wybrany).
let addQuery = '';
let addFilter = 'recent';
const leftText = (data, date) => {
  const day = daySummary(data, date);
  if (!day.goal) return '';
  const left = Math.round(day.goal.goal) - Math.round(day.total.kcal);
  return f.kcal(Math.abs(left)) + (left < 0 ? ' ponad cel' : ' zostało');
};
export function add(ctx, ...args) {
  const {date = ctx.today, meal: requestedMeal} = routeArgs(args);
  const {data} = ctx;
  const meal = requestedMeal ?? suggestedMeal(data, date, ctx.today);
  if (!['recent', 'favorites'].includes(addFilter)) addFilter = 'recent';
  const list = () => {
    const query = addQuery.trim();
    const products = live(data.products);
    if (query) {
      const found = products.filter(row => matches(query, row.name, row.brand)).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      return found.map(row => itemRow(row)).join('') || '<li class="empty">Brak wyników. Zeskanuj kod albo dodaj produkt.</li>';
    }
    let rows;
    if (addFilter === 'favorites') rows = products.filter(row => row.favorite).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    else {
      rows = recentProducts(data);
      if (!rows.length) rows = products.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    }
    const empty = {favorites:'Brak ulubionych. Oznacz produkt gwiazdką.', recent:'Brak produktów. Zeskanuj kod albo dodaj nowy.'}[addFilter];
    return rows.length ? rows.map(row => itemRow(row)).join('') : `<li class="empty">${empty}</li>`;
  };
  const itemRow = product => {
    const quick = quickAmount(data, product);
    const text = quick ? (quick.pieces ? `${piecesText(quick.pieces, product.portion.name)} · ` : f.amount(quick.amount, product.unit) + ' · ') + f.kcal(product.per100.kcal * quick.amount / 100)
      : `${f.kcalNumber(product.per100.kcal)} kcal w 100 ${product.unit}`;
    const go = `amount/${product.id}/${date}/${meal}`;
    return `<li class="add-row"><button class="row" data-go="${go}"><div class="grow"><div class="t">${html(product.name)}${product.favorite ? filledStar : ''}</div>
      <div class="s n">${html([product.brand, text].filter(Boolean).join(' · '))}</div></div></button>
      ${quick ? `<button class="plus" data-quick="${product.id}" aria-label="Dodaj: ${html(product.name)}, ${html(text)}">${icon('plus')}</button>`
        : `<button class="plus" data-go="${go}" aria-label="Wpisz ilość: ${html(product.name)}">${icon('plus')}</button>`}</li>`;
  };
  // Wybrany posiłek na środku paska.
  const centerMeal = root => {
    const strip = root.querySelector('.meal-strip');
    const chosen = strip.querySelector('[aria-pressed="true"]');
    strip.scrollLeft = chosen.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
  };
  return {
    title:'Dodaj posiłek', form:false, snack:'actions', paint:centerMeal,
    html:`<header class="bar"><button class="ib" data-back aria-label="Zamknij">${icon('x')}</button><div class="grow"><h1 tabindex="-1">Dodaj ${t.mealsTo[meal]}</h1>
      <div class="s n">${date !== ctx.today ? html(f.dayMonth(date)) + ' · ' : ''}<span data-left>${html(leftText(data, date))}</span></div></div>
      <button class="done-btn" data-back ${addedNow ? '' : 'hidden'}>Gotowe</button></header>
    <main><div class="meal-strip" role="group" aria-label="Posiłek">${MEALS.map(value =>
        `<button class="chip" data-pick="${value}" aria-pressed="${value === meal}" style="--c:var(--m-${value})">${icon(t.mealIcons[value], 'sm')}${t.meals[value]}</button>`).join('')}</div>
      <label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${html(addQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod kreskowy">${icon('scan')}</button></label>
      ${chips('filter', [{value:'recent', label:'Ostatnie'}, {value:'favorites', label:'Ulubione'}], addFilter)}
      <ul class="list" style="flex:1">${list()}</ul></main>
    <div class="actions" style="position:sticky;bottom:0;background:var(--bg)"><button class="sec-btn" data-go="quick/${date}/${meal}">${icon('plus', 'sm')}Szybki wpis</button>
      <button class="sec-btn dark" data-go="product/new/add~${date}~${meal}">Nowy produkt</button></div>`,
    mount(root) {
      const input = root.querySelector('input[type="search"]');
      const listEl = root.querySelector('.list');
      input.addEventListener('input', () => { addQuery = input.value; listEl.innerHTML = list(); });
      bindChips(root, 'filter', value => { addFilter = value; addQuery = ''; input.value = ''; listEl.innerHTML = list(); });
      root.querySelector('[data-scan]').addEventListener('click', () => scanFlow(ctx, {kind:'add', date, meal}));
      centerMeal(root);
      root.querySelector('.meal-strip').addEventListener('click', event => {
        const chip = event.target.closest('[data-pick]');
        if (chip && chip.dataset.pick !== meal) ctx.replace(`add/${date}/${chip.dataset.pick}`);
      });
      listEl.addEventListener('click', async event => {
        const button = event.target.closest('[data-quick]');
        if (!button || button.classList.contains('ok')) return;
        const product = byId(data.products, button.dataset.quick);
        const quick = quickAmount(data, product);
        const kcal = product.per100.kcal * quick.amount / 100;
        // Bez rysowania od nowa: kolejność „Ostatnich” nie skacze pod palcem.
        await ctx.commit(next => {
          next.food.push(record(entryFromProduct(product, quick.amount, entryTime(ctx, date, meal), date, quick.pieces, meal)));
          return leftText(next, date);
        }, {message:`${product.name} · ${f.kcal(kcal)}`, then:left => {
          addedNow = true;
          root.querySelector('[data-left]').textContent = left;
          root.querySelector('.done-btn').hidden = false;
          button.classList.add('ok');
          button.innerHTML = icon('check');
          setTimeout(() => { button.classList.remove('ok'); button.innerHTML = icon('plus'); }, 1100);
        }});
      });
    },
  };
}
// „Gotowe” pokazuje się po pierwszym dodaniu; ekran Dziś zaczyna od nowa.
let addedNow = false;
export const resetAdded = () => { addedNow = false; addQuery = ''; };

// ───────────── Ilość (arkusz) ─────────────
// Chipy porcji: zawsze „porcja” (odmienia się poprawnie), z masą. Własna nazwa porcji („kubek”) jest w podtytule arkusza.
function portionChips(portion, unit) {
  if (!portion) return [50, 100, 200].map(value => ({value, label:`${value} ${unit}`}));
  return [
    {value:portion.size / 2, label:`½ porcji · ${f.amount(portion.size / 2, unit)}`},
    {value:portion.size, label:`1 porcja · ${f.amount(portion.size, unit)}`},
    {value:portion.size * 2, label:`2 porcje · ${f.amount(portion.size * 2, unit)}`},
    {value:100, label:'100 ' + unit},
  ];
}

function amountSheet(ctx, {product, entry, date, meal: requestedMeal = null}) {
  const unit = product.unit;
  const per100 = entry ? entry.per100 : product.per100;
  // Porcja: przy wpisie w sztukach – z samego wpisu (waga sztuki = ilość / sztuki), żeby późniejsza zmiana dania nie zmieniała starego wpisu.
  const portion = entry?.pieces ? {name:entry.portionName ?? 'porcja', size:entry.amount / entry.pieces} : product.portion ?? null;
  const last = entry ? null : lastUse(ctx.data, product.id);
  let mode = 'g';
  let start;
  if (entry) { mode = entry.pieces && portion ? 'pieces' : 'g'; start = mode === 'pieces' ? entry.pieces : entry.amount; }
  else if (portion && (last?.pieces || (!last && product.dish?.pieces))) { mode = 'pieces'; start = last?.pieces ?? 1; }
  else start = last?.amount ?? portion?.size ?? 100;
  const meal = entry ? mealOf(entry) : requestedMeal ?? suggestedMeal(ctx.data, date, ctx.today);
  const unitName = {g:'Gramy', ml:'Mililitry'}[unit];
  const quickChips = () => mode === 'pieces'
    ? [0.5, 1, 2, 3].map(value => ({value, label:(value === 0.5 ? '½' : value) + ' szt.'}))
    : portionChips(portion, unit);
  const preview = grams => {
    const values = entryValues({quick:false, amount:grams > 0 ? grams : 0, per100});
    const macro = (value, label) => `<div style="text-align:center"><div class="n">${value == null ? '–' : f.number(value, 1) + ' g'}</div><div class="s">${label}</div></div>`;
    const weight = mode === 'pieces' && grams > 0 ? `<span class="s n" style="font-size:14px"> · ${f.amount(grams, unit)}</span>` : '';
    return `<div><span class="n b" style="font-size:32px;line-height:38px">${f.kcalNumber(values.kcal)}</span><span class="s" style="font-size:16px"> kcal</span>${weight}</div>
      <div style="display:flex;gap:16px;padding-bottom:6px">${macro(values.protein, 'Białko')}${macro(values.carbs, 'Węglowodany')}${macro(values.fat, 'Tłuszcz')}</div>`;
  };
  return {
    title:product.name, sheet:true,
    html:`<h1 id="sheet-title" tabindex="-1">${html(product.name)}</h1><div class="s">${html([product.brand, f.kcalNumber(per100.kcal) + ' kcal w 100 ' + unit,
        portion ? `1 ${portion.name} = ${f.amount(portion.size, unit)}` : ''].filter(Boolean).join(' · '))}</div>
      ${portion ? `<div style="margin-top:14px">${chips('mode', [{value:'g', label:unitName}, {value:'pieces', label:'Sztuki'}], mode, {seg:true})}</div>` : ''}
      <div style="margin-top:${portion ? 10 : 16}px">${amountField('amount', f.editable(start), mode === 'pieces' ? 'szt.' : unit, 'Ilość')}</div>
      <div style="margin-top:10px" data-quick>${chips('portion', quickChips(), start)}</div>
      <div data-preview style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:20px;flex-wrap:wrap">${preview(mode === 'pieces' ? start * portion.size : start)}</div>
      <div style="margin-top:18px">${mealField(meal)}</div>
      <div class="bottom" style="margin-top:18px"><button class="main-btn" data-save>${entry ? 'Zapisz' : 'Dodaj'}</button>
      ${entry ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń</button>` : ''}</div>`,
    mount(root) {
      const input = root.querySelector('[name="amount"]');
      bindChips(root, 'meal', () => ctx.dirty());
      const readValue = () => { const value = Number(String(input.value).replace(',', '.').replace(/\s/g, '')); return Number.isFinite(value) ? value : NaN; };
      const grams = () => mode === 'pieces' ? readValue() * portion.size : readValue();
      const update = () => {
        root.querySelector('[data-preview]').innerHTML = preview(grams());
        for (const chip of root.querySelectorAll('[data-chips="portion"] .chip')) chip.setAttribute('aria-pressed', String(Number(chip.dataset.value) === readValue()));
      };
      const bindQuick = () => bindChips(root, 'portion', value => { input.value = f.editable(Number(value)); update(); });
      input.addEventListener('input', update);
      input.addEventListener('focus', () => input.select());
      bindQuick();
      if (portion) bindChips(root, 'mode', value => {
        if (value === mode) return;
        const current = grams();
        mode = value;
        if (current > 0) input.value = f.editable(mode === 'pieces' ? toPieces(current, portion.size) : Math.round(current));
        root.querySelector('.amount span').textContent = mode === 'pieces' ? 'szt.' : unit;
        root.querySelector('[data-quick]').innerHTML = chips('portion', quickChips(), readValue());
        bindQuick();
        update();
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        const amount = grams();
        if (!(amount > 0)) { input.focus(); ctx.notify('Wpisz ilość większą niż 0.'); return; }
        if (amount > 100000) { input.focus(); ctx.notify(`Maksymalna ilość: ${f.number(100000)} ${unit}.`); return; }
        const chosen = chipValue(root, 'meal') ?? meal;
        const pieces = mode === 'pieces' ? readValue() : null;
        if (entry) {
          ctx.commit(next => {
            const row = byId(next.food, entry.id);
            if (row) { Object.assign(row, {amount, meal:chosen, time:legacyTime(row), pieces, portionName:pieces ? portion.name : null}); touch(row); }
          }, {then:'back'});
        } else {
          addedNow = true;
          ctx.commit(next => { next.food.push(record(entryFromProduct({...product, portion}, amount, entryTime(ctx, date, chosen), date, pieces, chosen))); }, {then:'back', message:t.added});
        }
      });
      root.querySelector('[data-delete]')?.addEventListener('click', () => {
        ctx.commit(next => { const row = byId(next.food, entry.id); if (row) row.deleted = true; }, {then:'back', message:t.deleted});
      });
    },
  };
}

export function amount(ctx, productId, ...args) {
  const {date = ctx.today, meal} = routeArgs(args);
  const product = byId(ctx.data.products, productId);
  if (!product) return missingSheet();
  return amountSheet(ctx, {product, date, meal});
}

export function entry(ctx, id) {
  const row = byId(ctx.data.food, id);
  if (!row) return missingSheet();
  if (row.quick) return quick(ctx, row.date, id);
  const product = byId(ctx.data.products, row.productId) ?? {name:row.name, brand:row.brand, unit:row.unit, per100:row.per100, portion:null};
  return amountSheet(ctx, {product:{...product, name:row.name}, entry:row, date:row.date});
}

function missingSheet() {
  return {title:'Nie znaleziono', sheet:true, html:'<h1 id="sheet-title" tabindex="-1">Tego już nie ma</h1><p class="s" style="margin-top:8px">Wpis albo produkt został usunięty.</p><button class="sec-btn" data-back style="margin-top:16px">Zamknij</button>'};
}

// ───────────── Szybki wpis (arkusz) ─────────────
export function quick(ctx, ...args) {
  const {date = ctx.today, meal: requestedMeal, rest} = routeArgs(args);
  const row = rest[0] ? byId(ctx.data.food, rest[0]) : null;
  const meal = row ? mealOf(row) : requestedMeal ?? suggestedMeal(ctx.data, date, ctx.today);
  return {
    title:'Szybki wpis', sheet:true, form:true,
    html:`<h1 id="sheet-title" tabindex="-1">Szybki wpis</h1><p class="s">Wpisz kalorie bez dodawania produktu.</p>
      <div class="form" style="padding:14px 0 0">${field('name', 'Nazwa', row?.name ?? '', {inputmode:'text', placeholder:'opcjonalnie'})}
      ${field('kcal', 'Kalorie (kcal)', numberValue(row?.kcal), {big:true, extra:'autofocus'})}
      <div class="grid3">${field('protein', 'Białko (g)', numberValue(row?.protein))}${field('carbs', 'Węglowodany (g)', numberValue(row?.carbs))}${field('fat', 'Tłuszcz (g)', numberValue(row?.fat))}</div>
      ${mealField(meal)}
      <div class="bottom"><button class="main-btn" data-save>${row ? 'Zapisz' : 'Dodaj'}</button>${row ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń</button>` : ''}</div></div>`,
    mount(root) {
      root.addEventListener('input', () => ctx.dirty());
      bindChips(root, 'meal', () => ctx.dirty());
      root.querySelector('[data-save]').addEventListener('click', () => {
        const kcal = readNumber(root, 'kcal', {required:true, max:20000});
        const protein = readNumber(root, 'protein', {max:2000});
        const carbs = readNumber(root, 'carbs', {max:2000});
        const fat = readNumber(root, 'fat', {max:2000});
        if ([kcal, protein, carbs, fat].includes(undefined)) return focusFirstError(root);
        const chosen = chipValue(root, 'meal') ?? meal;
        const fields = {name:root.querySelector('[name="name"]').value.trim().slice(0, 80), kcal, protein, carbs, fat, meal:chosen,
          time:row ? legacyTime(row) : entryTime(ctx, date, chosen)};
        if (!row) addedNow = true;
        ctx.commit(next => {
          if (row) Object.assign(touch(byId(next.food, row.id)), fields);
          else next.food.push(record({date, quick:true, productId:null, unit:'g', amount:null, per100:null, brand:'', ...fields}));
        }, {then:'back', message:row ? t.saved : t.added});
      });
      root.querySelector('[data-delete]')?.addEventListener('click', () => {
        ctx.commit(next => { byId(next.food, row.id).deleted = true; }, {then:'back', message:t.deleted});
      });
    },
  };
}

// ───────────── Produkt ─────────────
// next: 'list' | 'add~data[~posiłek]' | 'pick~dish|set'
// Formularz od góry: nazwa → „Wartości na [100] g” (dowolna ilość, np. 72 g naleśnika) → kalorie i makro → porcja (opcjonalnie)
// → marka i kod kreskowy schowane, bo przy własnych produktach zwykle niepotrzebne.
export function product(ctx, id = 'new', next = 'list') {
  const existing = id === 'new' ? null : byId(ctx.data.products, id);
  const prefill = id === 'new' ? ctx.drafts.prefill ?? null : null;
  const base = existing ?? {name:'', brand:'', unit:'g', per100:{kcal:null, protein:null, carbs:null, fat:null}, portion:null, barcode:'', favorite:false, source:'own', ...(prefill?.notFound || prefill?.offline ? {barcode:prefill.barcode} : prefill ?? {})};
  let favorite = Boolean(base.favorite);
  const [mode, ...rest] = next.split('~');
  const target = rest[0];
  const nextDate = rest.find(validDate);
  const nextMeal = rest.find(arg => MEALS.includes(arg));
  const andAdd = mode === 'add' || mode === 'pick';
  const banner = prefill?.source === 'off' ? `<div class="banner">${icon('scan', 'sm')}<span>Dane z Open Food Facts. Porównaj z etykietą.</span></div>`
    : prefill?.notFound ? `<div class="banner">${icon('scan', 'sm')}<span>Tego kodu nie ma w Open Food Facts. Wpisz wartości z etykiety.</span></div>`
    : prefill?.offline ? `<div class="banner">${icon('alert', 'sm')}<span>Nie udało się sprawdzić kodu. Wpisz wartości z etykiety.</span></div>` : '';
  const moreOpen = Boolean(base.brand || base.barcode);
  return {
    title:existing ? 'Edytuj produkt' : 'Nowy produkt', form:true,
    html:`${bar(existing ? 'Edytuj produkt' : 'Nowy produkt', {right:`<button class="ib" data-fav aria-label="Ulubiony" aria-pressed="${favorite}">${icon('star', '', favorite ? 'fill:currentColor' : '')}</button>`})}
    <form class="form" novalidate>${banner}
      ${field('name', 'Nazwa', base.name, {inputmode:'text', placeholder:'np. Naleśnik z serem', extra:existing || prefill ? '' : 'autofocus'})}
      <div class="basis" data-field="basisAmount"><span class="grow">Wartości na</span>
        <input name="basisAmount" value="100" inputmode="decimal" aria-label="Ilość, na którą są podane wartości" autocomplete="off" maxlength="8" class="n">
        ${chips('unit', [{value:'g', label:'g'}, {value:'ml', label:'ml'}], base.unit, {seg:true})}<span class="err" hidden></span></div>
      <p class="s basis-hint">Na etykiecie zwykle 100 g. Możesz wpisać inną ilość, np. 72 g naleśnika.</p>
      ${field('kcal', 'Kalorie (kcal)', numberValue(base.per100.kcal), {big:true})}
      <div class="grid3">${field('protein', 'Białko (g)', numberValue(base.per100.protein))}${field('carbs', 'Węglowodany (g)', numberValue(base.per100.carbs))}${field('fat', 'Tłuszcz (g)', numberValue(base.per100.fat))}</div>
      <div data-converted class="s n" hidden></div>
      <div data-warning class="hint warn" hidden>${icon('alert', 'sm')}<span></span></div>
      <div class="subhead-row"><span class="subhead">Porcja</span><span class="s">opcjonalnie</span></div>
      <p class="s" style="margin-top:-6px">Np. kromka 35 g – wtedy dodasz produkt w sztukach.</p>
      <div class="grid2">${field('portionName', 'Nazwa porcji', base.portion?.name ?? '', {inputmode:'text', placeholder:'np. kromka', maxlength:30})}${field('portionSize', 'Waga porcji (g)', numberValue(base.portion?.size), {placeholder:'np. 35'})}</div>
      <details class="more"${moreOpen ? ' open' : ''}><summary>${icon('down', 'sm')}Marka i kod kreskowy</summary>
        <div class="more-body">${field('brand', 'Marka', base.brand ?? '', {inputmode:'text', maxlength:60, placeholder:'opcjonalnie'})}${field('barcode', 'Kod kreskowy', base.barcode ?? '', {inputmode:'numeric', maxlength:20, placeholder:'opcjonalnie'})}</div></details>
      <div class="bottom"><button class="main-btn" type="submit">${andAdd ? 'Zapisz i dodaj' : 'Zapisz'}</button>
      ${existing ? `<button type="button" class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń produkt</button>` : ''}</div></form>`,
    mount(root) {
      const form = root.querySelector('form');
      const unit = () => chipValue(root, 'unit') ?? 'g';
      const basisInput = root.querySelector('[name="basisAmount"]');
      const basisValue = () => Number(String(basisInput.value).replace(',', '.').replace(/\s/g, ''));
      const values = () => ({kcal:readNumber(root, 'kcal', {max:10000}), protein:readNumber(root, 'protein', {max:1000}), carbs:readNumber(root, 'carbs', {max:1000}), fat:readNumber(root, 'fat', {max:1000})});
      const refresh = () => {
        const q = basisValue();
        root.querySelector('[data-field="portionSize"] > span').textContent = `Waga porcji (${unit()})`;
        const raw = {};
        for (const key of ['kcal', 'protein', 'carbs', 'fat']) {
          const text = root.querySelector(`[name="${key}"]`).value;
          const value = Number(String(text).replace(',', '.'));
          raw[key] = text.trim() === '' || !Number.isFinite(value) ? null : value;
        }
        let per100 = raw;
        const converted = root.querySelector('[data-converted]');
        const other = q > 0 && q !== 100;
        if (other && raw.kcal != null) {
          per100 = per100FromAmount(raw, q);
          converted.textContent = `W 100 ${unit()}: ${f.kcal(per100.kcal)}` + (per100.protein != null ? ` · B ${f.number(per100.protein, 1)} g · W ${f.number(per100.carbs ?? 0, 1)} g · T ${f.number(per100.fat ?? 0, 1)} g` : '');
        }
        converted.hidden = !(other && raw.kcal != null);
        const warning = root.querySelector('[data-warning]');
        const suspicious = suspiciousValues(per100);
        warning.hidden = !suspicious;
        // Porównanie na tej samej ilości, którą wpisano (np. 72 g) – obie liczby z tej samej podstawy.
        if (suspicious) warning.querySelector('span').textContent = `Sprawdź wartości: z makroskładników wychodzi ${f.kcal(4 * raw.protein + 4 * raw.carbs + 9 * raw.fat)}, wpisano ${f.kcal(raw.kcal)} (na ${other ? f.amount(q, unit()) : '100 ' + unit()}).`;
      };
      bindChips(root, 'unit', () => { refresh(); ctx.dirty(); });
      basisInput.addEventListener('focus', () => basisInput.select());
      form.addEventListener('input', event => {
        ctx.dirty();
        // Inna ilość niż 100 (np. 72 g naleśnika) staje się porcją, jeśli porcja jest pusta.
        if (event.target.name === 'basisAmount') {
          const size = root.querySelector('[name="portionSize"]');
          const q = basisValue();
          if (!size.value || size.dataset.auto) {
            if (q > 0 && q !== 100) { size.value = basisInput.value.trim(); size.dataset.auto = '1'; }
            else if (size.dataset.auto) { size.value = ''; delete size.dataset.auto; }
          }
        }
        if (event.target.name === 'portionSize') delete event.target.dataset.auto;
        refresh();
      });
      refresh();
      root.querySelector('[data-fav]').addEventListener('click', event => {
        favorite = !favorite;
        event.currentTarget.setAttribute('aria-pressed', String(favorite));
        event.currentTarget.querySelector('svg').style.fill = favorite ? 'currentColor' : '';
        ctx.dirty();
      });
      root.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!await ctx.confirm('Usunąć produkt?', 'Wcześniejsze wpisy w dzienniku zostaną.', 'Usuń', 'Anuluj', {danger:true})) return;
        ctx.commit(nextData => { byId(nextData.products, existing.id).deleted = true; }, {then:'back', message:t.deleted});
      });
      form.addEventListener('submit', event => {
        event.preventDefault();
        const name = root.querySelector('[name="name"]').value.trim();
        showError(root, 'name', name ? '' : 'Wpisz nazwę');
        const raw = values();
        if (raw.kcal === null) showError(root, 'kcal', 'Wpisz kalorie');
        const q = readNumber(root, 'basisAmount', {required:true, positive:true, max:100000});
        const portionSize = readNumber(root, 'portionSize', {positive:true, max:100000});
        if (!name || raw.kcal == null || Object.values(raw).includes(undefined) || q === undefined || portionSize === undefined) return focusFirstError(root);
        const per100 = q === 100 ? raw : per100FromAmount(raw, q);
        const portionName = root.querySelector('[name="portionName"]').value.trim() || 'porcja';
        const fields = {
          name:name.slice(0, 80), brand:root.querySelector('[name="brand"]').value.trim().slice(0, 60), unit:unit(), per100,
          portion:portionSize ? {name:portionName.slice(0, 30), size:portionSize} : null,
          barcode:root.querySelector('[name="barcode"]').value.replace(/\s/g, '').slice(0, 20), favorite,
          source:existing?.source ?? (prefill?.source === 'off' ? 'off' : 'own'),
        };
        ctx.drafts.prefill = null;
        ctx.commit(data => {
          if (existing) { Object.assign(touch(byId(data.products, existing.id)), fields); return byId(data.products, existing.id); }
          const row = record(fields);
          data.products.push(row);
          return row;
        }, {
          // Przy „Zapisz i dodaj” bez powiadomienia – od razu otwiera się ilość, a „Cofnij” nad nią tylko by przeszkadzało.
          message:andAdd ? '' : t.saved, undo:!andAdd,
          then: saved => {
            if (mode === 'add') ctx.replace(`amount/${saved.id}/${nextDate ?? ctx.today}${mealSuffix(nextMeal)}`);
            else if (mode === 'pick') { addToDraft(ctx, target, saved); ctx.back(2); }
            else ctx.back();
          },
        });
      });
    },
  };
}

// ───────────── Danie (własny przepis) ─────────────
function dishDraft(ctx, id) {
  const key = 'dish:' + id;
  if (ctx.drafts.dish?.key === key) return ctx.drafts.dish;
  const existing = id === 'new' ? null : byId(ctx.data.products, id);
  ctx.drafts.dish = {
    key, id:existing?.id ?? null, name:existing?.name ?? '', cooked:existing?.dish?.cooked ?? null,
    items:withPortions(ctx, existing?.dish?.ingredients ?? []), portion:existing?.portion ? {...existing.portion} : null,
    pieces:existing?.dish?.pieces ?? null, favorite:existing?.favorite ?? false,
  };
  return ctx.drafts.dish;
}

export function dish(ctx, id = 'new', next = 'list') {
  const draft = dishDraft(ctx, id);
  const existing = draft.id ? byId(ctx.data.products, draft.id) : null;
  const [mode, ...rest] = next.split('~');
  const nextDate = rest.find(validDate) ?? ctx.today;
  const result = () => dishPer100(draft.items, draft.cooked);
  const editor = itemsEditor(draft, 'Usuń składnik', 'Dodaj składniki, aby policzyć danie.');
  // Porcja z liczby sztuk (np. 4 kanapki) albo z wpisanej wagi porcji.
  const portionNow = () => {
    const size = draft.pieces ? pieceSize(result()?.mass, draft.pieces) : draft.portion?.size;
    return size > 0 ? {name:draft.portion?.name || 'porcja', size} : null;
  };
  const summary = () => {
    const r = result();
    const one = portionNow();
    if (!r) return '<p class="s">Wynik pojawi się po dodaniu składników.</p>';
    const portion = one ? `<p class="s n" style="margin-top:8px">1 ${html(one.name)} (${f.amount(one.size, 'g')}) = ${f.kcal(r.per100.kcal * one.size / 100)}</p>` : '';
    return `<div class="s">W 100 g dania</div><div class="n b" style="font-size:30px;line-height:36px">${f.kcal(r.per100.kcal)}</div>
      <div class="s n">${r.per100.protein == null ? `Makroskładniki niepełne – brak danych w ${f.counted(r.missingMacros, t.ingredientsLoc)}` : `Białko ${f.number(r.per100.protein, 1)} g · węglowodany ${f.number(r.per100.carbs, 1)} g · tłuszcz ${f.number(r.per100.fat, 1)} g`}</div>${portion}`;
  };
  const totals = () => {
    const r = result();
    return r ? `Razem: ${f.amount(r.raw, 'g')} · ${f.kcal(r.total.kcal)}` : '';
  };
  return {
    title:existing ? 'Edytuj danie' : 'Nowe danie', form:true,
    html:`${bar(existing ? 'Edytuj danie' : 'Nowe danie')}
    <div class="form">
      ${field('name', 'Nazwa dania', draft.name, {inputmode:'text', placeholder:'np. Naleśniki'})}
      <span class="subhead">Składniki</span>
      <div data-items style="display:flex;flex-direction:column;gap:8px">${editor.markup()}</div>
      <button class="sec-btn" data-pick>${icon('plus', 'sm')}Dodaj składnik</button>
      <p class="s n" data-totals>${totals()}</p>
      ${field('cooked', 'Waga po ugotowaniu (g)', numberValue(draft.cooked), {placeholder:'np. 680'})}
      <div data-weigh-hint class="hint" ${draft.cooked ? 'hidden' : ''}>${icon('scale', 'sm')}<span class="s">Wpisz wagę po ugotowaniu, jeśli różni się od wagi składników.</span></div>
      <section class="inv-card" data-result>${summary()}</section>
      <span class="subhead">Porcja</span>
      <div class="grid2">${field('portionName', 'Nazwa porcji', draft.portion?.name ?? '', {inputmode:'text', placeholder:'np. kanapka', maxlength:30})}${field('pieces', 'Ile sztuk wychodzi', numberValue(draft.pieces), {placeholder:'np. 4'})}</div>
      ${field('portionSize', 'Waga porcji (g)', numberValue(draft.pieces ? null : draft.portion?.size), {placeholder:draft.pieces ? 'Automatycznie' : 'opcjonalnie', extra:draft.pieces ? 'disabled' : ''})}
      <div class="bottom"><button class="main-btn" data-save>${mode === 'add' ? 'Zapisz i dodaj' : 'Zapisz'}</button>
      ${existing ? `<button class="sec-btn" data-again>${icon('refresh', 'sm')}Ugotuj ponownie</button><button class="sec-btn" data-copy>${icon('copy', 'sm')}Duplikuj</button>
        <button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń danie</button>` : ''}</div></div>`,
    mount(root) {
      const sync = () => {
        draft.name = root.querySelector('[name="name"]').value;
        const cooked = Number(String(root.querySelector('[name="cooked"]').value).replace(',', '.'));
        draft.cooked = cooked > 0 ? cooked : null;
        const pieces = Number(String(root.querySelector('[name="pieces"]').value).replace(',', '.'));
        draft.pieces = pieces > 0 ? pieces : null;
        const sizeInput = root.querySelector('[name="portionSize"]');
        sizeInput.disabled = Boolean(draft.pieces);
        sizeInput.placeholder = draft.pieces ? 'Automatycznie' : 'opcjonalnie';
        if (draft.pieces) sizeInput.value = '';
        const size = Number(String(sizeInput.value).replace(',', '.'));
        const portionName = root.querySelector('[name="portionName"]').value.trim();
        draft.portion = draft.pieces || size > 0 ? {name:portionName || 'porcja', size:size > 0 ? size : null} : null;
        editor.read(root);
        root.querySelector('[data-totals]').textContent = totals();
        root.querySelector('[data-result]').innerHTML = summary();
        root.querySelector('[data-weigh-hint]').hidden = Boolean(draft.cooked);
      };
      root.addEventListener('input', () => { ctx.dirty(); sync(); });
      if (draft.items.length || draft.name) ctx.dirty();
      root.querySelector('[data-pick]').addEventListener('click', () => { sync(); ctx.dirty(false); ctx.go('pick/dish'); });
      editor.bind(root, () => { sync(); ctx.dirty(); });
      const startCopy = changes => {
        sync();
        ctx.drafts.dish = {...structuredClone(draft), key:'dish:new', id:null, ...changes};
        ctx.dirty(false);
        ctx.replace('dish/new');
      };
      root.querySelector('[data-again]')?.addEventListener('click', () => startCopy({cooked:null}));
      root.querySelector('[data-copy]')?.addEventListener('click', () => {
        startCopy({name:draft.name.trim() + ' – kopia', favorite:false});
        ctx.notify('Kopia dania – możesz zmienić nazwę i składniki');
      });
      root.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!await ctx.confirm('Usunąć danie?', 'Wpisy w dzienniku zostaną.', 'Usuń', 'Anuluj', {danger:true})) return;
        ctx.drafts.dish = null;
        ctx.commit(data => { byId(data.products, existing.id).deleted = true; }, {then:'back', message:t.deleted});
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        sync();
        const name = draft.name.trim();
        showError(root, 'name', name ? '' : 'Wpisz nazwę');
        const r = result();
        if (!name) return focusFirstError(root);
        if (!r) { ctx.notify('Dodaj co najmniej jeden składnik.'); return; }
        const fields = {
          name:name.slice(0, 80), brand:'', unit:'g', per100:r.per100, portion:portionNow(), barcode:'', favorite:draft.favorite, source:'dish',
          dish:{ingredients:structuredClone(draft.items), cooked:draft.cooked, pieces:draft.pieces},
        };
        ctx.commit(data => {
          if (existing) { Object.assign(touch(byId(data.products, existing.id)), fields); return byId(data.products, existing.id); }
          const row = record(fields);
          data.products.push(row);
          return row;
        }, {then: saved => {
          ctx.drafts.dish = null;
          if (mode === 'add') ctx.replace(`amount/${saved.id}/${nextDate}`);
          else ctx.back();
        }});
      });
    },
  };
}

// ───────────── Zestaw ─────────────
function setDraft(ctx, id) {
  const key = 'set:' + id;
  if (ctx.drafts.set?.key === key) return ctx.drafts.set;
  const existing = id === 'new' ? null : byId(ctx.data.sets, id);
  ctx.drafts.set = {key, id:existing?.id ?? null, name:existing?.name ?? '', items:withPortions(ctx, existing?.items ?? [])};
  return ctx.drafts.set;
}

export function set(ctx, id = 'new') {
  const draft = setDraft(ctx, id);
  const existing = draft.id ? byId(ctx.data.sets, draft.id) : null;
  const total = () => draft.items.reduce((sum, item) => sum + item.per100.kcal * item.amount / 100, 0);
  const editor = itemsEditor(draft, 'Usuń produkt', 'Dodaj produkty, które jesz razem.');
  return {
    title:existing ? 'Edytuj zestaw' : 'Nowy zestaw', form:true,
    html:`${bar(existing ? 'Edytuj zestaw' : 'Nowy zestaw')}<div class="form">
      ${field('name', 'Nazwa zestawu', draft.name, {inputmode:'text', placeholder:'np. Moje śniadanie'})}
      <p class="s">Kilka produktów dodawanych jednym dotknięciem, każdy jako osobny wpis.</p>
      <div data-items style="display:flex;flex-direction:column;gap:8px">${editor.markup()}</div>
      <button class="sec-btn" data-pick>${icon('plus', 'sm')}Dodaj produkt</button>
      <p class="t n b" data-total>Razem: ${f.kcal(total())}</p>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button>${existing ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń zestaw</button>` : ''}</div></div>`,
    mount(root) {
      const sync = () => {
        draft.name = root.querySelector('[name="name"]').value;
        editor.read(root);
        root.querySelector('[data-total]').textContent = 'Razem: ' + f.kcal(total());
      };
      root.addEventListener('input', () => { ctx.dirty(); sync(); });
      if (draft.items.length || draft.name) ctx.dirty();
      root.querySelector('[data-pick]').addEventListener('click', () => { sync(); ctx.dirty(false); ctx.go('pick/set'); });
      editor.bind(root, () => { sync(); ctx.dirty(); });
      root.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!await ctx.confirm('Usunąć zestaw?', 'Wpisy w dzienniku zostaną.', 'Usuń', 'Anuluj', {danger:true})) return;
        ctx.drafts.set = null;
        ctx.commit(data => { byId(data.sets, existing.id).deleted = true; }, {then:'back', message:t.deleted});
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        sync();
        const name = draft.name.trim();
        showError(root, 'name', name ? '' : 'Wpisz nazwę');
        if (!name) return focusFirstError(root);
        if (!draft.items.length) { ctx.notify('Dodaj co najmniej jeden produkt.'); return; }
        const fields = {name:name.slice(0, 80), items:structuredClone(draft.items)};
        ctx.commit(data => {
          if (existing) Object.assign(touch(byId(data.sets, existing.id)), fields);
          else data.sets.push(record(fields));
        }, {then: () => { ctx.drafts.set = null; ctx.back(); }});
      });
    },
  };
}

// ───────────── Wybór składnika (do dania i zestawu) ─────────────
let pickQuery = '';
export function pick(ctx, target = 'dish') {
  const {data} = ctx;
  const list = () => {
    const query = pickQuery.trim();
    let rows = live(data.products).filter(row => target === 'set' || row.source !== 'dish');
    if (query) rows = rows.filter(row => matches(query, row.name, row.brand));
    else {
      const recent = recentProducts(data, 15).filter(row => rows.includes(row));
      rows = recent.concat(rows.filter(row => !recent.includes(row)).sort((a, b) => a.name.localeCompare(b.name, 'pl')));
    }
    return rows.length ? rows.map(row => productRow(row, {go:`@pick:${row.id}`})).join('') : `<li class="empty">${query ? 'Brak wyników. Zeskanuj kod albo dodaj produkt.' : 'Brak produktów. Zeskanuj kod albo dodaj nowy.'}</li>`;
  };
  return {
    title:target === 'dish' ? 'Dodaj składnik' : 'Dodaj produkt',
    html:`${bar(target === 'dish' ? 'Dodaj składnik' : 'Dodaj produkt')}
    <main><label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${html(pickQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod kreskowy">${icon('scan')}</button></label>
      <ul class="list" style="flex:1">${list()}</ul></main>
    <div class="actions" style="position:sticky;bottom:0;background:var(--bg)"><button class="sec-btn dark" data-go="product/new/pick~${target}">${icon('plus', 'sm')}Nowy produkt</button></div>`,
    mount(root) {
      const input = root.querySelector('input[type="search"]');
      const listEl = root.querySelector('.list');
      input.addEventListener('input', () => { pickQuery = input.value; listEl.innerHTML = list(); });
      root.querySelector('[data-scan]').addEventListener('click', () => scanFlow(ctx, {kind:'pick', target}));
      listEl.addEventListener('click', event => {
        const button = event.target.closest('[data-go^="@pick:"]');
        if (!button) return;
        event.stopPropagation();
        const productRowData = byId(data.products, button.dataset.go.slice(6));
        if (!productRowData) return;
        addToDraft(ctx, target, productRowData);
        pickQuery = '';
        ctx.back();
      }, true);
    },
  };
}

// ───────────── Woda (arkusz) ─────────────
export function water(ctx, date = ctx.today) {
  const {data} = ctx;
  const day = daySummary(data, date);
  const amounts = frequentWater(data, ctx.today);
  const last = lastWater(data);
  const rows = waterOn(data, date);
  return {
    title:'Woda', sheet:true,
    html:`<div class="sheet-head"><h1 id="sheet-title" tabindex="-1">Woda</h1><span class="s n">${date === ctx.today ? 'Dziś' : html(f.dayMonth(date))} ${f.water(day.water)} z ${f.water(day.waterGoal)}</span></div>
      <div style="margin-top:16px">${chips('ml', amounts.map(ml => ({value:ml, label:f.water(ml)})), amounts.includes(last) ? last : null)}</div>
      <div style="margin-top:12px">${amountField('ml', String(last), 'ml', 'Ilość w mililitrach')}</div>
      <button class="main-btn water-accent" data-save style="margin-top:16px">Dodaj</button>
      ${rows.length ? `<div style="margin-top:14px"></div>${rows.map(row => `<div style="display:flex;align-items:center;gap:12px;min-height:48px">
        <span class="s n" style="width:48px">${html(row.time)}</span><span class="t n grow">${f.water(row.ml)}</span>
        <button class="s" data-edit="${row.id}" style="min-height:44px;padding:0 6px" aria-label="Edytuj wpis wody: ${html(row.time)}, ${f.water(row.ml)}">Zmień</button></div>`).join('')}` : ''}`,
    mount(root) {
      const input = root.querySelector('[name="ml"]');
      input.addEventListener('focus', () => input.select());
      bindChips(root, 'ml', value => { input.value = value; });
      input.addEventListener('input', () => {
        for (const chip of root.querySelectorAll('[data-chips="ml"] .chip')) chip.setAttribute('aria-pressed', String(chip.dataset.value === input.value.trim()));
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        const ml = Math.round(Number(String(input.value).replace(',', '.')));
        if (!(ml > 0 && ml <= 5000)) { input.focus(); ctx.notify('Wpisz od 1 do 5000 ml.'); return; }
        ctx.commit(next => { next.water.push(record({date, time:date === ctx.today ? nowTime() : '12:00', ml})); }, {then:'back', message:`Dodano ${f.water(ml)} wody`});
      });
      for (const button of root.querySelectorAll('[data-edit]')) button.addEventListener('click', async () => {
        const row = byId(data.water, button.dataset.edit);
        // Usuwanie osobnym przyciskiem (z „Cofnij”), nie przez wpisanie 0.
        const text = await ctx.ask('Zmień ilość wody', 'Ilość (ml)', String(row.ml), {inputmode:'numeric', ok:'Zapisz', remove:'Usuń'});
        if (text == null) return;
        if (text === 'remove') {
          ctx.commit(next => { byId(next.water, row.id).deleted = true; }, {then:'stay', message:t.deleted});
          return;
        }
        const ml = Math.round(Number(text.replace(',', '.')));
        if (!Number.isFinite(ml) || ml < 1 || ml > 5000) { ctx.notify('Wpisz od 1 do 5000 ml.'); return; }
        ctx.commit(next => { const item = byId(next.water, row.id); item.ml = ml; touch(item); }, {then:'stay', message:t.saved});
      });
    },
  };
}

// ───────────── Ważenie (arkusz) ─────────────
export function weigh(ctx) {
  const {data} = ctx;
  const weights = sortedWeights(data);
  const todayRow = weights.find(row => row.date === ctx.today);
  const last = weights[weights.length - 1];
  return {
    title:'Ważenie', sheet:true,
    html:`<h1 id="sheet-title" tabindex="-1">Ważenie</h1><p class="s">${todayRow ? `Dziś: ${f.kg(todayRow.kg)}. Nowy wpis zastąpi poprzedni.` : 'Najlepiej rano, przed śniadaniem.'}</p>
      <div style="margin-top:16px">${amountField('kg', last ? f.editable(last.kg) : '', 'kg', 'Waga w kilogramach')}</div>
      <button class="main-btn" data-save style="margin-top:16px">Zapisz</button>
      ${weights.length ? `<p class="s" style="margin:20px 0 2px">Ostatnie ważenia</p>${weights.slice(-5).reverse().map(row => `<div style="display:flex;align-items:center;gap:12px;min-height:48px">
        <span class="s n" style="width:56px">${html(f.shortDate(row.date))}</span><span class="t n grow">${f.kg(row.kg)}</span>
        <button class="s" data-remove="${row.id}" style="min-height:44px;padding:0 6px" aria-label="Usuń ważenie z ${html(f.shortDate(row.date))}">Usuń</button></div>`).join('')}` : ''}`,
    mount(root) {
      const input = root.querySelector('[name="kg"]');
      input.addEventListener('focus', () => input.select());
      root.querySelector('[data-save]').addEventListener('click', () => {
        const kg = Number(String(input.value).replace(',', '.'));
        if (!(kg >= 30 && kg <= 300)) { input.focus(); ctx.notify('Wpisz wagę od 30 do 300 kg.'); return; }
        const rounded = Math.round(kg * 10) / 10;
        ctx.commit(next => {
          const row = live(next.weights).find(item => item.date === ctx.today);
          if (row) { row.kg = rounded; touch(row); } else next.weights.push(record({date:ctx.today, kg:rounded}));
        }, {then:'back', message:'Zapisano ' + f.kg(rounded)});
      });
      for (const button of root.querySelectorAll('[data-remove]')) button.addEventListener('click', () => {
        if (live(data.weights).length <= 1) { ctx.notify('Nie można usunąć jedynego ważenia – cel jest liczony z wagi.'); return; }
        ctx.commit(next => { byId(next.weights, button.dataset.remove).deleted = true; }, {then:'stay', message:t.deleted});
      });
    },
  };
}

// ───────────── Ustawienia celu (historia: zmiana działa od dziś) ─────────────
function updateConfig(next, today, change) {
  const history = next.settings[0].history;
  const last = history[history.length - 1];
  const entry = {...structuredClone(last), ...change, from:today};
  if (last && last.from === today) history[history.length - 1] = entry;
  else history.push(entry);
}

const defaultConfig = () => ({profile:{sex:'male', birth:'', height:null}, activity:'light', plan:{direction:'lose', rate:0.5}, manualGoal:null,
  macros:{proteinPerKg:1.6, fatPercent:30}, waterGoal:null});

function goalFields(config, weight, {withWeight = false} = {}) {
  const activityOptions = Object.keys(ACTIVITY).map(key => `<button type="button" class="row card" data-activity="${key}" aria-pressed="${key === config.activity}"
      style="border-radius:16px;min-height:56px;${key === config.activity ? 'background:var(--btn);color:var(--on-btn)' : ''}"><div class="grow"><div class="t b">${t.activity[key][0]}</div>
      <div class="s" style="color:inherit;opacity:.75">${t.activity[key][1]}</div></div></button>`).join('');
  return `<span class="subhead">Twoje dane</span>
    ${chips('sex', [{value:'male', label:'Mężczyzna'}, {value:'female', label:'Kobieta'}], config.profile.sex, {seg:true})}
    <div class="grid2">${field('birth', 'Data urodzenia', config.profile.birth, {type:'date', inputmode:'none'})}${field('height', 'Wzrost (cm)', numberValue(config.profile.height))}</div>
    ${withWeight ? field('weight', 'Waga (kg)', numberValue(weight)) : ''}
    <span class="subhead">Aktywność</span>
    <div style="display:flex;flex-direction:column;gap:8px" data-activities>${activityOptions}</div>
    <p class="s">W razie wątpliwości wybierz niższą. Po 2–3 tygodniach porównaj w Postępach zmianę wagi z szacunkiem z kalorii.</p>
    <span class="subhead">Cel wagi</span>
    ${chips('direction', ['lose', 'keep', 'gain'].map(value => ({value, label:t.goalDirection[value]})), config.plan.direction, {seg:true})}
    <div data-rate ${config.plan.direction === 'keep' ? 'hidden' : ''}><span class="s" style="display:block;margin-bottom:6px">Tempo na tydzień</span>${chips('rate', [0.25, 0.5, 0.75, 1].map(rate => ({value:rate, label:f.number(rate, 2) + ' kg'})), config.plan.rate)}</div>`;
}

function readGoalFields(root, base, {withWeight = false} = {}) {
  const birth = root.querySelector('[name="birth"]').value;
  const today = new Date().toISOString().slice(0, 10);
  const realDate = validDate(birth) && birth > '1900-01-01' && birth <= today;
  const okBirth = realDate && ageAt(birth, today) >= 14;
  showError(root, 'birth', okBirth ? '' : !birth ? 'Wpisz datę urodzenia' : !realDate ? 'Sprawdź datę urodzenia' : 'Minimalny wiek: 14 lat');
  const height = readNumber(root, 'height', {required:true, min:120, max:250});
  const weight = withWeight ? readNumber(root, 'weight', {required:true, min:30, max:300}) : null;
  if (!okBirth || height === undefined || height == null || (withWeight && (weight === undefined || weight == null))) { focusFirstError(root); return null; }
  const direction = chipValue(root, 'direction') ?? 'keep';
  return {
    config:{...base, profile:{sex:chipValue(root, 'sex') ?? 'male', birth, height}, activity:root.querySelector('[data-activity][aria-pressed="true"]')?.dataset.activity ?? 'low',
      plan:{direction, rate:direction === 'keep' ? 0 : Number(chipValue(root, 'rate') ?? 0.5)}},
    weight:weight != null ? Math.round(weight * 10) / 10 : null,
  };
}

function bindGoalFields(root, onChange) {
  bindChips(root, 'sex', onChange);
  bindChips(root, 'rate', onChange);
  bindChips(root, 'direction', value => { root.querySelector('[data-rate]').hidden = value === 'keep'; onChange(); });
  root.querySelector('[data-activities]').addEventListener('click', event => {
    const button = event.target.closest('[data-activity]');
    if (!button) return;
    for (const other of root.querySelectorAll('[data-activity]')) {
      const on = other === button;
      other.setAttribute('aria-pressed', String(on));
      other.style.background = on ? 'var(--btn)' : '';
      other.style.color = on ? 'var(--on-btn)' : '';
    }
    onChange();
  });
}

function goalPreview(config, weight, today) {
  if (!config.profile.birth || !config.profile.height || !weight) return '<p class="s">Uzupełnij dane, żeby zobaczyć cel.</p>';
  const goal = goalFor(config, weight, today);
  // Przy celu ręcznym bez deficytu/nadwyżki z tempa – liczy się wpisana liczba.
  const change = goal.change && !goal.manual ? ` · ${goal.change < 0 ? 'deficyt' : 'nadwyżka'} ${f.kcal(Math.abs(goal.change))} dziennie` : '';
  return `<div class="s">Cel dzienny</div><div class="n b" style="font-size:32px;line-height:40px">${f.kcal(goal.goal)}</div>
    <div class="s n">Zapotrzebowanie: ${f.kcal(goal.tdee)}${change}${goal.floored && !goal.manual ? ' · zastosowano dolny limit kalorii' : ''}${goal.manual ? ' · cel wpisany ręcznie' : ''}</div>`;
}

export function goal(ctx) {
  const config = currentConfig(ctx.data) ?? defaultConfig();
  const weight = weightAt(ctx.data, ctx.today);
  return {
    title:'Cel i profil', form:true,
    html:`${bar('Cel i profil')}<div class="form">${goalFields(config, weight)}
      ${field('manualGoal', 'Własny cel (kcal dziennie)', numberValue(config.manualGoal), {placeholder:'Automatycznie'})}
      <section class="inv-card" data-preview>${goalPreview(config, weight, ctx.today)}</section>
      <p class="s">Zmiana obowiązuje od dziś. Wcześniejsze dni zachowują poprzedni cel.</p>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button></div></div>`,
    mount(root) {
      const preview = () => {
        const read = readGoalFieldsSilently(root, config);
        const manual = Number(String(root.querySelector('[name="manualGoal"]').value).replace(',', '.'));
        read.manualGoal = manual >= 800 ? manual : null;
        root.querySelector('[data-preview]').innerHTML = goalPreview(read, weight, ctx.today);
      };
      bindGoalFields(root, () => { ctx.dirty(); preview(); });
      root.addEventListener('input', () => { ctx.dirty(); preview(); });
      root.querySelector('[data-save]').addEventListener('click', () => {
        const read = readGoalFields(root, config);
        if (!read) return;
        const manualGoal = readNumber(root, 'manualGoal', {min:800, max:8000});
        if (manualGoal === undefined) return focusFirstError(root);
        ctx.commit(next => updateConfig(next, ctx.today, {...read.config, manualGoal}), {then:'back'});
      });
    },
  };
}

function readGoalFieldsSilently(root, base) {
  const direction = chipValue(root, 'direction') ?? 'keep';
  return {...base, profile:{sex:chipValue(root, 'sex') ?? 'male', birth:root.querySelector('[name="birth"]').value,
    height:Number(String(root.querySelector('[name="height"]').value).replace(',', '.')) || null},
    activity:root.querySelector('[data-activity][aria-pressed="true"]')?.dataset.activity ?? 'low',
    plan:{direction, rate:direction === 'keep' ? 0 : Number(chipValue(root, 'rate') ?? 0.5)}};
}

// ───────────── Makro ─────────────
export function macros(ctx) {
  const config = currentConfig(ctx.data);
  const weight = weightAt(ctx.data, ctx.today);
  const goal = goalFor(config, weight, ctx.today);
  const preview = (protein, fat) => {
    const targets = macroTargets(goal.goal, weight, {proteinPerKg:protein, fatPercent:fat});
    return `<div class="s">Przy celu ${f.kcal(goal.goal)}</div><div class="t n b" style="margin-top:4px">Białko ${targets.protein} g · węglowodany ${targets.carbs} g · tłuszcz ${targets.fat} g</div>`;
  };
  return {
    title:'Makroskładniki', form:true,
    html:`${bar('Makroskładniki')}<div class="form">
      ${field('protein', 'Białko (g na kg masy ciała)', numberValue(config.macros.proteinPerKg))}
      ${field('fat', 'Tłuszcz (% kalorii)', numberValue(config.macros.fatPercent))}
      <p class="s">Pozostałe kalorie przypadają na węglowodany.</p>
      <section class="inv-card" data-preview>${preview(config.macros.proteinPerKg, config.macros.fatPercent)}</section>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button></div></div>`,
    mount(root) {
      root.addEventListener('input', () => {
        ctx.dirty();
        const protein = Number(root.querySelector('[name="protein"]').value.replace(',', '.'));
        const fat = Number(root.querySelector('[name="fat"]').value.replace(',', '.'));
        if (protein > 0 && fat > 0) root.querySelector('[data-preview]').innerHTML = preview(protein, fat);
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        const protein = readNumber(root, 'protein', {required:true, min:0.5, max:4});
        const fat = readNumber(root, 'fat', {required:true, min:10, max:60});
        if (protein == null || fat == null) return focusFirstError(root);
        ctx.commit(next => updateConfig(next, ctx.today, {macros:{proteinPerKg:protein, fatPercent:fat}}), {then:'back'});
      });
    },
  };
}

// ───────────── Cel wody ─────────────
export function waterGoal_(ctx) {
  const config = currentConfig(ctx.data);
  const weight = weightAt(ctx.data, ctx.today);
  const auto = weight ? waterGoal(weight) : 2500;
  return {
    title:'Cel wody', form:true,
    html:`${bar('Cel wody')}<div class="form">
      ${field('ml', 'Cel dzienny (ml)', numberValue(config.waterGoal), {inputmode:'numeric', placeholder:'Automatycznie'})}
      <p class="s n">${weight ? 'Cel według wagi: ' : 'Cel domyślny: '}${f.water(auto)}</p>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button></div></div>`,
    mount(root) {
      root.addEventListener('input', () => ctx.dirty());
      root.querySelector('[data-save]').addEventListener('click', () => {
        const ml = readNumber(root, 'ml', {min:500, max:8000});
        if (ml === undefined) return focusFirstError(root);
        ctx.commit(next => updateConfig(next, ctx.today, {waterGoal:ml ? Math.round(ml) : null}), {then:'back'});
      });
    },
  };
}
export {waterGoal_ as waterGoal};

// ───────────── Przypomnienia ─────────────
export function reminders(ctx) {
  const config = structuredClone(settingsOf(ctx.data).reminders);
  const onOff = (name, on) => chips(name, [{value:'on', label:'Wł.'}, {value:'off', label:'Wył.'}], on ? 'on' : 'off', {seg:true});
  const head = (title, name, on) => `<div class="rem-head"><span class="subhead grow" style="margin:0">${title}</span>${onOff(name, on)}</div>`;
  const hours = Array.from({length:24}, (_, h) => ({value:h, label:String(h).padStart(2, '0') + ':00'}));
  const select = (name, options, value) => `<label class="field"><span>${name.label}</span><select name="${name.key}">${options.map(option =>
    `<option value="${option.value}" ${String(option.value) === String(value) ? 'selected' : ''}>${html(option.label)}</option>`).join('')}</select></label>`;
  const foodText = () => `Co ${config.meals.gap} godz. bez wpisu, między ${hours[config.meals.from].label} a ${hours[config.meals.to].label}.`;
  return {
    title:'Przypomnienia', form:true,
    html:`${bar('Przypomnienia')}<div class="form">
      <p class="s" data-permission hidden></p>
      ${head('Posiłki', 'meals', config.meals.on)}
      <p class="s" data-food-text>${foodText()}</p>
      <div class="grid3">${select({key:'foodFrom', label:'Od'}, hours, config.meals.from)}${select({key:'foodTo', label:'Do'}, hours, config.meals.to)}
        ${select({key:'gap', label:'Bez wpisu'}, [2, 3, 4, 5, 6].map(h => ({value:h, label:h + ' h'})), config.meals.gap)}</div>
      ${head('Woda', 'water', config.water.on)}
      <p class="s">Przypomnienia ustają po osiągnięciu celu.</p>
      <div class="grid3">${select({key:'from', label:'Od'}, hours, config.water.from)}${select({key:'to', label:'Do'}, hours, config.water.to)}
        ${select({key:'every', label:'Co'}, [1, 2, 3, 4].map(h => ({value:h, label:h + ' h'})), config.water.every)}</div>
      ${head('Ważenie', 'weigh', config.weigh.on)}
      <p class="s">Tylko jeśli w tym tygodniu nie było ważenia.</p>
      <div class="grid2">${select({key:'weekday', label:'Dzień'}, t.weekdays.map((day, i) => ({value:i + 1, label:day})), config.weigh.weekday)}${field('weighTime', 'Godzina', config.weigh.time, {type:'time', inputmode:'none'})}</div>
      ${head('Kopia zapasowa', 'backup', config.backup.on)}
      <p class="s">Co 30 dni bez eksportu kopii.</p>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button><button class="sec-btn" data-test>Wyślij powiadomienie testowe</button></div></div>`,
    async mount(root) {
      let permission = 'unknown';
      for (const name of ['meals', 'water', 'weigh', 'backup']) bindChips(root, name, () => ctx.dirty());
      const value = name => root.querySelector(`[name="${name}"]`).value;
      root.addEventListener('input', () => ctx.dirty());
      root.addEventListener('change', () => {
        config.meals = {...config.meals, from:Number(value('foodFrom')), to:Number(value('foodTo')), gap:Number(value('gap'))};
        root.querySelector('[data-food-text]').textContent = foodText();
      });
      root.querySelector('[data-test]').addEventListener('click', async () => {
        if (await ctx.native.askPermission() !== 'granted') { ctx.notify('Włącz powiadomienia w ustawieniach telefonu: Aplikacje → Kalorio → Powiadomienia.'); return; }
        try { if (await ctx.native.testNotification()) ctx.notify('Wysłano powiadomienie testowe'); }
        catch (error) { console.error('Powiadomienie testowe:', error); ctx.notify('Nie udało się wysłać powiadomienia testowego.'); }
      });
      root.querySelector('[data-save]').addEventListener('click', async () => {
        const from = Number(value('from')), to = Number(value('to'));
        const foodFrom = Number(value('foodFrom')), foodTo = Number(value('foodTo'));
        // Posiłki: „Do” musi być później niż „Od”; woda: ta sama godzina = jedno przypomnienie.
        if (foodFrom >= foodTo) { ctx.notify('Posiłki: godzina „Do” musi być późniejsza niż „Od”.'); return; }
        if (from > to) { ctx.notify('Woda: godzina „Do” nie może być wcześniejsza niż „Od”.'); return; }
        const next = {
          meals:{on:chipValue(root, 'meals') === 'on', from:foodFrom, to:foodTo, gap:Number(value('gap'))},
          water:{on:chipValue(root, 'water') === 'on', from, to, every:Number(value('every'))},
          weigh:{on:chipValue(root, 'weigh') === 'on', weekday:Number(value('weekday')), time:value('weighTime') || '07:30'},
          backup:{on:chipValue(root, 'backup') === 'on'},
        };
        if (Object.values(next).some(item => item.on) && permission !== 'unavailable') await ctx.native.askPermission();
        ctx.commit(data => { data.settings[0].reminders = next; }, {then:'back'});
      });
      permission = await ctx.native.permissionState();
      const info = root.querySelector('[data-permission]');
      if (permission === 'unavailable') info.textContent = 'Przypomnienia działają tylko w aplikacji na Androida.';
      else if (permission !== 'granted') info.textContent = 'Brak zgody na powiadomienia. Telefon poprosi o nią przy zapisie.';
      info.hidden = !info.textContent;
    },
  };
}

// ───────────── Kreator pierwszego uruchomienia ─────────────
export function welcome(ctx) {
  const config = defaultConfig();
  return {
    title:'Witaj', form:false,
    html:`<header class="top"><div class="grow"><div class="s">Kalorio</div><h1 tabindex="-1">Zaczynamy</h1></div></header>
    <div class="form"><p class="t">Kilka danych, żeby policzyć cel. Dane zostają w telefonie.</p>
      ${goalFields(config, null, {withWeight:true})}
      <section class="inv-card" data-preview>${goalPreview(config, null, ctx.today)}</section>
      <div class="bottom"><button class="main-btn" data-save>Zaczynam</button>
      <label class="sec-btn">Wczytaj kopię zapasową<input type="file" accept="application/json,.json" data-import hidden></label></div></div>`,
    mount(root) {
      const preview = () => {
        const read = readGoalFieldsSilently(root, config);
        const weight = Number(String(root.querySelector('[name="weight"]').value).replace(',', '.'));
        root.querySelector('[data-preview]').innerHTML = goalPreview(read, weight >= 30 ? weight : null, ctx.today);
      };
      bindGoalFields(root, preview);
      root.addEventListener('input', preview);
      root.querySelector('[data-save]').addEventListener('click', () => {
        const read = readGoalFields(root, config, {withWeight:true});
        if (!read) return;
        ctx.commit(next => {
          next.settings[0].history = [{...read.config, from:ctx.today}];
          next.weights.push(record({date:ctx.today, kg:read.weight}));
        }, {then:() => ctx.tab('today'), message:'Gotowe', undo:false});
      });
      root.querySelector('[data-import]').addEventListener('change', async event => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const {decodeBackup} = await import('./backup.js');
          await ctx.importBackup(decodeBackup(await file.text()));
        } catch (error) { ctx.notify(error.message); }
      });
    },
  };
}
