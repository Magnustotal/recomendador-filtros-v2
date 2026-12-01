// Reglas nutricionales: DATOS, no lógica. Se pueden actualizar sin tocar el motor (nutri-engine.js).
// Cada regla dice qué grupo es, cada cuánto se mide y si es un mínimo, un máximo, un intervalo o una recomendación cualitativa.
// Los valores marcados `verified: true` están contrastados con el texto de la fuente citada (descargada y leída el 2026-12-01).
// Lo que no aparece en las fuentes se deja como cualitativo o se marca `verified: false`.

export const RULES_VERSION = '2026-12-01.1';

export const SOURCES = {
  aesan2022: {
    id: 'aesan2022',
    title: 'AESAN. Recomendaciones dietéticas saludables y sostenibles complementadas con recomendaciones de actividad física para la población española (diciembre de 2022; se basa en el informe del Comité Científico de 27 de julio de 2022)',
    url: 'https://www.aesan.gob.es/dam/jcr:26812ed7-ae7f-496a-a0d4-94ba36c63dc9/RECOMENDACIONES_DIETETICAS.pdf',
    checked: '2026-12-01',
  },
  aesanMercurio: {
    id: 'aesanMercurio',
    title: 'AESAN. Recomendaciones de consumo de pescado por presencia de mercurio (2019, NIPO 732-19-013-6)',
    url: 'https://www.aesan.gob.es/dam/jcr:37655af5-1ba6-4a9e-a756-79a51810aac7/RECOMENDACIONES_consumo_pescado_MERCURIO_AESAN_WEB.pdf',
    checked: '2026-12-01',
  },
  aesanInfantil: {
    id: 'aesanInfantil',
    title: 'AESAN. La alimentación saludable y sostenible en el primer ciclo de educación infantil (0 a 3 años)',
    url: 'https://aesan.gob.es/AECOSAN/docs/documentos/nutricion/entorno_escolar/ALIMENTACION_PRIMER_CICLO_EI.pdf',
    checked: '2026-12-01',
  },
};

/**
 * Tipos de regla:
 *  - min:      objetivo mínimo (alcanzarlo es bueno; superarlo no es un problema)
 *  - max:      límite máximo (no es un objetivo que haya que alcanzar)
 *  - range:    intervalo recomendado
 *  - prefer:   recomendación cualitativa de priorizar (sin cifra)
 *  - minimize: recomendación cualitativa de reducir (sin cifra)
 *  - habitual: consumo habitual (sin cifra)
 * `period`: 'week' o 'day'. `allMeals: true` marca objetivos diarios que incluyen desayuno, merienda y tentempiés,
 * comidas que la app no registra: no se puede afirmar carencia con solo almuerzos y cenas.
 */
export const RULESETS = {
  general: {
    id: 'general',
    label: 'Toda la familia (referencia de adultos)',
    short: 'Referencia de adultos',
    sources: ['aesan2022', 'aesanMercurio'],
    meals: ['lunch', 'dinner'],
    note: 'Son las recomendaciones para la población general. AESAN no ofrece, en los documentos consultados, una pauta cuantitativa propia para niños de 4 a 9 años ni para adolescentes: úsala como referencia y ajusta el tamaño de las raciones.',
    groups: {
      verdura: { label: 'Verduras y hortalizas', emoji: '🥦', period: 'day', kind: 'min', min: 3, unit: 'raciones al día', allMeals: true, portion: '150 a 200 g', source: 'aesan2022', verified: true },
      fruta: { label: 'Frutas', emoji: '🍎', period: 'day', kind: 'range', min: 2, max: 3, unit: 'raciones al día', allMeals: true, portion: '120 a 200 g', source: 'aesan2022', verified: true },
      legumbre: { label: 'Legumbres', emoji: '🫘', period: 'week', kind: 'min', min: 4, unit: 'raciones a la semana', portion: '50 a 60 g en seco (unos 170 g cocinadas)', note: 'AESAN propone llegar a consumirlas a diario.', source: 'aesan2022', verified: true },
      pescado: { label: 'Pescado y marisco', emoji: '🐟', period: 'week', kind: 'min', min: 3, unit: 'raciones a la semana', portion: '125 a 150 g', note: 'El documento de mercurio de AESAN habla de 3 a 4 raciones a la semana, variando entre blanco y azul.', source: 'aesan2022', verified: true },
      pescado_azul: { label: 'Pescado azul', emoji: '🐠', period: 'week', kind: 'prefer', unit: 'prioridad dentro del pescado', suggestMin: 1, source: 'aesan2022', verified: true },
      pescado_blanco: { label: 'Pescado blanco', emoji: '🐡', period: 'week', kind: 'prefer', unit: 'alternar con el azul', suggestMin: 0, source: 'aesanMercurio', verified: true },
      huevo: { label: 'Huevos', emoji: '🥚', period: 'week', kind: 'max', max: 4, unit: 'huevos medianos a la semana', portion: 'un huevo mediano (53 a 63 g)', source: 'aesan2022', verified: true },
      carne: { label: 'Carne', emoji: '🍗', period: 'week', kind: 'max', max: 3, unit: 'raciones a la semana', portion: '100 a 125 g', note: 'AESAN indica de 0 a un máximo de 3. No es un objetivo que alcanzar.', source: 'aesan2022', verified: true },
      carne_blanca: { label: 'Carne blanca', emoji: '🐔', period: 'week', kind: 'prefer', unit: 'priorizar aves y conejo', source: 'aesan2022', verified: true },
      carne_roja: { label: 'Carne roja', emoji: '🥩', period: 'week', kind: 'minimize', unit: 'reducir', note: 'AESAN no fija una cifra propia para la carne roja en este documento; se limita con el total de carne.', source: 'aesan2022', verified: false },
      carne_procesada: { label: 'Carne procesada', emoji: '🌭', period: 'week', kind: 'minimize', unit: 'minimizar', source: 'aesan2022', verified: true },
      fruto_seco: { label: 'Frutos secos', emoji: '🥜', period: 'week', kind: 'min', min: 3, unit: 'raciones a la semana', portion: '20 a 30 g (un puñado)', note: 'Hasta una ración diaria. Sin sal ni azúcares añadidos. No enteros en niños menores de 6 años.', source: 'aesan2022', verified: true },
      cereal: { label: 'Cereales', emoji: '🍚', period: 'day', kind: 'range', min: 3, max: 6, unit: 'raciones al día', allMeals: true, portion: '40 a 60 g de pan o 60 a 80 g de pasta o arroz en seco', source: 'aesan2022', verified: true },
      cereal_integral: { label: 'Cereales integrales', emoji: '🌾', period: 'week', kind: 'prefer', unit: 'mejor integrales', source: 'aesan2022', verified: true },
      lacteo: { label: 'Lácteos', emoji: '🥛', period: 'day', kind: 'max', max: 3, unit: 'raciones al día', allMeals: true, portion: '200 a 250 ml de leche, 125 g de yogur, 40 a 60 g de queso curado', source: 'aesan2022', verified: true },
      tuberculo: { label: 'Patatas y tubérculos', emoji: '🥔', period: 'week', kind: 'minimize', unit: 'con moderación', portion: '150 a 200 g', source: 'aesan2022', verified: true },
      aceite_oliva: { label: 'Aceite de oliva', emoji: '🫒', period: 'day', kind: 'habitual', unit: 'consumo habitual', portion: '10 ml (una cucharada sopera)', allMeals: true, source: 'aesan2022', verified: true },
      dulce_ultra: { label: 'Dulces y ultraprocesados', emoji: '🍪', period: 'week', kind: 'minimize', unit: 'consumo ocasional', source: 'aesan2022', verified: true },
    },
    // Grupos que se muestran en el panel, en este orden (el resto queda en «más grupos»).
    panel: ['pescado', 'pescado_blanco', 'pescado_azul', 'legumbre', 'verdura', 'fruta', 'huevo', 'carne', 'carne_blanca', 'carne_roja', 'carne_procesada', 'fruto_seco', 'cereal', 'cereal_integral', 'lacteo', 'tuberculo', 'dulce_ultra'],
  },

  infantil_1_3: {
    id: 'infantil_1_3',
    label: 'Niños de 1 a 3 años (menú del mediodía)',
    short: 'Niños de 1 a 3 años',
    sources: ['aesanInfantil', 'aesanMercurio'],
    meals: ['lunch'],
    note: 'Pauta de AESAN para el menú del mediodía de lunes a viernes en la escuela infantil. Aquí solo se evalúan los almuerzos planificados; la cena y el resto de comidas no cuentan.',
    groups: {
      legumbre: { label: 'Legumbres', emoji: '🫘', period: 'week', kind: 'range', min: 1, max: 2, unit: 'raciones a la semana', source: 'aesanInfantil', verified: true },
      pescado: { label: 'Pescado y marisco', emoji: '🐟', period: 'week', kind: 'range', min: 1, max: 3, unit: 'raciones a la semana', note: 'Evitar pez espada, atún rojo, tiburón y lucio.', source: 'aesanInfantil', verified: true },
      huevo: { label: 'Huevos', emoji: '🥚', period: 'week', kind: 'range', min: 1, max: 2, unit: 'raciones a la semana', source: 'aesanInfantil', verified: true },
      carne: { label: 'Carne', emoji: '🍗', period: 'week', kind: 'max', max: 3, unit: 'raciones a la semana', source: 'aesanInfantil', verified: true },
      carne_roja: { label: 'Carne roja', emoji: '🥩', period: 'week', kind: 'max', max: 1, unit: 'ración a la semana', source: 'aesanInfantil', verified: true },
      carne_procesada: { label: 'Carne procesada', emoji: '🌭', period: 'month', kind: 'max', max: 2, unit: 'raciones al mes', note: 'Cuanto menos, mejor. Se cuenta por semanas: se muestra como recomendación de minimizar.', source: 'aesanInfantil', verified: true },
      arroz: { label: 'Arroz', emoji: '🍚', period: 'week', kind: 'range', min: 1, max: 1, unit: 'ración a la semana', note: 'Arroz blanco hasta los 3 años (por el arsénico del integral).', source: 'aesanInfantil', verified: true },
      pasta: { label: 'Pasta', emoji: '🍝', period: 'week', kind: 'range', min: 1, max: 1, unit: 'ración a la semana', source: 'aesanInfantil', verified: true },
    },
    panel: ['legumbre', 'pescado', 'huevo', 'carne', 'carne_roja', 'carne_procesada', 'arroz', 'pasta'],
  },
};

/** Jerarquía de grupos: una ración de un subgrupo cuenta también en su grupo padre. */
export const PARENT = {
  pescado_blanco: 'pescado',
  pescado_azul: 'pescado',
  marisco: 'pescado',
  carne_blanca: 'carne',
  carne_roja: 'carne',
  carne_procesada: 'carne',
  cereal_integral: 'cereal',
  arroz: 'cereal',
  pasta: 'cereal',
};

export const GROUP_LABEL = {
  verdura: 'Verduras', fruta: 'Frutas', legumbre: 'Legumbres', cereal: 'Cereales', cereal_integral: 'Cereales integrales', arroz: 'Arroz', pasta: 'Pasta',
  tuberculo: 'Patatas y tubérculos', fruto_seco: 'Frutos secos', pescado: 'Pescado y marisco', pescado_blanco: 'Pescado blanco', pescado_azul: 'Pescado azul',
  marisco: 'Marisco', huevo: 'Huevos', carne: 'Carne', carne_blanca: 'Carne blanca', carne_roja: 'Carne roja', carne_procesada: 'Carne procesada',
  lacteo: 'Lácteos', aceite_oliva: 'Aceite de oliva', dulce_ultra: 'Dulces y ultraprocesados',
};
export const GROUP_EMOJI = {
  verdura: '🥦', fruta: '🍎', legumbre: '🫘', cereal: '🌾', cereal_integral: '🌾', arroz: '🍚', pasta: '🍝', tuberculo: '🥔', fruto_seco: '🥜', pescado: '🐟',
  pescado_blanco: '🐡', pescado_azul: '🐠', marisco: '🦐', huevo: '🥚', carne: '🍗', carne_blanca: '🐔', carne_roja: '🥩', carne_procesada: '🌭', lacteo: '🥛',
  aceite_oliva: '🫒', dulce_ultra: '🍪',
};
export const ALL_GROUPS = Object.keys(GROUP_LABEL);

/** Aplica los cambios del usuario (mínimo, máximo) sobre un conjunto de reglas, sin tocar el original. */
export function effectiveRules(rulesetId, overrides = {}) {
  const base = RULESETS[rulesetId] ?? RULESETS.general;
  const groups = {};
  for (const [id, r] of Object.entries(base.groups)) {
    const o = overrides?.[rulesetId]?.[id];
    groups[id] = o ? { ...r, ...o, overridden: true } : r;
  }
  return { ...base, groups };
}
