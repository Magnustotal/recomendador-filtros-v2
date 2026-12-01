import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, sanitizeState, addToSlot, upsertDishByName, updateDish, setDayMeta } from '../public/lib.js';
import { suggestWeek, suggestForSlot, candidates, slotHints, scorePlacement, buildContext } from '../public/nutri-suggest.js';
import { planWeek, applyPlacements, reorganizeWeek, layoutScore } from '../public/nutri-plan.js';
import { evaluateWeek } from '../public/nutri-engine.js';
import { setLocked, setConsumed, blockSuggestion, dismiss } from '../public/nutri-state.js';

const W = '2026-11-30';
const D = (i) => `2026-12-0${i}`;

function build(items, extra = {}) {
  let s = emptyState();
  let n = 0;
  for (const it of items) {
    const { id, state } = upsertDishByName(s, it.name, { id: `d${n++}`, today: W });
    s = updateDish(state, id, { ingredients: it.ing ?? '', portions: 4, minutes: it.min ?? 0, ...(it.extra ?? {}) });
    for (const [date, meal] of it.at ?? []) s = addToSlot(s, date, meal, id);
  }
  return sanitizeState(JSON.parse(JSON.stringify({ ...s, ...extra })));
}

// Ejemplo de la especificación: legumbres 1/4, pescado 1/3, carne 3/3, huevos 2/4.
function ejemplo() {
  return build([
    { name: 'Lentejas', ing: '240 g lentejas, 2 zanahorias', at: [[D(1), 'lunch']] },
    { name: 'Merluza', ing: '4 filetes de merluza, 600 g patatas', at: [[D(3), 'lunch']] },
    { name: 'Pollo', ing: '440 g pollo', at: [[D(1), 'dinner'], [D(4), 'lunch']] },
    { name: 'Ternera', ing: '440 g ternera', at: [[D(5), 'lunch']] },
    { name: 'Tortilla', ing: '2 huevos, 400 g patatas', at: [[D(2), 'dinner']] },
    { name: 'Revuelto', ing: '2 huevos, 300 g espinacas', at: [[D(6), 'dinner']] },
  ]);
}

test('sección 8: faltan legumbres y pescado; la carne ya está al límite y no se sugiere más', () => {
  const s = ejemplo();
  const ev = evaluateWeek(s, W, { today: W });
  const g = (id) => ev.groups.find((x) => x.id === id);
  assert.equal(g('legumbre').planned, 1);
  assert.ok(Math.abs(g('pescado').planned - 1) < 0.2);
  assert.equal(g('carne').status, 'limite');
  assert.equal(g('huevo').planned, 1);
  const { suggestions } = suggestWeek(s, W, { today: W });
  assert.ok(suggestions.length >= 2);
  const goals = suggestions.map((x) => x.goal);
  assert.ok(goals.includes('legumbre'));
  assert.ok(goals.includes('pescado'));
  for (const sg of suggestions.filter((x) => !x.none)) {
    assert.ok((sg.cand.cls.servings.carne ?? 0) === 0, `${sg.dish.name} no debe añadir carne`);
    assert.ok(sg.reasons.length >= 1);
    assert.ok(sg.impact.length >= 1);
    assert.ok(!ev.slots.find((x) => x.date === sg.date && x.meal === sg.meal).ids.length, 'solo huecos libres');
  }
  const slots = suggestions.filter((x) => !x.none).map((x) => `${x.date}|${x.meal}`);
  assert.equal(new Set(slots).size, slots.length, 'sin huecos repetidos');
});

test('el reparto evita días contiguos con legumbre', () => {
  const s = ejemplo(); // lentejas el martes a mediodía
  const { suggestions } = suggestWeek(s, W, { today: W });
  const leg = suggestions.find((x) => x.goal === 'legumbre');
  assert.ok(leg.date !== D(1) && leg.date !== D(2) && leg.date !== W, `legumbre en ${leg.date} pegada a otra`);
});

test('no sugiere en huecos bloqueados, hechos, pasados ni "comemos fuera"', () => {
  let s = ejemplo();
  s = setDayMeta(s, D(7), { off: 'fuera' });
  for (const d of ['2026-11-30', D(1), D(2), D(3), D(4)]) for (const m of ['lunch', 'dinner']) setLocked(s, d, m);
  const { suggestions } = suggestWeek(s, W, { today: D(3) });
  for (const sg of suggestions.filter((x) => !x.none)) {
    assert.ok(sg.date >= D(3));
    assert.ok(sg.date !== D(7));
    assert.ok(!s.nutri.locks[sg.date]?.[sg.meal]);
  }
});

test('alergias bloquean, bloqueo del usuario y descarte excluyen', () => {
  let s = ejemplo();
  s.nutri.family = s.nutri.family.map((m, i) => (i === 0 ? { ...m, allergies: ['pescado'] } : m));
  assert.ok(!candidates(s).some((c) => c.cls.allergens.includes('pescado')), 'ningún plato con pescado si hay alergia');
  s = ejemplo();
  const first = suggestWeek(s, W, { today: W }).suggestions.find((x) => x.goal === 'legumbre');
  blockSuggestion(s, first.key);
  const again = suggestWeek(s, W, { today: W }).suggestions.find((x) => x.goal === 'legumbre');
  assert.notEqual(again.key, first.key);
  dismiss(s, again.key, D(7));
  const third = suggestWeek(s, W, { today: W }).suggestions.find((x) => x.goal === 'legumbre');
  assert.ok(third.key !== again.key && third.key !== first.key);
});

test('platos con mercurio alto no se proponen con niños pequeños', () => {
  const s = build([{ name: 'Pez espada', ing: '600 g pez espada' }]);
  assert.ok(!candidates(s).some((c) => c.dish.name === 'Pez espada'));
});

test('tiempo: un plato largo pierde frente a uno corto en un día con poco tiempo', () => {
  const s = build([
    { name: 'Guiso largo de lentejas', ing: '240 g lentejas', min: 90 },
    { name: 'Lentejas rápidas', ing: '240 g lentejas', min: 20 },
  ]);
  s.nutri.settings.cookMin[D(2)] = 30;
  const ctx = buildContext(s, W, { today: W, includeRecetario: false });
  const slot = ctx.ev.slots.find((x) => x.date === D(2) && x.meal === 'lunch');
  const a = scorePlacement(ctx, ctx.cands.find((c) => c.dish.name === 'Guiso largo de lentejas'), slot);
  const b = scorePlacement(ctx, ctx.cands.find((c) => c.dish.name === 'Lentejas rápidas'), slot);
  assert.ok(b.score > a.score);
});

test('suggestForSlot devuelve platos con motivo y slotHints marca huecos útiles', () => {
  const s = ejemplo();
  const rec = suggestForSlot(s, W, D(5), 'dinner', { today: W });
  assert.ok(Array.isArray(rec));
  const hints = slotHints(s, W, { today: W });
  assert.ok(Object.keys(hints).length > 0);
});

test('completar semana: vista previa sin tocar el estado; aplicar coloca en huecos libres', () => {
  const s = ejemplo();
  const snapshot = JSON.stringify(s);
  const plan = planWeek(s, W, { mode: 'objetivos', today: W });
  assert.equal(JSON.stringify(s), snapshot, 'la vista previa no modifica el estado');
  assert.ok(plan.placements.length >= 2);
  assert.ok(plan.after.groups.find((g) => g.id === 'legumbre').planned >= plan.before.groups.find((g) => g.id === 'legumbre').planned + 1);
  const { state, applied } = applyPlacements(s, plan.placements, { today: W });
  assert.equal(applied.length, plan.placements.length);
  const ev = evaluateWeek(state, W, { today: W });
  assert.equal(ev.groups.find((g) => g.id === 'legumbre').status, 'cumplido');
  // el menú que ya existía sigue igual
  for (const [date, day] of Object.entries(s.plan)) for (const [meal, ids] of Object.entries(day)) assert.deepEqual(state.plan[date][meal], ids);
});

test('rellenar huecos: llena todo lo libre y respeta bloqueados, hechos y límites', () => {
  let s = ejemplo();
  setLocked(s, D(7), 'dinner');
  setConsumed(s, D(1), 'dinner');
  const plan = planWeek(s, W, { mode: 'rellenar', today: W });
  assert.ok(plan.placements.length >= 5);
  assert.ok(!plan.placements.some((p) => p.date === D(7) && p.meal === 'dinner'));
  const carne = plan.after.groups.find((g) => g.id === 'carne');
  assert.ok(carne.planned <= 3, `carne ${carne.planned}`);
  assert.ok(plan.after.groups.find((g) => g.id === 'huevo').planned <= 4);
});

test('modo rápidas, sin repetir y solo mis platos', () => {
  const s = ejemplo();
  const rapidas = planWeek(s, W, { mode: 'rapidas', today: W });
  for (const p of rapidas.placements) assert.ok(p.cand.dish.minutes > 0 && p.cand.dish.minutes <= 30, `${p.name} ${p.cand.dish.minutes}`);
  const mine = planWeek(s, W, { mode: 'mis_platos', today: W });
  assert.ok(mine.placements.every((p) => !p.isNew));
  const nr = planWeek(s, W, { mode: 'sin_repetir', today: W });
  const names = nr.placements.map((p) => p.name);
  assert.equal(new Set(names).size, names.length);
});

test('aplicar salta huecos que ya no están libres', () => {
  const s = ejemplo();
  const plan = planWeek(s, W, { mode: 'objetivos', today: W });
  const p = plan.placements[0];
  const occupied = addToSlot(s, p.date, p.meal, Object.keys(s.dishes)[0]);
  const { skipped } = applyPlacements(occupied, [p], { today: W });
  assert.equal(skipped.length, 1);
});

test('reorganizar mejora el reparto sin añadir ni quitar platos y respeta bloqueos', () => {
  const s = build([
    { name: 'Lentejas', ing: '240 g lentejas', at: [[D(1), 'lunch'], [D(2), 'lunch'], [D(3), 'lunch']] },
    { name: 'Crema', ing: '800 g calabacín', at: [[D(5), 'dinner'], ['2026-12-06', 'lunch'], ['2026-12-06', 'dinner']] },
  ]);
  const before = layoutScore(s, W, { today: W });
  setLocked(s, D(1), 'lunch');
  const r = reorganizeWeek(s, W, { today: W });
  assert.ok(r.after >= before);
  assert.equal(JSON.stringify(r.state.plan[D(1)]), JSON.stringify(s.plan[D(1)]), 'el hueco bloqueado no se mueve');
  const count = (st) => Object.values(st.plan).flatMap((d) => Object.values(d).flat()).length;
  assert.equal(count(r.state), count(s));
});
