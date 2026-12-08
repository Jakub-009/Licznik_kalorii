// Formularze i arkusze: Dodaj, Ilość, wpis, szybki wpis, produkt, danie, zestaw, wybór składnika, woda, ważenie, cel, makro,
// przypomnienia, kreator pierwszego uruchomienia.
import {ACTIVITY, ageAt, defaultMeal, dishPer100, entryValues, goalFor, macroTargets, matches, MEALS, per100FromAmount, suspiciousValues, waterGoal, validDate} from './calc.js';
import {byId, currentConfig, daySummary, entryFromProduct, frequentWater, lastAmount, lastWater, live, recentProducts, settingsOf, sortedWeights, waterOn, weightAt} from './model.js';
import {record} from './db.js';
import {lookupBarcode} from './off.js';
import {productRow, setRow} from './views.js';
import {amountField, bar, bindChips, chipValue, chips, field, focusFirstError, html, numberValue, readNumber, showError} from '../ui/components.js';
import * as f from '../ui/format.js';
import {icon} from '../ui/icons.js';
import {t} from '../ui/texts.js';

const mealChips = meal => chips('meal', MEALS.map(value => ({value, label:t.meals[value]})), meal);
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const touch = row => { row.updatedAt = new Date().toISOString(); return row; };

// ───────────── skaner: wspólny przebieg dla Dodaj, Produktów i składników ─────────────
// purpose: {kind:'add', meal, date} | {kind:'pick', target} | {kind:'products'}
export async function scanFlow(ctx, purpose) {
  let code;
  try {
    code = ctx.native.canScan() ? await ctx.native.scanCode() : await ctx.ask('Kod kreskowy', 'Wpisz kod (w telefonie zrobi to aparat)', '', 'numeric');
  } catch {
    ctx.notify('Nie udało się uruchomić aparatu.');
    return;
  }
  if (!code) return;
  code = code.replace(/\s/g, '');
  const existing = live(ctx.data.products).find(row => row.barcode === code);
  const next = purpose.kind === 'add' ? `add~${purpose.meal}~${purpose.date}` : purpose.kind === 'pick' ? `pick~${purpose.target}` : 'list';
  if (existing) {
    if (purpose.kind === 'add') ctx.go(`amount/${existing.id}/${purpose.meal}/${purpose.date}`);
    else if (purpose.kind === 'pick') { addToDraft(ctx, purpose.target, existing); ctx.back(); }
    else ctx.go(`product/${existing.id}/list`);
    return;
  }
  ctx.notify('Szukam w Open Food Facts…');
  let found = null;
  let offline = false;
  try { found = await lookupBarcode(code, ctx.version); } catch { offline = true; }
  ctx.notify('');
  ctx.drafts.prefill = found ?? {barcode:code, notFound:!offline, offline};
  ctx.go(`product/new/${next}`);
}

function addToDraft(ctx, target, product) {
  const draft = ctx.drafts[target];
  if (!draft) return;
  draft.items.push({productId:product.id, name:product.name, unit:product.unit, per100:{...product.per100},
    amount:lastAmount(ctx.data, product.id) ?? product.portion?.size ?? 100});
}

// ───────────── Dodaj do posiłku ─────────────
let addQuery = '';
let addFilter = 'recent';
export function add(ctx, meal = defaultMeal(new Date().getHours()), date = ctx.today) {
  const {data} = ctx;
  const list = () => {
    const query = addQuery.trim();
    const products = live(data.products);
    if (query) {
      const found = products.filter(row => matches(query, row.name, row.brand)).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      const sets = live(data.sets).filter(row => matches(query, row.name));
      return found.map(row => itemRow(row)).join('') + sets.map(row => setRow(row, `@set:${row.id}`)).join('') || '<li class="empty">Nic nie znaleziono. Zeskanuj kod albo dodaj nowy produkt.</li>';
    }
    if (addFilter === 'sets') {
      const sets = live(data.sets);
      return sets.length ? sets.map(row => setRow(row, `@set:${row.id}`)).join('') : '<li class="empty">Nie ma zestawów. Zapiszesz je z posiłku w Dziś: przytrzymaj nazwę posiłku.</li>';
    }
    let rows;
    if (addFilter === 'favorites') rows = products.filter(row => row.favorite);
    else if (addFilter === 'dishes') rows = products.filter(row => row.source === 'dish');
    else {
      rows = recentProducts(data);
      if (!rows.length) rows = products.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl'));
    }
    const empty = {favorites:'Gwiazdką w produkcie dodasz go do ulubionych.', dishes:'Nie ma dań. Danie to własny przepis: składniki i masa po przygotowaniu.', recent:'Zeskanuj kod albo dodaj pierwszy produkt.'}[addFilter];
    return rows.length ? rows.map(row => itemRow(row)).join('') : `<li class="empty">${empty}</li>`;
  };
  const itemRow = product => {
    const last = lastAmount(data, product.id);
    const sub = [product.brand, last ? 'ostatnio ' + f.amount(last, product.unit) : product.portion ? `${product.portion.name} · ${f.amount(product.portion.size, product.unit)}` : product.source === 'dish' ? 'Danie' : ''].filter(Boolean).join(' · ');
    return productRow(product, {go:`amount/${product.id}/${meal}/${date}`, sub});
  };
  return {
    title:'Dodaj ' + t.mealsTo[meal], form:false,
    html:`<header class="bar"><button class="ib" data-back aria-label="Zamknij">${icon('x')}</button>
      <button data-meal-pick style="display:flex;align-items:center;gap:4px;min-height:48px;padding:0 8px"><h1 tabindex="-1" style="flex:none">${t.meals[meal]}</h1>${icon('down', 'sm', 'color:var(--muted)')}</button>
      ${date !== ctx.today ? `<span class="s" style="margin-left:auto;padding-right:8px">${html(f.shortDate(date))}</span>` : ''}</header>
    <main><label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${html(addQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod">${icon('scan')}</button></label>
      ${chips('filter', [{value:'recent', label:'Ostatnie'}, {value:'favorites', label:'Ulubione'}, {value:'dishes', label:'Dania'}, {value:'sets', label:'Zestawy'}], addFilter)}
      <ul class="list" style="list-style:none;margin:0 -16px;padding:0;flex:1">${list()}</ul></main>
    <div class="actions" style="position:sticky;bottom:0;background:var(--bg)"><button class="sec-btn" data-go="quick/${meal}/${date}">${icon('plus', 'sm')}Szybki wpis</button>
      <button class="sec-btn dark" data-new>Nowy</button></div>`,
    mount(root) {
      const input = root.querySelector('input[type="search"]');
      const listEl = root.querySelector('.list');
      input.addEventListener('input', () => { addQuery = input.value; listEl.innerHTML = list(); });
      bindChips(root, 'filter', value => { addFilter = value; addQuery = ''; input.value = ''; listEl.innerHTML = list(); });
      root.querySelector('[data-scan]').addEventListener('click', () => scanFlow(ctx, {kind:'add', meal, date}));
      root.querySelector('[data-meal-pick]').addEventListener('click', async () => {
        const value = await ctx.choose('Posiłek', MEALS.map(item => ({value:item, label:t.meals[item]})));
        if (value) ctx.replace(`add/${value}/${date}`);
      });
      root.querySelector('[data-new]').addEventListener('click', async () => {
        const kind = await ctx.choose('Nowy', [{value:'product', label:'Produkt'}, {value:'dish', label:'Danie (własny przepis)'}]);
        if (kind === 'product') ctx.go(`product/new/add~${meal}~${date}`);
        if (kind === 'dish') ctx.go(`dish/new/add~${meal}~${date}`);
      });
      // Zestaw: dodaje od razu osobne wpisy.
      listEl.addEventListener('click', event => {
        const button = event.target.closest('[data-go^="@set:"]');
        if (!button) return;
        event.stopPropagation();
        const set = byId(data.sets, button.dataset.go.slice(5));
        if (!set) return;
        ctx.commit(next => {
          for (const item of set.items) next.food.push(record({date, meal, productId:item.productId, name:item.name, brand:'', unit:item.unit,
            amount:item.amount, per100:{...item.per100}, quick:false}));
        }, {then:'back', message:'Dodano zestaw'});
      }, true);
    },
  };
}

// ───────────── Ilość (arkusz) ─────────────
function amountSheet(ctx, {product, entry, meal, date}) {
  const unit = product.unit;
  const per100 = entry ? entry.per100 : product.per100;
  const start = entry ? entry.amount : lastAmount(ctx.data, product.id) ?? product.portion?.size ?? 100;
  const portion = product.portion;
  const portionChips = portion
    ? [{value:portion.size / 2, label:'½ porcji'}, {value:portion.size, label:`1 ${portion.name} · ${f.amount(portion.size, unit)}`}, {value:portion.size * 2, label:'2 porcje'}, {value:100, label:'100 ' + unit}]
    : [{value:50, label:'50 ' + unit}, {value:100, label:'100 ' + unit}, {value:200, label:'200 ' + unit}];
  const preview = amount => {
    if (!(amount > 0)) return '<div class="s">Wpisz ilość</div>';
    const values = entryValues({quick:false, amount, per100});
    const macro = (value, label) => `<div style="text-align:center"><div class="n">${value == null ? '–' : f.number(value, 1) + ' g'}</div><div class="s">${label}</div></div>`;
    return `<div><span class="n b" style="font-size:40px;line-height:46px">${f.kcalNumber(values.kcal)}</span><span class="s" style="font-size:16px"> kcal</span></div>
      <div style="display:flex;gap:16px;padding-bottom:6px">${macro(values.protein, 'Białko')}${macro(values.carbs, 'Węglowodany')}${macro(values.fat, 'Tłuszcz')}</div>`;
  };
  return {
    title:product.name, sheet:true,
    html:`<h1 id="sheet-title" tabindex="-1">${html(product.name)}</h1><div class="s">${html([product.brand, f.kcalNumber(per100.kcal) + ' kcal/100 ' + unit].filter(Boolean).join(' · '))}</div>
      <div style="margin-top:18px">${amountField('amount', f.editable(start), unit, 'Ilość')}</div>
      <div style="margin-top:12px">${chips('portion', portionChips.map(item => ({value:item.value, label:item.label})), start)}</div>
      <div data-preview style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:22px;flex-wrap:wrap">${preview(start)}</div>
      <p class="s" style="margin:20px 0 8px">Posiłek</p>${mealChips(meal)}
      <div class="bottom" style="margin-top:22px"><button class="main-btn" data-save>${entry ? 'Zapisz' : 'Dodaj'}</button>
      ${entry ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń</button>` : ''}</div>`,
    mount(root) {
      const input = root.querySelector('[name="amount"]');
      const update = () => { root.querySelector('[data-preview]').innerHTML = preview(readAmount()); };
      const readAmount = () => { const value = Number(String(input.value).replace(',', '.').replace(/\s/g, '')); return Number.isFinite(value) ? value : NaN; };
      input.addEventListener('input', () => {
        update();
        for (const chip of root.querySelectorAll('[data-chips="portion"] .chip')) chip.setAttribute('aria-pressed', String(Number(chip.dataset.value) === readAmount()));
      });
      input.addEventListener('focus', () => input.select());
      bindChips(root, 'portion', value => { input.value = f.editable(Number(value)); update(); });
      bindChips(root, 'meal', () => {});
      root.querySelector('[data-save]').addEventListener('click', () => {
        const amount = readAmount();
        if (!(amount > 0) || amount > 100000) { input.focus(); ctx.notify('Wpisz ilość większą od zera.'); return; }
        const chosenMeal = chipValue(root, 'meal') ?? meal;
        if (entry) {
          ctx.commit(next => { const row = byId(next.food, entry.id); if (row) { row.amount = amount; row.meal = chosenMeal; touch(row); } }, {then:'back'});
        } else {
          ctx.commit(next => { next.food.push(record(entryFromProduct(product, amount, chosenMeal, date))); }, {then:2, message:t.added});
        }
      });
      root.querySelector('[data-delete]')?.addEventListener('click', () => {
        ctx.commit(next => { const row = byId(next.food, entry.id); if (row) row.deleted = true; }, {then:'back', message:t.deleted});
      });
    },
  };
}

export function amount(ctx, productId, meal, date = ctx.today) {
  const product = byId(ctx.data.products, productId);
  if (!product) return missingSheet();
  return amountSheet(ctx, {product, meal, date});
}

export function entry(ctx, id) {
  const row = byId(ctx.data.food, id);
  if (!row) return missingSheet();
  if (row.quick) return quick(ctx, row.meal, row.date, id);
  const product = byId(ctx.data.products, row.productId) ?? {name:row.name, brand:row.brand, unit:row.unit, per100:row.per100, portion:null};
  return amountSheet(ctx, {product:{...product, name:row.name}, entry:row, meal:row.meal, date:row.date});
}

function missingSheet() {
  return {title:'Nie ma', sheet:true, html:'<h1 id="sheet-title" tabindex="-1">Tego już nie ma</h1><p class="s" style="margin-top:8px">Wpis albo produkt został usunięty.</p><button class="sec-btn" data-back style="margin-top:16px">Zamknij</button>'};
}

// ───────────── Szybki wpis (arkusz) ─────────────
export function quick(ctx, meal = 'snacks', date = ctx.today, id) {
  const row = id ? byId(ctx.data.food, id) : null;
  return {
    title:'Szybki wpis', sheet:true, form:true,
    html:`<h1 id="sheet-title" tabindex="-1">Szybki wpis</h1><p class="s">Same kalorie, gdy nie da się zważyć (np. restauracja).</p>
      <div class="form" style="padding:14px 0 0">${field('name', 'Nazwa (opcjonalnie)', row?.name ?? '', {inputmode:'text'})}
      ${field('kcal', 'Kalorie', numberValue(row?.kcal), {big:true, extra:'autofocus'})}
      <div class="grid3">${field('protein', 'Białko g', numberValue(row?.protein))}${field('carbs', 'Węglowodany g', numberValue(row?.carbs))}${field('fat', 'Tłuszcz g', numberValue(row?.fat))}</div>
      <p class="s" style="margin-top:4px">Posiłek</p>${mealChips(row?.meal ?? meal)}
      <div class="bottom"><button class="main-btn" data-save>${row ? 'Zapisz' : 'Dodaj'}</button>${row ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń</button>` : ''}</div></div>`,
    mount(root) {
      bindChips(root, 'meal', () => {});
      root.addEventListener('input', () => ctx.dirty());
      root.querySelector('[data-save]').addEventListener('click', () => {
        const kcal = readNumber(root, 'kcal', {required:true, max:20000});
        const protein = readNumber(root, 'protein', {max:2000});
        const carbs = readNumber(root, 'carbs', {max:2000});
        const fat = readNumber(root, 'fat', {max:2000});
        if ([kcal, protein, carbs, fat].includes(undefined)) return focusFirstError(root);
        const fields = {name:root.querySelector('[name="name"]').value.trim().slice(0, 80), kcal, protein, carbs, fat, meal:chipValue(root, 'meal') ?? meal};
        ctx.commit(next => {
          if (row) Object.assign(touch(byId(next.food, row.id)), fields);
          else next.food.push(record({date, quick:true, productId:null, unit:'g', amount:null, per100:null, brand:'', ...fields}));
        }, {then:row ? 'back' : 2, message:row ? t.saved : t.added});
      });
      root.querySelector('[data-delete]')?.addEventListener('click', () => {
        ctx.commit(next => { byId(next.food, row.id).deleted = true; }, {then:'back', message:t.deleted});
      });
    },
  };
}

// ───────────── Produkt ─────────────
// next: 'list' | 'add~meal~date' | 'pick~dish|set'
export function product(ctx, id = 'new', next = 'list') {
  const existing = id === 'new' ? null : byId(ctx.data.products, id);
  const prefill = id === 'new' ? ctx.drafts.prefill ?? null : null;
  const base = existing ?? {name:'', brand:'', unit:'g', per100:{kcal:null, protein:null, carbs:null, fat:null}, portion:null, barcode:'', favorite:false, source:'own', ...(prefill?.notFound || prefill?.offline ? {barcode:prefill.barcode} : prefill ?? {})};
  let favorite = Boolean(base.favorite);
  const [mode, nextMeal, nextDate] = next.split('~');
  const andAdd = mode === 'add' || mode === 'pick';
  const banner = prefill?.source === 'off' ? `<div class="banner">${icon('scan', 'sm')}<span>Z Open Food Facts · sprawdź wartości</span></div>`
    : prefill?.notFound ? `<div class="banner">${icon('scan', 'sm')}<span>Kodu nie ma w Open Food Facts. Wpisz wartości z etykiety.</span></div>`
    : prefill?.offline ? `<div class="banner">${icon('alert', 'sm')}<span>Brak internetu. Wpisz wartości z etykiety.</span></div>` : '';
  return {
    title:existing ? 'Produkt' : 'Nowy produkt', form:true,
    html:`${bar(existing ? 'Produkt' : 'Nowy produkt', {right:`<button class="ib" data-fav aria-label="Ulubiony" aria-pressed="${favorite}">${icon('star', '', favorite ? 'fill:currentColor' : '')}</button>`})}
    <form class="form" novalidate>${banner}
      ${field('name', 'Nazwa', base.name, {inputmode:'text'})}${field('brand', 'Marka (opcjonalnie)', base.brand ?? '', {inputmode:'text', maxlength:60})}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><span class="subhead" style="margin:0">Wartości na</span>${chips('unit', [{value:'g', label:'g'}, {value:'ml', label:'ml'}], base.unit, {seg:true})}</div>
      ${chips('basis', [{value:'100', label:'100 g'}, {value:'portion', label:'Porcję'}, {value:'other', label:'Inną ilość'}], '100')}
      <div data-basis-amount hidden>${field('basisAmount', 'Ilość, dla której znasz wartości', '', {placeholder:'np. 72'})}</div>
      <p class="s" data-basis-label>Na 100 g</p>
      ${field('kcal', 'Kalorie', numberValue(base.per100.kcal), {big:true})}
      <div class="grid3">${field('protein', 'Białko g', numberValue(base.per100.protein))}${field('carbs', 'Węglowodany g', numberValue(base.per100.carbs))}${field('fat', 'Tłuszcz g', numberValue(base.per100.fat))}</div>
      <div data-converted class="s n"></div>
      <div data-warning class="hint warn" hidden>${icon('alert', 'sm')}<span></span></div>
      <span class="subhead">Porcja (opcjonalnie)</span>
      <div class="grid2">${field('portionName', 'Nazwa porcji', base.portion?.name ?? '', {inputmode:'text', placeholder:'np. naleśnik', maxlength:30})}${field('portionSize', 'Ile', numberValue(base.portion?.size), {placeholder:'g'})}</div>
      ${field('barcode', 'Kod kreskowy (opcjonalnie)', base.barcode ?? '', {inputmode:'numeric', maxlength:20})}
      <div class="bottom"><button class="main-btn" type="submit">${andAdd ? 'Zapisz i dodaj' : 'Zapisz'}</button>
      ${existing ? `<button type="button" class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń produkt</button>` : ''}</div></form>`,
    mount(root) {
      const form = root.querySelector('form');
      const unit = () => chipValue(root, 'unit') ?? 'g';
      const basisAmount = () => {
        const basis = chipValue(root, 'basis');
        if (basis === '100') return 100;
        if (basis === 'portion') return readNumber(root, 'portionSize', {positive:true});
        return readNumber(root, 'basisAmount', {positive:true});
      };
      const values = () => ({kcal:readNumber(root, 'kcal', {max:10000}), protein:readNumber(root, 'protein', {max:1000}), carbs:readNumber(root, 'carbs', {max:1000}), fat:readNumber(root, 'fat', {max:1000})});
      const refresh = () => {
        const basis = chipValue(root, 'basis');
        root.querySelector('[data-basis-amount]').hidden = basis !== 'other';
        const q = basis === 'other' ? Number(String(root.querySelector('[name="basisAmount"]').value).replace(',', '.')) : basis === 'portion' ? Number(String(root.querySelector('[name="portionSize"]').value).replace(',', '.')) : 100;
        root.querySelector('[data-basis-label]').textContent = basis === '100' ? `Na 100 ${unit()}` : q > 0 ? `Na ${f.amount(q, unit())}` : basis === 'portion' ? 'Na porcję – wpisz jej wielkość niżej' : 'Wpisz ilość';
        root.querySelector('.chip[data-value="100"]').textContent = '100 ' + unit();
        const raw = {};
        for (const key of ['kcal', 'protein', 'carbs', 'fat']) {
          const text = root.querySelector(`[name="${key}"]`).value;
          const value = Number(String(text).replace(',', '.'));
          raw[key] = text.trim() === '' || !Number.isFinite(value) ? null : value;
        }
        let per100 = raw;
        const converted = root.querySelector('[data-converted]');
        if (basis !== '100' && q > 0 && raw.kcal != null) {
          per100 = per100FromAmount(raw, q);
          converted.textContent = `= ${f.kcal(per100.kcal)} na 100 ${unit()}` + (per100.protein != null ? ` · B ${f.number(per100.protein, 1)} · W ${f.number(per100.carbs ?? 0, 1)} · T ${f.number(per100.fat ?? 0, 1)}` : '');
        } else converted.textContent = '';
        const warning = root.querySelector('[data-warning]');
        const suspicious = suspiciousValues(per100);
        warning.hidden = !suspicious;
        if (suspicious) warning.querySelector('span').textContent = `Sprawdź wartości: z makro wychodzi ${f.kcal(4 * per100.protein + 4 * per100.carbs + 9 * per100.fat)}${basis === '100' ? '' : ' na 100 ' + unit()}`;
      };
      bindChips(root, 'unit', refresh);
      bindChips(root, 'basis', () => { refresh(); ctx.dirty(); });
      form.addEventListener('input', event => {
        ctx.dirty();
        // Wpisana ilość „Inna” staje się porcją, jeśli porcja jest pusta.
        if (event.target.name === 'basisAmount') {
          const size = root.querySelector('[name="portionSize"]');
          if (!size.value || size.dataset.auto) { size.value = event.target.value; size.dataset.auto = '1'; if (!root.querySelector('[name="portionName"]').value) root.querySelector('[name="portionName"]').placeholder = 'np. naleśnik'; }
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
        if (!await ctx.confirm('Usunąć produkt?', 'Wpisy w dzienniku zostaną (mają własną kopię wartości).', 'Usuń')) return;
        ctx.commit(nextData => { byId(nextData.products, existing.id).deleted = true; }, {then:'back', message:t.deleted});
      });
      form.addEventListener('submit', event => {
        event.preventDefault();
        const name = root.querySelector('[name="name"]').value.trim();
        showError(root, 'name', name ? '' : 'Wpisz nazwę');
        const raw = values();
        if (raw.kcal === null) showError(root, 'kcal', 'Wpisz kalorie');
        const q = basisAmount();
        const portionSize = readNumber(root, 'portionSize', {positive:true, max:100000});
        if (!name || raw.kcal == null || Object.values(raw).includes(undefined) || q === undefined || q == null || portionSize === undefined) {
          if (q == null && chipValue(root, 'basis') !== '100') showError(root, chipValue(root, 'basis') === 'portion' ? 'portionSize' : 'basisAmount', 'Wpisz ilość');
          return focusFirstError(root);
        }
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
          then: saved => {
            if (mode === 'add') ctx.replace(`amount/${saved.id}/${nextMeal}/${nextDate}`);
            else if (mode === 'pick') { addToDraft(ctx, nextMeal, saved); ctx.back(2); }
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
    items:structuredClone(existing?.dish?.ingredients ?? []), portion:existing?.portion ? {...existing.portion} : null, favorite:existing?.favorite ?? false,
  };
  return ctx.drafts.dish;
}

export function dish(ctx, id = 'new', next = 'list') {
  const draft = dishDraft(ctx, id);
  const existing = draft.id ? byId(ctx.data.products, draft.id) : null;
  const [mode, nextMeal, nextDate] = next.split('~');
  const result = () => dishPer100(draft.items, draft.cooked);
  const summary = () => {
    const r = result();
    if (!r) return '<p class="s">Dodaj składniki, a aplikacja policzy wartości na 100 g.</p>';
    const portion = draft.portion?.size > 0 ? `<p class="s" style="margin-top:8px">${html(draft.portion.name || 'porcja')} ${f.amount(draft.portion.size, 'g')} = ${f.kcal(r.per100.kcal * draft.portion.size / 100)}</p>` : '';
    return `<div class="s">Na 100 g gotowego dania</div><div class="n b" style="font-size:36px;line-height:44px">${f.kcal(r.per100.kcal)}</div>
      <div class="s n">${r.per100.protein == null ? 'Makro niepełne (brak danych w składniku)' : `B ${f.number(r.per100.protein, 1)} g · W ${f.number(r.per100.carbs, 1)} g · T ${f.number(r.per100.fat, 1)} g`}</div>${portion}`;
  };
  const totals = () => {
    const r = result();
    return r ? `Razem surowe: ${f.amount(r.raw, 'g')} · ${f.kcal(r.total.kcal)}` : '';
  };
  const items = () => draft.items.length ? draft.items.map((item, i) => `<div class="ing card" data-i="${i}"><div class="grow"><div class="t">${html(item.name)}</div>
      <div class="s n">${f.kcal(item.per100.kcal * item.amount / 100)}</div></div>
      <input value="${f.editable(item.amount)}" inputmode="decimal" aria-label="Ilość: ${html(item.name)} (${item.unit})" data-amount="${i}">
      <button class="ib" data-remove="${i}" aria-label="Usuń składnik">${icon('x', 'sm')}</button></div>`).join('')
    : '<p class="empty" style="padding:8px">Nie ma składników.</p>';
  return {
    title:existing ? 'Danie' : 'Nowe danie', form:true,
    html:`${bar(existing ? 'Danie' : 'Nowe danie')}
    <div class="form">
      ${field('name', 'Nazwa dania', draft.name, {inputmode:'text', placeholder:'np. Naleśniki'})}
      <span class="subhead">Składniki (surowe)</span>
      <div data-items style="display:flex;flex-direction:column;gap:8px">${items()}</div>
      <button class="sec-btn" data-pick>${icon('plus', 'sm')}Dodaj składnik</button>
      <p class="s n" data-totals>${totals()}</p>
      ${field('cooked', 'Masa gotowego dania (g)', numberValue(draft.cooked), {placeholder:'zważ po przygotowaniu'})}
      <div data-weigh-hint class="hint" ${draft.cooked ? 'hidden' : ''}>${icon('scale', 'sm')}<span class="s">Zważ gotowe danie, będzie dokładniej. Bez tego liczę od masy surowych składników.</span></div>
      <section class="inv-card" data-result>${summary()}</section>
      <span class="subhead">Porcja (opcjonalnie)</span>
      <div class="grid2">${field('portionName', 'Nazwa porcji', draft.portion?.name ?? '', {inputmode:'text', placeholder:'np. naleśnik', maxlength:30})}${field('portionSize', 'Ile g', numberValue(draft.portion?.size), {placeholder:'np. 72'})}</div>
      <div class="bottom"><button class="main-btn" data-save>${mode === 'add' ? 'Zapisz i dodaj' : 'Zapisz'}</button>
      ${existing ? `<button class="sec-btn" data-again>${icon('refresh', 'sm')}Ugotuj jeszcze raz</button><button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń danie</button>` : ''}</div></div>`,
    mount(root) {
      const sync = () => {
        draft.name = root.querySelector('[name="name"]').value;
        const cooked = Number(String(root.querySelector('[name="cooked"]').value).replace(',', '.'));
        draft.cooked = cooked > 0 ? cooked : null;
        const size = Number(String(root.querySelector('[name="portionSize"]').value).replace(',', '.'));
        const portionName = root.querySelector('[name="portionName"]').value.trim();
        draft.portion = size > 0 ? {name:portionName || 'porcja', size} : null;
        for (const input of root.querySelectorAll('[data-amount]')) {
          const value = Number(String(input.value).replace(',', '.'));
          if (value > 0) draft.items[Number(input.dataset.amount)].amount = value;
        }
        root.querySelector('[data-totals]').textContent = totals();
        root.querySelector('[data-result]').innerHTML = summary();
        root.querySelector('[data-weigh-hint]').hidden = Boolean(draft.cooked);
        for (const row of root.querySelectorAll('.ing')) {
          const item = draft.items[Number(row.dataset.i)];
          row.querySelector('.s').textContent = f.kcal(item.per100.kcal * item.amount / 100);
        }
      };
      root.addEventListener('input', () => { ctx.dirty(); sync(); });
      if (draft.items.length || draft.name) ctx.dirty();
      root.querySelector('[data-pick]').addEventListener('click', () => { sync(); ctx.dirty(false); ctx.go('pick/dish'); });
      root.querySelector('[data-items]').addEventListener('click', event => {
        const button = event.target.closest('[data-remove]');
        if (!button) return;
        sync();
        draft.items.splice(Number(button.dataset.remove), 1);
        root.querySelector('[data-items]').innerHTML = items();
        sync();
        ctx.dirty();
      });
      root.querySelector('[data-again]')?.addEventListener('click', () => {
        ctx.drafts.dish = {...structuredClone(draft), key:'dish:new', id:null, cooked:null};
        ctx.dirty(false);
        ctx.replace('dish/new');
      });
      root.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!await ctx.confirm('Usunąć danie?', 'Wpisy w dzienniku zostaną.', 'Usuń')) return;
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
          name:name.slice(0, 80), brand:'', unit:'g', per100:r.per100, portion:draft.portion, barcode:'', favorite:draft.favorite, source:'dish',
          dish:{ingredients:structuredClone(draft.items), cooked:draft.cooked},
        };
        ctx.commit(data => {
          if (existing) { Object.assign(touch(byId(data.products, existing.id)), fields); return byId(data.products, existing.id); }
          const row = record(fields);
          data.products.push(row);
          return row;
        }, {then: saved => {
          ctx.drafts.dish = null;
          if (mode === 'add') ctx.replace(`amount/${saved.id}/${nextMeal}/${nextDate}`);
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
  ctx.drafts.set = {key, id:existing?.id ?? null, name:existing?.name ?? '', items:structuredClone(existing?.items ?? [])};
  return ctx.drafts.set;
}

export function set(ctx, id = 'new') {
  const draft = setDraft(ctx, id);
  const existing = draft.id ? byId(ctx.data.sets, draft.id) : null;
  const total = () => draft.items.reduce((sum, item) => sum + item.per100.kcal * item.amount / 100, 0);
  const items = () => draft.items.length ? draft.items.map((item, i) => `<div class="ing card" data-i="${i}"><div class="grow"><div class="t">${html(item.name)}</div>
      <div class="s n">${f.kcal(item.per100.kcal * item.amount / 100)}</div></div>
      <input value="${f.editable(item.amount)}" inputmode="decimal" aria-label="Ilość: ${html(item.name)}" data-amount="${i}">
      <button class="ib" data-remove="${i}" aria-label="Usuń pozycję">${icon('x', 'sm')}</button></div>`).join('') : '<p class="empty" style="padding:8px">Nie ma pozycji.</p>';
  return {
    title:existing ? 'Zestaw' : 'Nowy zestaw', form:true,
    html:`${bar(existing ? 'Zestaw' : 'Nowy zestaw')}<div class="form">
      ${field('name', 'Nazwa zestawu', draft.name, {inputmode:'text', placeholder:'np. Moje śniadanie'})}
      <p class="s">Zestaw to kilka rzeczy jedzonych razem. Dodaje się jako osobne wpisy.</p>
      <div data-items style="display:flex;flex-direction:column;gap:8px">${items()}</div>
      <button class="sec-btn" data-pick>${icon('plus', 'sm')}Dodaj pozycję</button>
      <p class="t n b" data-total>Razem ${f.kcal(total())}</p>
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button>${existing ? `<button class="sec-btn danger" data-delete>${icon('trash', 'sm')}Usuń zestaw</button>` : ''}</div></div>`,
    mount(root) {
      const sync = () => {
        draft.name = root.querySelector('[name="name"]').value;
        for (const input of root.querySelectorAll('[data-amount]')) {
          const value = Number(String(input.value).replace(',', '.'));
          if (value > 0) draft.items[Number(input.dataset.amount)].amount = value;
        }
        root.querySelector('[data-total]').textContent = 'Razem ' + f.kcal(total());
        for (const row of root.querySelectorAll('.ing')) {
          const item = draft.items[Number(row.dataset.i)];
          row.querySelector('.s').textContent = f.kcal(item.per100.kcal * item.amount / 100);
        }
      };
      root.addEventListener('input', () => { ctx.dirty(); sync(); });
      if (draft.items.length || draft.name) ctx.dirty();
      root.querySelector('[data-pick]').addEventListener('click', () => { sync(); ctx.dirty(false); ctx.go('pick/set'); });
      root.querySelector('[data-items]').addEventListener('click', event => {
        const button = event.target.closest('[data-remove]');
        if (!button) return;
        sync();
        draft.items.splice(Number(button.dataset.remove), 1);
        root.querySelector('[data-items]').innerHTML = items();
        sync();
      });
      root.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!await ctx.confirm('Usunąć zestaw?', '', 'Usuń')) return;
        ctx.drafts.set = null;
        ctx.commit(data => { byId(data.sets, existing.id).deleted = true; }, {then:'back', message:t.deleted});
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        sync();
        const name = draft.name.trim();
        showError(root, 'name', name ? '' : 'Wpisz nazwę');
        if (!name) return focusFirstError(root);
        if (!draft.items.length) { ctx.notify('Dodaj co najmniej jedną pozycję.'); return; }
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
    return rows.length ? rows.map(row => productRow(row, {go:`@pick:${row.id}`})).join('') : `<li class="empty">${query ? 'Nic nie znaleziono.' : 'Nie ma produktów.'} Zeskanuj kod albo dodaj nowy.</li>`;
  };
  return {
    title:target === 'dish' ? 'Dodaj składnik' : 'Dodaj pozycję',
    html:`${bar(target === 'dish' ? 'Dodaj składnik' : 'Dodaj pozycję')}
    <main><label class="search">${icon('search', '', 'color:var(--muted)')}<input type="search" placeholder="Szukaj produktu" aria-label="Szukaj produktu" value="${html(pickQuery)}" autocomplete="off">
      <button class="ib scan" data-scan aria-label="Skanuj kod">${icon('scan')}</button></label>
      <ul class="list" style="list-style:none;margin:0 -16px;padding:0;flex:1">${list()}</ul></main>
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
    html:`<div class="sheet-head"><h1 id="sheet-title" tabindex="-1">Woda</h1><span class="s n">${date === ctx.today ? 'dziś' : html(f.shortDate(date))} ${f.water(day.water)} z ${f.water(day.waterGoal)}</span></div>
      <div style="margin-top:16px">${chips('ml', amounts.map(ml => ({value:ml, label:f.water(ml)})), amounts.includes(last) ? last : null)}</div>
      <div style="margin-top:12px">${amountField('ml', String(last), 'ml', 'Ilość w mililitrach')}</div>
      <button class="main-btn" data-save style="margin-top:16px">Dodaj</button>
      ${rows.length ? `<p class="s" style="margin:20px 0 2px">${date === ctx.today ? 'Dziś' : 'Ten dzień'}</p>${rows.map(row => `<div style="display:flex;align-items:center;gap:12px;min-height:48px">
        <span class="s n" style="width:48px">${html(row.time)}</span><span class="t n grow">${f.water(row.ml)}</span>
        <button class="s" data-edit="${row.id}" style="min-height:44px;padding:0 6px">Zmień</button></div>`).join('')}` : ''}`,
    mount(root) {
      const input = root.querySelector('[name="ml"]');
      input.addEventListener('focus', () => input.select());
      bindChips(root, 'ml', value => { input.value = value; });
      input.addEventListener('input', () => {
        for (const chip of root.querySelectorAll('[data-chips="ml"] .chip')) chip.setAttribute('aria-pressed', String(chip.dataset.value === input.value.trim()));
      });
      root.querySelector('[data-save]').addEventListener('click', () => {
        const ml = Math.round(Number(String(input.value).replace(',', '.')));
        if (!(ml > 0 && ml <= 5000)) { input.focus(); ctx.notify('Wpisz ilość od 1 do 5000 ml.'); return; }
        ctx.commit(next => { next.water.push(record({date, time:date === ctx.today ? nowTime() : '12:00', ml})); }, {then:'back', message:`Dodano ${f.water(ml)}`});
      });
      for (const button of root.querySelectorAll('[data-edit]')) button.addEventListener('click', async () => {
        const row = byId(data.water, button.dataset.edit);
        const text = await ctx.ask('Zmień ilość', 'Mililitry (0 usuwa wpis)', String(row.ml), 'numeric');
        if (text == null) return;
        const ml = Math.round(Number(text.replace(',', '.')));
        if (!Number.isFinite(ml) || ml < 0 || ml > 5000) { ctx.notify('Wpisz ilość od 0 do 5000 ml.'); return; }
        ctx.commit(next => { const item = byId(next.water, row.id); if (ml === 0) item.deleted = true; else { item.ml = ml; touch(item); } }, {then:'stay', message:ml === 0 ? t.deleted : t.saved});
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
    html:`<h1 id="sheet-title" tabindex="-1">Ważenie</h1><p class="s">${todayRow ? 'Dzisiejsze ważenie – zapis je zastąpi.' : 'Najlepiej rano, przed jedzeniem.'}</p>
      <div style="margin-top:16px">${amountField('kg', last ? f.editable(last.kg) : '', 'kg', 'Waga w kilogramach')}</div>
      <button class="main-btn" data-save style="margin-top:16px">Zapisz</button>
      ${weights.length ? `<p class="s" style="margin:20px 0 2px">Ostatnie ważenia</p>${weights.slice(-5).reverse().map(row => `<div style="display:flex;align-items:center;gap:12px;min-height:48px">
        <span class="s n" style="width:56px">${html(f.shortDate(row.date))}</span><span class="t n grow">${f.kg(row.kg)}</span>
        <button class="s" data-remove="${row.id}" style="min-height:44px;padding:0 6px">Usuń</button></div>`).join('')}` : ''}`,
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
        if (live(data.weights).length <= 1) { ctx.notify('Zostaw co najmniej jedno ważenie – od niego liczy się cel.'); return; }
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
      style="border-radius:16px;min-height:64px;${key === config.activity ? 'background:var(--btn);color:var(--on-btn)' : ''}"><div class="grow"><div class="t b">${t.activity[key][0]}</div>
      <div class="s" style="color:inherit;opacity:.75">${t.activity[key][1]}</div></div></button>`).join('');
  return `<span class="subhead">O Tobie</span>
    ${chips('sex', [{value:'male', label:'Mężczyzna'}, {value:'female', label:'Kobieta'}], config.profile.sex, {seg:true})}
    <div class="grid2">${field('birth', 'Data urodzenia', config.profile.birth, {type:'date', inputmode:'none'})}${field('height', 'Wzrost (cm)', numberValue(config.profile.height))}</div>
    ${withWeight ? field('weight', 'Waga (kg)', numberValue(weight)) : ''}
    <span class="subhead">Aktywność (razem z treningami)</span>
    <div style="display:flex;flex-direction:column;gap:8px" data-activities>${activityOptions}</div>
    <p class="s">W razie wątpliwości wybierz niższą. Po kilku tygodniach Postępy pokażą, czy pasuje.</p>
    <span class="subhead">Plan</span>
    ${chips('direction', [{value:'lose', label:'Chudnę'}, {value:'keep', label:'Utrzymuję'}, {value:'gain', label:'Tyję'}], config.plan.direction, {seg:true})}
    <div data-rate ${config.plan.direction === 'keep' ? 'hidden' : ''}>${chips('rate', [0.25, 0.5, 0.75, 1].map(rate => ({value:rate, label:f.number(rate, 2) + ' kg/tydz.'})), config.plan.rate)}</div>`;
}

function readGoalFields(root, base, {withWeight = false} = {}) {
  const birth = root.querySelector('[name="birth"]').value;
  const okBirth = validDate(birth) && birth > '1900-01-01' && ageAt(birth, new Date().toISOString().slice(0, 10)) >= 14;
  showError(root, 'birth', okBirth ? '' : 'Wpisz datę urodzenia');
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
  if (!config.profile.birth || !config.profile.height || !weight) return '<p class="s">Uzupełnij dane, a policzę cel.</p>';
  const goal = goalFor(config, weight, today);
  const change = goal.change ? ` · ${goal.change > 0 ? '+' : '−'}${f.kcalNumber(Math.abs(goal.change))} na ${f.number(config.plan.rate, 2)} kg/tydz.` : '';
  return `<div class="s">Twój cel</div><div class="n b" style="font-size:40px;line-height:48px">${f.kcal(goal.goal)}</div>
    <div class="s n">Zapotrzebowanie ${f.kcalNumber(goal.tdee)}${change}${goal.floored ? ' · najniższy bezpieczny cel' : ''}${goal.manual ? ' · ustawiony ręcznie' : ''}</div>`;
}

export function goal(ctx) {
  const config = currentConfig(ctx.data) ?? defaultConfig();
  const weight = weightAt(ctx.data, ctx.today);
  return {
    title:'Cel', form:true,
    html:`${bar('Cel i profil')}<div class="form">${goalFields(config, weight)}
      <span class="subhead">Cel ręcznie (opcjonalnie)</span>
      ${field('manualGoal', 'kcal dziennie – puste = wyliczony', numberValue(config.manualGoal))}
      <section class="inv-card" data-preview>${goalPreview(config, weight, ctx.today)}</section>
      <p class="s">Zmiana działa od dziś. Wcześniejsze dni zostają liczone ze starym celem.</p>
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
    return `<div class="s">Przy celu ${f.kcal(goal.goal)}</div><div class="t n b" style="margin-top:4px">Białko ${targets.protein} g · Węglowodany ${targets.carbs} g · Tłuszcz ${targets.fat} g</div>`;
  };
  return {
    title:'Makro', form:true,
    html:`${bar('Makro')}<div class="form">
      ${field('protein', 'Białko (g na kg masy ciała)', numberValue(config.macros.proteinPerKg))}
      ${field('fat', 'Tłuszcz (% kalorii)', numberValue(config.macros.fatPercent))}
      <p class="s">Węglowodany to reszta kalorii.</p>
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
    title:'Woda', form:true,
    html:`${bar('Cel wody')}<div class="form">
      ${field('ml', 'Cel dzienny (ml) – puste = z wagi', numberValue(config.waterGoal), {inputmode:'numeric'})}
      <p class="s n">Z wagi: 35 ml na kg = ${f.water(auto)}</p>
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
  const onOff = (name, on) => chips(name, [{value:'on', label:'Włączone'}, {value:'off', label:'Wyłączone'}], on ? 'on' : 'off', {seg:true});
  const hours = Array.from({length:24}, (_, h) => ({value:h, label:String(h).padStart(2, '0') + ':00'}));
  const select = (name, options, value) => `<label class="field"><span>${name.label}</span><select name="${name.key}">${options.map(option =>
    `<option value="${option.value}" ${String(option.value) === String(value) ? 'selected' : ''}>${html(option.label)}</option>`).join('')}</select></label>`;
  return {
    title:'Przypomnienia', form:true,
    html:`${bar('Przypomnienia')}<div class="form">
      <p class="s" data-permission></p>
      <span class="subhead">Posiłki</span>${onOff('meals', config.meals.on)}
      <p class="s">Tylko gdy posiłek jest jeszcze pusty.</p>
      <div class="grid3">${field('breakfast', 'Śniadanie', config.meals.breakfast, {type:'time', inputmode:'none'})}${field('lunch', 'Obiad', config.meals.lunch, {type:'time', inputmode:'none'})}${field('dinner', 'Kolacja', config.meals.dinner, {type:'time', inputmode:'none'})}</div>
      <span class="subhead">Woda</span>${onOff('water', config.water.on)}
      <p class="s">Nie przychodzą, gdy cel wody na dziś jest osiągnięty.</p>
      <div class="grid3">${select({key:'from', label:'Od'}, hours, config.water.from)}${select({key:'to', label:'Do'}, hours, config.water.to)}
        ${select({key:'every', label:'Co'}, [1, 2, 3, 4].map(h => ({value:h, label:h + ' h'})), config.water.every)}</div>
      <span class="subhead">Ważenie</span>${onOff('weigh', config.weigh.on)}
      <div class="grid2">${select({key:'weekday', label:'Dzień'}, t.weekdays.map((day, i) => ({value:i + 1, label:day})), config.weigh.weekday)}${field('weighTime', 'Godzina', config.weigh.time, {type:'time', inputmode:'none'})}</div>
      <span class="subhead">Kopia danych co 30 dni</span>${onOff('backup', config.backup.on)}
      <div class="bottom"><button class="main-btn" data-save>Zapisz</button><button class="sec-btn" data-test>Wyślij próbne powiadomienie</button></div></div>`,
    async mount(root) {
      for (const name of ['meals', 'water', 'weigh', 'backup']) bindChips(root, name, () => ctx.dirty());
      root.addEventListener('input', () => ctx.dirty());
      const permission = await ctx.native.permissionState();
      const info = root.querySelector('[data-permission]');
      if (permission === 'unavailable') info.textContent = 'Powiadomienia działają w aplikacji na telefonie.';
      else if (permission !== 'granted') info.textContent = 'Telefon jeszcze nie pozwolił na powiadomienia – zapytam przy zapisie.';
      root.querySelector('[data-test]').addEventListener('click', async () => {
        if (await ctx.native.askPermission() === 'granted') ctx.native.testNotification();
        else ctx.notify('Zezwól na powiadomienia w ustawieniach telefonu.');
      });
      root.querySelector('[data-save]').addEventListener('click', async () => {
        const value = name => root.querySelector(`[name="${name}"]`).value;
        const from = Number(value('from')), to = Number(value('to'));
        if (from > to) { ctx.notify('Godzina „Od” musi być przed „Do”.'); return; }
        const next = {
          meals:{on:chipValue(root, 'meals') === 'on', breakfast:value('breakfast') || '09:00', lunch:value('lunch') || '14:00', dinner:value('dinner') || '19:00'},
          water:{on:chipValue(root, 'water') === 'on', from, to, every:Number(value('every'))},
          weigh:{on:chipValue(root, 'weigh') === 'on', weekday:Number(value('weekday')), time:value('weighTime') || '07:30'},
          backup:{on:chipValue(root, 'backup') === 'on'},
        };
        if (Object.values(next).some(item => item.on) && permission !== 'unavailable') await ctx.native.askPermission();
        ctx.commit(data => { data.settings[0].reminders = next; }, {then:'back'});
      });
    },
  };
}

// ───────────── Kreator pierwszego uruchomienia ─────────────
export function welcome(ctx) {
  const config = defaultConfig();
  return {
    title:'Witaj', form:false,
    html:`<header class="top"><div class="grow"><div class="s">Kalorio</div><h1 tabindex="-1">Zaczynamy</h1></div></header>
    <div class="form"><p class="t">Kilka danych, żeby policzyć Twój cel. Wszystko zostaje w telefonie.</p>
      ${goalFields(config, null, {withWeight:true})}
      <section class="inv-card" data-preview>${goalPreview(config, null, ctx.today)}</section>
      <div class="bottom"><button class="main-btn" data-save>Zaczynam</button>
      <label class="sec-btn">Mam kopię danych – wczytaj<input type="file" accept="application/json,.json" data-import hidden></label></div></div>`,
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
        }, {then:() => ctx.tab('today'), message:'Gotowe. Smacznego!', undo:false});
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
