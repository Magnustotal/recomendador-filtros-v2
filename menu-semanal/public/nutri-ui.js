// Interfaz del equilibrio nutricional: resumen en la semana, vista «Equilibrio», sugerencias con acciones rápidas,
// menú de comida (hecha, bloqueada, intercambiar) y pistas en los huecos. Los cálculos viven en nutri-*.js.

import {
  MEAL_LABEL, dayName, shortDate, todayISO, weekRangeLabel, addDays, addToSlot, slotIds, dishEmoji, recipeLink, weekStart,
} from './lib.js';
import { h, icon, plural } from './dom.js';
import { evaluateWeek, summarize, history, statusLabel, SCORE_WEIGHTS } from './nutri-engine.js';
import { suggestWeek, suggestForSlot, slotHints, materialize } from './nutri-suggest.js';
import { profilesFor } from './nutri-family.js';
import { RULESETS, GROUP_LABEL } from './nutri-rules.js';

const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const slotText = (date, meal) => `${dayName(date).toLowerCase()} ${shortDate(date)} · ${MEAL_LABEL[meal].toLowerCase()}`;
const lower = (s) => s.toLowerCase();

const STATUS_CLASS = { cumplido: 'ok', dentro: 'ok', ok: 'ok', pendiente: 'low', parcial: 'low', no_cumplido: 'low', limite: 'low', exceso: 'high', vigilar: 'low', insuficiente: '', sin_datos: '', libre: '' };
const STATUS_MARK = { cumplido: '✓', dentro: '✓', ok: '✓', pendiente: '↓', parcial: '↓', no_cumplido: '↓', limite: '=', exceso: '↑', vigilar: '•', insuficiente: 'i', libre: '·' };

export function createNutriUi(ctx, dialogs) {
  const st = () => ctx.state();
  let hints = {};
  const picks = new Map(); // id de sugerencia → { dish: n, slot: n } elegidos con «otra similar» o «cambiar»

  const withNutri = (mutate) => {
    const nutri = JSON.parse(JSON.stringify(st().nutri));
    mutate(nutri);
    return { ...st(), nutri };
  };
  const change = (next, message, prev = st()) => { ctx.commit(next); ctx.toast(message, { label: 'Deshacer', onClick: () => ctx.commit(prev) }); };

  /* ---------- Pistas y marcas en los huecos de la semana ---------- */
  function prepareWeek() {
    try { hints = slotHints(st(), ctx.ui.weekStart, { today: todayISO() }); } catch { hints = {}; }
  }
  const hintFor = (date, meal) => hints[`${date}|${meal}`] ?? null;

  /** Marcas visibles (con texto para lectores) de una comida: hecha y bloqueada. */
  function slotMarks(date, meal) {
    const s = st();
    const done = s.nutri.consumed[date]?.[meal] === true;
    const locked = s.nutri.locks[date]?.[meal] === true;
    if (!done && !locked) return null;
    return h('span', { class: 'marks' },
      done && h('span', { class: 'mark done', title: 'Hecha' }, icon('check'), h('span', { class: 'sr-only' }, 'Hecha')),
      locked && h('span', { class: 'mark locked', title: 'Bloqueada' }, icon('lock'), h('span', { class: 'sr-only' }, 'Bloqueada')),
    );
  }

  function slotMenuButton(date, meal) {
    return h('button', { class: 'icon-btn', type: 'button', 'data-fk': `slot:${date}:${meal}`, 'aria-haspopup': 'dialog', 'aria-label': `Opciones de ${MEAL_LABEL[meal].toLowerCase()} del ${dayName(date).toLowerCase()} ${shortDate(date)}: marcar como hecha, bloquear, intercambiar`, onclick: () => openSlotMenu(date, meal) }, icon('more'));
  }

  function openSlotMenu(date, meal) {
    const s = st();
    const other = meal === 'lunch' ? 'dinner' : 'lunch';
    const done = s.nutri.consumed[date]?.[meal] === true;
    const locked = s.nutri.locks[date]?.[meal] === true;
    const hasDish = slotIds(s, date, meal).length > 0;
    const hasOther = slotIds(s, date, other).length > 0;
    const row = (ico, label, onclick, cls = 'tonal') => h('button', { class: `btn ${cls} wide`, type: 'button', onclick }, icon(ico), label);
    const cook = s.nutri.settings.cookMin[date] ?? '';
    const cookInput = h('input', { class: 'field', id: 'sm-cook', type: 'number', min: '5', max: '240', inputmode: 'numeric', placeholder: 'Sin límite', value: String(cook), autocomplete: 'off' });

    const toggle = (kind, on) => {
      ctx.close();
      ctx.setFocus(`slot:${date}:${meal}`);
      const prev = st();
      ctx.commit(withNutri((n) => {
        const box = (n[kind][date] ??= {});
        if (on) box[meal] = true; else delete box[meal];
        if (!Object.keys(box).length) delete n[kind][date];
      }));
      const msg = kind === 'consumed' ? (on ? 'Marcada como hecha' : 'Ya no está marcada como hecha') : on ? 'Bloqueada: Completar semana no la tocará' : 'Desbloqueada';
      ctx.toast(msg, { label: 'Deshacer', onClick: () => ctx.commit(prev) });
    };
    const swap = () => {
      ctx.close();
      const prev = st();
      const plan = Object.fromEntries(Object.entries(prev.plan).map(([d, v]) => [d, { ...v }]));
      const day = (plan[date] ??= {});
      const a = day[meal]; const b = day[other];
      if (b) day[meal] = b; else delete day[meal];
      if (a) day[other] = a; else delete day[other];
      if (!Object.keys(day).length) delete plan[date];
      change({ ...prev, plan }, `${MEAL_LABEL.lunch} y ${MEAL_LABEL.dinner.toLowerCase()} intercambiados`, prev);
    };
    const saveCook = () => {
      const v = Math.round(Number(cookInput.value));
      ctx.close();
      ctx.commit(withNutri((n) => { if (v >= 5 && v <= 240) n.settings.cookMin[date] = v; else delete n.settings.cookMin[date]; }));
      ctx.toast(v >= 5 ? `Ese día cocinas como máximo ${v} min` : 'Sin límite de tiempo ese día');
    };
    ctx.openDialog(h('div', { class: 'dlg' },
      ctx.dialogHead(`${MEAL_LABEL[meal]} del ${dayName(date).toLowerCase()} ${shortDate(date)}`),
      h('div', { class: 'menu-list' },
        hasDish && row('check', done ? 'Quitar la marca de hecha' : 'Marcar como hecha', () => toggle('consumed', !done)),
        row('lock', locked ? 'Desbloquear esta comida' : 'Bloquear para Completar semana', () => toggle('locks', !locked)),
        (hasDish || hasOther) && row('move', `Intercambiar con ${lower(MEAL_LABEL[other])} del mismo día`, swap),
      ),
      h('div', { class: 'cook' },
        h('label', { class: 'field-label', for: 'sm-cook' }, '⏱️ Tiempo para cocinar ese día (minutos)'),
        h('div', { class: 'inline-form' }, cookInput, h('button', { class: 'btn tonal', type: 'button', onclick: saveCook }, 'Guardar')),
        h('p', { class: 'meta' }, 'Con poco tiempo, las sugerencias evitan platos que tardan más.'),
      ),
    ), { sheet: true });
  }

  /* ---------- Resumen en la vista Semana ---------- */
  function weekSummary() {
    const s = st();
    const today = todayISO();
    const ev = evaluateWeek(s, ctx.ui.weekStart, { today });
    const sum = summarize(ev);
    const none = ev.coverage.filled === 0;
    const bits = [];
    if (sum.pending.length) bits.push(h('li', { class: 'chip low' }, `↓ Faltan: ${sum.pending.slice(0, 3).map((g) => `${lower(g.label)} ${fmt(g.missing)}`).join(', ')}${sum.pending.length > 3 ? '…' : ''}`));
    if (sum.excess.length) bits.push(h('li', { class: 'chip high' }, `↑ Te pasas: ${sum.excess.map((g) => lower(g.label)).join(', ')}`));
    if (sum.limits.length) bits.push(h('li', { class: 'chip low' }, `= En el límite: ${sum.limits.map((g) => lower(g.label)).join(', ')}`));
    if (!bits.length && !none) bits.push(h('li', { class: 'chip ok' }, '✓ Objetivos de la semana cubiertos'));
    return h('section', { class: 'balance', 'aria-label': 'Equilibrio de la semana' },
      h('div', { class: 'balance-head' },
        h('p', { class: 'kicker' }, icon('scale'), ' Equilibrio de la semana'),
        ev.score.score != null && h('p', { class: 'score-line' }, h('strong', {}, String(ev.score.score)), h('span', {}, ` / 100 · ${ev.score.label}`)),
      ),
      none
        ? h('p', { class: 'meta' }, 'Planifica algunas comidas y verás qué falta y qué sobra. También puedes dejar que la app complete la semana.')
        : h('ul', { class: 'chips' }, bits),
      h('div', { class: 'actions' },
        h('button', { class: 'btn small', type: 'button', onclick: () => dialogsOpen('openComplete') }, 'Completar semana'),
        h('a', { class: 'btn tonal small', href: '#equilibrio' }, 'Ver equilibrio'),
      ),
    );
  }
  const dialogsOpen = (fn) => dialogs[fn]();

  /* ---------- Vista Equilibrio ---------- */
  function groupRow(g, basis) {
    const r = g.rule;
    const v = basis === 'eaten' ? g.eaten : g.planned;
    const target = r.min ?? r.max ?? null;
    const status = basis === 'eaten' ? quick(r, v, g.status) : g.status;
    const mark = STATUS_MARK[status] ?? '·';
    const cls = STATUS_CLASS[status] ?? '';
    let line = `${fmt(v)}${target != null ? ` de ${r.kind === 'max' ? 'máx. ' : r.kind === 'min' ? 'mín. ' : ''}${target}${r.kind === 'range' && r.max ? `–${r.max}` : ''}` : ''} ${r.unit}`;
    if (g.partial && r.period === 'day') line = `${fmt(v)} raciones en almuerzos y cenas`;
    const extra = [];
    if (basis === 'planned' && g.missing > 0 && status !== 'cumplido') extra.push(`Faltan ${fmt(g.missing)}.`);
    if (g.over > 0) extra.push(`Te pasas en ${fmt(g.over)}.`);
    if (g.status === 'insuficiente' || (g.partial && g.detail && g.status === 'exceso')) extra.push(g.detail);
    if (g.rule.kind === 'minimize' && g.presence) extra.push(`Presente en ${plural(g.presence, 'comida', 'comidas')}${g.value ? '' : ' en cantidad testimonial'}.`);
    if (r.verified === false) extra.push('AESAN no da una cifra propia para este grupo.');
    const showMeter = target != null && !g.partial;
    return h('li', { class: 'group' },
      h('div', { class: 'group-head' },
        h('span', { class: 'group-name' }, `${r.emoji} ${r.label}`),
        h('span', { class: `chip ${cls}` }, `${mark} ${basis === 'eaten' ? quickLabel(status) : statusLabel(status)}`),
      ),
      h('p', { class: 'group-line' }, line, basis === 'planned' && g.eaten ? ` · comido ${fmt(g.eaten)}` : ''),
      showMeter && h('meter', { min: '0', max: String(Math.max(target, v, 1)), value: String(v), 'aria-label': `${r.label}: ${line}` }),
      extra.length > 0 && h('p', { class: 'meta' }, extra.join(' ')),
    );
  }
  const quick = (r, v, fallback) => {
    if (r.kind === 'min') return v >= r.min ? 'cumplido' : 'pendiente';
    if (r.kind === 'max') return v > r.max ? 'exceso' : v === r.max ? 'limite' : 'dentro';
    if (r.kind === 'range') return v > r.max ? 'exceso' : v >= r.min ? 'cumplido' : 'pendiente';
    return fallback === 'insuficiente' ? 'insuficiente' : 'libre';
  };
  const quickLabel = (s) => (s === 'pendiente' ? 'Aún no' : statusLabel(s));

  function usageStats() {
    const node = ctx.renderStats();
    node.classList.remove('view-enter'); // ya está dentro de una vista que se anima: un fundido anidado falsea el contraste medido
    return node;
  }

  function renderBalance() {
    const s = st();
    const today = todayISO();
    const profiles = profilesFor(s.nutri.family);
    const profile = profiles.includes(ctx.ui.profile) ? ctx.ui.profile : s.nutri.settings.profile && profiles.includes(s.nutri.settings.profile) ? s.nutri.settings.profile : 'general';
    const basis = ctx.ui.basis === 'eaten' ? 'eaten' : 'planned';
    const start = ctx.ui.weekStart;
    const ev = evaluateWeek(s, start, { today, profile });
    const { suggestions } = suggestWeek(s, start, { today, profile });

    const weekNav = h('div', { class: 'weekbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Semana anterior', onclick: () => { ctx.ui.weekStart = addDays(start, -7); ctx.rerender(); } }, icon('chevL')),
      h('div', { class: 'range', 'aria-live': 'polite' }, h('strong', {}, weekRangeLabel(start)), h('span', {}, start === weekStart(today) ? 'Esta semana' : ' ')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Semana siguiente', onclick: () => { ctx.ui.weekStart = addDays(start, 7); ctx.rerender(); } }, icon('chevR')),
    );

    const scoreCard = h('section', { class: 'card score', 'aria-label': 'Indicador global' },
      h('h2', {}, 'Equilibrio de la semana'),
      ev.score.score != null
        ? h('p', { class: 'score-big', role: 'img', 'aria-label': `Indicador orientativo: ${ev.score.score} sobre 100. ${ev.score.label}.` }, h('strong', {}, String(ev.score.score)), h('span', {}, ' / 100'))
        : h('p', { class: 'meta' }, ev.score.label),
      ev.score.score != null && h('p', {}, ev.score.label),
      h('p', { class: 'meta' }, `${plural(ev.coverage.filled, 'comida planificada', 'comidas planificadas')} de ${ev.coverage.usable} · ${plural(ev.coverage.consumed, 'marcada como hecha', 'marcadas como hechas')}${ev.coverage.empty ? ` · ${plural(ev.coverage.empty, 'hueco libre', 'huecos libres')}` : ''}.`),
      h('details', { class: 'how' },
        h('summary', {}, 'Cómo se calcula'),
        h('p', {}, 'Es una media ponderada de lo bien que se cumplen las reglas semanales con cifra de AESAN: ', Object.entries(SCORE_WEIGHTS).map(([g, w]) => `${lower(GROUP_LABEL[g])} (peso ${w})`).join(', '), '. Un mínimo puntúa según la fracción alcanzada; un máximo, 1 si no te pasas y menos cuanto más te pasas. Las reglas cualitativas y los objetivos diarios con información insuficiente no puntúan.'),
        h('p', {}, 'Es orientativo: no es un diagnóstico ni sustituye a un profesional sanitario. Detalle en docs/equilibrio.md.')),
      ev.notes.map((n) => h('p', { class: 'meta warn' }, `⚠ ${n}`)),
    );

    const controls = h('div', { class: 'controls' },
      ctx.segmented('Ver', [['planned', 'Planificado'], ['eaten', 'Comido']], basis, (v) => { ctx.ui.basis = v; ctx.rerender(); }),
      profiles.length > 1 && ctx.segmented('Perfil', profiles.map((p) => [p, RULESETS[p].short]), profile, (v) => { ctx.ui.profile = v; ctx.rerender(); }),
    );

    const panel = h('section', { class: 'card', 'aria-label': 'Grupos de alimentos' },
      h('h2', {}, basis === 'eaten' ? 'Lo que has comido' : 'Grupos de alimentos'),
      h('p', { class: 'meta' }, ev.rules.note),
      basis === 'eaten' && ev.coverage.consumed === 0 && h('p', { class: 'meta' }, 'Aún no has marcado ninguna comida como hecha. Hazlo desde el menú ⋯ de cada comida.'),
      h('ul', { class: 'groups' }, ev.groups.map((g) => groupRow(g, basis))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn tonal small', type: 'button', onclick: () => dialogs.openRules() }, icon('sliders'), 'Reglas'),
        h('button', { class: 'btn tonal small', type: 'button', onclick: () => dialogs.openFamily() }, icon('users'), 'Familia'),
      ),
    );

    const sugg = h('section', { class: 'card', 'aria-label': 'Sugerencias' },
      h('h2', { 'data-fk': 'nutri', tabindex: '-1' }, 'Qué te conviene ahora'),
      suggestions.length
        ? h('div', { class: 'suggs' }, suggestions.map(suggestionCard))
        : h('p', {}, ev.coverage.filled ? '✓ No hay objetivos pendientes esta semana.' : 'Planifica algunas comidas o pulsa «Completar semana».'),
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => dialogs.openComplete() }, 'Completar semana')),
    );

    const hist = history(s, start, { n: 4, profile, today });
    const histGroups = ['legumbre', 'pescado', 'huevo', 'carne'].filter((g) => ev.rules.groups[g]);
    const histCard = h('section', { class: 'card', 'aria-label': 'Últimas cuatro semanas' },
      h('h2', {}, 'Últimas 4 semanas'),
      h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Tabla de las últimas cuatro semanas (desplazable)' }, h('table', { class: 'hist' },
        h('caption', {}, 'Raciones por semana. «Hecho» si había comidas marcadas; si no, lo planificado.'),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Semana'), histGroups.map((g) => h('th', { scope: 'col' }, ev.rules.groups[g].label)), h('th', { scope: 'col' }, 'Indicador'))),
        h('tbody', {}, hist.map((w) => h('tr', {},
          h('th', { scope: 'row' }, weekRangeLabel(w.start), h('small', {}, w.filled ? w.basis : 'sin datos')),
          histGroups.map((g) => h('td', {}, w.filled ? fmt(w.servings[g] ?? 0) : '–')),
          h('td', {}, w.score != null && w.filled ? String(w.score) : '–'))))),
      ),
    );

    return h('div', { class: 'view-enter' }, weekNav, scoreCard, controls, panel, sugg, histCard, h('h2', { class: 'section-title' }, 'Estadísticas de uso'), usageStats());
  }

  /* ---------- Sugerencias ---------- */
  function currentPick(sg) {
    const pick = picks.get(sg.id) ?? {};
    let placement = { cand: sg.cand, slot: { date: sg.date, meal: sg.meal }, reasons: sg.reasons, impact: sg.impact, warnings: sg.warnings };
    if (pick.dish != null && sg.alternatives.dishes[pick.dish]) { const a = sg.alternatives.dishes[pick.dish]; placement = { cand: a.cand, slot: a.slot, reasons: a.reasons, impact: a.impact, warnings: a.warnings }; }
    if (pick.slot != null && sg.alternatives.slots[pick.slot]) { const a = sg.alternatives.slots[pick.slot]; placement = { cand: a.cand, slot: a.slot, reasons: a.reasons, impact: a.impact, warnings: a.warnings }; }
    return placement;
  }

  function accept(p, { goal = null } = {}) {
    const prev = st();
    const today = todayISO();
    const { state: base, id } = materialize(prev, p.cand, { meal: p.slot.meal, today });
    ctx.setFocus('nutri');
    ctx.commit(addToSlot(base, p.slot.date, p.slot.meal, id));
    ctx.toast(`Añadido: ${p.cand.dish.name} (${slotText(p.slot.date, p.slot.meal)})`, { label: 'Deshacer', onClick: () => ctx.commit(prev) });
  }

  function suggestionCard(sg) {
    if (sg.none) return h('article', { class: 'sugg none' }, h('p', {}, h('strong', {}, `${sg.label}: `), sg.reason));
    const p = currentPick(sg);
    const dish = p.cand.dish;
    const impact = p.impact.filter((i) => i.kind !== 'over').slice(0, 3);
    return h('article', { class: 'sugg', 'aria-label': `Sugerencia: ${dish.name}` },
      h('p', { class: 'kicker' }, `${sg.goalLabel}: faltan ${fmt(sg.missing)}`),
      h('h3', {}, `${dishEmoji(dish)} ${dish.name}`, p.cand.isNew && h('span', { class: 'chip new' }, 'Del recetario')),
      h('p', { class: 'when' }, `${cap(slotText(p.slot.date, p.slot.meal))}${dish.minutes ? ` · ${dish.minutes} min` : ''}`),
      p.reasons.length > 0 && h('ul', { class: 'plain reasons' }, p.reasons.map((r) => h('li', {}, r))),
      impact.length > 0 && h('p', { class: 'impact' }, h('strong', {}, 'Efecto: '), impact.map((i) => `${lower(i.label)} ${fmt(i.before)} → ${fmt(i.after)} (${i.target})`).join(' · ')),
      p.warnings.filter((w) => w.level !== 'preferencia').map((w) => h('p', { class: 'warn' }, `⚠ ${w.text}`)),
      p.warnings.filter((w) => w.level === 'preferencia').map((w) => h('p', { class: 'meta' }, w.text)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn small', type: 'button', onclick: () => accept(p) }, icon('plus'), 'Añadir'),
        sg.alternatives.dishes.length > 0 && h('button', { class: 'btn tonal small', type: 'button', onclick: () => { const cur = picks.get(sg.id) ?? {}; picks.set(sg.id, { dish: ((cur.dish ?? -1) + 1) % sg.alternatives.dishes.length }); ctx.setFocus('nutri'); ctx.rerender(); } }, 'Otra similar'),
        h('button', { class: 'btn text small', type: 'button', 'aria-haspopup': 'dialog', onclick: () => openSuggestionMenu(sg, p) }, icon('more'), 'Más'),
      ),
    );
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function openSuggestionMenu(sg, p) {
    const dish = p.cand.dish;
    const row = (ico, label, onclick, cls = 'tonal') => h('button', { class: `btn ${cls} wide`, type: 'button', onclick }, icon(ico), label);
    ctx.openDialog(h('div', { class: 'dlg' },
      ctx.dialogHead(dish.name, `${cap(slotText(p.slot.date, p.slot.meal))}`),
      h('div', { class: 'menu-list' },
        row('chevR', 'Ver receta', () => openRecipe(p.cand)),
        row('move', 'Cambiar día, comida o plato', () => openChange(sg)),
        row('edit', 'Explicar esta sugerencia', () => openExplain(sg, p)),
        row('close', 'Descartar por ahora (hasta el domingo)', () => {
          ctx.close();
          ctx.commit(withNutri((n) => { n.dismissed[p.cand.key] = addDays(weekStart(ctx.ui.weekStart), 6); }));
          ctx.toast(`Descartada: ${dish.name}`);
        }),
        row('trash', 'No volver a sugerir este plato', () => {
          ctx.close();
          const prev = st();
          ctx.commit(withNutri((n) => { n.blocked = [...new Set([...n.blocked, p.cand.key])]; }));
          ctx.toast(`No se volverá a sugerir: ${dish.name}`, { label: 'Deshacer', onClick: () => ctx.commit(prev) });
        }, 'danger'),
      ),
    ), { sheet: true });
  }

  function openRecipe(cand) {
    const dish = cand.dish;
    const ings = (dish.ingredients ?? '').split(/\n|;|,(?!\d)/).map((x) => x.trim()).filter(Boolean);
    const link = dish.recipe ? recipeLink(dish.recipe) : '';
    ctx.openDialog(h('div', { class: 'dlg' },
      ctx.dialogHead(`${dishEmoji(dish)} ${dish.name}`, cand.isNew ? 'Receta del recetario básico (ingredientes para 4 personas)' : 'Tu plato'),
      ings.length ? h('ul', { class: 'plain' }, ings.map((i) => h('li', {}, i))) : h('p', {}, 'Sin ingredientes guardados.'),
      dish.minutes ? h('p', { class: 'meta' }, `⏱️ ${dish.minutes} min`) : null,
      link ? h('p', {}, h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir receta')) : dish.recipe ? h('p', {}, dish.recipe) : null,
      !cand.isNew && h('div', { class: 'buttons' }, h('button', { class: 'btn tonal', type: 'button', onclick: () => ctx.openDishEditor(dish.id) }, 'Editar plato')),
    ), { sheet: true });
  }

  function openChange(sg) {
    const list = (title, items, onPick) => h('section', {}, h('h3', {}, title), items.length
      ? h('div', { class: 'list' }, items.map((a, i) => h('button', { class: 'row', type: 'button', onclick: () => onPick(i) }, h('span', { class: 'grow' }, h('span', { class: 'name' }, a.label), h('span', { class: 'meta' }, a.meta)))))
      : h('p', { class: 'meta' }, 'No hay más opciones que encajen sin pasarse de algún límite.'));
    const dishes = sg.alternatives.dishes.map((a) => ({ label: `${dishEmoji(a.cand.dish)} ${a.cand.dish.name}`, meta: a.reasons[0] ?? 'Encaja en este hueco' }));
    const slots = sg.alternatives.slots.map((a) => ({ label: cap(slotText(a.slot.date, a.slot.meal)), meta: a.reasons[0] ?? 'Hueco libre' }));
    ctx.openDialog(h('div', { class: 'dlg' },
      ctx.dialogHead('Cambiar sugerencia'),
      list('Otro plato en el mismo hueco', dishes, (i) => { picks.set(sg.id, { dish: i }); ctx.close(); ctx.setFocus('nutri'); ctx.rerender(); }),
      list('Este plato en otro hueco', slots, (i) => { picks.set(sg.id, { slot: i }); ctx.close(); ctx.setFocus('nutri'); ctx.rerender(); }),
    ), { sheet: true });
  }

  function openExplain(sg, p) {
    const dish = p.cand.dish;
    ctx.openDialog(h('div', { class: 'dlg' },
      ctx.dialogHead(`Por qué ${dish.name}`, `${cap(slotText(p.slot.date, p.slot.meal))} · objetivo: ${lower(sg.goalLabel)}`),
      h('p', {}, 'La sugerencia es una cuenta determinista, sin IA: puntúa cada plato en cada hueco libre y propone el mejor. Suma por los objetivos que cubre, y resta si pasa un límite, repite grupo en días contiguos, tarda más de lo disponible o se ha usado hace poco.'),
      p.reasons.length > 0 && h('ul', { class: 'plain' }, p.reasons.map((r) => h('li', {}, r))),
      p.impact.length > 0 && h('ul', { class: 'plain' }, p.impact.map((i) => h('li', {}, `${i.label}: ${fmt(i.before)} → ${fmt(i.after)} (${i.target})${i.kind === 'limit' ? ' · llega al límite' : ''}`))),
      p.warnings.length > 0 && h('ul', { class: 'plain' }, p.warnings.map((w) => h('li', {}, w.text))),
      h('p', { class: 'meta' }, 'Las cifras de referencia son las de AESAN (ver «Reglas»). Es orientativo.'),
    ), { sheet: true });
  }

  /* ---------- Hoja de añadir: platos que encajan en el hueco ---------- */
  /** Filas «te encaja aquí» con el motivo. `onPick(cand)` lo gestiona app.js (crea el plato si viene del recetario). */
  function slotSuggestionRows(date, meal, onPick) {
    let recs = [];
    try { recs = suggestForSlot(st(), weekStart(date), date, meal, { today: todayISO(), limit: 4 }); } catch { recs = []; }
    if (!recs.length) return null;
    return h('section', {}, h('h3', {}, '⚖️ Te encaja aquí'),
      h('div', { class: 'list' }, recs.map((r) => h('button', { class: 'row', type: 'button', onclick: () => onPick(r.cand) },
        h('span', { class: 'emoji', 'aria-hidden': 'true' }, dishEmoji(r.cand.dish)),
        h('span', { class: 'grow' }, h('span', { class: 'name' }, r.cand.dish.name, r.cand.isNew && ' · recetario'), h('span', { class: 'meta' }, r.reasons[0] ?? ''))))));
  }

  return { prepareWeek, hintFor, slotMarks, slotMenuButton, openSlotMenu, weekSummary, renderBalance, slotSuggestionRows };
}
