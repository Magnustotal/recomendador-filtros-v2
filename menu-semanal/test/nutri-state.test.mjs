import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeState, emptyState } from '../public/lib.js';
import { sanitizeNutri, defaultFamily, setConsumed, isConsumed, setLocked, isLocked, blockSuggestion, isBlocked, dismiss, isDismissed, pruneNutri, kindForAge } from '../public/nutri-state.js';

test('un estado antiguo sin nutri sigue siendo válido y recibe valores por defecto', () => {
  const old = { version: 1, dishes: { a: { name: 'Lentejas', tags: ['legumbre'], ingredients: 'lentejas' } }, plan: { '2026-12-01': { lunch: ['a'] } }, days: {}, templates: {}, rules: [] };
  const s = sanitizeState(old);
  assert.equal(s.dishes.a.name, 'Lentejas');
  assert.equal(s.nutri.family.length, 5);
  assert.equal(s.nutri.familyCustom, false);
  assert.deepEqual(s.nutri.consumed, {});
});

test('la familia por defecto: 2 adultos, 1 adolescente y 2 niños pequeños', () => {
  const kinds = defaultFamily().map((m) => m.kind);
  assert.deepEqual(kinds, ['adulto', 'adulto', 'adolescente', 'pequeno', 'pequeno']);
  assert.equal(kindForAge(2), 'pequeno');
  assert.equal(kindForAge(8), 'nino');
});

test('sanitizeNutri descarta basura y conserva lo válido', () => {
  const n = sanitizeNutri({
    family: [{ id: 'x', name: '  Ana  ', age: 7, allergies: ['gluten', 'inventado'], dislikes: ['  coliflor ', 5] }, null, 'x'],
    familyCustom: true,
    consumed: { '2026-12-01': { lunch: true, brunch: true }, 'no-fecha': { lunch: true } },
    locks: { '2026-12-02': { dinner: true } },
    dismissed: { 'a|b': '2026-12-10', '<script>': '2026-12-10', ok: 'ayer' },
    blocked: ['dish:a', 'dish:fantasma', 'rec:rec-3', '<b>'],
    settings: { profile: 'infantil_1_3', overrides: { general: { legumbre: { min: 5 }, nada: { min: 1 } }, falso: {} }, cookMin: { '2026-12-01': 30, '2026-12-02': 9999 }, meals: ['lunch', 'x'] },
  }, new Set(['a']));
  assert.equal(n.family.length, 1);
  assert.deepEqual(n.family[0].allergies, ['gluten']);
  assert.deepEqual(n.family[0].dislikes, ['coliflor']);
  assert.equal(n.family[0].kind, 'nino');
  assert.equal(n.familyCustom, true);
  assert.deepEqual(n.consumed, { '2026-12-01': { lunch: true } });
  assert.deepEqual(n.locks, { '2026-12-02': { dinner: true } });
  assert.deepEqual(n.dismissed, { 'a|b': '2026-12-10' });
  assert.deepEqual(n.blocked, ['dish:a', 'rec:rec-3']);
  assert.equal(n.settings.profile, 'infantil_1_3');
  assert.deepEqual(n.settings.overrides, { general: { legumbre: { min: 5 } } });
  assert.deepEqual(n.settings.cookMin, { '2026-12-01': 30 });
  assert.deepEqual(n.settings.meals, ['lunch']);
});

test('campos nutricionales de plato: cost, season, nutri manual', () => {
  const s = sanitizeState({ dishes: { a: { name: 'Sopa', cost: 2, season: ['invierno', 'x'], leftovers: true, portions: 6, allergens: ['gluten', 'zzz'], sourceId: 'rec-4', nutri: { manual: true, groups: { verdura: 1.5, zzz: 2 }, present: ['carne_procesada'] } } } });
  const d = s.dishes.a;
  assert.equal(d.cost, 2);
  assert.deepEqual(d.season, ['invierno']);
  assert.equal(d.leftovers, true);
  assert.equal(d.portions, 6);
  assert.deepEqual(d.allergens, ['gluten']);
  assert.deepEqual(d.nutri, { manual: true, groups: { verdura: 1.5 }, present: ['carne_procesada'] });
  assert.equal(d.sourceId, 'rec-4');
});

test('consumido, bloqueos, descartes y poda', () => {
  const s = emptyState();
  setConsumed(s, '2026-11-01', 'lunch');
  setConsumed(s, '2026-12-05', 'dinner');
  assert.ok(isConsumed(s, '2026-12-05', 'dinner'));
  setConsumed(s, '2026-12-05', 'dinner', false);
  assert.ok(!isConsumed(s, '2026-12-05', 'dinner'));
  setLocked(s, '2026-12-06', 'lunch');
  assert.ok(isLocked(s, '2026-12-06', 'lunch'));
  blockSuggestion(s, 'dish:z');
  assert.ok(isBlocked(s, 'dish:z'));
  blockSuggestion(s, 'dish:z', false);
  assert.ok(!isBlocked(s, 'dish:z'));
  dismiss(s, 'x|y', '2026-12-08');
  assert.ok(isDismissed(s, 'x|y', '2026-12-08'));
  assert.ok(!isDismissed(s, 'x|y', '2026-12-09'));
  pruneNutri(s.nutri, '2026-12-01');
  assert.deepEqual(s.nutri.consumed, {});
});

test('el estado sanitizado es estable (idempotente) y sobrevive a JSON', () => {
  const s = sanitizeState({ nutri: { consumed: { '2026-12-01': { lunch: true } }, family: [{ name: 'Ana', age: 30 }] } });
  const again = sanitizeState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(again, s);
});
