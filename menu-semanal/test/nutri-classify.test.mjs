import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDish, parseIngredients, expandGroups, summarizeGroups } from '../public/nutri-classify.js';

const dish = (name, ingredients = '', extra = {}) => ({ name, ingredients, ...extra });
const s = (c, g) => c.servings[g] ?? 0;

test('parseIngredients: cantidades, unidades y comas decimales', () => {
  const r = parseIngredients('200 g de lentejas, 1,5 kg patatas\n2 zanahorias; una cebolla, sal (al gusto)');
  assert.deepEqual(r.map((x) => [x.qty, x.unit, x.text]), [[200, 'g', 'lentejas'], [1.5, 'kg', 'patatas'], [2, null, 'zanahorias'], [1, null, 'cebolla'], [null, null, 'sal']]);
});

test('expandGroups suma el padre una sola vez', () => {
  assert.deepEqual(expandGroups(['arroz', 'cereal_integral']).sort(), ['arroz', 'cereal', 'cereal_integral']);
  assert.deepEqual(expandGroups(['pescado_azul']).sort(), ['pescado', 'pescado_azul']);
});

test('lentejas con verduras: legumbre y verdura con ingredientes cuantificados', () => {
  const c = classifyDish(dish('Lentejas con verduras', '300 g lentejas, 2 zanahorias, 1 cebolla, 1 pimiento, 2 dientes de ajo, 4 cucharadas de aceite de oliva, sal'));
  assert.ok(s(c, 'legumbre') >= 1);
  assert.ok(s(c, 'verdura') > 0.3);
  assert.ok(c.present.includes('aceite_oliva'));
  assert.equal(c.basis, 'ingredientes');
});

test('merluza con patatas: pescado blanco, pescado y tubérculo', () => {
  const c = classifyDish(dish('Merluza con patatas', '4 filetes de merluza, 600 g patatas, aceite de oliva, perejil'));
  assert.ok(s(c, 'pescado_blanco') >= 0.9);
  assert.equal(s(c, 'pescado'), s(c, 'pescado_blanco'));
  assert.ok(s(c, 'tuberculo') >= 0.8);
  assert.ok(c.allergens.includes('pescado'));
});

test('salmón con arroz integral y brócoli', () => {
  const c = classifyDish(dish('Salmón con arroz integral y brócoli', '4 filetes de salmón, 280 g arroz integral, 500 g brócoli'));
  assert.ok(s(c, 'pescado_azul') >= 0.8);
  assert.ok(s(c, 'cereal_integral') >= 0.9);
  assert.ok(s(c, 'cereal') >= 0.9);
  assert.ok(s(c, 'verdura') > 0.5);
});

test('tortilla de patatas: huevo, tubérculo y presencia de aceite', () => {
  const c = classifyDish(dish('Tortilla de patatas', '6 huevos, 600 g patatas, 1 cebolla, aceite de oliva'), { portions: 4 });
  assert.equal(s(c, 'huevo'), 1.5);
  assert.ok(s(c, 'tuberculo') > 0.7);
  assert.ok(c.allergens.includes('huevo'));
});

test('garbanzos con espinacas y bacalao', () => {
  const c = classifyDish(dish('Garbanzos con espinacas y bacalao', '300 g garbanzos, 400 g espinacas, 400 g bacalao desalado, pimentón, ajo'));
  assert.ok(s(c, 'legumbre') >= 1);
  assert.ok(s(c, 'verdura') >= 0.5);
  assert.ok(s(c, 'pescado_blanco') >= 0.7);
});

test('pollo con arroz y verduras: carne blanca, arroz y verdura; sin carne roja', () => {
  const c = classifyDish(dish('Pollo con arroz y verduras', '500 g pollo, 280 g arroz, 400 g verduras variadas'));
  assert.ok(s(c, 'carne_blanca') >= 1);
  assert.equal(s(c, 'carne'), s(c, 'carne_blanca'));
  assert.equal(s(c, 'carne_roja'), 0);
  assert.ok(s(c, 'arroz') >= 0.9);
});

test('carrilleras de cerdo en salsa: carne roja', () => {
  const c = classifyDish(dish('Carrilleras de cerdo en salsa', '800 g carrilleras de cerdo, 2 cebollas, 2 zanahorias, 200 ml vino tinto, caldo'));
  assert.ok(s(c, 'carne_roja') >= 1);
  assert.ok(c.allergens.includes('sulfitos'));
});

test('ensalada de pasta con atún: pasta, verdura y atún con mercurio medio', () => {
  const c = classifyDish(dish('Ensalada de pasta con atún', '280 g pasta, 2 latas de atún, 2 tomates, 1 lechuga'));
  assert.ok(s(c, 'pasta') >= 0.9);
  assert.ok(s(c, 'pescado_azul') > 0.3);
  assert.equal(c.mercury, 'medio');
  assert.ok(c.allergens.includes('gluten'));
});

test('chorizo testimonial: presencia de carne procesada, no ración', () => {
  const c = classifyDish(dish('Lentejas con chorizo', '320 g lentejas, 40 g chorizo, 1 zanahoria'));
  assert.equal(s(c, 'carne_procesada'), 0);
  assert.ok(c.present.includes('carne_procesada'));
  assert.ok(s(c, 'legumbre') >= 1);
});

test('chorizo en cantidad de ración sí cuenta', () => {
  const c = classifyDish(dish('Bocadillo', '300 g chorizo, 4 panes'), { portions: 4 });
  assert.ok(s(c, 'carne_procesada') >= 1);
});

test('sin cantidades: estimado y confianza baja', () => {
  const c = classifyDish(dish('Guiso', 'lentejas, zanahoria, cebolla, chorizo'));
  assert.equal(c.estimated, true);
  assert.equal(c.confidence, 'baja');
  assert.equal(s(c, 'legumbre'), 1);
  assert.ok(c.present.includes('carne_procesada'));
});

test('solo nombre: compuestos conocidos y confianza baja', () => {
  const c = classifyDish(dish('Cocido madrileño'));
  assert.equal(c.basis, 'nombre');
  assert.ok(s(c, 'legumbre') >= 1);
  assert.ok(c.present.includes('carne_procesada'));
  const n = classifyDish(dish('Plato misterioso'));
  assert.equal(n.basis, 'ninguna');
  assert.deepEqual(n.servings, {});
});

test('corrección manual manda sobre el cálculo', () => {
  const c = classifyDish(dish('Lentejas', '300 g lentejas', { nutri: { manual: true, groups: { verdura: 1 }, present: [] } }));
  assert.equal(c.confidence, 'manual');
  assert.equal(s(c, 'legumbre'), 0);
  assert.equal(s(c, 'verdura'), 1);
});

test('avisos infantiles y mercurio alto', () => {
  const c = classifyDish(dish('Pez espada a la plancha', '600 g pez espada'));
  assert.equal(c.mercury, 'alto');
  const d = classifyDish(dish('Picoteo', '100 g nueces, 150 g uvas, 100 g salchichas'));
  assert.ok(d.flags.includes('atragantamiento'));
  assert.ok(d.flags.includes('sal'));
});

test('summarizeGroups oculta el padre cuando hay subgrupo', () => {
  const c = classifyDish(dish('Merluza', '4 filetes de merluza'));
  assert.deepEqual(summarizeGroups(c), ['pescado_blanco']);
});
