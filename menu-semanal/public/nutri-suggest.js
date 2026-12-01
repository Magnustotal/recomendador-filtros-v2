// Sugerencias: qué plato, en qué hueco y por qué. Determinista, sin IA. Cada sugerencia lleva razones, impacto y avisos.
// Nunca modifica el menú: devuelve propuestas que la persona acepta (ver nutri-plan.js para aplicarlas).
//
// Puntuación = ganancia por objetivos pendientes + reparto en la semana + encaje con la comida, el tiempo y la temporada
//              + preferencias de la familia − penalizaciones (excesos, repetición, tiempo). Los pesos están a la vista abajo.

import { MEALS, MEAL_LABEL, addDays, dayName, weekDays, parseISO, normalizeName, newId, guessEmoji, guessTags, slotIds, todayISO } from './lib.js';
import { dishClass, evaluateWeek, repeatedGaps, weekSlots } from './nutri-engine.js';
import { dishWarnings, likedBy } from './nutri-family.js';
import { RECETARIO } from './nutri-recetario.js';
import { GROUP_LABEL } from './nutri-rules.js';
import { isBlocked, isDismissed } from './nutri-state.js';

export const W = {
  need: 3, // base por cubrir una ración pendiente (se escala por prioridad)
  exceeds: -8, // el plato haría pasar un límite
  nearLimit: -0.6,
  minimize: -1.2,
  neighborSameGroup: -1.5,
  sameDaySameGroup: -2.5,
  repeatInWeek: -3,
  recentlyUsed: -1.5,
  mealFit: 0.7,
  heavyDinner: -0.8,
  lightDinner: 0.5,
  tooLong: -4,
  weekdayLong: -1.2,
  weekendLong: 1,
  inSeason: 0.7,
  outSeason: -0.8,
  favorite: 0.8,
  likes: 0.5,
  dislike: -2,
  warn: -0.3,
  azul: 1.5,
  gap: 0.5,
};
const PRIORITY = { legumbre: 1.2, pescado: 1.2, fruto_seco: 0.8, verdura: 0.6, huevo: 0.8, cereal: 0.5 };
const COOLDOWN_DAYS = 10;

export const seasonOf = (iso) => {
  const m = parseISO(iso).getMonth() + 1;
  return m >= 3 && m <= 5 ? 'primavera' : m >= 6 && m <= 8 ? 'verano' : m >= 9 && m <= 11 ? 'otono' : 'invierno';
};
const nice = (g) => (GROUP_LABEL[g] ?? g).toLowerCase();
const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const mealWord = (meal) => (meal === 'lunch' ? 'a mediodía' : 'por la noche');
const WEEKDAY = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dayWord = (iso) => WEEKDAY[parseISO(iso).getDay()];

/** Platos propios + recetas del recetario no incorporadas ni bloqueadas, con su clasificación y avisos. */
export function candidates(state, { includeRecetario = true } = {}) {
  const out = [];
  const names = new Set();
  for (const d of Object.values(state.dishes)) {
    names.add(normalizeName(d.name));
    out.push({ key: `dish:${d.id}`, dish: d, isNew: false });
  }
  if (includeRecetario) {
    const sources = new Set(Object.values(state.dishes).map((d) => d.sourceId).filter(Boolean));
    for (const r of RECETARIO) {
      if (sources.has(r.id) || names.has(normalizeName(r.name))) continue;
      out.push({ key: `rec:${r.id}`, dish: { ...r, id: r.id, tags: guessTags(r.name), meals: [r.meal], favorite: false, frozen: r.freeze, leftovers: r.left, season: r.season, minutes: r.minutes, level: r.level, cost: r.cost, portions: 4 }, isNew: true });
    }
  }
  const family = state.nutri.family;
  return out
    .filter((c) => !isBlocked(state, c.key))
    .map((c) => ({ ...c, cls: dishClass(c.dish), warnings: dishWarnings(c.dish, family) }))
    .filter((c) => !c.warnings.some((w) => w.level === 'bloqueo'));
}

/** Pasa un candidato del recetario a plato propio (con sourceId). Devuelve estado nuevo e id. */
export function materialize(state, cand, { meal = null, today = todayISO() } = {}) {
  if (!cand.isNew) return { state, id: cand.dish.id };
  const r = cand.dish;
  const id = newId();
  const dish = {
    id, name: r.name, emoji: guessEmoji(r.name), meals: meal ? [meal] : [], createdAt: today, tags: guessTags(r.name), favorite: false,
    frozen: !!r.frozen, minutes: r.minutes ?? 0, level: r.level ?? '', recipe: '', ingredients: r.ingredients,
    cost: r.cost ?? undefined, season: r.season?.length ? r.season : undefined, leftovers: r.leftovers || undefined, portions: 4, sourceId: r.id,
  };
  for (const k of Object.keys(dish)) if (dish[k] === undefined) delete dish[k];
  return { state: { ...state, dishes: { ...state.dishes, [id]: dish } }, id };
}

/** Contexto compartido para puntuar: evaluación actual, huecos, uso reciente y carencias repetidas. */
export function buildContext(state, startISO, { today = todayISO(), includeRecetario = true, profile } = {}) {
  const ev = evaluateWeek(state, startISO, { today, profile });
  const lastUsed = {};
  for (const [date, day] of Object.entries(state.plan)) for (const meal of MEALS) for (const id of day[meal] ?? []) if (!lastUsed[id] || date > lastUsed[id]) lastUsed[id] = date;
  const planned = new Map(); // id plato → fechas en la semana
  for (const date of weekDays(startISO)) for (const meal of MEALS) for (const id of slotIds(state, date, meal)) planned.set(id, [...(planned.get(id) ?? []), date]);
  return {
    state, startISO, today, ev, family: state.nutri.family, cands: candidates(state, { includeRecetario }),
    gaps: repeatedGaps(state, startISO, { today, profile }), lastUsed, planned,
    rules: ev.rules.groups, byId: Object.fromEntries(ev.groups.map((g) => [g.id, g])),
  };
}

/** Huecos libres donde se puede proponer algo. */
export function openSlots(ctx, { meals = ctx.state.nutri.settings.meals } = {}) {
  return ctx.ev.slots.filter((s) => s.empty && !s.past && s.date >= ctx.today && !s.locked && !s.consumed && !s.off && meals.includes(s.meal));
}

function neighborDays(date) { return [addDays(date, -1), addDays(date, 1)]; }

/** Puntúa colocar un candidato en un hueco. Devuelve la puntuación y los motivos. */
export function scorePlacement(ctx, cand, slot, { goal = null, mode = {} } = {}) {
  const { cls, dish } = cand;
  const parts = [];
  const reasons = [];
  let exceeds = false;
  const add = (v, why) => { if (v) parts.push({ v: Math.round(v * 100) / 100, why }); };
  const impact = [];

  // 1) Ganancia por objetivos y límites.
  for (const g of ctx.ev.groups) {
    const s = cls.servings[g.id] ?? 0;
    const r = g.rule;
    if (g.partial) continue;
    if (s > 0 && ['pendiente', 'parcial', 'no_cumplido'].includes(g.status) && g.missing > 0) {
      const gain = (Math.min(s, g.missing) / g.missing) * W.need * (PRIORITY[g.id] ?? 1);
      add(gain, `cubre ${g.id}`);
      impact.push({ group: g.id, label: g.label, before: g.value, after: Math.round((g.value + s) * 10) / 10, target: targetText(r), kind: 'gain' });
      if (g.id === goal || !goal) reasons.push({ w: gain, text: `Faltan ${fmt(g.missing)} ${g.missing === 1 ? 'ración' : 'raciones'} de ${nice(g.id)} esta semana.` });
    }
    if (s > 0 && ['max', 'range'].includes(r.kind) && r.max != null) {
      const room = r.max - g.value;
      if (s > room + 1e-9) { add(W.exceeds, `pasa el límite de ${g.id}`); exceeds = true; impact.push({ group: g.id, label: g.label, before: g.value, after: Math.round((g.value + s) * 10) / 10, target: targetText(r), kind: 'over' }); }
      else if (s >= room - 1e-9) { add(W.nearLimit, `llega al límite de ${g.id}`); impact.push({ group: g.id, label: g.label, before: g.value, after: Math.round((g.value + s) * 10) / 10, target: targetText(r), kind: 'limit' }); }
    }
    if (r.kind === 'minimize' && (s >= 1 || (cls.present.includes(g.id) && !s))) {
      if (s >= 1) { add(W.minimize * 1.5, `${g.id} a reducir`); }
      else if (g.id === 'carne_procesada') add(W.minimize / 2, 'presencia de procesados');
    }
    if (g.id === 'pescado_azul' && s >= 0.5 && g.planned < 1) { add(W.azul, 'pescado azul'); reasons.push({ w: W.azul, text: 'Aún no hay pescado azul esta semana y conviene alternarlo con el blanco.' }); impact.push({ group: g.id, label: g.label, before: g.planned, after: Math.round((g.planned + s) * 10) / 10, target: 'priorizar', kind: 'gain' }); }
    if (g.id === 'carne_roja' && s >= 0.5) add(-0.5, 'carne roja');
    if (g.id === 'carne_blanca' && s >= 0.5) add(0.3, 'carne blanca');
    if (g.id === 'cereal_integral' && s >= 0.5) add(0.5, 'integral');
    const gap = ctx.gaps[g.id];
    if (gap && s >= 0.5) { add(W.gap * gap, 'carencia repetida'); reasons.push({ w: W.gap * gap, text: `Llevas ${gap} ${gap === 1 ? 'semana' : 'semanas'} seguidas sin llegar a ${nice(g.id)}.` }); }
  }

  // 2) Reparto en la semana: no concentrar el mismo grupo en días contiguos.
  let spreadOk = [];
  for (const g of ctx.ev.groups) {
    const s = cls.servings[g.id] ?? 0;
    if (s < 0.5 || !['min', 'range', 'max'].includes(g.rule.kind) || g.partial) continue;
    const perDay = ctx.ev.planned.perDay[g.id] ?? {};
    const same = (perDay[slot.date] ?? 0) >= 0.5;
    const nb = neighborDays(slot.date).filter((d) => (perDay[d] ?? 0) >= 0.5).length;
    if (same) add(W.sameDaySameGroup, `${g.id} ya está ese día`);
    if (nb) add(W.neighborSameGroup * nb, `${g.id} en días contiguos`);
    if (!same && !nb && g.rule.kind !== 'max') spreadOk.push(g.id);
  }
  const mainGoal = goal && spreadOk.includes(goal) ? goal : spreadOk[0];
  if (mainGoal) reasons.push({ w: 1.5, text: `${cap(dayWord(slot.date))} ${mealWord(slot.meal)} reparte bien las ${nice(mainGoal)}: no hay ese día ni el anterior ni el siguiente.` });

  // 3) Encaje con la comida, el tiempo y la temporada.
  if (dish.meals?.includes(slot.meal)) add(W.mealFit, 'encaja con la comida');
  const heavy = (cls.servings.legumbre ?? 0) >= 0.8 || (cls.servings.carne_roja ?? 0) >= 0.8;
  const light = (cls.servings.verdura ?? 0) >= 0.7 && !heavy;
  if (slot.meal === 'dinner' && heavy) add(W.heavyDinner, 'plato contundente para cenar');
  if (slot.meal === 'dinner' && light) { add(W.lightDinner, 'cena ligera'); }
  if (slot.meal === 'lunch' && heavy) add(0.4, 'plato de cuchara a mediodía');
  const sameDayOther = slotIds(ctx.state, slot.date, slot.meal === 'lunch' ? 'dinner' : 'lunch');
  for (const id of sameDayOther) {
    const o = ctx.state.dishes[id];
    if (!o) continue;
    const oc = dishClass(o);
    for (const g of ['legumbre', 'carne', 'pescado', 'huevo', 'pasta', 'arroz']) if ((oc.servings[g] ?? 0) >= 0.5 && (cls.servings[g] ?? 0) >= 0.5) add(-1.2, `repite ${g} el mismo día`);
  }
  const cook = ctx.state.nutri.settings.cookMin[slot.date];
  const minutes = dish.minutes || 0;
  if (cook && minutes > cook) { add(W.tooLong, 'tarda más de lo disponible'); reasons.push({ w: -1, text: `Tarda ${minutes} min y ese día solo tienes ${cook}.` }); }
  else if (cook && minutes && minutes <= cook) { add(1, 'cabe en el tiempo'); reasons.push({ w: 1, text: `Cocinas en ${minutes} min, y ese día dispones de ${cook}.` }); }
  const wd = parseISO(slot.date).getDay();
  const weekend = wd === 0 || wd === 6;
  if (!weekend && minutes >= 60) add(W.weekdayLong, 'elaborado entre semana');
  if (weekend && (minutes >= 60 || dish.level === 'dificil')) { add(W.weekendLong, 'elaborado en fin de semana'); reasons.push({ w: 0.8, text: 'Es un plato elaborado y el fin de semana hay más tiempo.' }); }
  if (cook && (dish.frozen || dish.freeze)) add(0.5, 'congelado');
  const season = seasonOf(slot.date);
  if (dish.season?.length) { if (dish.season.includes(season)) add(W.inSeason, 'de temporada'); else add(W.outSeason, 'fuera de temporada'); }

  // 4) Repetición.
  const used = ctx.planned.get(dish.id) ?? [];
  if (!cand.isNew && used.length) add(W.repeatInWeek * used.length, 'ya está en la semana');
  const last = !cand.isNew ? ctx.lastUsed[dish.id] : null;
  if (last && last !== slot.date && Math.abs((parseISO(slot.date) - parseISO(last)) / 86400000) < COOLDOWN_DAYS) add(W.recentlyUsed, 'usado hace poco');

  // 5) Familia, favoritos y modos.
  if (dish.favorite) add(W.favorite, 'favorito');
  const liked = likedBy(dish, ctx.family);
  if (liked.length) { add(W.likes, 'gusta'); reasons.push({ w: 0.5, text: `A ${liked.slice(0, 2).join(' y ')} le${liked.length > 1 ? 's' : ''} gusta.` }); }
  let warnCount = 0;
  for (const w of cand.warnings) {
    if (w.level === 'preferencia') add(W.dislike, w.text);
    else { warnCount += 1; add(W.warn, w.text); }
  }
  if (mode.quick && !(minutes > 0 && minutes <= 30)) add(-5, 'no es rápido');
  if (mode.quick && minutes > 0 && minutes <= 30) add(1, 'rápido');
  if (mode.cheap) add(((dish.cost ?? 2) === 1 ? 1.5 : (dish.cost ?? 2) === 3 ? -1.5 : 0), 'coste');
  if (mode.noRepeat && used.length) add(-20, 'repetido');

  const score = parts.reduce((a, p) => a + p.v, 0);
  reasons.sort((a, b) => b.w - a.w);
  return { cand, slot, score: Math.round(score * 100) / 100, parts, reasons: reasons.slice(0, 3).map((r) => r.text), impact, exceeds, warnings: cand.warnings };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function targetText(r) {
  if (r.kind === 'min') return `mínimo ${r.min} ${r.unit}`;
  if (r.kind === 'max') return `máximo ${r.max} ${r.unit}`;
  if (r.kind === 'range') return r.min === r.max ? `${r.min} ${r.unit}` : `de ${r.min} a ${r.max} ${r.unit}`;
  return r.unit ?? '';
}

/** Mejores colocaciones (plato + hueco) ordenadas, sin las que pasan un límite. */
export function rank(ctx, { goal = null, slots = openSlots(ctx), exclude = new Set(), limit = 10, mode = {}, allowExceed = false } = {}) {
  const out = [];
  const dismissedFor = (key) => isDismissed(ctx.state, key, ctx.today);
  for (const cand of ctx.cands) {
    if (exclude.has(cand.key) || dismissedFor(cand.key)) continue;
    if (mode.onlyMine && cand.isNew) continue;
    if (goal && (cand.cls.servings[goal] ?? 0) < 0.5) continue;
    for (const slot of slots) {
      if (dismissedFor(`${cand.key}|${slot.date}|${slot.meal}`)) continue;
      const p = scorePlacement(ctx, cand, slot, { goal, mode });
      if (p.exceeds && !allowExceed) continue;
      out.push(p);
    }
  }
  out.sort((a, b) => b.score - a.score || a.slot.date.localeCompare(b.slot.date) || a.cand.dish.name.localeCompare(b.cand.dish.name));
  return out.slice(0, limit);
}

/** Objetivos con algo pendiente, del más urgente al menos. */
export function pendingGoals(ctx) {
  return ctx.ev.groups
    .filter((g) => !g.partial && ['pendiente', 'parcial', 'no_cumplido'].includes(g.status) && g.missing > 0 && ['min', 'range'].includes(g.rule.kind))
    .map((g) => ({ g, urgency: (g.missing / Math.max(1, g.rule.min)) * (PRIORITY[g.id] ?? 1) + (g.canStillReach === false ? 5 : 0) + (ctx.gaps[g.id] ?? 0) * 0.3 }))
    .sort((a, b) => b.urgency - a.urgency)
    .map((x) => x.g);
}

/**
 * Sugerencias de la semana: una por objetivo pendiente (el hueco y el plato que mejor lo cubren), sin repetir hueco ni plato.
 * Cada una trae alternativas (otros platos y otros huecos) para las acciones rápidas.
 */
export function suggestWeek(state, startISO, { today = todayISO(), limit = 5, includeRecetario = true, profile, mode = {} } = {}) {
  const ctx = buildContext(state, startISO, { today, includeRecetario: includeRecetario && !mode.onlyMine, profile });
  const slotsAll = openSlots(ctx);
  const goals = pendingGoals(ctx);
  const takenSlots = new Set();
  const takenDishes = new Set();
  const out = [];
  for (const g of goals) {
    if (out.length >= limit) break;
    const slots = slotsAll.filter((s) => !takenSlots.has(`${s.date}|${s.meal}`));
    if (!slots.length) break;
    const ranked = rank(ctx, { goal: g.id, slots, exclude: takenDishes, limit: 12, mode });
    if (!ranked.length) { out.push({ goal: g.id, label: g.label, missing: g.missing, none: true, reason: `No encuentro un plato de ${nice(g.id)} que encaje: añade uno propio o relaja los límites.` }); continue; }
    const best = ranked[0];
    takenSlots.add(`${best.slot.date}|${best.slot.meal}`);
    takenDishes.add(best.cand.key);
    out.push({
      id: `${best.cand.key}|${best.slot.date}|${best.slot.meal}`,
      goal: g.id, goalLabel: g.label, missing: g.missing,
      key: best.cand.key, cand: best.cand, dish: best.cand.dish, isNew: best.cand.isNew,
      date: best.slot.date, meal: best.slot.meal,
      reasons: best.reasons, impact: best.impact, warnings: best.warnings, score: best.score,
      title: `${best.cand.dish.name}: ${dayWord(best.slot.date)} ${mealWord(best.slot.meal)}`,
      alternatives: {
        dishes: dedupe(ranked.slice(1).filter((r) => r.slot.date === best.slot.date && r.slot.meal === best.slot.meal), (r) => r.cand.key).slice(0, 3),
        slots: dedupe(ranked.filter((r) => r.cand.key === best.cand.key && !(r.slot.date === best.slot.date && r.slot.meal === best.slot.meal)), (r) => `${r.slot.date}|${r.slot.meal}`).slice(0, 3),
      },
    });
  }
  return { suggestions: out, ctx };
}

function dedupe(list, keyFn) { const seen = new Set(); return list.filter((x) => { const k = keyFn(x); if (seen.has(k)) return false; seen.add(k); return true; }); }

/** Platos recomendados para un hueco concreto (hoja de «añadir plato»): los mejores por puntuación, con motivo corto. */
export function suggestForSlot(state, startISO, date, meal, { today = todayISO(), limit = 4, includeRecetario = true } = {}) {
  const ctx = buildContext(state, startISO, { today, includeRecetario });
  const slot = ctx.ev.slots.find((s) => s.date === date && s.meal === meal);
  if (!slot || slot.past || slot.locked) return [];
  return rank(ctx, { slots: [slot], limit, allowExceed: false }).filter((r) => r.score > 0 && r.reasons.length);
}

/** Pista discreta para un hueco vacío del calendario: qué grupo le conviene más, si algún plato propio lo cubre. */
export function slotHints(state, startISO, { today = todayISO() } = {}) {
  const ctx = buildContext(state, startISO, { today, includeRecetario: false });
  const hints = {};
  const goals = pendingGoals(ctx).slice(0, 3);
  if (!goals.length) return hints;
  for (const slot of openSlots(ctx)) {
    let best = null;
    for (const g of goals) {
      const perDay = ctx.ev.planned.perDay[g.id] ?? {};
      const crowded = (perDay[slot.date] ?? 0) >= 0.5 || neighborDays(slot.date).some((d) => (perDay[d] ?? 0) >= 0.5);
      if (crowded) continue;
      best = g; break;
    }
    if (best) hints[`${slot.date}|${slot.meal}`] = { group: best.id, label: best.label, emoji: best.emoji };
  }
  return hints;
}

export { weekSlots, MEAL_LABEL, dayName };
