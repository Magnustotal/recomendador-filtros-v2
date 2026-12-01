import test from 'node:test';
import assert from 'node:assert/strict';
import { dishWarnings, profilesFor, familyInfo, isBlockedFor } from '../public/nutri-family.js';
import { defaultFamily } from '../public/nutri-state.js';

const fam = defaultFamily();
const d = (name, ingredients) => ({ name, ingredients });

test('perfiles: con un niño de 1 a 3 años se añade el infantil', () => {
  assert.deepEqual(profilesFor(fam), ['general', 'infantil_1_3']);
  assert.deepEqual(profilesFor(fam.filter((m) => m.age > 10)), ['general']);
  assert.equal(familyInfo(fam).hasUnder10, true);
});

test('alergia: bloquea con el nombre de la persona', () => {
  const f = fam.map((m, i) => (i === 3 ? { ...m, allergies: ['huevo'] } : m));
  const w = dishWarnings(d('Tortilla', '4 huevos, 400 g patatas'), f);
  assert.equal(w[0].level, 'bloqueo');
  assert.match(w[0].text, /Niño pequeño 1/);
  assert.ok(isBlockedFor(d('Tortilla', '4 huevos'), f));
  assert.ok(!isBlockedFor(d('Lentejas', '300 g lentejas'), f));
});

test('mercurio alto con niños: bloqueo; atún: solo aviso', () => {
  assert.ok(isBlockedFor(d('Pez espada', '600 g pez espada'), fam));
  const w = dishWarnings(d('Pasta con atún', '280 g pasta, 3 latas de atún'), fam);
  assert.equal(w.find((x) => x.code === 'mercurio').level, 'aviso');
  assert.ok(!isBlockedFor(d('Pez espada', '600 g pez espada'), fam.filter((m) => m.age >= 18)));
});

test('avisos infantiles: atragantamiento, sal y azúcar; los adultos solos no los reciben', () => {
  const codes = (name, ing, f = fam) => dishWarnings(d(name, ing), f).map((x) => x.code);
  assert.ok(codes('Picoteo', '100 g nueces, 150 g uvas').includes('atragantamiento'));
  assert.ok(codes('Bocata', '4 panes, 200 g jamón serrano').includes('sal'));
  assert.ok(codes('Postre', '4 yogures, 4 cucharadas de azúcar, 100 g galletas').includes('azucar'));
  assert.deepEqual(codes('Picoteo', '100 g nueces, 150 g uvas', fam.filter((m) => m.age >= 18)), []);
});

test('preferencias: penalizan pero no bloquean', () => {
  const f = fam.map((m, i) => (i === 2 ? { ...m, dislikes: ['coliflor'] } : m));
  const w = dishWarnings(d('Coliflor gratinada', '1 coliflor, 100 g queso'), f);
  assert.equal(w.find((x) => x.code === 'no-le-gusta').level, 'preferencia');
  assert.ok(!isBlockedFor(d('Coliflor gratinada', '1 coliflor'), f));
});
