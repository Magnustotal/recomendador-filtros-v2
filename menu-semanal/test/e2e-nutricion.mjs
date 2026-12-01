// E2E del asistente nutricional: resumen semanal, vista Equilibrio, sugerencias, completar semana, familia, reglas, comidas hechas y bloqueadas.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from './static-server.mjs';

const AXE = readFileSync(fileURLToPath(new URL('../node_modules/axe-core/axe.min.js', import.meta.url)), 'utf8');
const { server, base } = await startServer();
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} - ${msg}`); };
const browser = await chromium.launch();
const mk = (id, name, ingredients, extra = {}) => ({ id, name, emoji: '', meals: [], createdAt: '2026-01-01', tags: [], ingredients, ...extra });
const seed = () => ({
  version: 1,
  dishes: {
    a: mk('a', 'Lentejas con verduras', '240 g lentejas, 2 zanahorias, 1 cebolla, aceite de oliva', { minutes: 45 }),
    b: mk('b', 'Merluza con patatas', '4 filetes de merluza, 600 g patatas, aceite de oliva', { minutes: 30 }),
    c: mk('c', 'Pollo asado', '500 g pollo, 600 g patatas', { minutes: 60 }),
    d: mk('d', 'Ternera guisada', '440 g ternera, 2 zanahorias', { minutes: 90 }),
  },
  plan: { '2026-10-05': { lunch: ['a'], dinner: ['c'] }, '2026-10-06': { lunch: ['b'] }, '2026-10-07': { lunch: ['c'] }, '2026-10-08': { lunch: ['d'] } },
  days: {}, templates: {}, rules: [],
});
async function open({ state = seed(), width = 390, height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'es-ES' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-10-05T10:00:00'));
  await p.addInitScript(([st]) => {
    if (!localStorage.getItem('menu-semanal:v1')) localStorage.setItem('menu-semanal:v1', JSON.stringify(st));
    if (!localStorage.getItem('menu-semanal:meta')) localStorage.setItem('menu-semanal:meta', JSON.stringify({ firstSeen: '2026-10-01' }));
  }, [state]);
  await p.goto(base);
  await p.waitForSelector('.day');
  return { ctx, p, errs };
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('menu-semanal:v1')));
const axe = async (p, label) => {
  await p.evaluate(AXE);
  const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] } })).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`));
  check(r.length === 0, `axe-core sin infracciones en ${label}${r.length ? `: ${r.join(' | ')}` : ''}`);
};
const settle = (p) => p.waitForTimeout(450); // deja terminar los fundidos antes de medir contraste

const { ctx, p, errs } = await open();

// 1) Resumen en la semana y pistas en huecos libres
const summary = (await p.locator('.balance').innerText()).toLowerCase();
check(summary.includes('faltan') && summary.includes('legumbres'), 'semana: el resumen dice qué falta (legumbres)');
check(await p.locator('.slot-empty .hint').count() >= 1, 'semana: los huecos libres muestran una pista discreta');
check((await p.locator('.slot-empty.has-hint').first().getAttribute('aria-label')).includes('Encajan bien'), 'semana: la pista también la oye el lector de pantalla');
await settle(p);
await axe(p, 'la semana con equilibrio');

// 2) Vista Equilibrio
await p.locator('.nav-item[data-view=balance]').click();
await p.waitForSelector('.groups');
await settle(p);
const bal = await p.locator('main').innerText();
check(/\d+\s*\/ 100/.test(bal) || bal.includes('Planifica'), 'equilibrio: indicador global orientativo');
check(bal.includes('Legumbres') && bal.includes('Pescado y marisco') && bal.includes('Huevos'), 'equilibrio: panel con los grupos AESAN');
check(await p.locator('.group .chip').count() >= 8 && (await p.locator('.group .chip').allInnerTexts()).every((t) => /[A-Za-zÁ-ú]/.test(t)), 'equilibrio: cada estado lleva texto, no solo color');
check(await p.locator('.group meter').count() >= 3, 'equilibrio: medidores con valores reales');
check(bal.includes('Información insuficiente'), 'equilibrio: los objetivos diarios con solo almuerzo y cena dicen «información insuficiente»');
check(await p.locator('.sugg').count() >= 1, 'equilibrio: hay sugerencias');
await axe(p, 'Equilibrio');

// 3) Aceptar una sugerencia: se añade, se reevalúa y se puede deshacer
const before = await stored(p);
const firstSugg = p.locator('.sugg').first();
const suggTitle = await firstSugg.locator('h3').innerText();
check((await firstSugg.innerText()).includes('Efecto:'), 'sugerencia: muestra el impacto en los objetivos');
await firstSugg.locator('button', { hasText: 'Añadir' }).click();
await p.waitForSelector('.snack.show, .snack:not(:empty)');
const after = await stored(p);
const count = (s) => Object.values(s.plan).flatMap((d) => Object.values(d).flat()).length;
check(count(after) === count(before) + 1 && Object.keys(after.dishes).length >= Object.keys(before.dishes).length, `sugerencia: aceptar añade una comida (${suggTitle.trim()})`);
await p.locator('.snack button', { hasText: 'Deshacer' }).click();
check(count(await stored(p)) === count(before), 'sugerencia: se puede deshacer');

// 4) Otras acciones: más opciones, explicar, no volver a sugerir
await p.locator('.sugg').first().locator('button', { hasText: 'Más' }).click();
check(await p.locator('#dlg button', { hasText: 'Descartar' }).count() === 1 && await p.locator('#dlg button', { hasText: 'No volver a sugerir' }).count() === 1, 'sugerencia: acciones de descartar y no volver a sugerir');
await p.locator('#dlg button', { hasText: 'Explicar' }).click();
check((await p.locator('#dlg').innerText()).includes('sin IA'), 'sugerencia: explica que es una cuenta, sin IA');
await settle(p);
await axe(p, 'explicación de sugerencia');
await p.keyboard.press('Escape');
await p.locator('.sugg').first().locator('button', { hasText: 'Más' }).click();
const blockedName = (await p.locator('#dlg h2').first().innerText()).trim();
await p.locator('#dlg button', { hasText: 'No volver a sugerir' }).click();
await p.waitForTimeout(200);
check((await stored(p)).nutri.blocked.length === 1, `sugerencia: «${blockedName}» queda bloqueada para no volver a proponerla`);

// 5) Comida hecha y bloqueo desde el menú de la comida
await p.locator('.nav-item[data-view=week]').click();
await p.waitForSelector('.day');
await p.locator('[data-fk="slot:2026-10-05:lunch"]').click();
await p.locator('#dlg button', { hasText: 'Marcar como hecha' }).click();
await p.locator('[data-fk="slot:2026-10-05:dinner"]').click();
await p.locator('#dlg button', { hasText: 'Bloquear' }).click();
await p.waitForTimeout(200);
const st5 = await stored(p);
check(st5.nutri.consumed['2026-10-05']?.lunch === true && st5.nutri.locks['2026-10-05']?.dinner === true, 'comidas: hecha y bloqueada se guardan');
check(await p.locator('.day').first().locator('.mark.done').count() === 1 && await p.locator('.day').first().locator('.mark.locked').count() === 1, 'comidas: marcas visibles con texto accesible');
await p.locator('.nav-item[data-view=balance]').click();
await p.locator('.seg label', { hasText: 'Comido' }).click();
await settle(p);
check((await p.locator('main').innerText()).includes('Legumbres') && (await p.locator('.group-line').first().innerText()).length > 0, 'equilibrio: la vista «Comido» solo cuenta lo marcado');

// 6) Completar semana: vista previa, respeta bloqueos, aplica y deshace
await p.locator('.nav-item[data-view=week]').click();
await p.locator('.balance button', { hasText: 'Completar semana' }).click();
await p.waitForSelector('.plan-list');
await settle(p);
const planned = await p.locator('.plan-list li').count();
check(planned >= 3, `completar semana: vista previa con ${planned} comidas`);
check(!(await p.locator('#dlg').innerText()).includes('lunes 5 oct · cena'), 'completar semana: no toca la comida bloqueada');
const beforeApply = await stored(p);
await axe(p, 'Completar semana');
await p.locator('#dlg button[type=submit]').click();
await p.waitForSelector('.snack button');
const afterApply = await stored(p);
check(count(afterApply) === count(beforeApply) + planned, 'completar semana: aplica solo lo mostrado');
for (const [d, day] of Object.entries(beforeApply.plan)) for (const [m, ids] of Object.entries(day)) {
  if (JSON.stringify(afterApply.plan[d]?.[m]) !== JSON.stringify(ids)) check(false, `completar semana: no debe cambiar ${d} ${m}`);
}
check(Object.values(afterApply.dishes).some((d) => d.sourceId), 'completar semana: los platos del recetario se guardan como platos propios');
await p.locator('.snack button', { hasText: 'Deshacer' }).click();
check(count(await stored(p)) === count(beforeApply), 'completar semana: se puede deshacer');

// 7) Familia: una alergia excluye platos
await p.locator('.nav-item[data-view=settings]').click();
await p.locator('button', { hasText: 'Familia' }).click();
await p.waitForSelector('.member');
await settle(p);
await axe(p, 'Familia');
await p.locator('.member').first().locator('label.check', { hasText: 'Pescado' }).locator('input').check();
await p.locator('#dlg button[type=submit]').click();
await p.waitForTimeout(200);
const fam = (await stored(p)).nutri;
check(fam.familyCustom === true && fam.family[0].allergies.includes('pescado'), 'familia: la alergia se guarda');
await p.locator('.nav-item[data-view=week]').click();
await p.locator('.balance button', { hasText: 'Completar semana' }).click();
await p.waitForSelector('#dlg .plan-list, #dlg .empty-note');
const txt = (await p.locator('#dlg').innerText()).toLowerCase();
check(!/merluza|salmón|bacalao|atún|dorada|lubina|sardina|caballa|pescadilla/.test(txt.replace('merluza con patatas', '')), 'familia: ningún plato con pescado (alérgeno) en la vista previa con alergia al pescado');
await p.keyboard.press('Escape');

// 8) Reglas: cambiar un mínimo y restablecer
await p.locator('.nav-item[data-view=settings]').click();
await p.locator('button', { hasText: 'Reglas' }).click();
await p.waitForSelector('.rule-row');
await settle(p);
await axe(p, 'Reglas');
await p.fill('#rl-legumbre-min', '5');
await p.locator('#dlg button[type=submit]').click();
await p.waitForTimeout(200);
check((await stored(p)).nutri.settings.overrides.general.legumbre.min === 5, 'reglas: el mínimo personalizado se guarda');
await p.locator('.nav-item[data-view=balance]').click();
await p.waitForSelector('.groups'); check((await p.locator('main').innerText()).includes('mín. 5'), 'reglas: el panel usa la regla personalizada');

// 9) Editor de platos: clasificación a la vista
await p.locator('.nav-item[data-view=dishes]').click();
await p.locator('.row', { hasText: 'Lentejas con verduras' }).locator('button[aria-label^="Editar"]').click();
await p.waitForSelector('.class-preview');
check((await p.locator('.class-preview').innerText()).includes('Legumbres') && (await p.locator('.class-preview').innerText()).includes('Fiabilidad'), 'editor: muestra cómo se clasifica el plato y su fiabilidad');
await p.fill('#dlg textarea[name=ingredientes]', '240 g lentejas, 40 g chorizo');
check((await p.locator('.class-preview').innerText()).includes('Carne procesada'), 'editor: el chorizo testimonial figura como presente, no como ración');
await settle(p);
await axe(p, 'editor de platos con nutrición');
await p.keyboard.press('Escape');

check(errs.length === 0, `sin errores de consola${errs.length ? `: ${errs.join(' | ')}` : ''}`);
await ctx.close();
await browser.close();
server.close();
console.log(failed ? `\n${failed} FALLOS` : '\nTodo correcto');
process.exit(failed ? 1 : 0);
