// Clasificador determinista de platos: lee los ingredientes (texto libre con cantidades), el nombre y la corrección manual,
// y devuelve las raciones por persona de cada grupo, los alérgenos, los avisos infantiles y la confianza de la estimación.
// No usa IA ni red. Las cantidades «testimoniales» (menos de un cuarto de ración) cuentan como presencia, no como ración.

import { FOODS, COMPOUNDS } from './nutri-foods.js';
import { PARENT } from './nutri-rules.js';

const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const TESTIMONIAL = 0.25; // por debajo de este valor un ingrediente solo «está presente»
export const DEFAULT_PORTIONS = 4;

const UNIT_G = {
  kg: 1000, g: 1, gr: 1, gramo: 1, gramos: 1, l: 1000, litro: 1000, litros: 1000, ml: 1, cl: 10,
  cucharada: 12, cucharadas: 12, cucharadita: 4, cucharaditas: 4, taza: 200, tazas: 200, vaso: 200, vasos: 200,
  diente: 4, dientes: 4, puñado: 30, punado: 30, punados: 30, pizca: 1, rebanada: 30, rebanadas: 30, loncha: 20, lonchas: 20,
  rodaja: 20, rodajas: 20, rama: 10, ramas: 10, hoja: 3, hojas: 3, paquete: 200, paquetes: 200, tarro: 200, tarros: 200, sobre: 10, sobres: 10,
};
const COUNT_UNITS = new Set(['ud', 'uds', 'unidad', 'unidades', 'u']);
const CAN_UNITS = new Set(['lata', 'latas', 'bote', 'botes']);
const FILLET_UNITS = new Set(['filete', 'filetes']);
const NUMBER_WORDS = { un: 1, una: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4 };

const unitRe = [...Object.keys(UNIT_G), ...COUNT_UNITS, ...CAN_UNITS, ...FILLET_UNITS].sort((a, b) => b.length - a.length).join('|');
const LINE_RE = new RegExp(`^\\s*(?:(\\d+(?:[.,]\\d+)?(?:\\s*/\\s*\\d+)?|½|(?:una|un|medio|media|dos|tres|cuatro)\\b)\\s*)?(?:(${unitRe})\\b\\.?\\s*)?(?:de\\s+)?(.+)$`);

/** Convierte «200 g de lentejas» en {qty, unit, text}. Las comas decimales («1,5 kg») no separan ingredientes. */
export function parseIngredients(text) {
  if (typeof text !== 'string') return [];
  const parts = text.split(/\n|;|,(?!\d)/).map((p) => p.trim()).filter(Boolean).slice(0, 60);
  const out = [];
  for (const raw of parts) {
    const line = norm(raw).replace(/\(.*?\)/g, ' ').replace(/\b(opcional|al gusto|a gusto|para cocinar|para freir|para decorar)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const m = LINE_RE.exec(line);
    if (!m) continue;
    let qty = null;
    if (m[1]) {
      const t = m[1].replace(/\s+/g, '');
      if (t === '½') qty = 0.5;
      else if (t.includes('/')) { const [a, b] = t.split('/'); qty = Number(a) / Number(b); }
      else if (NUMBER_WORDS[t] !== undefined) qty = NUMBER_WORDS[t];
      else qty = Number(t.replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) qty = null;
    }
    const unit = m[2] ?? null;
    const body = (m[3] ?? '').trim();
    if (!body) continue;
    out.push({ raw: raw.slice(0, 80), qty, unit, text: body });
  }
  return out;
}

const compiled = FOODS.map((f) => ({ ...f, re: new RegExp(`\\b(?:${f.k})`) }));
const compoundsRe = COMPOUNDS.map((c) => ({ ...c, re: new RegExp(`\\b(?:${c.k})`) }));

export function findFood(text) {
  const n = norm(text);
  return compiled.find((f) => f.re.test(n)) ?? null;
}

function gramsOf(item, food) {
  if (item.qty == null) return null;
  const u = item.unit;
  if (!u) return item.qty * (food.u ?? 100);
  if (COUNT_UNITS.has(u)) return item.qty * (food.u ?? 100);
  if (CAN_UNITS.has(u)) return item.qty * (food.can ?? (u.startsWith('lata') ? 120 : 400));
  if (FILLET_UNITS.has(u)) return item.qty * (food.u ?? 130);
  if ((u === 'cucharada' || u === 'cucharadas') && food.k.startsWith('aceite')) return item.qty * 10;
  return item.qty * (UNIT_G[u] ?? 1);
}

/** Grupo + todos sus ascendientes, sin repetir (una ración de pescado azul cuenta también como pescado). */
export function expandGroups(groups) {
  const out = new Set();
  for (const g of groups) {
    let cur = g;
    while (cur && !out.has(cur)) { out.add(cur); cur = PARENT[cur]; }
  }
  return [...out];
}

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Clasifica un plato. `portions` = para cuántas personas es la receta (4 por defecto).
 * Devuelve:
 *  servings  raciones por persona por grupo, ya con los grupos padre sumados ({legumbre: 1, carne: 0.2...}).
 *  present   grupos presentes sin llegar a ración (cantidades testimoniales o sin estimar).
 *  items     detalle por ingrediente (para explicar la clasificación).
 *  allergens, flags (avisos infantiles), mercury ('alto'|'medio'|null),
 *  confidence: 'alta' | 'media' | 'baja' | 'muy-baja' | 'manual',  basis: 'manual'|'ingredientes'|'nombre'|'ninguna'.
 */
export function classifyDish(dish, { portions } = {}) {
  const n = Number(portions) > 0 ? Number(portions) : Number(dish.portions) > 0 ? Number(dish.portions) : DEFAULT_PORTIONS;
  const manual = dish.nutri?.manual ? dish.nutri : null;
  const res = { servings: {}, present: [], items: [], allergens: [], flags: [], mercury: null, confidence: 'muy-baja', basis: 'ninguna', estimated: true, portions: n };

  const text = typeof dish.ingredients === 'string' ? dish.ingredients : '';
  const items = parseIngredients(text);

  // 1) Ingredientes: análisis ingrediente a ingrediente.
  const add = (groups, s) => {
    for (const g of expandGroups(groups)) res.servings[g] = round2((res.servings[g] ?? 0) + s);
  };
  const acc = {}; // raciones acumuladas por grupo, incluidas las pequeñas: varias verduras de sofrito suman entre sí
  const addAcc = (groups, s) => { for (const g of expandGroups(groups)) acc[g] = (acc[g] ?? 0) + s; };
  const presence = new Set();
  const allerg = new Set();
  const flags = new Set();
  let quantified = 0;
  let known = 0;
  let estVeg = 0;

  for (const it of items) {
    const food = findFood(it.text);
    if (!food) { res.items.push({ ...it, group: [], note: 'sin clasificar' }); continue; }
    known += 1;
    (food.a ?? []).forEach((a) => allerg.add(a));
    if (food.hg === 'alto' || (food.hg === 'medio' && res.mercury !== 'alto')) res.mercury = food.hg;
    if (food.choke) flags.add('atragantamiento');
    if (food.salt) flags.add('sal');
    if (food.sugar) flags.add('azucar');
    if (food.raw && /crud/.test(norm(it.text))) flags.add('crudo');
    if (!food.g.length) { res.items.push({ ...it, group: [], note: 'condimento' }); continue; }
    if (food.role === 'cond') {
      // Aceite de oliva: presencia habitual. Azúcar y similares: se vigilan por aviso, no suman ración.
      if (food.g.includes('aceite_oliva')) presence.add('aceite_oliva');
      else if (food.g.includes('dulce_ultra')) presence.add('dulce_ultra');
      res.items.push({ ...it, group: food.g, note: 'condimento' });
      continue;
    }
    let portion = food.p;
    if (food.dry && /\b(cocid|de bote|en conserva|de lata)/.test(norm(it.text + ' ' + (it.unit ?? '')))) portion *= 2.5;
    if (CAN_UNITS.has(it.unit ?? '') && food.dry) portion = food.p * 2.5;
    const grams = gramsOf(it, food);
    let s;
    let estimated = false;
    if (grams == null) {
      s = food.e ?? 1;
      estimated = true;
      if (food.g.includes('verdura')) { estVeg += s; if (estVeg > 1.5) s = Math.max(0, s - (estVeg - 1.5)); }
    } else {
      s = grams / n / portion;
      quantified += 1;
    }
    s = round2(s);
    addAcc(food.g, s);
    res.items.push({ ...it, group: food.g, servings: s, testimonial: s < TESTIMONIAL, estimated, grams });
  }
  // Un grupo cuenta como ración si entre todos sus ingredientes llega al umbral; si no, solo está presente.
  for (const [g, s] of Object.entries(acc)) {
    if (s >= TESTIMONIAL) res.servings[g] = round2(s);
    else presence.add(g);
  }

  // 2) Confianza y base.
  if (items.length && known) {
    res.basis = 'ingredientes';
    res.estimated = quantified < known;
    const ratio = quantified / known;
    res.confidence = ratio === 1 && known >= 2 ? 'alta' : ratio >= 0.5 ? 'media' : 'baja';
  }

  // 3) Nombre: último recurso si los ingredientes no dieron nada utilizable.
  const hasAny = Object.keys(res.servings).length || presence.size;
  if (!hasAny) {
    const nn = norm(dish.name ?? '');
    const comp = compoundsRe.find((c) => c.re.test(nn));
    if (comp) {
      for (const [g, s] of Object.entries(comp.g)) add([g], s);
      comp.present.forEach((g) => presence.add(g));
      res.basis = 'nombre';
      res.confidence = 'baja';
      res.estimated = true;
    } else {
      const food = findFood(nn);
      if (food && food.g.length && food.role !== 'cond') {
        add(food.g, food.e ?? 1);
        (food.a ?? []).forEach((a) => allerg.add(a));
        if (food.hg) res.mercury = food.hg;
        if (food.choke) flags.add('atragantamiento');
        if (food.salt) flags.add('sal');
        res.basis = 'nombre';
        res.confidence = 'muy-baja';
        res.estimated = true;
      }
    }
  }

  // 4) Corrección manual: manda sobre todo lo anterior (alérgenos y avisos se conservan).
  if (manual) {
    res.servings = {};
    for (const [g, s] of Object.entries(manual.groups ?? {})) if (s > 0) add([g], round2(s));
    presence.clear();
    for (const g of manual.present ?? []) presence.add(g);
    res.basis = 'manual';
    res.confidence = 'manual';
    res.estimated = false;
  }

  for (const g of Object.keys(res.servings)) presence.delete(g);
  res.present = [...presence];
  res.allergens = [...allerg];
  res.flags = [...flags];
  if (dish.allergens?.length) res.allergens = [...new Set([...res.allergens, ...dish.allergens])];
  return res;
}

export const CONFIDENCE_LABEL = {
  alta: 'Alta: la receta indica cantidades',
  media: 'Media: faltan algunas cantidades',
  baja: 'Baja: estimada sin cantidades o por el nombre',
  'muy-baja': 'Muy baja: solo por el nombre',
  manual: 'Corregida a mano',
};

/** Grupos que aporta un plato, del más específico al general (para chips): un subgrupo oculta a su padre. */
export function summarizeGroups(c, minServings = 0.5) {
  const hidden = new Set(Object.keys(c.servings).filter((g) => c.servings[g] >= minServings).map((g) => PARENT[g]).filter(Boolean));
  return Object.keys(c.servings).filter((g) => c.servings[g] >= minServings && !hidden.has(g));
}
