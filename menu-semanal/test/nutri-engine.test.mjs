import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, sanitizeState, addToSlot, upsertDishByName, updateDish, setDayMeta } from '../public/lib.js';
import { evaluateWeek, summarize, history, repeatedGaps, globalScore } from '../public/nutri-engine.js';
import { setConsumed } from '../public/nutri-state.js';

const W = '2026-11-30'; // lunes
const D = (i) => `2026-12-0${i}`; // 2026-12-01 martes ...

function build(items) {
  let s = emptyState();
  let n = 0;
  for (const it of items) {
    const { id, state } = upsertDishByName(s, it.name, { id: `d${n++}`, today: W });
    s = updateDish(state, id, { ingredients: it.ing ?? '', portions: 4 });
    for (const [date, meal] of it.at ?? []) s = addToSlot(s, date, meal, id);
  }
  return sanitizeState(JSON.parse(JSON.stringify(s)));
}
const get = (ev, id) => ev.groups.find((g) => g.id === id);

test('semana vacía: nada evaluable, sin indicador', () => {
  const ev = evaluateWeek(emptyState(), W, { today: W });
  assert.equal(ev.score.score, null);
  assert.equal(get(ev, 'legumbre').status, 'pendiente');
  assert.equal(ev.coverage.filled, 0);
});

test('legumbres: pendiente, casi y cumplido según raciones planificadas', () => {
  const lent = (at) => ({ name: 'Lentejas', ing: '240 g lentejas, 2 zanahorias', at });
  const e1 = evaluateWeek(build([lent([[D(1), 'lunch']])]), W, { today: W });
  assert.equal(get(e1, 'legumbre').status, 'parcial');
  assert.equal(get(e1, 'legumbre').missing, 3);
  const e4 = evaluateWeek(build([lent([[D(1), 'lunch'], [D(2), 'lunch'], [D(3), 'lunch'], [D(4), 'lunch']])]), W, { today: W });
  assert.equal(get(e4, 'legumbre').status, 'cumplido');
});

test('comido vs planificado: solo lo marcado como hecho cuenta como comido', () => {
  const s = build([{ name: 'Lentejas', ing: '240 g lentejas', at: [[D(1), 'lunch'], [D(2), 'lunch']] }]);
  setConsumed(s, D(1), 'lunch');
  const ev = evaluateWeek(s, W, { today: D(3) });
  assert.equal(get(ev, 'legumbre').planned, 2);
  assert.equal(get(ev, 'legumbre').eaten, 1);
});

test('límites: huevo en el límite y en exceso; carne máx 3', () => {
  const tort = (n) => ({ name: 'Tortilla', ing: '4 huevos, 400 g patatas', at: Array.from({ length: n }, (_, i) => [D(i + 1), 'dinner']) });
  assert.equal(get(evaluateWeek(build([tort(4)]), W, { today: W }), 'huevo').status, 'limite');
  assert.equal(get(evaluateWeek(build([tort(5)]), W, { today: W }), 'huevo').status, 'exceso');
  const pollo = (n) => ({ name: 'Pollo', ing: '500 g pollo', at: Array.from({ length: n }, (_, i) => [D(i + 1), 'lunch']) });
  const ev = evaluateWeek(build([pollo(4)]), W, { today: W });
  assert.equal(get(ev, 'carne').status, 'exceso');
  assert.equal(summarize(ev).excess.some((g) => g.id === 'carne'), true);
});

test('objetivos diarios con solo almuerzos y cenas: información insuficiente, nunca carencia', () => {
  const ev = evaluateWeek(build([{ name: 'Lentejas', ing: '240 g lentejas', at: [[D(1), 'lunch']] }]), W, { today: W });
  for (const id of ['verdura', 'fruta', 'cereal']) assert.notEqual(get(ev, id).status, 'pendiente');
  assert.equal(get(ev, 'fruta').status, 'insuficiente');
});

test('comemos fuera no se evalúa ni cuenta como hueco', () => {
  let s = build([{ name: 'Lentejas', ing: '240 g lentejas', at: [[D(1), 'lunch']] }]);
  s = setDayMeta(s, D(2), { off: 'fuera' });
  const ev = evaluateWeek(s, W, { today: W });
  assert.equal(ev.coverage.usable, 12);
});

test('carne procesada testimonial: presencia, sin exceso', () => {
  const ev = evaluateWeek(build([{ name: 'Lentejas con chorizo', ing: '320 g lentejas, 40 g chorizo', at: [[D(1), 'lunch'], [D(2), 'lunch']] }]), W, { today: W });
  assert.equal(get(ev, 'carne_procesada').value, 0);
  assert.equal(get(ev, 'carne_procesada').presence, 2);
  assert.equal(get(ev, 'carne_procesada').status, 'vigilar');
});

test('perfil infantil: solo cuentan almuerzos', () => {
  const s = build([{ name: 'Lentejas', ing: '240 g lentejas', at: [[D(1), 'lunch'], [D(2), 'dinner']] }]);
  const ev = evaluateWeek(s, W, { profile: 'infantil_1_3', today: W });
  assert.equal(get(ev, 'legumbre').planned, 1);
  assert.equal(ev.coverage.usable, 7);
});

test('indicador global: sube con una semana equilibrada y avisa si el plan está incompleto', () => {
  const week = build([
    { name: 'Lentejas', ing: '240 g lentejas, 2 zanahorias', at: [[D(1), 'lunch'], [D(3), 'lunch'], [D(5), 'lunch'], ['2026-12-06', 'lunch']] },
    { name: 'Merluza', ing: '4 filetes de merluza, 600 g patatas', at: [[D(2), 'lunch'], [D(4), 'dinner']] },
    { name: 'Salmón', ing: '4 filetes de salmón, 280 g arroz', at: [[D(5), 'dinner']] },
    { name: 'Pollo', ing: '500 g pollo, 280 g arroz', at: [[D(6), 'lunch'], [D(1), 'dinner']] },
    { name: 'Tortilla', ing: '4 huevos, 400 g patatas', at: [[D(2), 'dinner'], [D(3), 'dinner']] },
    { name: 'Crema', ing: '800 g calabacín, 1 puerro', at: [[D(4), 'lunch'], [D(6), 'dinner'], [D(7), 'dinner'], [D(7), 'lunch']] },
  ]);
  const ev = evaluateWeek(week, W, { today: W });
  assert.ok(ev.score.score >= 85, `score ${ev.score.score}`);
  const poor = evaluateWeek(build([{ name: 'Pollo', ing: '500 g pollo', at: [[D(1), 'lunch']] }]), W, { today: W });
  assert.equal(poor.score.incomplete, true);
  assert.equal(globalScore([], { filledRatio: 0 }).score, null);
});

test('historial de 4 semanas y carencias repetidas', () => {
  const lunes = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];
  const s = build(lunes.map((d, i) => ({ name: `Pollo ${i}`, ing: '500 g pollo', at: ['0', '1', '2', '3', '4'].map((k) => [d.replace(/\d\d$/, (x) => String(Number(x) + Number(k)).padStart(2, '0')), 'lunch']) })));
  const h = history(s, W, { today: W });
  assert.equal(h.length, 4);
  const gaps = repeatedGaps(s, W, { today: W });
  assert.ok(gaps.legumbre >= 2);
});
