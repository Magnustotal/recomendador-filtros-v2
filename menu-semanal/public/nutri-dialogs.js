// Diálogos de la parte nutricional: completar semana, familia, reglas y bloque de nutrición del editor de platos.
// Solo DOM y llamadas a los módulos puros (nutri-*.js). El estado lo gestiona app.js a través de `ctx`.

import { MEALS, MEAL_LABEL, MEAL_EMOJI, dayName, shortDate, todayISO, normalizeName, cleanName } from './lib.js';
import { fmtNum as fmt } from './lib.js';
import { h, icon, plural } from './dom.js';
import { classifyDish, summarizeGroups, CONFIDENCE_LABEL } from './nutri-classify.js';
import { ALLERGENS } from './nutri-foods.js';
import { RULESETS, RULES_VERSION, SOURCES, GROUP_LABEL, GROUP_EMOJI, effectiveRules } from './nutri-rules.js';
import { PLAN_MODES, planWeek, applyPlacements, reorganizeWeek } from './nutri-plan.js';
import { MEMBER_KINDS, MAX_MEMBERS, kindForAge, defaultFamily } from './nutri-state.js';
import { evaluateWeek } from './nutri-engine.js';

const slotText = (date, meal) => `${dayName(date)} ${shortDate(date)} · ${MEAL_LABEL[meal].toLowerCase()}`;

export function createNutriDialogs(ctx) {
  const { openDialog, dialogHead, toast } = ctx;
  const st = () => ctx.state();

  const withNutri = (mutate) => {
    const cur = st();
    const nutri = JSON.parse(JSON.stringify(cur.nutri));
    mutate(nutri);
    return { ...cur, nutri };
  };

  /* ---------- Completar semana ---------- */
  function openComplete() {
    const start = ctx.ui.weekStart;
    const today = todayISO();
    let mode = 'rellenar';
    let meals = [...st().nutri.settings.meals];
    let reorganize = false;
    const excluded = new Set();
    const preview = h('div', { class: 'preview', 'aria-live': 'polite' });
    const applyBtn = h('button', { class: 'btn', type: 'submit' }, 'Aplicar');

    const modeRadios = Object.entries(PLAN_MODES).map(([id, m]) => h('label', { class: 'opt' },
      h('input', { type: 'radio', name: 'modo', value: id, checked: id === mode, onchange: () => { mode = id; excluded.clear(); refresh(); } }),
      h('span', {}, h('strong', {}, m.label), h('small', {}, m.desc)),
    ));
    const mealChecks = MEALS.map((m) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', name: 'comida', value: m, checked: meals.includes(m), onchange: (e) => { meals = MEALS.filter((x) => (x === m ? e.target.checked : meals.includes(x))); excluded.clear(); refresh(); } }),
      h('span', {}, `${MEAL_EMOJI[m]} ${MEAL_LABEL[m]}`)));
    const reorgBox = h('input', { type: 'checkbox', name: 'reorganizar', checked: false, onchange: (e) => { reorganize = e.target.checked; refresh(); } });

    let current = null;
    function refresh() {
      const s = st();
      current = meals.length ? planWeek(s, start, { mode, meals, today }) : { placements: [], skipped: [{ reason: 'Elige al menos una comida.' }], before: evaluateWeek(s, start, { today }), after: evaluateWeek(s, start, { today }) };
      const keep = current.placements.filter((p) => !excluded.has(`${p.date}|${p.meal}`));
      const nodes = [];
      if (!current.placements.length) {
        nodes.push(h('p', { class: 'empty-note' }, current.skipped[0]?.reason ?? 'No hay huecos libres que rellenar en esta semana.'));
      } else {
        nodes.push(h('h3', {}, `Vista previa: ${plural(keep.length, 'comida', 'comidas')}`));
        nodes.push(h('ul', { class: 'plan-list' }, current.placements.map((p) => {
          const off = excluded.has(`${p.date}|${p.meal}`);
          return h('li', { class: off ? 'off' : '' },
            h('label', { class: 'plan-item' },
              h('input', { type: 'checkbox', checked: !off, 'aria-label': `Incluir ${p.name} en ${slotText(p.date, p.meal)}`, onchange: (e) => { if (e.target.checked) excluded.delete(`${p.date}|${p.meal}`); else excluded.add(`${p.date}|${p.meal}`); refresh(); } }),
              h('span', {},
                h('strong', {}, p.name), p.isNew && h('span', { class: 'chip new' }, 'Del recetario'),
                h('small', {}, slotText(p.date, p.meal)),
                p.reasons[0] && h('small', { class: 'why' }, p.reasons[0]),
                p.warnings.filter((w) => w.level === 'aviso').slice(0, 1).map((w) => h('small', { class: 'warn' }, `⚠ ${w.text}`)),
              )));
        })));
        const gain = current.after.groups.filter((g, i) => g.planned !== current.before.groups[i]?.planned).slice(0, 5);
        if (gain.length) nodes.push(h('p', { class: 'delta' }, 'Cambia: ', gain.map((g) => `${g.label.toLowerCase()} ${fmt(current.before.groups.find((x) => x.id === g.id).planned)} → ${fmt(g.planned)}`).join(' · ')));
        if (current.after.score.score != null) nodes.push(h('p', { class: 'delta' }, `Indicador orientativo: ${current.before.score.score ?? '—'} → ${current.after.score.score}`));
      }
      if (reorganize) {
        const base = keep.length ? applyPlacements(s, keep, { today }).state : s;
        const r = reorganizeWeek(base, start, { today });
        nodes.push(h('h3', {}, 'Reorganización'));
        nodes.push(r.swaps.length
          ? h('ul', { class: 'plan-list' }, r.swaps.map((w) => h('li', {}, h('span', {}, h('strong', {}, `${slotText(w.from.date, w.from.meal)} ⇄ ${slotText(w.to.date, w.to.meal)}`), h('small', {}, 'Mejora el reparto de grupos y tiempos sin cambiar los platos.')))))
          : h('p', { class: 'empty-note' }, 'Ya está bien repartido: no hace falta mover nada. Las comidas bloqueadas, hechas o pasadas nunca se mueven.'));
      }
      current.keep = keep;
      applyBtn.disabled = !keep.length && !(reorganize && current);
      preview.replaceChildren(...nodes);
    }

    const submit = (e) => {
      e.preventDefault();
      const prev = st();
      let s = prev;
      let n = 0;
      if (current?.keep?.length) { const r = applyPlacements(s, current.keep, { today }); s = r.state; n = r.applied.length; }
      let swaps = 0;
      if (reorganize) { const r = reorganizeWeek(s, start, { today }); s = r.state; swaps = r.swaps.length; }
      if (!n && !swaps) return toast('No había nada que aplicar.');
      ctx.close();
      ctx.commit(s);
      toast(`Semana completada: ${plural(n, 'comida añadida', 'comidas añadidas')}${swaps ? ` y ${plural(swaps, 'intercambio', 'intercambios')}` : ''}`, { label: 'Deshacer', onClick: () => ctx.commit(prev) });
    };

    openDialog(h('form', { class: 'dlg', onsubmit: submit },
      dialogHead('Completar semana', 'Primero ves qué cambiaría. No se toca nada hasta que pulses «Aplicar».'),
      h('fieldset', { class: 'opts' }, h('legend', { class: 'field-label' }, 'Modo'), modeRadios),
      h('fieldset', {}, h('legend', { class: 'field-label' }, 'Comidas a rellenar'), h('div', { class: 'checks' }, mealChecks)),
      h('label', { class: 'switch' }, reorgBox, 'Reorganizar también (sin cambiar los platos)'),
      h('p', { class: 'hint-note' }, 'Se respetan las comidas bloqueadas 🔒, las ya hechas ✓, los días pasados y «comemos fuera». Los huecos con plato no se tocan.'),
      preview,
      h('div', { class: 'buttons' }, h('button', { class: 'btn text', type: 'button', onclick: () => ctx.close() }, 'Cancelar'), applyBtn),
    ), { sheet: true });
    refresh();
  }

  /* ---------- Familia ---------- */
  function openFamily() {
    const cur = st().nutri.family.map((m) => ({ ...m, allergies: [...m.allergies], dislikes: [...m.dislikes], likes: [...m.likes] }));
    const list = h('div', { class: 'members' });
    const split = (v) => v.split(/[,;\n]/).map((x) => cleanName(x).toLowerCase()).filter(Boolean).slice(0, 20);

    function draw() {
      list.replaceChildren(...cur.map((m, i) => h('fieldset', { class: 'member' },
        h('legend', {}, `${m.name || 'Persona'} · ${MEMBER_KINDS[m.kind]}`),
        h('div', { class: 'two' },
          h('div', {}, h('label', { class: 'field-label', for: `fm-n${i}` }, 'Nombre'), h('input', { class: 'field', id: `fm-n${i}`, type: 'text', maxlength: '30', value: m.name, autocomplete: 'off', onchange: (e) => { m.name = e.target.value; } })),
          h('div', {}, h('label', { class: 'field-label', for: `fm-a${i}` }, 'Edad (años)'), h('input', { class: 'field', id: `fm-a${i}`, type: 'number', min: '0', max: '110', inputmode: 'numeric', value: String(m.age), onchange: (e) => { m.age = Math.max(0, Math.min(110, Number(e.target.value) || 0)); m.kind = kindForAge(m.age); draw(); } })),
        ),
        h('fieldset', { class: 'allergies' }, h('legend', { class: 'field-label' }, 'Alergias o intolerancias (se excluyen siempre)'),
          h('div', { class: 'checks' }, Object.entries(ALLERGENS).map(([id, label]) => h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: m.allergies.includes(id), onchange: (e) => { m.allergies = e.target.checked ? [...new Set([...m.allergies, id])] : m.allergies.filter((x) => x !== id); } }),
            h('span', {}, label))))),
        h('label', { class: 'field-label', for: `fm-d${i}` }, 'No le gusta (separado por comas; solo baja la prioridad)'),
        h('input', { class: 'field', id: `fm-d${i}`, type: 'text', maxlength: '200', value: m.dislikes.join(', '), autocomplete: 'off', onchange: (e) => { m.dislikes = split(e.target.value); } }),
        h('label', { class: 'field-label', for: `fm-l${i}` }, 'Le gusta (separado por comas)'),
        h('input', { class: 'field', id: `fm-l${i}`, type: 'text', maxlength: '200', value: m.likes.join(', '), autocomplete: 'off', onchange: (e) => { m.likes = split(e.target.value); } }),
        cur.length > 1 && h('button', { class: 'btn danger small', type: 'button', onclick: () => { cur.splice(i, 1); draw(); } }, icon('trash'), `Quitar a ${m.name || 'esta persona'}`),
      )));
    }
    draw();

    const add = () => {
      if (cur.length >= MAX_MEMBERS) return toast(`Máximo ${MAX_MEMBERS} personas.`);
      cur.push({ id: `m${Date.now().toString(36)}${cur.length}`, name: `Persona ${cur.length + 1}`, age: 30, kind: 'adulto', allergies: [], dislikes: [], likes: [] });
      draw();
    };
    const save = (e) => {
      e.preventDefault();
      ctx.close();
      ctx.commit(withNutri((n) => { n.family = cur; n.familyCustom = true; }));
      toast('Familia guardada');
    };
    openDialog(h('form', { class: 'dlg', onsubmit: save },
      dialogHead('Tu familia', 'Las alergias bloquean platos. Las preferencias solo los ordenan. Todo se queda en este móvil.'),
      !st().nutri.familyCustom && h('p', { class: 'hint-note' }, 'Ahora se usa una familia de ejemplo (2 adultos, 1 adolescente y 2 niños pequeños). Cámbiala por la tuya.'),
      list,
      h('div', { class: 'buttons start' },
        h('button', { class: 'btn tonal small', type: 'button', onclick: add }, icon('plus'), 'Añadir persona'),
        h('button', { class: 'btn text small', type: 'button', onclick: () => { cur.splice(0, cur.length, ...defaultFamily()); draw(); } }, 'Restablecer ejemplo'),
      ),
      h('div', { class: 'buttons' }, h('button', { class: 'btn text', type: 'button', onclick: () => ctx.close() }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Guardar')),
    ), { sheet: true });
  }

  /* ---------- Reglas de equilibrio ---------- */
  function openRules() {
    const settings = JSON.parse(JSON.stringify(st().nutri.settings));
    let profile = settings.profile;
    const body = h('div', { class: 'rules-list' });
    const sourceNote = () => {
      const set = RULESETS[profile];
      return h('div', { class: 'hint-note' },
        h('p', {}, set.note),
        h('p', {}, `Reglas versión ${RULES_VERSION}. Fuentes: `, set.sources.map((id, i) => [i ? ' · ' : '', h('a', { href: SOURCES[id].url, target: '_blank', rel: 'noopener noreferrer' }, SOURCES[id].title.split('(')[0].trim())]),
          '. Son orientativas, no sustituyen el consejo de un profesional sanitario.'));
    };

    function draw() {
      const eff = effectiveRules(profile, settings.overrides);
      const rows = eff.panel.map((id) => {
        const r = eff.groups[id];
        const has = ['min', 'max', 'range'].includes(r.kind) && r.period !== 'month';
        const base = RULESETS[profile].groups[id];
        return h('li', { class: 'rule-row' },
          h('div', { class: 'rule-head' }, h('strong', {}, `${r.emoji} ${r.label}`), r.overridden && h('span', { class: 'chip new' }, 'Personalizada'), !r.verified && h('span', { class: 'chip' }, 'Sin cifra oficial')),
          h('p', { class: 'meta' }, `${r.kind === 'min' ? 'Mínimo' : r.kind === 'max' ? 'Máximo' : r.kind === 'range' ? 'Intervalo' : r.kind === 'prefer' ? 'Priorizar' : r.kind === 'minimize' ? 'Reducir' : 'Habitual'} · ${r.unit}${r.portion ? ` · ración: ${r.portion}` : ''}`),
          r.note && h('p', { class: 'meta' }, r.note),
          has && h('div', { class: 'two' },
            ['min', 'max'].filter((k) => base[k] != null || (k === 'min' && r.kind === 'min') || (k === 'max' && r.kind === 'max')).map((k) => h('div', {},
              h('label', { class: 'field-label', for: `rl-${id}-${k}` }, k === 'min' ? 'Mínimo' : 'Máximo'),
              h('input', { class: 'field', id: `rl-${id}-${k}`, type: 'number', min: '0', max: '99', inputmode: 'numeric', value: String(r[k] ?? ''), onchange: (e) => {
                const v = Math.max(0, Math.min(99, Math.round(Number(e.target.value))));
                if (!Number.isFinite(v)) return;
                if (v === base[k]) { const o = settings.overrides[profile]?.[id]; if (o) { delete o[k]; if (!Object.keys(o).length) delete settings.overrides[profile][id]; } }
                else ((settings.overrides[profile] ??= {})[id] ??= {})[k] = v; // sin redibujar: moverle el botón de guardar al usuario mientras toca sería peor
              } })))),
          r.overridden && h('button', { class: 'btn text small', type: 'button', onclick: () => { delete settings.overrides[profile][id]; draw(); } }, 'Restablecer este grupo'),
        );
      });
      body.replaceChildren(sourceNote(), h('ul', { class: 'plain' }, rows));
    }
    draw();
    const profileSel = h('select', { class: 'field', name: 'perfil', 'aria-label': 'Perfil de reglas', onchange: (e) => { profile = e.target.value; draw(); } },
      Object.values(RULESETS).map((s) => h('option', { value: s.id, selected: s.id === profile ? true : null }, s.label)));
    const save = (e) => {
      e.preventDefault();
      ctx.close();
      ctx.commit(withNutri((n) => { n.settings.overrides = settings.overrides; }));
      toast('Reglas guardadas');
    };
    openDialog(h('form', { class: 'dlg', onsubmit: save },
      dialogHead('Reglas de equilibrio', 'Cambia los mínimos y máximos si tu pediatra o dietista te da otras pautas.'),
      h('label', { class: 'field-label', for: 'rules-profile' }, 'Perfil'), Object.assign(profileSel, { id: 'rules-profile' }),
      body,
      h('div', { class: 'buttons start' }, h('button', { class: 'btn text small', type: 'button', onclick: () => { settings.overrides = {}; draw(); } }, 'Restablecer todas')),
      h('div', { class: 'buttons' }, h('button', { class: 'btn text', type: 'button', onclick: () => ctx.close() }, 'Cancelar'), h('button', { class: 'btn', type: 'submit' }, 'Guardar')),
    ), { sheet: true });
  }

  /* ---------- Bloque de nutrición del editor de platos ---------- */
  const MANUAL_GROUPS = ['verdura', 'legumbre', 'pescado_blanco', 'pescado_azul', 'carne_blanca', 'carne_roja', 'huevo', 'pasta', 'arroz', 'cereal', 'tuberculo', 'fruta', 'fruto_seco', 'lacteo'];
  const SEASONS = { primavera: 'Primavera', verano: 'Verano', otono: 'Otoño', invierno: 'Invierno' };

  /**
   * Devuelve { node, read() }. `name` e `ingredients` son los campos del editor: la clasificación se recalcula al escribir.
   */
  function dishFields(dish, name, ingredients) {
    const preview = h('div', { class: 'class-preview', 'aria-live': 'polite' });
    const manualOpen = dish?.nutri?.manual === true;
    const manual = {};
    const manualInputs = MANUAL_GROUPS.map((g) => h('div', {},
      h('label', { class: 'field-label', for: `mn-${g}` }, `${GROUP_EMOJI[g] ?? ''} ${GROUP_LABEL[g]}`),
      h('input', { class: 'field', id: `mn-${g}`, type: 'number', min: '0', max: '10', step: '0.25', inputmode: 'decimal', placeholder: '0', value: dish?.nutri?.groups?.[g] ? String(dish.nutri.groups[g]) : '', onchange: (e) => { manual[g] = e.target.value; update(); } })));
    MANUAL_GROUPS.forEach((g) => { if (dish?.nutri?.groups?.[g]) manual[g] = String(dish.nutri.groups[g]); });
    const useManual = h('input', { type: 'checkbox', name: 'manual', checked: manualOpen, onchange: update });
    const portions = h('input', { class: 'field', id: 'ed-por', type: 'number', min: '1', max: '20', inputmode: 'numeric', value: dish?.portions ? String(dish.portions) : '', placeholder: '4', onchange: update });
    const cost = h('select', { class: 'field', id: 'ed-cost', name: 'coste', 'aria-label': 'Coste' }, [['', 'Sin indicar'], ['1', '€ Económico'], ['2', '€€ Medio'], ['3', '€€€ Caro']].map(([v, l]) => h('option', { value: v, selected: String(dish?.cost ?? '') === v ? true : null }, l)));
    const season = Object.entries(SEASONS).map(([id, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'temporada', value: id, checked: dish?.season?.includes(id) }), h('span', {}, label)));
    const leftovers = h('input', { type: 'checkbox', name: 'sobras', checked: dish?.leftovers === true });

    const manualValue = () => {
      const groups = {};
      for (const [g, v] of Object.entries(manual)) { const x = Number(String(v).replace(',', '.')); if (x > 0) groups[g] = Math.min(10, x); }
      return groups;
    };
    function update() {
      const probe = { name: name.value, ingredients: ingredients.value, portions: Number(portions.value) || undefined };
      const auto = classifyDish(probe);
      const man = useManual.checked ? classifyDish({ ...probe, nutri: { manual: true, groups: manualValue(), present: [] } }) : null;
      const c = man ?? auto;
      const groups = summarizeGroups(c, 0.25);
      const lines = [];
      lines.push(h('p', {}, h('strong', {}, 'Cómo se cuenta: '), groups.length ? groups.map((g) => `${GROUP_EMOJI[g] ?? ''} ${GROUP_LABEL[g] ?? g} ${fmt(c.servings[g])}`).join(' · ') : 'Sin grupos reconocidos todavía.'));
      if (c.present.length) lines.push(h('p', {}, 'Presentes sin llegar a ración: ', c.present.map((g) => GROUP_LABEL[g] ?? g).join(', '), '.'));
      lines.push(h('p', { class: 'meta' }, `Fiabilidad: ${CONFIDENCE_LABEL[c.confidence]}. Raciones por persona, con la receta para ${c.portions} personas.${c.estimated && !man ? ' Hay cantidades estimadas.' : ''}`));
      if (c.allergens.length) lines.push(h('p', { class: 'meta' }, `Alérgenos detectados: ${c.allergens.map((a) => ALLERGENS[a]).join(', ')}.`));
      preview.replaceChildren(...lines);
    }
    ingredients.addEventListener('input', update);
    name.addEventListener('input', update);
    update();

    const node = h('fieldset', { class: 'nutri-fields' },
      h('legend', { class: 'field-label' }, 'Nutrición del plato'),
      preview,
      h('div', { class: 'two' },
        h('div', {}, h('label', { class: 'field-label', for: 'ed-por' }, 'Raciones de la receta'), portions),
        h('div', {}, h('label', { class: 'field-label', for: 'ed-cost' }, 'Coste'), cost),
      ),
      h('fieldset', {}, h('legend', { class: 'field-label' }, 'Temporada (vacío = todo el año)'), h('div', { class: 'checks' }, season)),
      h('label', { class: 'switch' }, leftovers, '🥡 Da sobras que se aprovechan'),
      h('details', { class: 'manual', open: manualOpen ? true : null },
        h('summary', {}, 'Corregir la clasificación a mano'),
        h('p', { class: 'meta' }, 'Si la estimación no es buena, indica las raciones por persona de cada grupo. Manda sobre el cálculo automático.'),
        h('label', { class: 'switch' }, useManual, 'Usar mi corrección'),
        h('div', { class: 'two' }, manualInputs),
      ),
    );
    return {
      node,
      read: () => ({
        cost: Number(cost.value) || undefined,
        season: [...node.querySelectorAll('input[name=temporada]:checked')].map((i) => i.value),
        leftovers: leftovers.checked || undefined,
        portions: Number(portions.value) || undefined,
        nutri: useManual.checked ? { manual: true, groups: manualValue(), present: dish?.nutri?.present ?? [] } : undefined,
      }),
    };
  }

  return { openComplete, openFamily, openRules, dishFields, normalizeName };
}
