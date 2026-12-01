// Modelo de datos de la parte nutricional: familia, comidas marcadas como hechas, bloqueos, descartes y preferencias.
// Vive en `state.nutri`. Todo es opcional: un estado antiguo sin `nutri` sigue siendo válido y recibe valores por defecto.
// Este módulo no importa lib.js (lib.js lo importa a él), así que valida fechas por su cuenta.

import { ALLERGENS } from './nutri-foods.js';
import { RULESETS, ALL_GROUPS } from './nutri-rules.js';

export const MEAL_IDS = ['lunch', 'dinner'];
export const MEMBER_KINDS = { adulto: 'Adulto', adolescente: 'Adolescente', nino: 'Niño', pequeno: 'Niño pequeño' };
export const MAX_MEMBERS = 10;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isISO = (s) => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const text = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const int = (v, a, b, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= a && n <= b ? n : d; };
const safeId = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);

/** Edad aproximada → tipo de comensal. */
export function kindForAge(age) {
  if (age < 4) return 'pequeno';
  if (age < 12) return 'nino';
  if (age < 18) return 'adolescente';
  return 'adulto';
}

/** Familia de ejemplo de la que parte la app: 2 adultos, 1 adolescente y 2 niños pequeños. Todo editable. */
export function defaultFamily() {
  return [
    { id: 'm1', name: 'Adulto 1', age: 40, kind: 'adulto', allergies: [], dislikes: [], likes: [] },
    { id: 'm2', name: 'Adulto 2', age: 40, kind: 'adulto', allergies: [], dislikes: [], likes: [] },
    { id: 'm3', name: 'Adolescente', age: 14, kind: 'adolescente', allergies: [], dislikes: [], likes: [] },
    { id: 'm4', name: 'Niño pequeño 1', age: 2, kind: 'pequeno', allergies: [], dislikes: [], likes: [] },
    { id: 'm5', name: 'Niño pequeño 2', age: 3, kind: 'pequeno', allergies: [], dislikes: [], likes: [] },
  ];
}

export const emptyNutri = () => ({
  family: defaultFamily(),
  familyCustom: false, // true cuando la persona ya ha editado la familia (si no, se muestra el ejemplo)
  consumed: {}, // { '2026-12-01': { lunch: true } }  comidas realmente hechas
  locks: {}, // { fecha: { lunch: true } }  comidas que «Completar semana» no puede tocar
  dismissed: {}, // { clave de sugerencia: fecha hasta la que no se vuelve a proponer }
  blocked: [], // ids de plato o claves de receta que no se deben volver a sugerir
  settings: { profile: 'general', overrides: {}, cookMin: {}, meals: ['lunch', 'dinner'], weekdayOnlyKids: false },
});

function cleanMember(m, i) {
  if (!m || typeof m !== 'object') return null;
  const age = int(m.age, 0, 110, 30);
  const name = text(m.name, 30) || `Persona ${i + 1}`;
  const kind = Object.hasOwn(MEMBER_KINDS, m.kind) ? m.kind : kindForAge(age);
  const list = (v, max, n) => (Array.isArray(v) ? [...new Set(v.map((x) => text(x, n)).filter(Boolean))].slice(0, max) : []);
  return {
    id: safeId(m.id) ? m.id : `m${i + 1}`,
    name, age, kind,
    allergies: Array.isArray(m.allergies) ? [...new Set(m.allergies.filter((a) => Object.hasOwn(ALLERGENS, a)))] : [],
    dislikes: list(m.dislikes, 20, 30),
    likes: list(m.likes, 20, 30),
  };
}

/** Valida y normaliza `state.nutri`. `dishIds` = ids de platos existentes (para limpiar bloqueos huérfanos). */
export function sanitizeNutri(raw, dishIds = new Set()) {
  const out = emptyNutri();
  if (!raw || typeof raw !== 'object') return out;

  if (Array.isArray(raw.family) && raw.family.length) {
    const seen = new Set();
    const fam = [];
    for (const [i, m] of raw.family.slice(0, MAX_MEMBERS).entries()) {
      const c = cleanMember(m, i);
      if (!c) continue;
      if (seen.has(c.id)) c.id = `m${i + 1}-${fam.length + 1}`;
      seen.add(c.id);
      fam.push(c);
    }
    if (fam.length) { out.family = fam; out.familyCustom = raw.familyCustom === true; }
  }

  const flags = (src) => {
    const res = {};
    if (!src || typeof src !== 'object') return res;
    for (const [date, meals] of Object.entries(src)) {
      if (!isISO(date) || !meals || typeof meals !== 'object') continue;
      const day = {};
      for (const meal of MEAL_IDS) if (meals[meal] === true) day[meal] = true;
      if (Object.keys(day).length) res[date] = day;
    }
    return res;
  };
  out.consumed = flags(raw.consumed);
  out.locks = flags(raw.locks);

  if (raw.dismissed && typeof raw.dismissed === 'object') {
    for (const [k, until] of Object.entries(raw.dismissed).slice(0, 200)) {
      if (/^[\w:.\-|]{1,80}$/.test(k) && isISO(until)) out.dismissed[k] = until;
    }
  }
  if (Array.isArray(raw.blocked)) {
    out.blocked = [...new Set(raw.blocked.filter((k) => typeof k === 'string' && /^[\w:.\-]{1,80}$/.test(k) && (!k.startsWith('dish:') || dishIds.has(k.slice(5)))))].slice(0, 200);
  }

  const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  if (Object.hasOwn(RULESETS, s.profile)) out.settings.profile = s.profile;
  if (s.overrides && typeof s.overrides === 'object') {
    for (const [setId, groups] of Object.entries(s.overrides)) {
      if (!Object.hasOwn(RULESETS, setId) || !groups || typeof groups !== 'object') continue;
      for (const [g, o] of Object.entries(groups)) {
        if (!Object.hasOwn(RULESETS[setId].groups, g) || !o || typeof o !== 'object') continue;
        const ov = {};
        if (o.min != null) ov.min = int(o.min, 0, 99, 0);
        if (o.max != null) ov.max = int(o.max, 0, 99, 0);
        if (Object.keys(ov).length) (out.settings.overrides[setId] ??= {})[g] = ov;
      }
    }
  }
  if (s.cookMin && typeof s.cookMin === 'object') {
    for (const [date, m] of Object.entries(s.cookMin).slice(0, 400)) if (isISO(date)) { const n = int(m, 5, 240, 0); if (n) out.settings.cookMin[date] = n; }
  }
  if (Array.isArray(s.meals)) { const m = s.meals.filter((x) => MEAL_IDS.includes(x)); if (m.length) out.settings.meals = [...new Set(m)]; }
  out.settings.weekdayOnlyKids = s.weekdayOnlyKids === true;
  return out;
}

/** Campos nutricionales extra de un plato (se llaman desde sanitizeState de lib.js). */
export function sanitizeDishNutri(d) {
  const out = {};
  const cost = int(d.cost, 1, 3, 0);
  if (cost) out.cost = cost;
  if (Array.isArray(d.season)) { const s = [...new Set(d.season.filter((x) => ['primavera', 'verano', 'otono', 'invierno'].includes(x)))]; if (s.length) out.season = s; }
  if (d.leftovers === true) out.leftovers = true;
  const portions = int(d.portions, 1, 20, 0);
  if (portions) out.portions = portions;
  if (Array.isArray(d.allergens)) { const a = [...new Set(d.allergens.filter((x) => Object.hasOwn(ALLERGENS, x)))]; if (a.length) out.allergens = a; }
  if (typeof d.sourceId === 'string' && /^rec-\d{1,3}$/.test(d.sourceId)) out.sourceId = d.sourceId;
  const n = d.nutri;
  if (n && typeof n === 'object' && n.manual === true) {
    const groups = {};
    if (n.groups && typeof n.groups === 'object') {
      for (const [g, v] of Object.entries(n.groups)) {
        const x = Math.round(Number(v) * 100) / 100;
        if (ALL_GROUPS.includes(g) && Number.isFinite(x) && x > 0 && x <= 10) groups[g] = x;
      }
    }
    const present = Array.isArray(n.present) ? [...new Set(n.present.filter((g) => ALL_GROUPS.includes(g)))] : [];
    out.nutri = { manual: true, groups, present };
  }
  return out;
}

/** La familia que se usa: la editada, o el ejemplo si todavía no se ha tocado. */
export const familyOf = (state) => state.nutri.family;

export function setConsumed(state, date, meal, on = true) {
  const d = (state.nutri.consumed[date] ??= {});
  if (on) d[meal] = true; else delete d[meal];
  if (!Object.keys(d).length) delete state.nutri.consumed[date];
}
export const isConsumed = (state, date, meal) => state.nutri.consumed[date]?.[meal] === true;

export function setLocked(state, date, meal, on = true) {
  const d = (state.nutri.locks[date] ??= {});
  if (on) d[meal] = true; else delete d[meal];
  if (!Object.keys(d).length) delete state.nutri.locks[date];
}
export const isLocked = (state, date, meal) => state.nutri.locks[date]?.[meal] === true;

export function dismiss(state, key, untilISO) { state.nutri.dismissed[key] = untilISO; }
export const isDismissed = (state, key, today) => { const u = state.nutri.dismissed[key]; return !!u && u >= today; };

export function blockSuggestion(state, key, on = true) {
  const set = new Set(state.nutri.blocked);
  if (on) set.add(key); else set.delete(key);
  state.nutri.blocked = [...set];
}
export const isBlocked = (state, key) => state.nutri.blocked.includes(key);

/** Limpia fechas con más de `keepDays` días para que el almacenamiento no crezca sin límite. */
export function pruneNutri(nutri, cutoffISO) {
  for (const k of ['consumed', 'locks']) for (const d of Object.keys(nutri[k])) if (d < cutoffISO) delete nutri[k][d];
  for (const d of Object.keys(nutri.settings.cookMin)) if (d < cutoffISO) delete nutri.settings.cookMin[d];
  for (const k of Object.keys(nutri.dismissed)) if (nutri.dismissed[k] < cutoffISO) delete nutri.dismissed[k];
}
