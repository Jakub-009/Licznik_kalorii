// Plan przypomnień na 14 dni (specyfikacja 4.10). Układany od nowa po każdym zapisie i otwarciu aplikacji.
// Warunki („pusty posiłek”, „cel wody osiągnięty”, „ważenie w tym tygodniu”) sprawdzane dla dzisiejszego dnia / tygodnia.
import {addDays, weekStart} from './calc.js';
import {daySummary, live, settingsOf} from './model.js';

const HORIZON = 14;
const MEAL_LABEL = {breakfast:'Śniadanie', lunch:'Obiad', dinner:'Kolacja'};

function localDate(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm || 0, 0, 0);
}
const hourText = hour => String(hour).padStart(2, '0') + ':00';

export function reminderPlan(data, today, now = new Date()) {
  const settings = settingsOf(data);
  const config = settings.reminders;
  if (!settings.history?.length) return [];
  const plan = [];
  const add = (index, slot, date, time, body, route) => {
    const at = localDate(date, time);
    if (at <= now) return;
    plan.push({id:1000 + index * 100 + slot, at, title:'Kalorio', body, route});
  };
  const todaySummary = daySummary(data, today);
  const weighedWeeks = new Set(live(data.weights).map(row => weekStart(row.date)));
  const used = live(data.food).length + live(data.water).length + live(data.weights).length > 0;
  const backupBase = settings.lastExport ?? settings.createdAt?.slice(0, 10) ?? today;

  for (let index = 0; index < HORIZON; index += 1) {
    const date = addDays(today, index);
    const isToday = index === 0;
    if (config.meals.on) {
      ['breakfast', 'lunch', 'dinner'].forEach((meal, i) => {
        if (isToday && todaySummary.meals[meal].length) return;
        add(index, 1 + i, date, config.meals[meal], MEAL_LABEL[meal] + ': wpisz, co jesz.', `add/${meal}/${date}`);
      });
    }
    if (config.water.on && !(isToday && todaySummary.water >= todaySummary.waterGoal)) {
      for (let hour = config.water.from; hour <= config.water.to; hour += Math.max(1, config.water.every)) {
        add(index, 10 + hour, date, hourText(hour), 'Czas na wodę.', `water/${date}`);
      }
    }
    const weekday = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7 + 1; // 1 = poniedziałek
    if (config.weigh.on && weekday === config.weigh.weekday && !weighedWeeks.has(weekStart(date))) {
      add(index, 50, date, config.weigh.time, 'Zważ się – waga z tego tygodnia.', 'weigh');
    }
    if (config.backup.on && used && date >= backupBase) {
      const passed = Math.round((Date.parse(date) - Date.parse(backupBase)) / 86400000);
      if (passed > 0 && passed % 30 === 0) add(index, 60, date, '19:00', 'Zrób kopię danych.', 'settings');
    }
  }
  return plan.sort((a, b) => a.at - b.at);
}
