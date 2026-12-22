// Dane dla widżetów na ekranie głównym (Android). Czyste funkcje, bez DOM.
// Widżet nie widzi bazy aplikacji, więc po każdym zapisie dostaje gotowe teksty na dziś i kolejne dni.
// Kolejne dni: nic nie zjedzone (wpisów w przyszłości nie ma), cel z ustawień – widżet po północy
// pokazuje właściwy dzień nawet wtedy, gdy aplikacja nie była otwierana.
import {addDays, dayBalance} from './calc.js';
import {daySummary} from './model.js';
import * as f from '../ui/format.js';

export const WIDGET_DAYS = 14;

export function widgetDay(data, date) {
  const day = daySummary(data, date);
  const goal = day.goal?.goal ?? 0;
  const eaten = day.total.kcal;
  const water = f.water(day.water) + ' z ' + f.water(day.waterGoal);
  const waterFraction = day.waterGoal ? Math.min(1, day.water / day.waterGoal) : 0;
  if (!goal) {
    return {date, big:'–', unit:'brak celu', goal:'Ustaw cel w aplikacji', fraction:0, over:false,
      water, waterNow:f.water(day.water), waterOf:'z ' + f.water(day.waterGoal), waterFraction, label:'Kalorio. Cel nie jest ustawiony. Woda ' + water + '.'};
  }
  const balance = dayBalance(goal, eaten);
  const big = f.kcalNumber(balance.shown);
  const unit = balance.over ? 'kcal ponad cel' : 'kcal zostało';
  return {
    date, big, unit, goal:'Cel dzienny ' + f.kcal(goal),
    fraction:Math.max(0, Math.min(1, eaten / goal)), over:balance.over, water, waterNow:f.water(day.water), waterOf:'z ' + f.water(day.waterGoal), waterFraction,
    label:'Kalorio. ' + big + ' ' + unit + ', cel dzienny ' + f.kcal(goal) + '. Woda ' + water + '.',
  };
}

export function widgetSnapshot(data, today) {
  return {v:1, days:Array.from({length:WIDGET_DAYS}, (_, i) => widgetDay(data, addDays(today, i)))};
}
