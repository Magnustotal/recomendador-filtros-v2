// Perfiles familiares: qué restricciones y avisos aplican a cada plato según quién come.
// Alergias y mercurio alto en niños son bloqueos (el plato no se sugiere). Preferencias y avisos de textura son flexibles.
// Las pautas de adultos no se aplican a niños pequeños: el perfil infantil de 1 a 3 años es aparte (nutri-rules.js).

import { ALLERGENS } from './nutri-foods.js';
import { dishClass } from './nutri-engine.js';
import { normalizeName } from './lib.js';

export const MERCURY_MAX_AGE = 10; // AESAN: el pescado de mercurio alto se evita hasta los 10 años (aesanMercurio)
export const CHOKING_MAX_AGE = 5;
export const NUTS_WHOLE_MAX_AGE = 6; // AESAN: frutos secos no enteros por debajo de 6 años (aesan2022)

export function familyInfo(family) {
  const ages = family.map((m) => m.age);
  return {
    count: family.length,
    minAge: ages.length ? Math.min(...ages) : 99,
    hasToddler: family.some((m) => m.age >= 1 && m.age <= 3),
    hasUnder4: family.some((m) => m.age < 4),
    hasUnder5: family.some((m) => m.age < CHOKING_MAX_AGE),
    hasUnder6: family.some((m) => m.age < NUTS_WHOLE_MAX_AGE),
    hasUnder10: family.some((m) => m.age < MERCURY_MAX_AGE),
  };
}

/** Perfiles de reglas aplicables: el general siempre; el infantil si hay algún niño de 1 a 3 años. */
export function profilesFor(family) {
  return familyInfo(family).hasToddler ? ['general', 'infantil_1_3'] : ['general'];
}

const words = (list) => list.map((x) => normalizeName(x)).filter(Boolean);

/**
 * Avisos de un plato para esta familia.
 * level: 'bloqueo' (no se sugiere), 'aviso' (se sugiere con la advertencia visible) o 'preferencia' (solo penaliza).
 */
export function dishWarnings(dish, family) {
  const c = dishClass(dish);
  const info = familyInfo(family);
  const out = [];

  for (const m of family) {
    const hit = (m.allergies ?? []).filter((a) => c.allergens.includes(a));
    if (hit.length) out.push({ level: 'bloqueo', code: 'alergia', member: m.name, text: `Contiene ${hit.map((a) => ALLERGENS[a].toLowerCase()).join(' y ')} y ${m.name} es alérgico.` });
  }
  if (c.mercury === 'alto' && info.hasUnder10) out.push({ level: 'bloqueo', code: 'mercurio', text: 'Pescado con mercurio alto: AESAN aconseja evitarlo hasta los 10 años.' });
  else if (c.mercury === 'medio' && info.hasUnder10) out.push({ level: 'aviso', code: 'mercurio', text: 'El atún puede llevar mercurio: no abuses con los niños pequeños.' });
  if (c.flags.includes('atragantamiento') && info.hasUnder5) out.push({ level: 'aviso', code: 'atragantamiento', text: 'Riesgo de atragantamiento para los más pequeños: tritura o trocea (frutos secos, uvas, zanahoria cruda, salchichas).' });
  else if (c.servings.fruto_seco && info.hasUnder6) out.push({ level: 'aviso', code: 'frutos-secos', text: 'Frutos secos: no enteros en menores de 6 años.' });
  if (c.flags.includes('sal') && info.hasUnder4) out.push({ level: 'aviso', code: 'sal', text: 'Lleva ingredientes salados: modera la sal para los niños pequeños.' });
  if (c.flags.includes('azucar') && info.hasUnder4) out.push({ level: 'aviso', code: 'azucar', text: 'Lleva azúcares añadidos: evítalos en niños pequeños.' });
  if (c.flags.includes('crudo') && info.hasUnder5) out.push({ level: 'aviso', code: 'crudo', text: 'Alimento crudo: mejor cocinado o muy troceado para los más pequeños.' });

  const hay = normalizeName(`${dish.name} ${dish.ingredients ?? ''}`);
  for (const m of family) {
    const bad = words(m.dislikes ?? []).find((w) => hay.includes(w));
    if (bad) out.push({ level: 'preferencia', code: 'no-le-gusta', member: m.name, text: `A ${m.name} no le gusta: ${bad}.` });
  }
  return out;
}

export const isBlockedFor = (dish, family) => dishWarnings(dish, family).some((w) => w.level === 'bloqueo');
export const likedBy = (dish, family) => {
  const hay = normalizeName(`${dish.name} ${dish.ingredients ?? ''}`);
  return family.filter((m) => words(m.likes ?? []).some((w) => hay.includes(w))).map((m) => m.name);
};
