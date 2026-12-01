// Comprobaciones de maquetación «pixel perfect» en varios anchos: sin scroll horizontal, sin texto recortado,
// objetivos táctiles de 44 px o más, fuentes propias cargadas y sin errores de consola/CSP.
import { chromium } from 'playwright';
import { startServer } from './static-server.mjs';

const { server, base } = await startServer();
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} - ${msg}`); };

const mk = (id, name, extra = {}) => ({ id, name, emoji: '', meals: [], createdAt: '2026-01-01', ...extra });
const long = 'Paella de verduras con arroz bomba y alcachofas de temporada para toda la familia';
const seed = {
  version: 1,
  dishes: { a: mk('a', 'Macarrones con tomate', { tags: ['pasta-arroz'], minutes: 20, level: 'facil', favorite: true }), b: mk('b', 'Merluza a la plancha con verduras', { tags: ['pescado', 'verdura'], frozen: true, recipe: 'https://example.com/r' }), c: mk('c', long, { tags: ['pasta-arroz', 'verdura'] }), d: mk('d', 'Pollo asado', { tags: ['carne'] }) },
  plan: { '2026-10-05': { dinner: ['b'] }, '2026-10-06': { lunch: ['a', 'c'], dinner: ['b', 'd'] }, '2026-10-07': { lunch: ['c'] } },
  days: { '2026-10-06': { note: 'Cumple de Ana con tarta y velas para todos los primos', diners: { dinner: 4 } }, '2026-10-08': { off: 'fuera' } },
  templates: {}, rules: [{ tag: 'pescado', min: 2, max: 0 }],
};

const browser = await chromium.launch();
const probe = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const doc = document.documentElement;
  const small = [];
  for (const el of document.querySelectorAll('button, a.btn, a.nav-item, select, summary, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea')) {
    if (!vis(el) || el.closest('dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    // Calendario de 7 columnas: en 320 px no caben celdas de 44 px; se exige al menos 32 px (WCAG 2.2 AA pide 24)
    const min = el.classList.contains('mday') ? 32 : 44;
    if (r.width < min || r.height < min) small.push(`${el.tagName.toLowerCase()}.${el.className || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const clipped = [];
  for (const el of document.querySelectorAll('.item-name, .row .name, .btn, .chip, .seg span, .nav-item span, h1, h2, .range strong')) {
    if (vis(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') clipped.push(`${el.className || el.tagName} ${el.scrollWidth}>${el.clientWidth}: ${el.textContent.trim().slice(0, 24)}`);
  }
  return { overflowX: doc.scrollWidth - doc.clientWidth, small, clipped };
};

for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 700 ? 900 : 780 }, locale: 'es-ES' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-10-05T10:00:00'));
  await p.addInitScript(([s]) => { localStorage.setItem('menu-semanal:v1', JSON.stringify(s)); localStorage.setItem('menu-semanal:meta', JSON.stringify({ onboarded: true, firstSeen: '2026-10-01' })); }, [seed]);
  await p.goto(base);
  await p.waitForSelector('.day');
  await p.evaluate(() => document.fonts.ready);
  if (width === 390) {
    const fonts = await p.evaluate(() => ({ title: getComputedStyle(document.querySelector('#title')).fontFamily, frau: document.fonts.check('700 16px Fraunces'), inst: document.fonts.check('500 16px "Instrument Sans"'), loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')) }));
    check(fonts.title.startsWith('Fraunces') && fonts.loaded.includes('Fraunces') && fonts.loaded.includes('Instrument Sans'), `fuentes propias cargadas (${fonts.loaded.join(', ')})`);
  }
  for (const [name, hash] of [['semana', ''], ['platos', '#platos'], ['equilibrio', '#equilibrio'], ['ajustes', '#ajustes']]) {
    await p.evaluate((h) => { location.hash = h; }, hash);
    await p.waitForTimeout(650);
    const r = await p.evaluate(probe);
    check(r.overflowX <= 0, `${width}px · ${name}: sin scroll horizontal (${r.overflowX})`);
    check(r.clipped.length === 0, `${width}px · ${name}: sin texto recortado${r.clipped.length ? ': ' + r.clipped.slice(0, 3).join(' | ') : ''}`);
    check(r.small.length === 0, `${width}px · ${name}: objetivos táctiles de 44 px o más${r.small.length ? ': ' + r.small.slice(0, 4).join(' | ') : ''}`);
  }
  // diálogo del editor de platos con el plato de nombre largo
  await p.evaluate(() => { location.hash = '#platos'; });
  await p.waitForTimeout(500);
  await p.locator('.row', { hasText: 'Paella de verduras' }).locator('button[aria-label^="Editar"]').click();
  await p.waitForTimeout(500);
  const r = await p.evaluate(probe);
  check(r.overflowX <= 0 && r.small.length === 0, `${width}px · editor de platos: sin desbordes ni objetivos pequeños${r.small.length ? ': ' + r.small.slice(0, 3).join(' | ') : ''}`);
  await p.keyboard.press('Escape');
  await p.evaluate(() => { location.hash = ''; });
  await p.waitForTimeout(500);
  for (const [name, open] of [['enviar menú', () => p.locator('#fab').click()], ['mes', () => p.locator('button', { hasText: 'Mes' }).click()], ['detalles del día', () => p.locator('[data-fk="day:2026-10-06"]').click()], ['plantillas', () => p.locator('button', { hasText: 'Plantillas' }).click()], ['completar semana', () => p.locator('.balance button', { hasText: 'Completar semana' }).click()], ['menú de comida', () => p.locator('[data-fk="slot:2026-10-06:lunch"]').click()], ['familia', async () => { await p.evaluate(() => { location.hash = '#ajustes'; }); await p.waitForTimeout(500); await p.locator('button', { hasText: 'Familia' }).click(); }], ['reglas', async () => { await p.evaluate(() => { location.hash = '#ajustes'; }); await p.waitForTimeout(500); await p.locator('button', { hasText: 'Reglas' }).click(); }]]) {
    await open();
    await p.waitForTimeout(500);
    const d = await p.evaluate(probe);
    const words = await p.evaluate(() => [...document.querySelectorAll('dialog[open] .seg span')].filter((s) => s.getClientRects().length && s.scrollHeight > s.clientHeight + 2).map((s) => s.textContent.trim()));
    check(d.overflowX <= 0 && d.small.length === 0 && d.clipped.length === 0 && words.length === 0, `${width}px · ${name}: sin desbordes, recortes ni objetivos pequeños${[...d.small, ...d.clipped, ...words].length ? ': ' + [...d.small, ...d.clipped, ...words].slice(0, 3).join(' | ') : ''}`);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(350);
    await p.evaluate(() => { location.hash = ''; });
    await p.waitForTimeout(500);
  }
  check(errs.length === 0, `${width}px sin errores de consola${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await ctx.close();
}
await browser.close();
server.close();
console.log(failed ? `\n${failed} FALLOS` : '\nTodo correcto');
process.exit(failed ? 1 : 0);
