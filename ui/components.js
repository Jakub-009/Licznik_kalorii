// Powtarzalne kawałki ekranów.
import {icon} from './icons.js';
import {editable, number} from './format.js';
import {parseNumber} from '../src/calc.js';

const escapes = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
export const html = value => String(value ?? '').replace(/[&<>"']/g, char => escapes[char]);

// Górny pasek formularza: × (albo ←), tytuł, opcjonalnie przyciski po prawej.
export function bar(title, {close = 'x', right = ''} = {}) {
  return `<header class="bar"><button class="ib" data-back aria-label="${close === 'x' ? 'Zamknij' : 'Wróć'}">${icon(close === 'x' ? 'x' : 'back')}</button>
    <h1 tabindex="-1">${html(title)}</h1>${right}</header>`;
}

export function field(name, label, value = '', {inputmode = 'decimal', big = false, placeholder = '', maxlength = 80, type = 'text', extra = ''} = {}) {
  return `<label class="field${big ? ' big' : ''}" data-field="${name}"><span>${html(label)}</span>
    <input name="${name}" type="${type}" value="${html(value)}" inputmode="${inputmode}" placeholder="${html(placeholder)}" maxlength="${maxlength}" autocomplete="off" ${extra}>
    <span class="err" hidden></span></label>`;
}

export const numberValue = value => value == null || !Number.isFinite(value) ? '' : editable(value, 1);

export function amountField(name, value, unit, label) {
  return `<label class="amount"><input name="${name}" value="${html(value)}" inputmode="decimal" aria-label="${html(label)}" autocomplete="off" class="n"><span>${html(unit)}</span></label>`;
}

export function chips(name, options, selected, {seg = false} = {}) {
  return `<div class="${seg ? 'seg' : 'chips'}" role="group" data-chips="${name}">${options.map(option =>
    `<button type="button" class="chip" data-value="${html(option.value)}" aria-pressed="${String(option.value) === String(selected)}">${html(option.label)}</button>`).join('')}</div>`;
}

// Obsługa grupy chipów: kliknięcie zaznacza jeden i wywołuje onChange(value).
export function bindChips(root, name, onChange) {
  const group = root.querySelector(`[data-chips="${name}"]`);
  group?.addEventListener('click', event => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    for (const other of group.querySelectorAll('.chip')) other.setAttribute('aria-pressed', String(other === chip));
    onChange(chip.dataset.value);
  });
}
export const chipValue = (root, name) => root.querySelector(`[data-chips="${name}"] .chip[aria-pressed="true"]`)?.dataset.value ?? null;

// Odczyt liczby z pola; błąd pokazany pod polem. required: pusty = błąd.
export function readNumber(root, name, {required = false, min = 0, max = 1e6, positive = false} = {}) {
  const input = root.querySelector(`[name="${name}"]`);
  const value = parseNumber(input?.value);
  let error = '';
  if (value == null) error = required ? 'Wpisz wartość' : '';
  else if (!Number.isFinite(value)) error = 'Wpisz liczbę';
  else if (value < min || value > max || (positive && value <= 0)) error = rangeText(min, max, positive);
  showError(root, name, error);
  return error ? undefined : value;
}

// Błąd zakresu z prawdziwymi granicami: „Wpisz od 120 do 250”, „Wpisz liczbę większą niż 0”.
export function rangeText(min, max, positive = false) {
  const open = max >= 1e6; // bez górnej granicy
  if (positive && min <= 0) return open ? 'Wpisz liczbę większą niż 0' : `Wpisz liczbę większą niż 0, najwyżej ${number(max, 2)}`;
  return open ? `Wpisz co najmniej ${number(min, 2)}` : `Wpisz od ${number(min, 2)} do ${number(max, 2)}`;
}

export function showError(root, name, message) {
  const wrap = root.querySelector(`[data-field="${name}"]`);
  if (!wrap) return;
  wrap.classList.toggle('invalid', Boolean(message));
  const err = wrap.querySelector('.err');
  if (err) { err.hidden = !message; err.textContent = message; }
}

export function focusFirstError(root) {
  root.querySelector('.invalid input')?.focus();
}

export const progressBar = (fraction, cls = 'progress') => `<div class="${cls}"><i style="width:${Math.max(0, Math.min(100, fraction * 100)).toFixed(1)}%"></i></div>`;

// Długie przytrzymanie (menu posiłku).
export function onHold(element, callback, ms = 500) {
  let holdTimer;
  let last = 0;
  const original = callback;
  // Na Androidzie długie przytrzymanie wywołuje też „contextmenu” – menu otwieramy tylko raz.
  callback = () => { if (Date.now() - last < 1200) return; last = Date.now(); original(); };
  const cancel = () => clearTimeout(holdTimer);
  element.addEventListener('pointerdown', event => {
    if (event.target.closest('button')) return;
    holdTimer = setTimeout(() => callback(), ms);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'pointermove']) element.addEventListener(type, type === 'pointermove'
    ? event => { if (Math.abs(event.movementX) + Math.abs(event.movementY) > 6) cancel(); } : cancel);
  element.addEventListener('contextmenu', event => { event.preventDefault(); cancel(); callback(); });
}
