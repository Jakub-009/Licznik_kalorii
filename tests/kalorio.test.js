// Przykłady testowe ze specyfikacji funkcjonalnej (sekcja 8). Uruchomienie: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/calc.js';
import * as m from '../src/model.js';
import * as f from '../ui/format.js';
import * as r from '../src/reminders.js';
import {emptyData, normalizeData} from '../src/db.js';
import {decodeBackup, encodeBackup} from '../src/backup.js';
import {widgetSnapshot} from '../src/widget.js';

const near = (actual, expected, digits = 6) => assert.ok(Math.abs(actual - expected) < 10 ** -digits, `${actual} ≠ ${expected}`);
const profile = {sex:'male', birth:'1991-06-01', height:196};
const config = {from:'2026-01-01', profile, activity:'light', plan:{direction:'lose', rate:0.5}, manualGoal:null, macros:{proteinPerKg:1.6, fatPercent:30}, waterGoal:null};

test('1–4: BMR, TDEE, zmiana dzienna, cel', () => {
  assert.equal(c.ageAt(profile.birth, '2026-12-08'), 35);
  assert.equal(c.bmr({sex:'male', weight:95, height:196, age:35}), 2005);
  const goal = c.goalFor(config, 95, '2026-12-08');
  assert.equal(goal.tdee, 2760);
  assert.equal(goal.change, -550);
  assert.equal(goal.goal, 2210);
  assert.equal(goal.floored, false);
});

test('wiek liczony w dniu urodzin', () => {
  assert.equal(c.ageAt('1991-12-09', '2026-12-08'), 34);
  assert.equal(c.ageAt('1991-12-08', '2026-12-08'), 35);
});

test('5: najniższy bezpieczny cel', () => {
  const woman = {profile:{sex:'female', birth:'1996-01-01', height:160}, activity:'low', plan:{direction:'lose', rate:0.75}, manualGoal:null};
  const goal = c.goalFor(woman, 55, '2026-12-08');
  assert.equal(goal.bmr, 1239);
  assert.equal(goal.tdee, 1490);
  assert.equal(goal.change, -830);
  assert.equal(goal.goal, 1200);
  assert.equal(goal.floored, true);
});

test('cel ręczny i utrzymanie wagi', () => {
  assert.equal(c.goalFor({...config, manualGoal:2000}, 95, '2026-12-08').goal, 2000);
  assert.equal(c.goalFor({...config, plan:{direction:'keep', rate:0}}, 95, '2026-12-08').goal, 2760);
  assert.equal(c.goalFor({...config, plan:{direction:'gain', rate:0.25}}, 95, '2026-12-08').goal, 2760 + 280);
});

test('6–7: wpis i suma bez zaokrągleń', () => {
  const skyr = {quick:false, amount:150, per100:{kcal:63, protein:11, carbs:4, fat:0}};
  const values = c.entryValues(skyr);
  near(values.kcal, 94.5);
  near(values.protein, 16.5);
  near(values.carbs, 6);
  assert.equal(f.kcal(values.kcal), '95 kcal');
  const sum = c.sumEntries([skyr, skyr, skyr]);
  near(sum.kcal, 283.5);
  assert.equal(f.kcal(sum.kcal), '284 kcal');
});

test('8: cel po nowym ważeniu', () => {
  const goal = c.goalFor(config, 93, '2026-12-08');
  assert.equal(goal.bmr, 1985);
  assert.equal(goal.tdee, 2730);
  assert.equal(goal.goal, 2180);
});

test('9–10: zostało i ponad limit', () => {
  assert.deepEqual(c.dayBalance(2210, 1700), {left:510, over:false, shown:510});
  assert.deepEqual(c.dayBalance(2210, 2300), {left:-90, over:true, shown:90});
});

test('11: makro', () => {
  assert.deepEqual(c.macroTargets(2210, 95, {proteinPerKg:1.6, fatPercent:30}), {protein:152, fat:74, carbs:234});
});

test('12: woda', () => {
  assert.equal(c.waterGoal(95), 3250);
  assert.equal(f.water(3250), '3,25 l');
  assert.equal(f.water(750), '750 ml');
  assert.equal(f.water(1500), '1,5 l');
});

test('13: kJ → kcal z Open Food Facts', () => {
  const product = c.fromOpenFoodFacts({status:1, product:{product_name:'Test', nutriments:{'energy-kj_100g':1046}}}, '590');
  near(product.per100.kcal, 250, 3);
  assert.equal(product.per100.protein, null);
});

test('Open Food Facts: nazwa, marka, jednostka, porcja', () => {
  const product = c.fromOpenFoodFacts({status:1, product:{product_name:'Jogurt', product_name_pl:'Jogurt grecki', brands:'Mlekovita, Inna',
    quantity:'400 g', serving_quantity:'150', serving_size:'1 kubek (150 g)', nutriments:{'energy-kcal_100g':122, proteins_100g:4.5, carbohydrates_100g:'3,9', fat_100g:10}}}, '5900512000000');
  assert.equal(product.name, 'Jogurt grecki');
  assert.equal(product.brand, 'Mlekovita');
  assert.equal(product.unit, 'g');
  assert.deepEqual(product.per100, {kcal:122, protein:4.5, carbs:3.9, fat:10});
  assert.deepEqual(product.portion, {name:'1 kubek', size:150});
  assert.equal(c.fromOpenFoodFacts({status:1, product:{product_name:'Mleko', quantity:'1 l', nutriments:{}}}, '1').unit, 'ml');
  assert.equal(c.fromOpenFoodFacts({status:0}, '1'), null);
});

test('14: podpowiedź „Sprawdź wartości”', () => {
  assert.equal(c.suspiciousValues({kcal:100, protein:20, carbs:20, fat:10}), true);
  assert.equal(c.suspiciousValues({kcal:122, protein:4.5, carbs:3.9, fat:10}), false);
  assert.equal(c.suspiciousValues({kcal:122, protein:4.5, carbs:3.9, fat:1}), true);
  assert.equal(c.suspiciousValues({kcal:122, protein:null, carbs:3.9, fat:1}), false);
});

test('15–16: tydzień – tylko zakończone dni z wpisami', () => {
  const days = new Map();
  const start = '2026-11-30';
  const eaten = [2000, 1900, null, 1700, 2300, 1800, null];
  eaten.forEach((value, i) => { if (value != null) days.set(c.addDays(start, i), {eaten:value, goal:2210, tdee:2760}); });
  const week = c.weekSummary(start, days, '2026-12-08');
  assert.equal(week.logged, 5);
  assert.equal(week.finished, 7);
  assert.equal(week.balance, 1350);
  assert.equal(week.average, 1940);
  // bieżący tydzień: dzisiejszy, niedokończony dzień się nie liczy
  days.set('2026-12-07', {eaten:2000, goal:2210, tdee:2760});
  days.set('2026-12-08', {eaten:500, goal:2210, tdee:2760});
  const current = c.weekSummary('2026-12-07', days, '2026-12-08');
  assert.equal(current.finished, 1);
  assert.equal(current.balance, 210);
});

test('17: tempo z bilansu', () => {
  const days = new Map();
  for (let i = 1; i <= 14; i += 1) days.set(c.addDays('2026-12-08', -i), {eaten:2210, goal:2210, tdee:2760});
  days.set('2026-12-08', {eaten:0, goal:2210, tdee:2760}); // dzisiaj się nie liczy
  near(c.balanceChange14(days, '2026-12-08').kg, -1.0);
});

test('18: trend wagi', () => {
  const weights = [{date:'2026-12-02', kg:95.0}, {date:'2026-12-05', kg:94.6}, {date:'2026-12-08', kg:94.8}, {date:'2026-11-20', kg:99}];
  near(c.trendAt(weights, '2026-12-08'), 94.8);
  assert.equal(c.trendAt(weights, '2026-11-15'), null);
  near(c.weightChange14(weights, '2026-12-08'), 94.8 - 99);
  assert.equal(c.weightChange14(weights, '2026-12-01'), null);
});

test('19: wpis zamraża wartości produktu', () => {
  const product = {id:'p', name:'Skyr', unit:'g', per100:{kcal:63, protein:11, carbs:4, fat:0}};
  const entry = m.entryFromProduct(product, 150, '08:10', '2026-12-08');
  product.per100.kcal = 100;
  near(c.entryValues(entry).kcal, 94.5);
});

const row = (fields, i = 0) => ({id:'id' + Math.random(), createdAt:'2026-12-0' + (i % 9 + 1) + 'T10:00:00.000Z', deleted:false, ...fields});

test('20: kopiuj z innego dnia – wcześniejsze dni z wpisami, od najnowszego', () => {
  const data = {food:[
    row({date:'2026-12-06', time:'08:00', amount:60, per100:{kcal:372}}),
    row({date:'2026-12-06', time:'08:00', amount:150, per100:{kcal:63}}),
    row({date:'2026-12-04', time:'13:00', amount:200, per100:{kcal:99}}),
    row({date:'2026-12-08', time:'09:00', amount:100, per100:{kcal:50}}),
  ]};
  const sources = m.copySources(data, '2026-12-08');
  assert.deepEqual(sources.map(item => item.date), ['2026-12-06', '2026-12-04']);
  assert.equal(sources[0].rows.length, 2);
  near(sources[0].kcal, 223.2 + 94.5);
  assert.deepEqual(m.copySources({food:[]}, '2026-12-08'), []);
});

test('21: przelicznik „Wartości na”', () => {
  const per100 = c.per100FromAmount({kcal:180, protein:5.4, carbs:null, fat:null}, 72);
  near(per100.kcal, 250);
  near(per100.protein, 7.5);
  assert.equal(per100.carbs, null);
  assert.throws(() => c.per100FromAmount({kcal:1}, 0));
});

test('22: danie z ważeniem i bez', () => {
  const ingredients = [
    {amount:200, per100:{kcal:340, protein:10, carbs:71, fat:1.2}},
    {amount:500, per100:{kcal:50, protein:3.4, carbs:4.8, fat:2}},
    {amount:120, per100:{kcal:139, protein:12.5, carbs:0.7, fat:9.7}},
    {amount:20, per100:{kcal:884, protein:0, carbs:0, fat:100}},
  ];
  const weighed = c.dishPer100(ingredients, 680);
  near(weighed.total.kcal, 1273.6);
  near(weighed.per100.kcal, 187.2941, 3);
  near(weighed.per100.protein, 7.647, 2);
  near(weighed.per100.carbs, 24.535, 2);
  near(weighed.per100.fat, 6.476, 2);
  assert.equal(f.kcal(weighed.per100.kcal * 0.72), '135 kcal');
  const raw = c.dishPer100(ingredients, null);
  assert.equal(raw.mass, 840);
  assert.equal(raw.weighed, false);
  assert.equal(f.kcal(raw.per100.kcal * 0.72), '109 kcal');
  const incomplete = c.dishPer100([...ingredients, {amount:10, per100:{kcal:400, protein:null, carbs:null, fat:null}}], 680);
  assert.equal(incomplete.per100.protein, null);
  assert.equal(incomplete.missingMacros, 1);
});

test('23: zmiana dania nie zmienia wpisu', () => {
  const dish = {id:'d', name:'Naleśniki', unit:'g', per100:{kcal:187.3, protein:7.6, carbs:24.5, fat:6.5}};
  const entry = m.entryFromProduct(dish, 72, '13:30', '2026-12-08');
  dish.per100 = {kcal:150, protein:6, carbs:20, fat:5};
  near(c.entryValues(entry).kcal, 134.856);
});

test('historia celu: zmiana planu nie przelicza przeszłości', () => {
  const data = {
    settings:[{history:[config, {...config, from:'2026-12-08', plan:{direction:'keep', rate:0}}]}],
    weights:[row({date:'2026-12-01', kg:95})], food:[], water:[],
  };
  assert.equal(m.goalAt(data, '2026-12-07').goal, 2210);
  assert.equal(m.goalAt(data, '2026-12-08').goal, 2760);
  assert.equal(m.weightAt(data, '2026-11-01'), 95); // przed pierwszym ważeniem – pierwsze
});

test('najczęstsze ilości wody', () => {
  const data = {water:[row({date:'2026-12-08', ml:330}), row({date:'2026-12-07', ml:330}), row({date:'2026-12-07', ml:420})]};
  assert.deepEqual(m.frequentWater(data, '2026-12-08'), [200, 330, 420, 500]);
});

test('1.1: godzina wpisu – stare wpisy dostają godzinę z chwili dodania albo z posiłku', () => {
  const created = new Date(2026, 11, 8, 7, 45).toISOString();
  assert.equal(c.legacyTime({date:'2026-12-08', meal:'lunch', createdAt:created}), '07:45');
  assert.equal(c.legacyTime({date:'2026-12-07', meal:'lunch', createdAt:created}), '13:00');
  assert.equal(c.legacyTime({date:'2026-12-07', meal:'dinner'}), '18:00');
  assert.equal(c.legacyTime({date:'2026-12-07', time:'21:15', meal:'breakfast'}), '21:15');
  assert.ok(c.validTime('09:05') && !c.validTime('9:05') && !c.validTime('24:00'));
  const data = normalizeData({...emptyData(), food:[{id:'a', date:'2026-12-07', meal:'snacks', createdAt:created, deleted:false, quick:true, kcal:100}]});
  assert.equal(data.food[0].time, '16:00');
});

test('1.1: lista dnia po godzinie', () => {
  const data = {food:[row({date:'2026-12-08', time:'13:30', amount:1, per100:{kcal:1}}), row({date:'2026-12-08', time:'08:10', amount:1, per100:{kcal:1}}), row({date:'2026-12-08', time:'10:00', amount:1, per100:{kcal:1}, deleted:true})]};
  assert.deepEqual(m.foodOn(data, '2026-12-08').map(item => item.time), ['08:10', '13:30']);
});

test('1.1: przypomnienie o jedzeniu – 4 godziny bez wpisu, od 9 do 21', () => {
  const window = {from:9, to:21, gap:4};
  assert.deepEqual(r.foodReminderTimes(window), ['13:00', '17:00', '21:00']);
  assert.deepEqual(r.foodReminderTimes(window, '14:20'), ['18:20']);
  assert.deepEqual(r.foodReminderTimes(window, '07:30'), ['13:00', '17:00', '21:00']);
  assert.deepEqual(r.foodReminderTimes(window, '20:00'), []);
});

test('1.1: plan przypomnień liczy od ostatniego wpisu dzisiaj', () => {
  const data = emptyData();
  data.settings[0].history = [config];
  data.weights.push(row({date:'2026-12-07', kg:95}));
  data.food.push(row({date:'2026-12-09', time:'12:00', amount:100, per100:{kcal:100}, createdAt:new Date(2026, 11, 9, 12, 5).toISOString()}));
  const plan = r.reminderPlan(data, '2026-12-09', new Date(2026, 11, 9, 12, 30));
  const food = plan.filter(item => item.title === 'Uzupełnij dziennik');
  assert.equal(food[0].at.getHours() * 60 + food[0].at.getMinutes(), 16 * 60 + 5);
  assert.equal(food[0].route, 'add/2026-12-09');
  assert.equal(food.filter(item => item.at.getDate() === 10).length, 3);
  assert.equal(plan.find(item => item.route === 'water/2026-12-09').body, 'Dziś: 0 ml z 3,25 l.');
});

test('1.3: przypomnienia – tytuł mówi, co się dzieje, treść podaje stan', () => {
  const data = emptyData();
  data.settings[0].history = [config];
  data.weights.push(row({date:'2026-12-07', kg:95}));
  data.food.push(row({date:'2026-12-09', time:'12:00', amount:100, per100:{kcal:100}, createdAt:new Date(2026, 11, 9, 12, 5).toISOString()}));
  const plan = r.reminderPlan(data, '2026-12-09', new Date(2026, 11, 9, 12, 30));
  assert.ok(plan.every(item => item.title !== 'Kalorio'));
  const today = plan.filter(item => item.title === 'Uzupełnij dziennik' && item.at.getDate() === 9);
  // Każde dzisiejsze przypomnienie podaje godzinę ostatniego wpisu, a nie stałe „od 4 godzin”.
  assert.ok(today.length >= 1 && today.every(item => item.body === 'Ostatni wpis: 12:05.'));
  const tomorrow = plan.find(item => item.title === 'Uzupełnij dziennik' && item.at.getDate() === 10);
  assert.equal(tomorrow.body, 'Dodaj posiłek, jeśli jeszcze go nie ma w dzienniku.');
  assert.equal(plan.find(item => item.route === 'water/2026-12-10').body, '');
  const empty = emptyData();
  empty.settings[0].history = [config];
  empty.weights.push(row({date:'2026-12-07', kg:95}));
  const first = r.reminderPlan(empty, '2026-12-09', new Date(2026, 11, 9, 8, 0)).find(item => item.title === 'Uzupełnij dziennik');
  assert.equal(first.body, 'Nie ma dziś wpisów.');
});

test('1.3: kopia niesie datę eksportu do okna „Zastąpić dane?”, ale nie do danych', () => {
  const back = decodeBackup(encodeBackup(emptyData(), '2026-12-09'));
  assert.equal(back.exportedAt, '2026-12-09');
  assert.ok(!Object.keys(back).includes('exportedAt'));
});

test('1.3: błąd zakresu podaje granice', async () => {
  const {rangeText} = await import('../ui/components.js');
  assert.equal(rangeText(120, 250), 'Wpisz od 120 do 250');
  assert.equal(rangeText(0, 1e6, true), 'Wpisz liczbę większą niż 0');
  assert.equal(rangeText(0, 100000, true), 'Wpisz liczbę większą niż 0, najwyżej 100\u00a0000');
  assert.equal(rangeText(0.5, 4), 'Wpisz od 0,5 do 4');
});

test('1.1: kopia przyjmuje wpisy z godziną i stare wpisy z posiłkiem', () => {
  const data = emptyData();
  data.food.push(row({date:'2026-12-08', time:'08:10', quick:true, kcal:300}), row({date:'2026-12-07', meal:'lunch', quick:true, kcal:500}));
  const back = decodeBackup(encodeBackup(data, '2026-12-09'));
  assert.deepEqual(back.food.map(item => item.time), ['08:10', '13:00']);
});

test('1.1.1: danie w sztukach i ilość w sztukach', () => {
  // 2 kanapki: chleb 4 kromki × 25 g (250 kcal/100 g), masło 16 g (740), szynka 4 plastry × 15 g (110).
  const items = [
    {amount:100, per100:{kcal:250, protein:8, carbs:48, fat:3}},
    {amount:16, per100:{kcal:740, protein:0.7, carbs:0.7, fat:82}},
    {amount:60, per100:{kcal:110, protein:19, carbs:1, fat:3}},
  ];
  const r = c.dishPer100(items, null);
  near(r.total.kcal, 250 + 118.4 + 66);
  assert.equal(r.mass, 176);
  const size = c.pieceSize(r.mass, 2);
  assert.equal(size, 88);
  near(r.per100.kcal * size / 100, 217.2);
  assert.equal(c.pieceSize(0, 2), null);
  assert.equal(c.pieceSize(176, 0), null);
  assert.equal(c.toPieces(176, 88), 2);
  assert.equal(c.toPieces(120, 88), 1.5);
  assert.equal(c.toPieces(10, 88), 0.5);
  const dish = {id:'d', name:'Kanapka z szynką', unit:'g', per100:r.per100, portion:{name:'kanapka', size}};
  const entry = m.entryFromProduct(dish, 2 * size, '07:30', '2026-12-11', 2);
  assert.equal(entry.pieces, 2);
  assert.equal(entry.portionName, 'kanapka');
  near(c.entryValues(entry).kcal, 434.4);
  assert.equal(m.entryFromProduct({...dish, portion:null}, 176, '07:30', '2026-12-11', 2).pieces, null);
});

test('1.1: tytuł dnia', async () => {
  const {dayTitle} = await import('../src/views.js');
  assert.equal(dayTitle('2026-12-09', '2026-12-09'), 'Dziś');
  assert.equal(dayTitle('2026-12-08', '2026-12-09'), 'Wczoraj');
  assert.equal(dayTitle('2026-12-07', '2026-12-09'), 'Poniedziałek');
  assert.equal(dayTitle('2026-11-30', '2026-12-09'), '30 listopada');
});

test('wpisywane liczby i wyszukiwanie', () => {
  assert.equal(c.parseNumber('72,5'), 72.5);
  assert.equal(c.parseNumber('72 g'), 72);
  assert.equal(c.parseNumber(' '), null);
  assert.ok(Number.isNaN(c.parseNumber('abc')));
  assert.ok(c.matches('zolty ser', 'Ser żółty', 'Mlekpol'));
  assert.ok(c.matches('LAKOWY', 'Ser Łąkowy'));
  assert.ok(!c.matches('chleb', 'Bułka'));
});

test('formaty', () => {
  assert.equal(f.kcal(2210), '2 210 kcal');
  assert.equal(f.kg(94.5), '94,5 kg');
  assert.equal(f.number(-0.4, 0), '0');
  assert.equal(f.weekRange('2026-11-30', '2026-12-06'), '30 listopada – 6 grudnia');
  assert.equal(c.weekStart('2026-12-08'), '2026-12-07');
});

test('1.2: posiłek z godziny i stare wpisy', () => {
  assert.deepEqual(['07:30', '10:15', '13:00', '16:45', '19:00', '22:30', '02:00'].map(c.mealForTime),
    ['breakfast', 'brunch', 'lunch', 'tea', 'dinner', 'snacks', 'snacks']);
  // Wpis z 1.0 ma posiłek (lunch = obiad), wpis z 1.1 tylko godzinę.
  assert.equal(c.mealOf({date:'2026-12-07', meal:'lunch', time:'19:00'}), 'lunch');
  assert.equal(c.mealOf({date:'2026-12-07', time:'08:10'}), 'breakfast');
  assert.equal(c.mealOf({date:'2026-12-07', time:'08:10', meal:'tea'}), 'tea');
});

test('1.2: posiłki dnia – tylko te z wpisami, w kolejności dnia', () => {
  const data = {food:[
    row({date:'2026-12-08', time:'19:00', amount:100, per100:{kcal:200}}),
    row({date:'2026-12-08', time:'07:30', amount:50, per100:{kcal:100}}),
    row({date:'2026-12-08', time:'07:31', meal:'brunch', amount:100, per100:{kcal:100}}),
  ]};
  const groups = m.mealsOn(m.foodOn(data, '2026-12-08'));
  assert.deepEqual(groups.map(group => [group.meal, group.rows.length, group.kcal]), [['breakfast', 1, 50], ['brunch', 1, 100], ['dinner', 1, 200]]);
});

test('1.2: proponowany posiłek', () => {
  const now = new Date(2026, 11, 8, 13, 0);
  const recent = new Date(2026, 11, 8, 12, 40).toISOString();
  const old = new Date(2026, 11, 8, 9, 0).toISOString();
  // Kolejny produkt w ciągu 45 minut idzie do tego samego posiłku.
  assert.equal(m.suggestedMeal({food:[row({date:'2026-12-08', meal:'breakfast', createdAt:recent})]}, '2026-12-08', '2026-12-08', now), 'breakfast');
  assert.equal(m.suggestedMeal({food:[row({date:'2026-12-08', meal:'breakfast', createdAt:old})]}, '2026-12-08', '2026-12-08', now), 'lunch');
  assert.equal(m.suggestedMeal({food:[row({date:'2026-12-05', meal:'dinner', createdAt:old})]}, '2026-12-05', '2026-12-08', now), 'dinner');
  assert.equal(m.suggestedMeal({food:[]}, '2026-12-05', '2026-12-08', now), 'breakfast');
  assert.equal(m.entryFromProduct({id:'p', name:'Chleb', unit:'g', per100:{kcal:250}}, 50, '07:10', '2026-12-08', null, 'brunch').meal, 'brunch');
});

test('1.2: kopia danych zachowuje posiłek', () => {
  const data = emptyData();
  data.food.push(row({date:'2026-12-08', time:'08:10', meal:'tea', quick:true, kcal:300}));
  assert.equal(decodeBackup(encodeBackup(data, '2026-12-09')).food[0].meal, 'tea');
});

test('1.4: widżet – teksty na dziś i kolejne dni', () => {
  const data = emptyData();
  assert.equal(widgetSnapshot(data, '2026-12-18').days[0].big, '–');
  data.settings[0].history = [config];
  data.weights.push(row({date:'2026-12-07', kg:95}));
  data.food.push(row({date:'2026-12-18', time:'08:00', quick:true, kcal:1400.5}));
  data.water.push(row({date:'2026-12-18', ml:1200, time:'09:00'}));
  const snapshot = widgetSnapshot(data, '2026-12-18');
  assert.equal(snapshot.days.length, 14);
  const [today, tomorrow] = snapshot.days;
  const goal = m.goalAt(data, '2026-12-18').goal;
  assert.equal(today.date, '2026-12-18');
  assert.equal(today.big, f.kcalNumber(goal - 1400.5));
  assert.equal(today.unit, 'kcal zostało');
  assert.equal(today.water, '1,2 l z 3,25 l');
  near(today.fraction, 1400.5 / goal);
  assert.equal(tomorrow.date, '2026-12-19');
  assert.equal(tomorrow.fraction, 0);
  assert.equal(tomorrow.water.startsWith('0 ml'), true);
  data.food.push(row({date:'2026-12-18', time:'18:00', quick:true, kcal:3000}));
  const over = widgetSnapshot(data, '2026-12-18').days[0];
  assert.equal(over.over, true);
  assert.equal(over.unit, 'kcal ponad cel');
  assert.equal(over.fraction, 1);
});

// ───────────── wersja 1.6 ─────────────
const foodRow = (id, date, meal, productId, extra = {}) => ({id, date, meal, time:'08:00', productId, name:productId ?? '', unit:'g', amount:50,
  per100:{kcal:200, protein:1, carbs:1, fat:1}, quick:false, pieces:null, portionName:null, createdAt:date + 'T07:00:00.000Z', deleted:false, ...extra});
const morning = new Date(2026, 11, 22, 8, 0); // wtorek

test('1.6: podpowiedź – zestaw, który się powtarza, z ilościami z ostatniego razu', () => {
  const data = emptyData();
  for (const [i, date] of ['2026-12-16', '2026-12-17', '2026-12-18'].entries()) {
    data.food.push(foodRow('a' + i, date, 'breakfast', 'chleb', {amount:60 + i * 10}), foodRow('b' + i, date, 'breakfast', 'szynka'));
  }
  const usual = m.usualMeal(data, '2026-12-22', morning);
  assert.equal(usual.meal, 'breakfast');
  assert.deepEqual(usual.rows.map(row => row.productId), ['chleb', 'szynka']);
  assert.equal(usual.rows[0].amount, 80);
  assert.equal(usual.kcal, 160 + 100);
  // Posiłek już wpisany albo inna pora – bez podpowiedzi.
  assert.equal(m.usualMeal(data, '2026-12-22', new Date(2026, 11, 22, 14, 0)), null);
  data.food.push(foodRow('x', '2026-12-22', 'breakfast', 'jajko'));
  assert.equal(m.usualMeal(data, '2026-12-22', morning), null);
});

test('1.6: podpowiedź – kanapki z różnymi dodatkami: tylko to, co jest prawie zawsze', () => {
  const data = emptyData();
  for (const [i, date] of ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21'].entries()) {
    data.food.push(foodRow('a' + i, date, 'breakfast', 'chleb'), foodRow('b' + i, date, 'breakfast', 'maslo'), foodRow('c' + i, date, 'breakfast', 'dodatek' + i));
  }
  assert.deepEqual(m.usualMeal(data, '2026-12-22', morning).rows.map(row => row.productId).sort(), ['chleb', 'maslo']);
});

test('1.6: podpowiedź – bez wzorca nic, weekend liczony osobno, usunięte wpisy pominięte', () => {
  const data = emptyData();
  for (const [i, date] of ['2026-12-16', '2026-12-17', '2026-12-18'].entries()) data.food.push(foodRow('a' + i, date, 'breakfast', 'p' + i));
  assert.equal(m.usualMeal(data, '2026-12-22', morning), null);
  data.food = ['2026-12-05', '2026-12-06', '2026-12-13'].map((date, i) => foodRow('w' + i, date, 'breakfast', 'nalesnik'));
  assert.equal(m.usualMeal(data, '2026-12-22', morning), null);
  assert.equal(m.usualMeal(data, '2026-12-20', new Date(2026, 11, 20, 8, 0)).rows[0].productId, 'nalesnik');
  data.food[0].deleted = true;
  assert.equal(m.usualMeal(data, '2026-12-20', new Date(2026, 11, 20, 8, 0)), null);
});

test('1.6: ilość do szybkiego dodania', () => {
  const data = emptyData();
  const product = {id:'chleb', unit:'g', per100:{kcal:200}, portion:{name:'kromka', size:35}};
  assert.deepEqual(m.quickAmount(data, product), {amount:35, pieces:null});
  assert.equal(m.quickAmount(data, {...product, portion:null}), null);
  data.food.push(foodRow('a', '2026-12-20', 'breakfast', 'chleb', {amount:70, pieces:2, portionName:'kromka'}));
  assert.deepEqual(m.quickAmount(data, product), {amount:70, pieces:2});
  data.food.push(foodRow('b', '2026-12-21', 'breakfast', 'chleb', {amount:90}));
  assert.deepEqual(m.quickAmount(data, product), {amount:90, pieces:null});
});

test('1.6: podsumowanie okresu – w celu przy chudnięciu i przy tyciu', () => {
  const days = new Map([['2026-12-20', {eaten:1800, goal:2000}], ['2026-12-21', {eaten:2200, goal:2000}]]);
  const dates = ['2026-12-19', '2026-12-20', '2026-12-21'];
  assert.deepEqual(c.periodSummary(dates, days, 'lose'), {logged:2, hit:1, average:2000});
  assert.equal(c.inGoal({eaten:2000.4, goal:2000}, 'lose'), true);
  assert.equal(c.inGoal({eaten:2200, goal:2000}, 'gain'), true);
  assert.equal(c.inGoal({eaten:1800, goal:2000}, 'gain'), false);
  assert.equal(c.periodSummary(['2026-12-01'], days).average, null);
});

test('1.6: kolorowe kawałki pierścienia tylko przy dodaniu', async () => {
  const {addedMeals} = await import('../ui/ring.js');
  assert.deepEqual(addedMeals({breakfast:300}, {breakfast:300, dinner:400}), [{meal:'dinner', kcal:400}]);
  assert.deepEqual(addedMeals({breakfast:300}, {breakfast:200, dinner:400}), []);
  assert.deepEqual(addedMeals({breakfast:300}, {}), []);
});

test('1.6: widżet dostaje osobno ilość wody i cel', () => {
  const data = emptyData();
  data.settings[0].history = [config];
  data.weights = [{id:'w', date:'2026-12-01', kg:95, deleted:false}];
  data.water = [{id:'a', date:'2026-12-18', time:'10:00', ml:1330, createdAt:'2026-12-18T09:00:00.000Z', deleted:false}];
  const day = widgetSnapshot(data, '2026-12-18').days[0];
  assert.equal(day.waterNow + ' ' + day.waterOf, day.water);
});
