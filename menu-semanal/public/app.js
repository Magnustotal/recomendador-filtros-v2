import {
  MEALS, MEAL_LABEL, MEAL_EMOJI, TAGS, TAG_IDS, LEVELS, OFF_LABEL, WA_FORMATS, recipeLink,
  addDays, addToSlot, cleanName, copyWeek, daysBetween, dayName, deleteDish, dishEmoji, dishStats,
  emptyState, findDishByName, firstEmptySlot, formatWhatsApp, guessEmoji, guessTags, normalizeName, relativeDays,
  removeFromSlot, sanitizeState, shortDate, slotIds, suggest, todayISO, updateDish, upsertDishByName,
  weekDays, weekRangeLabel, weekStart,
} from './lib.js';
import { VERSION } from './version.js';
import { $, h, icon, illustration, plural } from './dom.js';
import { createWeekTools } from './week-tools.js';
import { createExtras } from './extras.js';
import { createNutriDialogs } from './nutri-dialogs.js';
import { createNutriUi } from './nutri-ui.js';
import { materialize } from './nutri-suggest.js';

const view = $('#view');
const dlg = $('#dlg');
const snack = $('#snack');
const fab = $('#fab');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Almacenamiento (todo queda en el móvil) ---------- */

const KEY = 'menu-semanal:v1';

const readStorage = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writeStorage = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };

function loadState() {
  const raw = readStorage(KEY);
  if (!raw) return emptyState();
  try {
    return sanitizeState(JSON.parse(raw));
  } catch {
    writeStorage(`${KEY}:corrupt`, raw); // no perder datos ilegibles
    return emptyState();
  }
}

try { localStorage.removeItem('menu-semanal:ai'); } catch { /* sin almacenamiento */ } // restos del antiguo asistente (código de acceso)

let state = loadState();
let persistAsked = false;

function commit(next) {
  state = next;
  const ok = writeStorage(KEY, JSON.stringify(state));
  if (!ok) toast('No se pudo guardar en este dispositivo. Exporta una copia de seguridad.', { error: true });
  else if (!persistAsked) {
    persistAsked = true;
    navigator.storage?.persist?.().catch(() => {}); // pide que el navegador no borre los datos
  }
  render();
}

/* ---------- Estado de la interfaz ---------- */

const HASH_VIEWS = { '#platos': 'dishes', '#equilibrio': 'balance', '#estadisticas': 'balance', '#ajustes': 'settings' };
const viewFromHash = () => HASH_VIEWS[location.hash] ?? 'week';

const ui = { view: viewFromHash(), weekStart: weekStart(todayISO()), idea: 0, sort: 'old', query: '', filter: 'all', statsSpan: 90, profile: null, basis: 'planned' };
let pendingFocus = null;
let installEvent = null;

const VIEWS = {
  week: { title: 'Menú semanal', eyebrow: 'Tu cocina, organizada' },
  dishes: { title: 'Tus platos', eyebrow: 'Guardados en tu móvil' },
  balance: { title: 'Equilibrio', eyebrow: 'Orientativo, según AESAN' },
  settings: { title: 'Ajustes', eyebrow: 'Copia de seguridad' },
};

/* ---------- Avisos ---------- */

let toastTimer;
function toast(message, { label, onClick, error = false } = {}) {
  clearTimeout(toastTimer);
  snack.className = `snack show${error ? ' error' : ''}`;
  snack.replaceChildren(
    h('span', {}, message),
    label && h('button', { type: 'button', onclick: () => { hideToast(); onClick?.(); } }, label),
  );
  toastTimer = setTimeout(hideToast, label ? 7000 : 4500);
}
function hideToast() {
  clearTimeout(toastTimer);
  snack.className = 'snack';
  snack.replaceChildren();
}

/* ---------- Diálogos ---------- */

function openDialog(node, { sheet = false } = {}) {
  dlg.className = sheet ? 'sheet' : '';
  dlg.replaceChildren(node);
  if (!dlg.open) dlg.showModal();
}
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

function confirmDialog({ title, body, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    dlg.returnValue = '';
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
    openDialog(
      h('form', { class: 'dlg', method: 'dialog' },
        h('h2', { id: 'dlg-title' }, title),
        h('p', {}, body),
        h('div', { class: 'buttons' },
          h('button', { class: 'btn text', value: 'cancel' }, 'Cancelar'),
          h('button', { class: `btn ${danger ? 'danger' : ''}`, value: 'ok', autofocus: true }, confirmLabel),
        ),
      ),
    );
  });
}

function dialogHead(title, sub) {
  return [
    h('div', { class: 'dlg-head' },
      h('h2', { id: 'dlg-title' }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => dlg.close() }, icon('close')),
    ),
    sub && h('p', { class: 'sub' }, sub),
  ];
}

/* ---------- Texto auxiliar ---------- */

function slotPhrase(date, meal, today) {
  const what = meal === 'lunch' ? 'al almuerzo' : 'a la cena';
  return `${what} de ${date === today ? 'hoy' : `${dayName(date).toLowerCase()}`}`;
}

function lastText(st, today) {
  if (!st) return 'Sin planificar aún';
  const parts = [];
  if (st.last) parts.push(`Última vez: ${relativeDays(daysBetween(st.last, today))}`);
  else if (st.next) parts.push('Planificado próximamente');
  if (st.count) parts.push(plural(st.count, 'vez', 'veces'));
  return parts.join(' · ') || 'Sin planificar aún';
}

/* ---------- Semana ---------- */

function renderWeek() {
  nutri.prepareWeek();
  const today = todayISO();
  const days = weekDays(ui.weekStart);
  const offset = Math.round(daysBetween(weekStart(today), ui.weekStart) / 7);
  const relative = { 0: 'Esta semana', 1: 'Próxima semana', [-1]: 'Semana pasada' }[offset] ?? '';
  const prevStart = addDays(ui.weekStart, -7);
  const canCopy = weekHasPlan(prevStart) && ui.weekStart >= weekStart(today);

  const bar = h('div', { class: 'weekbar' },
    h('button', { class: 'icon-btn', type: 'button', 'data-fk': 'prev', 'aria-label': 'Semana anterior', onclick: () => goWeek(-7) }, icon('chevL')),
    h('div', { class: 'range', 'aria-live': 'polite' }, h('strong', {}, weekRangeLabel(ui.weekStart)), h('span', {}, relative || ' ')),
    h('button', { class: 'icon-btn', type: 'button', 'data-fk': 'next', 'aria-label': 'Semana siguiente', onclick: () => goWeek(7) }, icon('chevR')),
    h('div', { class: 'extra' },
      offset !== 0 && h('button', { class: 'btn text small', type: 'button', 'data-fk': 'today', onclick: () => goWeek(0) }, 'Ir a hoy'),
      canCopy && h('button', { class: 'btn tonal small', type: 'button', onclick: repeatPreviousWeek }, 'Repetir semana anterior'),
      h('button', { class: 'btn tonal small', type: 'button', onclick: () => tools.openTemplates() }, icon('template'), 'Plantillas'),
      h('button', { class: 'btn tonal small', type: 'button', onclick: () => tools.openMonth() }, icon('month'), 'Mes'),
    ),
  );

  return h('div', { class: 'view-enter' }, extras.banners(), bar, nutri.weekSummary(), ideaCard(days, today), h('div', { class: 'days' }, days.map((d) => dayCard(d, today))));
}

const weekHasPlan = (start) => weekDays(start).some((d) => state.plan[d]);

function ideaCard(days, today) {
  const slot = firstEmptySlot(days, state.plan, today, state.days);
  if (!slot) return null;
  const ideas = suggest(state.dishes, state.plan, today, { meal: slot.meal, minDays: 14, limit: 5, cooldown: 3 });
  if (!ideas.length) return null;
  const { dish, days: ago, never } = ideas[ui.idea % ideas.length];
  return h('section', { class: 'idea', 'aria-label': 'Sugerencia' },
    h('p', { class: 'kicker' }, '🍅 Hace tiempo que no lo comes'),
    h('p', { class: 'dish' }, `${dishEmoji(dish)} ${dish.name}`),
    h('p', { class: 'why' }, never ? 'Lo guardaste y aún no lo has planificado.' : `Última vez: ${relativeDays(ago)}.`),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => addIdea(slot, dish.id) }, `Añadir ${slotPhrase(slot.date, slot.meal, today)}`),
      ideas.length > 1 && h('button', { class: 'btn text', type: 'button', 'data-fk': 'idea', onclick: () => { ui.idea++; pendingFocus = 'idea'; render(); } }, 'Otra idea'),
    ),
  );
}

function addIdea(slot, id) {
  const prev = state;
  const name = state.dishes[id].name;
  pendingFocus = `add:${slot.date}:${slot.meal}`;
  commit(addToSlot(state, slot.date, slot.meal, id));
  toast(`Añadido: ${name}`, { label: 'Deshacer', onClick: () => commit(prev) });
}

function dayCard(date, today) {
  const isToday = date === today;
  const meta = state.days[date] ?? {};
  const name = dayName(date);
  const [dayNum, month] = shortDate(date).split(' ');
  return h('article', { class: `day${isToday ? ' today' : ''}${meta.off ? ' off' : ''}`, 'data-date': date, 'aria-label': `${name} ${dayNum} ${month}` },
    h('header', { class: 'day-head' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, dayNum),
      h('div', { class: 'day-title' },
        h('h2', {}, name),
        h('span', { class: 'date' }, h('span', { class: 'sr-only' }, `${dayNum} de `), month),
      ),
      isToday && h('span', { class: 'badge' }, 'Hoy'),
      h('button', { class: 'icon-btn day-more', type: 'button', 'data-fk': `day:${date}`, 'aria-label': `Detalles de ${dayName(date).toLowerCase()} ${shortDate(date)}: nota, fuera de casa y comensales`, onclick: () => tools.openDayEditor(date) }, icon('more')),
    ),
    (meta.off || meta.note) && h('p', { class: 'day-meta' },
      meta.off && h('span', { class: 'tag-off' }, `🚫 ${OFF_LABEL[meta.off]}`),
      meta.note && h('span', {}, `📝 ${meta.note}`),
    ),
    MEALS.map((meal) => slotBlock(date, meal)),
  );
}

function slotBlock(date, meal) {
  const ids = slotIds(state, date, meal).filter((id) => state.dishes[id]);
  const when = `del ${dayName(date).toLowerCase()} ${shortDate(date)}`;
  const addTo = `${meal === 'lunch' ? 'al almuerzo' : 'a la cena'} ${when}`;
  const diners = state.days[date]?.diners?.[meal];
  const openSheet = () => openAddSheet(date, meal);
  const section = h('section', { class: `slot ${meal}`, 'aria-label': `${MEAL_LABEL[meal]} ${when}` },
    h('div', { class: 'slot-head' },
      h('span', {}, `${MEAL_EMOJI[meal]} ${MEAL_LABEL[meal]}`, diners && h('span', { class: 'diners' }, ` · ${diners} pers.`)),
      nutri.slotMarks(date, meal),
      h('span', { class: 'slot-tools' },
        nutri.slotMenuButton(date, meal),
        ids.length > 0 && h('button', { class: 'icon-btn', type: 'button', 'data-fk': `add:${date}:${meal}`, 'aria-label': `Añadir plato ${addTo}`, onclick: openSheet }, icon('plus')),
      ),
    ),
    ids.length
      ? h('ul', { class: 'items' }, ids.map((id) => {
        const dish = state.dishes[id];
        const name = h('button', { class: 'item-name', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `${dish.name}: opciones (mover, copiar, editar, quitar) ${when}`, onclick: () => tools.openItemMenu(date, meal, id) },
            `${dishEmoji(dish)} ${dish.name}`, dish.frozen && ' 🧊');
        const li = h('li', { class: 'item' },
          name,
          h('button', { class: 'x', type: 'button', 'aria-label': `Quitar ${dish.name} ${meal === 'lunch' ? 'del almuerzo' : 'de la cena'} ${when}`, onclick: () => removeDish(date, meal, id) }, icon('close')),
        );
        tools.dragSource(name, li, date, meal, id);
        return li;
      }))
      : (() => {
        const hint = nutri.hintFor(date, meal);
        return h('button', { class: `slot-empty${hint ? ' has-hint' : ''}`, type: 'button', 'data-fk': `add:${date}:${meal}`, 'aria-label': `Añadir plato ${addTo}${hint ? `. Encajan bien: ${hint.label.toLowerCase()}` : ''}`, onclick: openSheet },
          icon('plus'), 'Añadir plato', hint && h('span', { class: 'hint' }, `${hint.emoji} Encaja: ${hint.label.toLowerCase()}`));
      })(),
  );
  tools.dropTarget(section, date, meal);
  return section;
}

function removeDish(date, meal, id) {
  const prev = state;
  const name = state.dishes[id].name;
  pendingFocus = `add:${date}:${meal}`;
  commit(removeFromSlot(state, date, meal, id));
  toast(`Quitado: ${name}`, { label: 'Deshacer', onClick: () => commit(prev) });
}

function repeatPreviousWeek() {
  const { state: next, copied } = copyWeek(state, addDays(ui.weekStart, -7), ui.weekStart);
  if (!copied) return toast('No hay huecos libres que rellenar esta semana.');
  const prev = state;
  commit(next);
  toast(`Copiadas ${plural(copied, 'comida', 'comidas')} de la semana anterior`, { label: 'Deshacer', onClick: () => commit(prev) });
}

function goWeek(delta) {
  const target = delta === 0 ? weekStart(todayISO()) : addDays(ui.weekStart, delta);
  const dir = target < ui.weekStart ? 'prev' : 'next';
  ui.idea = 0;
  pendingFocus = delta < 0 ? 'prev' : 'next';
  transition(() => { ui.weekStart = target; render(); }, dir);
}

const canTransition = () => Boolean(document.startViewTransition) && !reduceMotion.matches;

function transition(update, dir) {
  if (!canTransition()) return update();
  document.documentElement.dataset.dir = dir;
  const t = document.startViewTransition(update);
  t.finished.catch(() => {}).finally(() => delete document.documentElement.dataset.dir);
}

/* ---------- Hoja para añadir plato ---------- */

function segmented(name, options, current, onChange) {
  return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name },
    options.map(([value, label]) => h('label', {},
      h('input', { type: 'radio', name: `seg-${name}`, value, checked: value === current, onchange: () => onChange(value) }),
      h('span', {}, label),
    )),
  );
}

function openAddSheet(date, initialMeal) {
  let meal = initialMeal;
  const input = h('input', {
    class: 'field', type: 'text', name: 'plato', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done',
    placeholder: 'Escribe un plato nuevo o busca…', 'aria-label': 'Nombre del plato',
  });
  const lists = h('div', { class: 'sheet-lists' });
  const scope = h('p', { class: 'sub' });

  function finish(base, id) {
    const dish = base.dishes[id];
    if (slotIds(state, date, meal).includes(id)) return toast(`${dish.name} ya está en el ${MEAL_LABEL[meal].toLowerCase()}`);
    const prev = state;
    dlg.close();
    pendingFocus = `add:${date}:${meal}`;
    commit(addToSlot(base, date, meal, id));
    toast(`Añadido: ${dish.name}`, { label: 'Deshacer', onClick: () => commit(prev) });
  }

  function createFromInput() {
    const name = cleanName(input.value);
    if (!name) return input.focus();
    const { state: base, id } = upsertDishByName(state, name);
    finish(base, id);
  }

  function dishRow(dish, stats, today, inSlot) {
    const disabled = inSlot.has(dish.id);
    return h('button', {
      class: 'row', type: 'button', 'aria-disabled': disabled ? 'true' : null,
      onclick: () => (disabled ? toast('Ya está añadido aquí') : finish(state, dish.id)),
    },
      h('span', { class: 'emoji', 'aria-hidden': 'true' }, dishEmoji(dish)),
      h('span', { class: 'grow' }, h('span', { class: 'name' }, dish.name), h('span', { class: 'meta' }, disabled ? '✓ Ya añadido' : lastText(stats.get(dish.id), today))),
    );
  }

  function section(title, rows) {
    return h('section', {}, h('h3', {}, title), h('div', { class: 'list' }, rows));
  }

  function renderLists() {
    const today = todayISO();
    const stats = dishStats(state.plan, today);
    const inSlot = new Set(slotIds(state, date, meal));
    const q = normalizeName(input.value);
    const nodes = [];

    scope.textContent = `${dayName(date)} ${shortDate(date)} · ${MEAL_LABEL[meal].toLowerCase()}`;

    if (q && !findDishByName(state, input.value)) {
      nodes.push(h('button', { class: 'btn tonal', type: 'button', onclick: createFromInput }, `＋ Crear «${cleanName(input.value)}»`));
    }
    if (!q) {
      const fit = nutri.slotSuggestionRows(date, meal, (cand) => {
        const m = materialize(state, cand, { meal, today });
        finish(m.state, m.id);
      });
      if (fit) nodes.push(fit);
      const ideas = suggest(state.dishes, state.plan, today, { meal, minDays: 7, limit: 4, cooldown: 3 }).filter((x) => !inSlot.has(x.dish.id));
      if (ideas.length) nodes.push(section('🍅 Hace tiempo que no los comes', ideas.map((x) => dishRow(x.dish, stats, today, inSlot))));
    }
    const all = Object.values(state.dishes)
      .filter((d) => !q || normalizeName(d.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (all.length) nodes.push(section(q ? 'Coincidencias' : 'Tus platos', all.map((d) => dishRow(d, stats, today, inSlot))));
    else if (!q) nodes.push(h('p', { class: 'empty' }, 'Aún no tienes platos guardados. Escribe el primero arriba 👆'));

    lists.replaceChildren(...nodes);
  }

  input.addEventListener('input', renderLists);
  renderLists();

  openDialog(
    h('form', { class: 'dlg', onsubmit: (e) => { e.preventDefault(); createFromInput(); } },
      dialogHead('Añadir plato'),
      scope,
      segmented('Comida', [['lunch', '☀️ Almuerzo'], ['dinner', '🌙 Cena']], meal, (v) => { meal = v; renderLists(); }),
      input,
      lists,
    ),
    { sheet: true },
  );
}

/* ---------- Compartir por WhatsApp ---------- */

function openShare() {
  let includeEmpty = false;
  let format = 'full';
  const text = () => formatWhatsApp(ui.weekStart, state, { includeEmpty, format });
  const area = h('textarea', { class: 'field', id: 'share-text', name: 'mensaje', 'aria-label': 'Mensaje de WhatsApp', spellcheck: 'false' });
  const wa = h('a', { class: 'btn', target: '_blank', rel: 'noopener noreferrer' }, icon('chat'), 'Abrir WhatsApp');

  const sync = () => { wa.href = `https://wa.me/?text=${encodeURIComponent(area.value)}`; };
  const refill = () => { area.value = text(); sync(); };
  area.addEventListener('input', sync);
  refill();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      toast('Mensaje copiado');
    } catch {
      area.select();
      toast(document.execCommand?.('copy') ? 'Mensaje copiado' : 'Selecciona el texto y cópialo', { error: false });
    }
  };
  const share = () => navigator.share({ text: area.value }).catch(() => {});

  openDialog(
    h('div', { class: 'dlg' },
      dialogHead('Enviar menú', `Semana del ${weekRangeLabel(ui.weekStart)}. Puedes editar el texto antes de enviarlo.`),
      segmented('Formato del mensaje', Object.entries(WA_FORMATS), format, (v) => { format = v; refill(); }),
      area,
      h('label', { class: 'switch' },
        h('input', { type: 'checkbox', onchange: (e) => { includeEmpty = e.target.checked; refill(); } }),
        'Incluir comidas sin planear',
      ),
      h('div', { class: 'buttons start' }, extras.exportButtons()),
      h('div', { class: 'buttons' },
        h('button', { class: 'btn tonal', type: 'button', onclick: copy }, 'Copiar'),
        navigator.share && h('button', { class: 'btn tonal', type: 'button', onclick: share }, 'Compartir…'),
        wa,
      ),
    ),
    { sheet: true },
  );
}

/* ---------- Platos ---------- */

const FILTERS = [['all', 'Todos'], ['favorite', '⭐ Favoritos'], ['quick', '⏱️ Rápidos (hasta 30 min)'], ['frozen', '🧊 Congelados'], ...TAG_IDS.map((t) => [`tag:${t}`, `${TAGS[t].emoji} ${TAGS[t].label}`])];

function matchesFilter(d, filter) {
  if (filter === 'favorite') return d.favorite;
  if (filter === 'quick') return d.minutes > 0 && d.minutes <= 30;
  if (filter === 'frozen') return d.frozen;
  if (filter.startsWith('tag:')) return d.tags.includes(filter.slice(4));
  return true;
}

function dishMeta(d) {
  const bits = [];
  if (d.minutes) bits.push(`⏱️ ${d.minutes} min`);
  if (d.level) bits.push(LEVELS[d.level]);
  if (d.frozen) bits.push('🧊 congelado');
  return bits.join(' · ');
}

function renderDishes() {
  const list = h('div', { class: 'list' });
  const search = h('input', {
    class: 'field', type: 'search', name: 'buscar', 'aria-label': 'Buscar plato', placeholder: 'Buscar plato…', value: ui.query, autocomplete: 'off',
  });
  const filter = h('select', { class: 'field', name: 'filtro', 'aria-label': 'Filtrar platos', onchange: () => { ui.filter = filter.value; fill(); } },
    FILTERS.map(([value, label]) => h('option', { value, selected: value === ui.filter ? true : null }, label)));

  function fill() {
    const today = todayISO();
    const stats = dishStats(state.plan, today);
    const q = normalizeName(ui.query);
    const rows = Object.values(state.dishes).filter((d) => (!q || normalizeName(d.name).includes(q)) && matchesFilter(d, ui.filter));
    const age = (d) => { const s = stats.get(d.id); return daysBetween(s?.last ?? d.createdAt, today); };
    const byName = (a, b) => a.name.localeCompare(b.name, 'es');
    rows.sort({
      old: (a, b) => age(b) - age(a) || byName(a, b),
      name: byName,
      most: (a, b) => (stats.get(b.id)?.count ?? 0) - (stats.get(a.id)?.count ?? 0) || byName(a, b),
    }[ui.sort]);

    if (!rows.length) {
      list.replaceChildren(h('div', { class: 'empty' },
        illustration(Object.keys(state.dishes).length ? 'plate' : 'pot'),
        Object.keys(state.dishes).length ? 'Ningún plato coincide con la búsqueda o el filtro.' : 'Aquí aparecerán los platos que añadas al menú, para repetirlos cuando quieras.',
      ));
      return;
    }
    list.replaceChildren(...rows.map((d) => {
      const link = recipeLink(d.recipe);
      return h('div', { class: 'row' },
        h('span', { class: 'emoji', 'aria-hidden': 'true' }, dishEmoji(d)),
        h('span', { class: 'grow' },
          h('span', { class: 'name' }, d.favorite && h('span', { 'aria-label': 'Favorito', role: 'img' }, '⭐ '), d.name),
          h('span', { class: 'meta' }, lastText(stats.get(d.id), today)),
          dishMeta(d) && h('span', { class: 'meta' }, dishMeta(d)),
          d.tags.length > 0 && h('span', { class: 'chips inline' }, d.tags.map((t) => h('span', { class: 'chip' }, `${TAGS[t].emoji} ${TAGS[t].label}`))),
          link && h('a', { class: 'meta link', href: link, target: '_blank', rel: 'noopener noreferrer' }, 'Ver receta'),
        ),
        h('span', { class: 'tools' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Editar ${d.name}`, onclick: () => openDishEditor(d.id) }, icon('edit')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Eliminar ${d.name}`, onclick: () => removeSavedDish(d.id) }, icon('trash')),
        ),
      );
    }));
  }

  search.addEventListener('input', () => { ui.query = search.value; fill(); });
  fill();

  return h('div', { class: 'view-enter' },
    h('div', { class: 'toolbar' },
      search,
      h('div', {}, segmented('Ordenar por', [['old', 'Hace tiempo'], ['name', 'A–Z'], ['most', 'Más usados']], ui.sort, (v) => { ui.sort = v; fill(); })),
      filter,
      h('div', {}, h('button', { class: 'btn tonal', type: 'button', onclick: () => openDishEditor(null) }, icon('plus'), 'Guardar plato nuevo')),
    ),
    list,
  );
}

function openDishEditor(id) {
  const dish = id ? state.dishes[id] : null;
  const name = h('input', { class: 'field', type: 'text', name: 'nombre', maxlength: '80', required: true, value: dish?.name ?? '', autocomplete: 'off', 'aria-label': 'Nombre del plato', placeholder: 'Nombre del plato…' });
  const emoji = h('input', { class: 'field', type: 'text', name: 'emoji', maxlength: '8', value: dish?.emoji ?? '', autocomplete: 'off', 'aria-label': 'Emoji (opcional)', placeholder: `Emoji opcional (auto: ${dish ? guessEmoji(dish.name) : '🍽️'})…` });
  const minutes = h('input', { class: 'field', type: 'number', name: 'minutos', min: '1', max: '600', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'Minutos de preparación', placeholder: 'Sin indicar', value: dish?.minutes ? String(dish.minutes) : '' });
  const level = h('select', { class: 'field', name: 'dificultad', 'aria-label': 'Dificultad' }, [['', 'Sin indicar'], ...Object.entries(LEVELS)].map(([v, l]) => h('option', { value: v, selected: (dish?.level ?? '') === v ? true : null }, l)));
  const recipe = h('textarea', { class: 'field compact short', name: 'receta', maxlength: '600', 'aria-label': 'Receta: enlace o notas', placeholder: 'Enlace a la receta o notas (máx. 600 caracteres)…' });
  recipe.value = dish?.recipe ?? '';
  const ingredients = h('textarea', { class: 'field compact short', name: 'ingredientes', maxlength: '600', 'aria-label': 'Ingredientes', placeholder: 'Ingredientes, separados por comas…' });
  ingredients.value = dish?.ingredients ?? '';
  const tagBoxes = TAG_IDS.map((t) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', name: 'grupo', value: t, checked: (dish ? dish.tags : guessTags(name.value)).includes(t) }),
    h('span', {}, `${TAGS[t].emoji} ${TAGS[t].label}`)));
  const fav = h('input', { type: 'checkbox', name: 'favorito', checked: dish?.favorite === true });
  const frozen = h('input', { type: 'checkbox', name: 'congelado', checked: dish?.frozen === true });
  if (!dish) {
    name.addEventListener('input', () => {
      if (tagBoxes.some((l) => l.dataset.touched)) return; // si ya los has tocado a mano, no los cambiamos
      const guess = guessTags(name.value);
      tagBoxes.forEach((l) => { l.firstChild.checked = guess.includes(l.firstChild.value); });
    });
  }
  tagBoxes.forEach((l) => l.firstChild.addEventListener('change', () => { l.dataset.touched = '1'; }));

  const nf = nutriDialogs.dishFields(dish, name, ingredients);
  const save = (e) => {
    e.preventDefault();
    const clean = cleanName(name.value);
    if (!clean) return name.focus();
    if (findDishByName(state, clean, id)) return toast('Ya tienes un plato con ese nombre', { error: true });
    const patch = {
      name: clean, emoji: emoji.value, minutes: Number(minutes.value) || 0, level: level.value, recipe: recipe.value, ingredients: ingredients.value,
      tags: tagBoxes.filter((l) => l.firstChild.checked).map((l) => l.firstChild.value), favorite: fav.checked, frozen: frozen.checked,
      ...nf.read(),
    };
    dlg.close();
    if (id) {
      commit(updateDish(state, id, patch));
    } else {
      const { state: next, id: newDishId } = upsertDishByName(state, clean);
      commit(updateDish(next, newDishId, patch));
      toast(`Guardado: ${clean}`);
    }
  };

  openDialog(
    h('form', { class: 'dlg', onsubmit: save },
      dialogHead(id ? 'Editar plato' : 'Guardar plato'),
      name, emoji,
      h('fieldset', { class: 'groups' }, h('legend', { class: 'field-label' }, 'Grupos de alimentos (para equilibrar la semana)'), h('div', { class: 'checks' }, tagBoxes)),
      h('div', { class: 'two' },
        h('div', {}, h('label', { class: 'field-label', for: 'ed-min' }, '⏱️ Minutos'), Object.assign(minutes, { id: 'ed-min' })),
        h('div', {}, h('label', { class: 'field-label', for: 'ed-lvl' }, 'Dificultad'), Object.assign(level, { id: 'ed-lvl' })),
      ),
      h('label', { class: 'switch' }, fav, '⭐ Favorito'),
      h('label', { class: 'switch' }, frozen, '🧊 Lo tengo congelado (avisar el día antes)'),
      h('label', { class: 'field-label', for: 'ed-rec' }, 'Receta'), Object.assign(recipe, { id: 'ed-rec' }),
      h('label', { class: 'field-label', for: 'ed-ing' }, 'Ingredientes (con cantidades para las raciones de la receta, p. ej. «300 g lentejas»)'), Object.assign(ingredients, { id: 'ed-ing' }),
      nf.node,
      h('div', { class: 'buttons' },
        h('button', { class: 'btn text', type: 'button', onclick: () => dlg.close() }, 'Cancelar'),
        h('button', { class: 'btn', type: 'submit' }, 'Guardar'),
      ),
    ),
    { sheet: true },
  );
  name.focus();
}

async function removeSavedDish(id) {
  const dish = state.dishes[id];
  const planned = Object.values(state.plan).some((day) => MEALS.some((m) => day[m]?.includes(id)));
  const ok = await confirmDialog({
    title: `¿Eliminar «${dish.name}»?`,
    body: planned ?'También se quitará de los días del menú donde aparece.' : 'Se quitará de tus platos guardados.',
    confirmLabel: 'Eliminar',
    danger: true,
  });
  if (!ok) return;
  const prev = state;
  commit(deleteDish(state, id));
  toast(`Eliminado: ${dish.name}`, { label: 'Deshacer', onClick: () => commit(prev) });
}

/* ---------- Ajustes ---------- */

const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function renderSettings() {
  const dishCount = Object.keys(state.dishes).length;
  const dayCount = Object.keys(state.plan).length;
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: importFile });

  return h('div', { class: 'view-enter' },
    h('section', { class: 'card' },
      h('h2', {}, 'Tus datos'),
      h('p', {}, `Todo se guarda solo en este móvil: ${plural(dishCount, 'plato', 'platos')} y ${plural(dayCount, 'día planificado', 'días planificados')}. Nada se envía a ningún servidor ni se usa ninguna IA.`),
      h('p', {}, 'Si borras los datos del navegador o desinstalas la app, se pierden. Haz una copia de vez en cuando.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn tonal', type: 'button', onclick: exportData }, 'Exportar copia'),
        h('button', { class: 'btn outline', type: 'button', onclick: () => fileInput.click() }, 'Importar copia'),
        fileInput,
      ),
    ),
    h('section', { class: 'card' },
      h('h2', {}, 'Equilibrio y familia'),
      h('p', {}, 'Las reglas se basan en las recomendaciones de AESAN y son orientativas. Cambia quién come en casa (alergias incluidas) y los mínimos y máximos.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn tonal', type: 'button', onclick: () => nutriDialogs.openFamily() }, icon('users'), 'Familia'),
        h('button', { class: 'btn tonal', type: 'button', onclick: () => nutriDialogs.openRules() }, icon('sliders'), 'Reglas'),
      ),
    ),
    extras.transferCard(),
    !isStandalone() && h('section', { class: 'card' },
      h('h2', {}, 'Instalar en el móvil'),
      h('p', {}, 'Instálala para abrirla como una app y usarla sin conexión. En iPhone o iPad: botón Compartir → «Añadir a pantalla de inicio».'),
      installEvent && h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: install }, 'Instalar app')),
    ),
    h('section', { class: 'card' },
      h('h2', {}, 'Zona delicada'),
      h('div', { class: 'actions' }, h('button', { class: 'btn danger', type: 'button', onclick: resetAll }, 'Borrar todos los datos')),
    ),
    h('p', { class: 'version' }, `Menú semanal · versión ${VERSION} · `, h('a', { href: 'THIRD-PARTY-NOTICES.txt', target: '_blank', rel: 'noopener noreferrer' }, 'Licencias de terceros')),
  );
}

async function install() {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  render();
}

function exportData() {
  const payload = { app: 'menu-semanal', exportedAt: new Date().toISOString(), ...state };
  extras.saveMeta({ lastBackup: todayISO() });
  if (ui.view === 'week') render();
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const a = h('a', { href: url, download: `menu-semanal-${todayISO()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 5_000_000) return toast('El archivo es demasiado grande.', { error: true });
  let next;
  try {
    next = sanitizeState(JSON.parse(await file.text()));
  } catch {
    return toast('No se pudo leer el archivo.', { error: true });
  }
  restoreState(next);
}

/** Sustituye los datos por los de una copia o un código de traspaso, pidiendo confirmación y permitiendo deshacer. */
async function restoreState(next) {
  const dishes = Object.keys(next.dishes).length;
  const days = Object.keys(next.plan).length;
  if (!dishes && !days) return toast('La copia está vacía o no es válida.', { error: true });
  const ok = await confirmDialog({
    title: '¿Restaurar copia?',
    body: `Se reemplazarán tus datos actuales por ${plural(dishes, 'plato', 'platos')} y ${plural(days, 'día', 'días')} de la copia.`,
    confirmLabel: 'Restaurar',
  });
  if (!ok) return;
  const prev = state;
  commit(next);
  toast('Copia restaurada', { label: 'Deshacer', onClick: () => commit(prev) });
}

async function resetAll() {
  const ok = await confirmDialog({
    title: '¿Borrar todo?',
    body: 'Se eliminarán todos tus platos y menús de este móvil. Considera exportar una copia antes.',
    confirmLabel: 'Borrar todo',
    danger: true,
  });
  if (!ok) return;
  const prev = state;
  commit(emptyState());
  toast('Datos borrados', { label: 'Deshacer', onClick: () => commit(prev) });
}

/* ---------- Render principal ---------- */

let animateNext = true; // la entrada animada solo al abrir la app o cambiar de pantalla, no al añadir un plato

function render() {
  const fk = pendingFocus ?? document.activeElement?.dataset?.fk;
  pendingFocus = null;
  const node = { week: renderWeek, dishes: renderDishes, balance: () => nutri.renderBalance(), settings: renderSettings }[ui.view]();
  if (!animateNext) node.classList.remove('view-enter');
  animateNext = false;
  view.replaceChildren(node);

  $('#title').textContent = VIEWS[ui.view].title;
  $('#eyebrow').textContent = VIEWS[ui.view].eyebrow;
  fab.hidden = ui.view !== 'week';
  document.querySelectorAll('.nav-item').forEach((b) => {
    if (b.dataset.view === ui.view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });

  if (fk) view.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
}

function onRoute() {
  if (viewFromHash() === ui.view) return;
  animateNext = !canTransition(); // con View Transitions, el fundido lo hace el navegador
  // La vista se lee al ejecutar el cambio (no antes): si el hash cambia dos veces seguidas, gana el último
  transition(() => { ui.view = viewFromHash(); ui.query = ''; render(); window.scrollTo(0, 0); }, 'fade');
}

/* ---------- Arranque ---------- */

const ctx = {
  state: () => state, ui, commit, toast, openDialog, dialogHead, segmented, exportData, readStorage, writeStorage, openDishEditor,
  restore: restoreState, rerender: render, close: () => dlg.close(),
  setFocus: (key) => { pendingFocus = key; },
  goToDate: (date) => { ui.weekStart = weekStart(date); ui.idea = 0; render(); window.scrollTo(0, 0); },
};
ctx.renderStats = () => extras.renderStats();
const tools = createWeekTools(ctx);
const extras = createExtras(ctx);
const nutriDialogs = createNutriDialogs(ctx);
const nutri = createNutriUi(ctx, nutriDialogs);

addEventListener('hashchange', onRoute);
fab.addEventListener('click', openShare);

addEventListener('storage', (e) => { if (e.key === KEY) { state = loadState(); render(); } });
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; if (ui.view === 'settings') render(); });
addEventListener('appinstalled', () => { installEvent = null; if (ui.view === 'settings') render(); });

render();
// window.scrollTo (y no scrollIntoView) para no mover el punto de partida del Tab.
const todayCard = document.querySelector('.day.today');
if (todayCard) window.scrollTo(0, todayCard.getBoundingClientRect().top + scrollY - 12);

// Atajo de la PWA: ./?action=share abre directamente el mensaje de WhatsApp.
if (new URLSearchParams(location.search).get('action') === 'share') {
  history.replaceState(null, '', location.pathname + location.hash);
  if (ui.view === 'week') openShare();
}

if ('serviceWorker' in navigator) {
  // El SW nuevo toma el control solo (skipWaiting + clients.claim): avisamos para que el cambio no pase desapercibido.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let notified = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || notified) return;
    notified = true;
    toast('Hay una versión nueva de la app.', { label: 'Recargar', onClick: () => location.reload() });
  });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
