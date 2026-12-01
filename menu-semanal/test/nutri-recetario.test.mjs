import test from 'node:test';
import assert from 'node:assert/strict';
import { RECETARIO } from '../public/nutri-recetario.js';
import { classifyDish } from '../public/nutri-classify.js';
import { MEALS } from '../public/lib.js';

test('el recetario es válido y todas las recetas se clasifican con ingredientes', () => {
  assert.ok(RECETARIO.length >= 45);
  const names = new Set();
  for (const r of RECETARIO) {
    assert.ok(r.name && r.ingredients && !names.has(r.name), r.name);
    names.add(r.name);
    assert.ok(MEALS.includes(r.meal), r.name);
    assert.ok([1, 2, 3].includes(r.cost), r.name);
    assert.ok(r.ingredients.length <= 600, r.name);
    const c = classifyDish(r);
    assert.equal(c.basis, 'ingredientes', r.name);
    assert.ok(Object.keys(c.servings).length > 0, `${r.name} sin grupos`);
  }
});

test('el recetario cubre los grupos clave', () => {
  const cover = {};
  for (const r of RECETARIO) for (const [g, s] of Object.entries(classifyDish(r).servings)) if (s >= 0.5) cover[g] = (cover[g] ?? 0) + 1;
  for (const g of ['legumbre', 'pescado', 'pescado_azul', 'pescado_blanco', 'huevo', 'carne_blanca', 'carne_roja', 'verdura', 'cereal', 'pasta', 'arroz']) assert.ok((cover[g] ?? 0) >= 3, g);
});
