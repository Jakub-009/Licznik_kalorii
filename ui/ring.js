// Pierścień dnia: na zewnątrz kalorie, w środku woda. Ten sam wzór rysuje widżet (KalorioWidgets.java).
// Zasada ruchu: rusza się tylko to, co się zmieniło. Jedzenie – pierścień i liczba, woda – tylko woda.
import {iconPaths} from './icons.js';
import * as f from './format.js';
import {dayBalance} from '../src/calc.js';

const RADIUS = 79;
const LENGTH = 2 * Math.PI * RADIUS;
const GLOBE = 124;
const REST = 2; // lekka, nieruchoma fala

export function ringMarkup() {
  const circle = cls => `<circle class="${cls}" cx="92" cy="92" r="${RADIUS}"/>`;
  return `<div class="ring" aria-hidden="true"><svg viewBox="0 0 184 184">${circle('ring-track')}<g data-parts></g>${circle('ring-main')}
      <g class="ring-flame" transform="translate(85.4 6.2) scale(.55)">${iconPaths('flame')}</g></svg>
    <div class="globe"><svg viewBox="0 0 ${GLOBE} ${GLOBE}" preserveAspectRatio="none"><path class="wave back"/><path class="wave"/></svg></div>
    <div class="globe-text"><span class="n" data-water></span><small class="n" data-water-goal></small></div></div>`;
}

const clamp = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const share = (value, goal) => goal > 0 ? value / goal : 0;

function arc(circle, from, to) {
  const length = Math.max(0.01, (clamp(to) - clamp(from)) * LENGTH);
  circle.setAttribute('stroke-dasharray', `${length.toFixed(2)} ${(LENGTH + 1).toFixed(2)}`);
  circle.setAttribute('transform', `rotate(${(-90 + 360 * clamp(from)).toFixed(2)} 92 92)`);
}

function wavePath(fraction, amplitude, phase) {
  const level = GLOBE * (1 - clamp(fraction));
  // Pusto i pełno: bez fali wystającej z dna albo spod góry.
  const height = amplitude * Math.min(1, clamp(fraction) * 12, (1 - clamp(fraction)) * 12 + 0.15);
  let path = `M0 ${GLOBE}`;
  for (let i = 0; i <= 20; i += 1) path += `L${(i * GLOBE / 20).toFixed(1)} ${(level + height * Math.sin(i / 20 * 7 + phase)).toFixed(1)}`;
  return path + `L${GLOBE} ${GLOBE}Z`;
}

// Rysuje stan. eaten, water: wartości pokazane teraz; cover: dokąd sięga limonka; parts: nowe kawałki w kolorach posiłków.
function draw(root, {goal, waterGoal, eaten, water, ring = eaten, cover = null, parts = [], phase = 0, amplitude = REST, bump = 0}) {
  const balance = dayBalance(goal, eaten);
  root.classList.toggle('over', balance.over);
  root.querySelector('[data-left]').textContent = goal ? f.kcalNumber(balance.shown) : '–';
  root.querySelector('[data-left-label]').textContent = goal ? (balance.over ? 'kcal ponad cel' : 'kcal zostało') : 'brak celu';
  root.querySelector('[data-eaten]').textContent = `${f.kcalNumber(eaten)} z ${f.kcalNumber(goal)}`;
  const main = root.querySelector('.ring-main');
  arc(main, 0, cover ?? share(ring, goal));
  const box = root.querySelector('[data-parts]');
  if (box.childElementCount !== parts.length) {
    box.innerHTML = parts.map(part => `<circle class="ring-main" cx="92" cy="92" r="${RADIUS}" style="stroke:${part.color}"/>`).join('');
  }
  parts.forEach((part, i) => arc(box.children[i], part.from, Math.min(part.to, Math.max(part.from, share(ring, goal)))));
  root.style.setProperty('--ring-width', 17 + bump);
  const level = share(water, waterGoal);
  const [back, front] = root.querySelectorAll('.wave');
  back.setAttribute('d', wavePath(level > 0 ? level + 0.02 : 0, amplitude, phase + 2.4));
  front.setAttribute('d', wavePath(level, amplitude, phase));
  root.querySelector('[data-water]').textContent = f.water(water);
  root.querySelector('[data-water-goal]').textContent = 'z ' + f.water(waterGoal);
}

const easeOut = k => 1 - (1 - k) ** 4;
const spring = k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // lekko przelatuje i wraca
const smooth = k => k * k * (3 - 2 * k);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ostatnio pokazany stan ekranu Dziś (żywy: zmienia się w trakcie animacji).
let shown = null;
let frame = 0;

// Animacja od zera tylko przy pierwszym otwarciu danego dnia – codziennie raz, nie przy każdym wejściu.
function firstToday(date) {
  try {
    if (localStorage.getItem('kalorio-intro') === date) return false;
    localStorage.setItem('kalorio-intro', date);
    return true;
  } catch { return false; }
}

// Co przybyło w posiłkach. Kolorowe kawałki tylko przy czystym dodaniu (nie przy usuwaniu i zmianie dnia).
export function addedMeals(before, after) {
  const added = [];
  for (const meal of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const change = (after[meal] ?? 0) - (before[meal] ?? 0);
    if (change < -0.01) return [];
    if (change > 0.01) added.push({meal, kcal:change});
  }
  return added;
}

// next: {date, goal, waterGoal, eaten, water, meals:{posiłek: kcal}, macros:[ułamki]}
// active: ekran jest na wierzchu. Schowany panel pokazuje ostatni widziany stan, a animacja rusza po wejściu.
export function showDay(root, next, {active, isToday}) {
  if (!active) {
    draw(root, shown?.date === next.date ? {...next, eaten:shown.eaten, water:shown.water} : next);
    return [];
  }
  cancelAnimationFrame(frame);
  let before = shown;
  if (!before && isToday && firstToday(next.date)) before = {date:null, eaten:0, water:0, meals:{}, macros:[0, 0, 0]};
  if (!before || reduced()) {
    shown = {...next};
    draw(root, next);
    return [];
  }
  const sameDay = before.date === next.date;
  const added = sameDay ? addedMeals(before.meals, next.meals) : [];
  const from = {eaten:before.eaten, water:before.water};
  const foodChange = Math.abs(from.eaten - next.eaten) > 0.01;
  const waterChange = Math.abs(from.water - next.water) > 0.01;
  // Paski makroskładników przesuwa CSS (transition).
  const bars = root.closest('main').querySelectorAll('.macro i');
  bars.forEach((bar, i) => { bar.style.transition = 'none'; bar.style.width = (before.macros[i] ?? 0) * 100 + '%'; });
  if (bars.length) void bars[0].offsetWidth;
  bars.forEach((bar, i) => { bar.style.transition = ''; bar.style.width = next.macros[i] * 100 + '%'; });
  shown = {...next, eaten:from.eaten, water:from.water};
  if (!foodChange && !waterChange) { shown = {...next}; draw(root, next); return []; }

  let at = share(from.eaten, next.goal);
  const start = at;
  const parts = added.map(item => {
    const part = {from:at, to:at + share(item.kcal, next.goal), color:`var(--m-${item.meal})`};
    at = part.to;
    return part;
  }).reverse(); // wcześniejszy kawałek na wierzchu: zaokrąglony koniec przykrywa następny
  const total = waterChange ? 2600 : parts.length ? 1950 : 900;
  let begin = null;
  const step = now => {
    if (!root.isConnected) return;
    begin ??= now;
    const time = now - begin;
    const done = time >= total;
    const k = Math.min(1, time / 850);
    const mix = (a, b, ease) => a + (b - a) * ease(k);
    const eaten = foodChange && k < 1 ? mix(from.eaten, next.eaten, easeOut) : next.eaten;
    const water = waterChange && k < 1 ? mix(from.water, next.water, easeOut) : next.water;
    const sweep = smooth(clamp((time - 1050) / 850));
    const calm = clamp(1 - time / 2600) ** 2;
    shown.eaten = eaten;
    shown.water = water;
    draw(root, {
      ...next, eaten, water:k < 1 && waterChange ? Math.round(water / 10) * 10 : water,
      ring:foodChange && k < 1 ? mix(from.eaten, next.eaten, spring) : next.eaten,
      parts:done ? [] : parts,
      // Limonka nachodzi na nowy kawałek od starego końca – kolory się nie mieszają.
      cover:parts.length && !done ? start + (share(next.eaten, next.goal) - start) * sweep : null,
      phase:waterChange ? -15 * calm : 0,
      amplitude:waterChange ? REST + 7 * calm : REST,
      bump:foodChange ? Math.sin(Math.min(1, time / 800) * Math.PI) * 3 : 0,
    });
    if (!done) frame = requestAnimationFrame(step);
  };
  draw(root, {...next, eaten:from.eaten, water:from.water, cover:parts.length ? start : null});
  frame = requestAnimationFrame(step);
  return added.map(item => item.meal);
}
