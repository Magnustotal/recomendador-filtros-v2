// Motor de evaluación nutricional semanal. Funciones puras y deterministas: mismo estado, mismo resultado.
// Lee el plan (lo planificado) y las comidas marcadas como hechas (lo comido), y las compara con las reglas de nutri-rules.js.
//
// Principios:
//  - Solo se registran almuerzos y cenas. Los objetivos diarios que incluyen otras comidas (verduras, fruta, cereales, lácteos)
//    no se declaran incumplidos: se informa de lo registrado y se marca «información insuficiente».
//  - Las cantidades testimoniales no son raciones (ver nutri-classify.js).
//  - Una comida con «Comemos fuera» no se evalúa.

import { MEALS, addDays, weekDays, slotIds, todayISO } from './lib.js';
import { classifyDish } from './nutri-classify.js';
import { effectiveRules, PARENT } from './nutri-rules.js';

const round1 = (n) => Math.round(n * 10) / 10;
const cache = new WeakMap(); // plato → clasificación (el plato es inmutable en el estado)

/** Clasificación de un plato con caché. Los comensales de la receta salen del propio plato (portions). */
export function dishClass(dish) {
  let c = cache.get(dish);
  if (!c) { c = classifyDish(dish); cache.set(dish, c); }
  return c;
}

/** Los 14 huecos de la semana con su estado. */
export function weekSlots(state, startISO, { today = todayISO() } = {}) {
  const out = [];
  for (const date of weekDays(startISO)) {
    const off = state.days[date]?.off ?? '';
    for (const meal of MEALS) {
      const ids = slotIds(state, date, meal);
      out.push({
        date, meal, ids, off,
        consumed: state.nutri.consumed[date]?.[meal] === true,
        locked: state.nutri.locks[date]?.[meal] === true,
        past: date < today,
        empty: ids.length === 0,
      });
    }
  }
  return out;
}

/** Suma las raciones de un conjunto de huecos. `onlyConsumed` cuenta solo lo marcado como hecho. */
export function sumSlots(state, slots, { meals = MEALS, onlyConsumed = false } = {}) {
  const servings = {};
  const present = {}; // grupo → nº de comidas donde está presente sin llegar a ración
  const perDay = {};
  const unknown = []; // platos sin clasificar (no aportan datos)
  let counted = 0;
  for (const s of slots) {
    if (!meals.includes(s.meal) || s.off === 'fuera' || s.off === 'festivo' && !s.ids.length) continue;
    if (onlyConsumed && !s.consumed) continue;
    if (!s.ids.length) continue;
    counted += 1;
    for (const id of s.ids) {
      const dish = state.dishes[id];
      if (!dish) continue;
      const c = dishClass(dish);
      if (c.basis === 'ninguna') { unknown.push(dish.name); continue; }
      for (const [g, v] of Object.entries(c.servings)) {
        servings[g] = (servings[g] ?? 0) + v;
        (perDay[g] ??= {})[s.date] = (perDay[g][s.date] ?? 0) + v;
      }
      for (const g of c.present) {
        present[g] = (present[g] ?? 0) + 1;
        // La presencia de un subgrupo también es presencia del padre (carne procesada → carne), sin sumar ración.
        const p = PARENT[g];
        if (p) present[p] = (present[p] ?? 0) + 1;
      }
    }
  }
  for (const g of Object.keys(servings)) servings[g] = round1(servings[g]);
  return { servings, present, perDay, unknown: [...new Set(unknown)], counted };
}

const STATUS_LABEL = {
  cumplido: 'Cumplido', pendiente: 'Pendiente', parcial: 'Casi', limite: 'En el límite', exceso: 'Te pasas', dentro: 'Dentro del límite',
  vigilar: 'Presente', ok: 'Sin problema', sin_datos: 'Sin datos', insuficiente: 'Información insuficiente', no_cumplido: 'No se ha cumplido', libre: 'Sin objetivo fijo',
};
export const statusLabel = (s) => STATUS_LABEL[s] ?? s;

/** Evalúa una regla con los valores planificado y comido. */
function evalRule(id, rule, planned, eaten, ctx) {
  const v = planned.servings[id] ?? 0;
  const e = eaten.servings[id] ?? 0;
  const pres = planned.present[id] ?? 0;
  const base = { id, rule, planned: round1(v), eaten: round1(e), presence: pres, unit: rule.unit, label: rule.label, emoji: rule.emoji };

  if (rule.allMeals && rule.period === 'day') {
    // Objetivo diario que incluye comidas que la app no registra.
    const days = ctx.activeDays;
    const perDay = planned.perDay[id] ?? {};
    const over = rule.max != null && Object.values(perDay).some((x) => x > rule.max);
    const avg = days ? round1(v / days) : 0;
    if (over) return { ...base, status: 'exceso', value: v, avg, partial: true, detail: `Algún día pasa de ${rule.max} ${rule.unit.replace(' al día', '')} solo con almuerzo y cena.` };
    return { ...base, status: v > 0 && rule.min && avg >= rule.min ? 'cumplido' : 'insuficiente', value: v, avg, partial: true, detail: `Solo cuentan almuerzos y cenas (media de ${avg} raciones por día planificado). El desayuno, la merienda y el tentempié no se registran, así que no se puede decir si falta.` };
  }

  const remaining = ctx.remainingSlots;
  switch (rule.kind) {
    case 'min': {
      if (v >= rule.min) return { ...base, status: 'cumplido', value: v, missing: 0 };
      const missing = round1(rule.min - v);
      const status = ctx.weekOver ? 'no_cumplido' : v > 0 ? 'parcial' : 'pendiente';
      return { ...base, status, value: v, missing, canStillReach: remaining >= Math.ceil(missing) };
    }
    case 'max': {
      if (v > rule.max) return { ...base, status: 'exceso', value: v, over: round1(v - rule.max) };
      if (v === rule.max) return { ...base, status: 'limite', value: v, room: 0 };
      return { ...base, status: 'dentro', value: v, room: round1(rule.max - v) };
    }
    case 'range': {
      if (v > rule.max) return { ...base, status: 'exceso', value: v, over: round1(v - rule.max) };
      if (v >= rule.min) return { ...base, status: 'cumplido', value: v, room: round1(rule.max - v) };
      return { ...base, status: ctx.weekOver ? 'no_cumplido' : v > 0 ? 'parcial' : 'pendiente', value: v, missing: round1(rule.min - v), canStillReach: remaining >= Math.ceil(rule.min - v) };
    }
    case 'minimize': return { ...base, status: v >= 1 || pres ? 'vigilar' : 'ok', value: v };
    case 'prefer': return { ...base, status: v > 0 ? 'ok' : 'libre', value: v };
    default: return { ...base, status: pres || v ? 'ok' : 'libre', value: v };
  }
}

// Pesos del indicador global. Solo puntúan las reglas con cifra y verificadas. Documentado en docs/equilibrio.md.
export const SCORE_WEIGHTS = { legumbre: 2, pescado: 2, huevo: 1, carne: 1.5, fruto_seco: 1, carne_procesada: 1 };

function ruleScore(r) {
  const { rule, value: v } = r;
  if (rule.kind === 'min') return Math.min(1, v / rule.min);
  if (rule.kind === 'max') return v <= rule.max ? 1 : Math.max(0, 1 - (v - rule.max) / Math.max(1, rule.max));
  if (rule.kind === 'range') return v > rule.max ? Math.max(0, 1 - (v - rule.max) / Math.max(1, rule.max)) : Math.min(1, v / rule.min);
  return 1;
}

/**
 * Indicador global orientativo (0-100). No es clínico ni un diagnóstico.
 * Media ponderada de la puntuación (0 a 1) de las reglas semanales con cifra verificada:
 *  mínimo → min(1, valor/mínimo); máximo → 1 si no se pasa, y baja en proporción al exceso; intervalo → como mínimo y como máximo.
 * Las reglas cualitativas y las diarias con información insuficiente no puntúan. Con menos de la mitad de comidas planificadas
 * se marca como «plan incompleto». Para carne_procesada (minimizar) puntúa 1 si no hay raciones completas.
 */
export function globalScore(groups, { filledRatio }) {
  let sum = 0;
  let wsum = 0;
  const parts = [];
  for (const g of groups) {
    const w = SCORE_WEIGHTS[g.id];
    if (!w || !g.rule.verified || g.partial) continue;
    let s;
    if (g.id === 'carne_procesada') s = g.value >= 1 ? 0.5 : 1;
    else if (!['min', 'max', 'range'].includes(g.rule.kind)) continue;
    else s = ruleScore(g);
    sum += w * s; wsum += w;
    parts.push({ id: g.id, weight: w, score: Math.round(s * 100) / 100 });
  }
  if (!wsum || filledRatio === 0) return { score: null, parts, incomplete: true, label: 'Planifica algunas comidas para ver el indicador.' };
  const score = Math.round((sum / wsum) * 100);
  const incomplete = filledRatio < 0.5;
  const label = score >= 85 ? 'Muy equilibrada' : score >= 65 ? 'Bastante equilibrada' : score >= 40 ? 'Mejorable' : 'Poco equilibrada';
  return { score, parts, incomplete, label: incomplete ? `${label} (plan incompleto)` : label };
}

/**
 * Evaluación completa de una semana.
 * Devuelve groups (según el panel del perfil), slots, cobertura, avisos y el indicador global.
 */
const evalCache = new WeakMap(); // estado → evaluaciones ya hechas (el estado es inmutable: cada cambio crea otro objeto)
export function evaluateWeek(state, startISO, { profile = state.nutri.settings.profile, today = todayISO() } = {}) {
  const key = `${startISO}|${profile}|${today}`;
  let byKey = evalCache.get(state);
  if (!byKey) evalCache.set(state, (byKey = new Map()));
  if (!byKey.has(key)) byKey.set(key, computeWeek(state, startISO, profile, today));
  return byKey.get(key);
}

function computeWeek(state, startISO, profile, today) {
  const rules = effectiveRules(profile, state.nutri.settings.overrides);
  const slots = weekSlots(state, startISO, { today });
  const meals = rules.meals;
  const usable = slots.filter((s) => meals.includes(s.meal) && s.off !== 'fuera');
  const planned = sumSlots(state, slots, { meals });
  const eaten = sumSlots(state, slots, { meals, onlyConsumed: true });
  const activeDays = new Set(usable.filter((s) => s.ids.length).map((s) => s.date)).size;
  const remainingSlots = usable.filter((s) => s.empty && !s.past && !s.locked).length;
  const weekOver = addDays(startISO, 6) < today;
  const ctx = { activeDays, remainingSlots, weekOver };
  const groups = rules.panel.map((id) => evalRule(id, rules.groups[id], planned, eaten, ctx)).filter(Boolean);
  const filled = usable.filter((s) => s.ids.length).length;
  const filledRatio = usable.length ? filled / usable.length : 0;
  const notes = [];
  if (planned.unknown.length) notes.push(`${planned.unknown.length === 1 ? 'Un plato' : planned.unknown.length + ' platos'} sin clasificar (${planned.unknown.slice(0, 3).join(', ')}): añade ingredientes para que cuenten.`);
  const consumedCount = usable.filter((s) => s.consumed).length;
  return {
    profile, rules, groups, slots, startISO,
    planned, eaten,
    coverage: { usable: usable.length, filled, empty: usable.filter((s) => s.empty).length, consumed: consumedCount, remainingSlots, filledRatio },
    notes, weekOver,
    score: globalScore(groups, { filledRatio }),
  };
}

/** Objetivos pendientes, límites alcanzados, excesos y datos insuficientes, ya agrupados para los contadores. */
export function summarize(ev) {
  const pending = ev.groups.filter((g) => ['pendiente', 'parcial', 'no_cumplido'].includes(g.status));
  const done = ev.groups.filter((g) => g.status === 'cumplido');
  const limits = ev.groups.filter((g) => g.status === 'limite');
  const excess = ev.groups.filter((g) => g.status === 'exceso');
  const insufficient = ev.groups.filter((g) => g.status === 'insuficiente');
  return { pending, done, limits, excess, insufficient };
}

/** Historial de las últimas `n` semanas (incluida la actual): raciones y puntuación, para detectar carencias repetidas. */
export function history(state, startISO, { n = 4, profile = state.nutri.settings.profile, today = todayISO() } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const start = addDays(startISO, -7 * i);
    const ev = evaluateWeek(state, start, { profile, today });
    const hasConsumed = ev.coverage.consumed > 0;
    out.push({
      start, basis: hasConsumed ? 'comido' : 'planificado',
      servings: hasConsumed ? ev.eaten.servings : ev.planned.servings,
      filled: ev.coverage.filled, score: ev.score.score,
    });
  }
  return out;
}

/** Semanas consecutivas (desde la anterior) en las que un grupo con mínimo no llegó. Sirve para priorizar sugerencias. */
export function repeatedGaps(state, startISO, opts = {}) {
  const h = history(state, addDays(startISO, -7), { ...opts, n: 3 });
  const rules = effectiveRules(opts.profile ?? state.nutri.settings.profile, state.nutri.settings.overrides).groups;
  const gaps = {};
  for (const [g, r] of Object.entries(rules)) {
    if (r.period !== 'week' || !['min', 'range'].includes(r.kind) || !r.min) continue;
    let n = 0;
    for (const w of h) { if (w.filled >= 4 && (w.servings[g] ?? 0) < r.min) n += 1; else break; }
    if (n) gaps[g] = n;
  }
  return gaps;
}

