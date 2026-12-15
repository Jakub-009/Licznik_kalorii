// Plan przypomnień na 14 dni (specyfikacja 4.10). Układany od nowa po każdym zapisie i otwarciu aplikacji.
// Warunki („nic nie wpisano od 4 godzin”, „cel wody osiągnięty”, „ważenie w tym tygodniu”) sprawdzane dla dzisiejszego dnia / tygodnia.
import {addDays, clockText, isoDate, legacyTime, minutesOf, timeFromMinutes, weekStart} from './calc.js';
import {daySummary, live, settingsOf} from './model.js';
import {water as waterText, shortDate} from '../ui/format.js';

const HORIZON = 14;

function localDate(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm || 0, 0, 0);
}
const hourText = hour => String(hour).padStart(2, '0') + ':00';

// Godziny przypomnień o jedzeniu w jednym dniu: co „gap” godzin od początku okna albo od ostatniego wpisu, najpóźniej „to”.
export function foodReminderTimes({from, to, gap}, lastEntry = null) {
  const start = Math.max(from * 60, lastEntry ? minutesOf(lastEntry) : 0);
  const times = [];
  for (let at = start + gap * 60; at <= to * 60; at += gap * 60) times.push(timeFromMinutes(at));
  return times;
}

// Najpóźniejszy wpis dnia: godzina jedzenia albo godzina dodania wpisu (dzisiaj), co później.
function lastFoodTime(rows, today) {
  let last = null;
  for (const row of rows) {
    const created = new Date(row.createdAt);
    for (const time of [legacyTime(row), isoDate(created) === today ? clockText(created) : null]) {
      if (time && (!last || time > last)) last = time;
    }
  }
  return last;
}

export function reminderPlan(data, today, now = new Date()) {
  const settings = settingsOf(data);
  const config = settings.reminders;
  if (!settings.history?.length) return [];
  const plan = [];
  // Tytuł mówi, co się dzieje (bez nazwy aplikacji – Android pokazuje ją sam), treść – stan.
  const add = (index, slot, date, time, title, body, route) => {
    const at = localDate(date, time);
    if (at <= now) return;
    plan.push({id:1000 + index * 100 + slot, at, title, body, route});
  };
  const todaySummary = daySummary(data, today);
  const weighedWeeks = new Set(live(data.weights).map(row => weekStart(row.date)));
  const used = live(data.food).length + live(data.water).length + live(data.weights).length > 0;
  const backupBase = settings.lastExport ?? settings.createdAt?.slice(0, 10) ?? today;
  const lastToday = lastFoodTime(todaySummary.entries, today);

  for (let index = 0; index < HORIZON; index += 1) {
    const date = addDays(today, index);
    const isToday = index === 0;
    if (config.meals.on) {
      // Dziś stan jest znany (godzina ostatniego wpisu). Na kolejne dni bez przewidywania – plan i tak układa się od nowa po każdym zapisie.
      const body = !isToday ? 'Dodaj posiłek, jeśli jeszcze go nie ma w dzienniku.' : lastToday ? `Ostatni wpis: ${lastToday}.` : 'Nie ma dziś wpisów.';
      foodReminderTimes(config.meals, isToday ? lastToday : null).slice(0, 9).forEach((time, i) => {
        add(index, 1 + i, date, time, 'Uzupełnij dziennik', body, 'add/' + date);
      });
    }
    if (config.water.on && !(isToday && todaySummary.water >= todaySummary.waterGoal)) {
      const body = isToday ? `Dziś: ${waterText(todaySummary.water)} z ${waterText(todaySummary.waterGoal)}.` : '';
      for (let hour = config.water.from; hour <= config.water.to; hour += Math.max(1, config.water.every)) {
        add(index, 10 + hour, date, hourText(hour), 'Pora na wodę', body, `water/${date}`);
      }
    }
    const weekday = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7 + 1; // 1 = poniedziałek
    if (config.weigh.on && weekday === config.weigh.weekday && !weighedWeeks.has(weekStart(date))) {
      add(index, 50, date, config.weigh.time, 'Pora na ważenie', 'Dodaj ważenie w dzienniku.', 'weigh');
    }
    if (config.backup.on && used && date >= backupBase) {
      const passed = Math.round((Date.parse(date) - Date.parse(backupBase)) / 86400000);
      if (passed > 0 && passed % 30 === 0) {
        add(index, 60, date, '19:00', 'Zrób kopię zapasową', settings.lastExport ? `Ostatni eksport: ${shortDate(settings.lastExport)}.` : 'Brak eksportu kopii.', 'backup');
      }
    }
  }
  return plan.sort((a, b) => a.at - b.at);
}
