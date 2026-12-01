// «Completar semana»: propone colocaciones (con vista previa) y reorganizaciones. No toca nada hasta que se aplica.
// Respeta siempre: comidas bloqueadas, comidas ya hechas, días pasados, «comemos fuera», y los huecos que ya tienen plato.

import { MEALS, slotIds, weekDays, addDays, todayISO, addToSlot, parseISO } from './lib.js';
import { buildContext, openSlots, rank, pendingGoals, materialize, seasonOf } from './nutri-suggest.js';
import { evaluateWeek, dishClass } from './nutri-engine.js';

export const PLAN_MODES = {
  rellenar: { label: 'Rellenar huecos', desc: 'Llena todos los huecos libres equilibrando la semana.', scope: 'vacios' },
  objetivos: { label: 'Solo lo que falta', desc: 'Coloca únicamente los platos necesarios para cubrir objetivos pendientes.', scope: 'objetivos' },
  rapidas: { label: 'Comidas rápidas', desc: 'Rellena con platos de 30 minutos o menos.', scope: 'vacios', quick: true },
  economicas: { label: 'Económicas', desc: 'Prioriza platos de coste bajo.', scope: 'vacios', cheap: true },
  mis_platos: { label: 'Solo mis platos', desc: 'No usa el recetario: solo platos que ya tienes.', scope: 'vacios', onlyMine: true },
  sin_repetir: { label: 'Sin repetir', desc: 'No repite ningún plato de la semana.', scope: 'vacios', noRepeat: true },
};

const clonePlan = (plan) => Object.fromEntries(Object.entries(plan).map(([d, v]) => [d, { ...v }]));
function setIds(state, date, meal, ids) {
  const plan = clonePlan(state.plan);
  const day = { ...(plan[date] ?? {}) };
  if (ids.length) day[meal] = ids; else delete day[meal];
  if (Object.keys(day).length) plan[date] = day; else delete plan[date];
  return { ...state, plan };
}

/**
 * Calcula (sin aplicar) qué colocaría el modo elegido.
 * opts: { mode: clave de PLAN_MODES, meals, today, limit }
 * Devuelve { placements, skipped, before, after } donde cada colocación tiene plato, hueco, razones e impacto.
 */
export function planWeek(state, startISO, { mode = 'rellenar', meals, today = todayISO(), limit = 14, profile } = {}) {
  const cfg = PLAN_MODES[mode] ?? PLAN_MODES.rellenar;
  const allowedMeals = meals?.length ? meals : state.nutri.settings.meals;
  let sim = state;
  const keyToId = new Map();
  const placements = [];
  const skipped = [];
  const before = evaluateWeek(state, startISO, { today, profile });

  for (let i = 0; i < limit; i++) {
    const ctx = buildContext(sim, startISO, { today, includeRecetario: !cfg.onlyMine, profile });
    const slots = openSlots(ctx, { meals: allowedMeals });
    if (!slots.length) break;
    const modeOpts = { quick: cfg.quick, cheap: cfg.cheap, noRepeat: cfg.noRepeat, onlyMine: cfg.onlyMine };
    let pick = null;
    if (cfg.scope === 'objetivos') {
      const goals = pendingGoals(ctx);
      if (!goals.length) break;
      for (const g of goals) {
        pick = rank(ctx, { goal: g.id, slots, limit: 1, mode: modeOpts })[0];
        if (pick) break;
      }
      if (!pick) { skipped.push({ reason: 'No hay platos que cubran lo pendiente sin pasarse de algún límite.' }); break; }
    } else {
      // Rellenar: se evita elegir platos con puntuación muy negativa (todo penalizado) y se explica el hueco que se queda libre.
      pick = rank(ctx, { slots, limit: 1, mode: modeOpts })[0];
      if (!pick) { skipped.push({ reason: 'Sin platos que encajen en los huecos restantes con las reglas actuales.' }); break; }
    }
    const { cand, slot } = pick;
    let id = keyToId.get(cand.key);
    if (!id) {
      const m = materialize(sim, cand, { meal: slot.meal, today });
      sim = m.state; id = m.id; keyToId.set(cand.key, id);
    }
    sim = addToSlot(sim, slot.date, slot.meal, id);
    placements.push({ date: slot.date, meal: slot.meal, key: cand.key, name: cand.dish.name, isNew: cand.isNew, cand, reasons: pick.reasons, impact: pick.impact, warnings: pick.warnings, score: pick.score });
  }
  const after = evaluateWeek(sim, startISO, { today, profile });
  return { placements, skipped, before, after, mode, sim };
}

/** Aplica las colocaciones aceptadas. Vuelve a comprobar cada hueco: si ya no está libre o se ha bloqueado, lo salta. */
export function applyPlacements(state, placements, { today = todayISO() } = {}) {
  let s = state;
  const keyToId = new Map();
  const applied = [];
  const skipped = [];
  for (const p of placements) {
    const free = slotIds(s, p.date, p.meal).length === 0;
    const locked = s.nutri.locks[p.date]?.[p.meal] === true || s.nutri.consumed[p.date]?.[p.meal] === true;
    if (!free || locked || p.date < today) { skipped.push(p); continue; }
    let id = keyToId.get(p.key) ?? (p.isNew ? null : p.cand.dish.id);
    if (!id) { const m = materialize(s, p.cand, { meal: p.meal, today }); s = m.state; id = m.id; keyToId.set(p.key, id); }
    if (!s.dishes[id]) { skipped.push(p); continue; }
    s = addToSlot(s, p.date, p.meal, id);
    applied.push({ ...p, id });
  }
  return { state: s, applied, skipped };
}

/* ---------- Reorganizar sin cambiar los platos ---------- */

const SPREAD_GROUPS = ['legumbre', 'pescado', 'huevo', 'carne', 'pasta', 'arroz'];

/** Cuanto más alto, mejor repartido: penaliza mismo grupo en días contiguos o el mismo día, cenas contundentes y platos que no caben. */
export function layoutScore(state, startISO, { today = todayISO() } = {}) {
  let penalty = 0;
  const days = weekDays(startISO);
  const dayServ = days.map((d) => {
    const acc = {};
    for (const m of MEALS) for (const id of slotIds(state, d, m)) { const dish = state.dishes[id]; if (!dish) continue; for (const [g, v] of Object.entries(dishClass(dish).servings)) acc[g] = (acc[g] ?? 0) + v; }
    return acc;
  });
  for (let i = 0; i < 7; i++) {
    for (const g of SPREAD_GROUPS) {
      const a = dayServ[i][g] ?? 0;
      if (a >= 1.5) penalty += 1; // dos del mismo grupo en un día
      if (a >= 0.5 && (dayServ[i + 1]?.[g] ?? 0) >= 0.5) penalty += 1;
    }
    for (const id of slotIds(state, days[i], 'dinner')) {
      const c = state.dishes[id] && dishClass(state.dishes[id]);
      if (c && ((c.servings.legumbre ?? 0) >= 0.8 || (c.servings.carne_roja ?? 0) >= 0.8)) penalty += 0.5;
    }
    const cook = state.nutri.settings.cookMin[days[i]];
    if (cook) for (const m of MEALS) for (const id of slotIds(state, days[i], m)) if ((state.dishes[id]?.minutes ?? 0) > cook) penalty += 2;
  }
  return -penalty;
}

/** Busca intercambios entre huecos libres de bloqueo que mejoren el reparto. No añade ni quita platos. */
export function reorganizeWeek(state, startISO, { today = todayISO(), maxSwaps = 8 } = {}) {
  const movable = (s) => weekDays(startISO).flatMap((date) => MEALS.map((meal) => ({ date, meal })))
    .filter(({ date, meal }) => date >= today && !s.days[date]?.off && !s.nutri.locks[date]?.[meal] && !s.nutri.consumed[date]?.[meal] && slotIds(s, date, meal).length);
  let cur = state;
  const swaps = [];
  const baseline = layoutScore(state, startISO, { today });
  for (let n = 0; n < maxSwaps; n++) {
    const slots = movable(cur);
    const curScore = layoutScore(cur, startISO, { today });
    let best = null;
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i]; const b = slots[j];
        const ia = slotIds(cur, a.date, a.meal); const ib = slotIds(cur, b.date, b.meal);
        if (ia.join() === ib.join()) continue;
        const next = setIds(setIds(cur, a.date, a.meal, ib), b.date, b.meal, ia);
        const sc = layoutScore(next, startISO, { today });
        if (sc > curScore && (!best || sc > best.sc)) best = { a, b, ia, ib, next, sc };
      }
    }
    if (!best) break;
    swaps.push({ from: best.a, to: best.b, fromIds: best.ia, toIds: best.ib, gain: best.sc - curScore });
    cur = best.next;
  }
  return { swaps, state: cur, before: baseline, after: layoutScore(cur, startISO, { today }), changed: swaps.length > 0 };
}

export { seasonOf, addDays, parseISO };
