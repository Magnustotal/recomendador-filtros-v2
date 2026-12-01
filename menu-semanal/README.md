# 🍽️ Menú semanal

PWA sencilla para planificar el menú de la semana: almuerzo y cena por día, platos guardados para repetir, sugerencias de lo que hace tiempo que no comes y un mensaje de WhatsApp listo para enviar.

- **Sin servidor, sin cuenta, sin dependencias, sin build.** HTML + CSS + JS (módulos ES).
- **Los datos se guardan en el móvil** (`localStorage`). Nada sale del dispositivo.
- **Funciona sin conexión** (service worker) y es instalable.
- Diseño Material 3 Expressive hecho a mano, **solo modo claro** (también si el sistema está en oscuro) y con motivos de cocina: mantel de cuadros vichy, tira de paño de cocina en cada día, tipografía de carta y verduras de adorno. Formas grandes, movimiento con muelle y View Transitions. Respeta `prefers-reduced-motion`.

## Qué hace

| | |
|---|---|
| **Semana** | 7 días (lunes a domingo), cada uno con **Almuerzo** y **Cena**; varios platos por comida. Navega entre semanas, «Ir a hoy» y «Repetir semana anterior» (solo rellena huecos). Quitar tiene «Deshacer». |
| **Memoria de platos** | Todo lo que escribes queda guardado y se ofrece al añadir de nuevo (con búsqueda). Pestaña **Platos** para editar, borrar y ordenar por «hace tiempo», A–Z o más usados. |
| **Sugerencias** | Tarjeta verde: el plato que más tiempo lleva sin aparecer (≥ 14 días, o guardado y nunca planificado) para el primer hueco libre desde hoy. La hoja de «Añadir plato» también propone «Hace tiempo que no los comes». No sugiere lo ya planificado en los próximos 7 días. |
| **WhatsApp** | Botón «Enviar por WhatsApp»: mensaje con emojis, un bloque por día, almuerzo y cena diferenciados. Editable antes de enviar; abre `wa.me`, copia o usa el menú «Compartir» del sistema. |
| **Equilibrio** | Resumen semanal en la propia semana, vista **Equilibrio** con indicador orientativo, panel de grupos (AESAN), sugerencias con motivo e impacto, «Completar semana» con vista previa, perfiles familiares y reglas editables. Todo calculado en el móvil, sin IA ni coste. Ver «Equilibrio nutricional» más abajo y `docs/equilibrio.md`. |
| **Ajustes** | Exportar/importar copia en JSON, instalar, borrar todo. |

Ejemplo de mensaje:

```
🍽️ *Menú de la semana*
🗓️ 28 sep – 4 oct

📅 *Lunes 28 sep*
☀️ *Almuerzo:* 🍝 Macarrones con tomate
🌙 *Cena:* 🍳 Tortilla + 🥗 Ensalada

📅 *Martes 29 sep*
☀️ *Almuerzo:* 🍲 Lentejas

¡Buen provecho! 😋
```

El emoji de cada plato se deduce del nombre (pasta 🍝, pollo 🍗, ensalada 🥗…) y se puede cambiar al editar el plato.

## Estructura

```
menu-semanal/
├── public/            ← lo único que se publica
│   ├── index.html, styles.css, app.js, dom.js, icons.js, week-tools.js, extras.js
│   ├── lib.js         (lógica pura: fechas, sugerencias, WhatsApp, validación)
│   ├── nutri-*.js     (equilibrio nutricional: reglas, alimentos, clasificador, estado, motor, sugerencias, plan, familia, interfaz)
│   ├── sw.js, manifest.webmanifest, _headers, icons/
├── test/              (unitarias con node:test + E2E con Playwright)
├── dist/              (zip generado con `npm run zip`; ignorado por Git)
├── scripts/make-icons.mjs
└── netlify.toml       (publish = "public")
```

## Funciones de la 2.0

- **Semana:** detalles por día (nota, «fuera de casa»/festivo, comensales por comida); menú de cada plato con **mover** y **copiar** (y **arrastrar y soltar** con ratón o lápiz; en táctil queda el menú); **plantillas** de semana; vista de **mes**; sugerencias que respetan los días fuera de casa y no repiten lo comido hace menos de 3 días.
- **Platos:** grupos de alimentos (se deducen del nombre y se pueden cambiar), favoritos, tiempo y dificultad, receta (enlace o notas), ingredientes (texto libre), «congelado» (aviso el día antes dentro de la app) y filtros.
- **Datos:** pestaña de estadísticas (lo que más repites, grupos, cobertura, lo que llevas más tiempo sin comer); WhatsApp en cuatro formatos; imagen PNG de la semana; calendario `.ics`; **traspaso a otro móvil** con un código de texto (es una copia puntual, no sincroniza); aviso de copia de seguridad cada 30 días; platos de ejemplo al empezar; aviso «hay una versión nueva».
- **Límites conocidos:** no hay recordatorios con la app cerrada (no hay notificaciones push); el arrastrar no funciona en todos los móviles; el aviso de versión nueva está implementado pero no lo he probado en un dispositivo real; la imagen usa las fuentes y emojis del sistema.
- **Pruebas:** `npm test` (unitarias) y `npm run e2e` (cuatro scripts: flujos generales, funciones de la 2.0, equilibrio nutricional y maquetación en ocho anchos, con axe-core para accesibilidad automática).

## Diseño

Sistema de diseño propio en `public/styles.css`; decisiones, contrastes y licencias en [`docs/diseno.md`](docs/diseno.md).

## Terceros y licencias

Los iconos son de [Lucide](https://lucide.dev) (ISC; algunos derivan de Feather, MIT) y se copian como datos en `public/icons.js`, sin dependencia. Las fuentes Fraunces e Instrument Sans (SIL OFL 1.1) están en `public/fonts/`. Los textos de licencia están en `public/THIRD-PARTY-NOTICES.txt`, enlazado desde Ajustes; `npm test` comprueba que el aviso existe y que todos los iconos usados están definidos. Las ilustraciones de los estados vacíos son propias.

## Desplegar en Netlify

**Opción A, Netlify Drop (el sitio es 100 % estático):** genera el zip con `npm run zip` (queda en `dist/menu-semanal-v<versión>.zip`; esa carpeta **no se sube a Git**) y súbelo en Netlify → *Add new site* → *Deploy manually*. Desde la 3.0 no hay funciones ni claves: Drop sirve para todo.

**Opción B, desde Git:** *Add new site* → *Import from Git*, y en la configuración:

- **Base directory:** `menu-semanal`
- **Build command:** *(vacío)*
- **Publish directory:** `public`

`_headers` añade una CSP estricta y otras cabeceras de seguridad, y evita cachear `sw.js` e `index.html`.

## Desarrollo

```bash
npm test                      # pruebas unitarias (Node ≥ 20, sin dependencias)
npx --yes serve public        # servir en local (http://localhost:3000)
npm install && npm run e2e    # prueba E2E en Chromium (instala Playwright)
node scripts/make-icons.mjs   # regenerar los PNG desde icons/icon.svg
node scripts/make-screenshots.mjs   # regenerar las capturas del manifest
node scripts/make-splash.mjs  # regenerar las pantallas de arranque de iOS
npm run zip                   # regenerar dist/menu-semanal-v<versión>.zip
```

## Equilibrio nutricional

La 3.0 convierte el menú en un asistente de planificación familiar, **determinista y sin IA**: no hay servidor, claves ni coste recurrente.

- **Reglas AESAN versionadas** (`public/nutri-rules.js`): datos, no código. Cada regla indica fuente, si la cifra está verificada y su tipo (mínimo, máximo, intervalo o recomendación cualitativa). Los mínimos y máximos se pueden cambiar en **Ajustes → Reglas** y restablecer.
- **Clasificación por ingredientes** (`nutri-foods.js`, `nutri-classify.js`): un diccionario de alimentos con raciones de referencia convierte «300 g lentejas, 40 g chorizo» en raciones por persona. Una cantidad testimonial (menos de un cuarto de ración, como el chorizo del cocido) cuenta como **presencia**, no como ración. Cada plato muestra su fiabilidad (alta, media, baja o por nombre) y se puede **corregir a mano**.
- **Contador semanal** planificado frente a comido (se marca desde el menú ⋯ de cada comida): objetivos pendientes, límites alcanzados, excesos e información insuficiente. Con solo almuerzos y cenas, los objetivos diarios (verduras, fruta, cereales, lácteos) **no se declaran incumplidos**.
- **Sugerencias** (`nutri-suggest.js`): qué plato, qué día y qué comida, con motivos, impacto en los objetivos y avisos. Se descarta lo que choca con una alergia o pasa un límite. Acciones: añadir, ver receta, otra similar, cambiar día o plato, descartar, no volver a sugerir y explicar. Nunca cambia el menú sin que lo aceptes.
- **Completar semana** (`nutri-plan.js`): seis modos con vista previa (rellenar, solo lo que falta, rápidas, económicas, solo mis platos, sin repetir) y reorganización opcional sin cambiar platos. Respeta comidas bloqueadas 🔒, hechas ✓, días pasados y «comemos fuera».
- **Familia** (`nutri-family.js`): parte de 2 adultos, 1 adolescente y 2 niños pequeños (editable). Las alergias bloquean; las preferencias solo ordenan. Avisos para niños pequeños: atragantamiento, sal, azúcar, mercurio y crudos. El perfil infantil de 1 a 3 años es aparte y no aplica pautas de adultos.
- **Historial** de 4 semanas y detección de carencias repetidas.
- **Recetario básico** (`nutri-recetario.js`): 50 recetas de ejemplo con ingredientes para 4 personas, escritas para esta app; se incorporan como platos propios al aceptarlas.

**Qué no hace.** No es un diagnóstico ni sustituye a un profesional sanitario. No hay sincronización con Google Sheets, ni lista de la compra, ni despensa. Los datos viven en `localStorage` del móvil y se mueven con copia JSON o código de traspaso. Fuentes, fórmula del indicador y limitaciones en [`docs/equilibrio.md`](docs/equilibrio.md).

## Versiones

La versión vive en `public/version.js` (se muestra en **Ajustes**) y en `package.json`; `npm test` falla si difieren. Para publicar una nueva: súbela en ambos sitios (`1.1.0` → `1.1.1` para arreglos, `1.2.0` para novedades), ejecuta `npm test` y `npm run zip`. El zip resultante se llama `menu-semanal-v<versión>.zip` y sustituye al anterior en `dist/`.

| Versión | Cambios |
|---|---|
| 3.0.0 | Asistente de equilibrio nutricional (reglas AESAN versionadas, clasificación por ingredientes, sugerencias, Completar semana, familia, historial). **Se elimina el asistente de IA, el lector de PDF y la función de Netlify** (y las sugerencias según el menú de la guardería) |
| 2.2.0 | Rediseño visual: tokens OKLCH, tipografía propia alojada (Fraunces e Instrument Sans), isla de navegación flotante, tarjeta de día con número grande y comidas en filas, hoy a doble ancho en pantallas anchas, View Transitions entre pestañas, movimiento sin rebotes y comprobaciones de maquetación en ocho anchos. Detalle en `docs/diseno.md` |
| 2.1.1 | Revisión de pantallas: leyenda del editor de platos sin solaparse, selector de formato de WhatsApp más ajustado, barra de filtros de Platos contenida en escritorio, menú de plato con iconos y títulos de diálogo con menos interlínea; se quita un import sin uso y se añade una prueba de que el service worker precachea todos los módulos |
| 2.1.0 | Iconos SVG de Lucide en la navegación y los botones (con `THIRD-PARTY-NOTICES.txt`), ilustraciones propias en los estados vacíos, esqueleto de carga para la IA y pulsación más táctil en los botones |
| 2.0.0 | Gran actualización: días con nota/fuera de casa/comensales, mover/copiar/arrastrar, plantillas, vista de mes, grupos de alimentos y reglas de equilibrio, favoritos/tiempo/receta/ingredientes/congelados con filtros, estadísticas, formatos de WhatsApp, imagen y `.ics`, traspaso por código, avisos (copia, congelados, versión nueva), platos de ejemplo, pdf.js precargado, pruebas con axe-core |
| 1.7.1 | Revisión: la entrada animada ya no se repite al añadir o quitar platos; `theme_color` del manifiesto alineado con el fondo; texto de «Borrar todo» sin referencias a la clave |
| 1.7.0 | Acabado visual: luz cálida y viñeta, título con degradado, tarjetas con relieve y entrada escalonada, ingredientes con movimiento sutil, navegación de cristal esmerilado (todo respeta reduced-motion y alto contraste) |
| 1.6.0 | La clave de Gemini ya no se introduce en la app: vive como variable de entorno en Netlify y las peticiones pasan por una Netlify Function (`/api/gemini`) con código de acceso opcional; CSP sin dominios externos |
| 1.5.0 | Dos documentos: menú del mediodía + sugerencias de cena del catering; la IA los **contrasta** día a día (¿equilibra el mediodía?) y propone platos de **tu base de datos** de platos guardados (solo con nombre exacto) |
| 1.4.0 | Lee **PDF de texto** (calendario mensual de la guardería o carta de restaurante) en el navegador con pdf.js y propone cenas por fechas; reintentos y cambio automático de modelo si Gemini está saturado; regla anti-atragantamiento en el prompt |
| 1.3.0 | Título centrado y más ingredientes de lado a lado; asistente de cenas con Gemini (menú de la guardería en texto o foto) |
| 1.2.1 | El resaltado de «hoy» se ve sobre la tira de paño; README aclara que el zip se genera, no se versiona |
| 1.2.0 | Solo modo claro (sin tema oscuro) y estilo de cocina |
| 1.1.0 | Auditoría responsive/PWA: palabras largas sin desbordes, alto contraste, landscape, safe areas, texto grande, barra lateral en escritorio, pantallas de arranque iOS, rutas por hash |
| 1.0.0 | Primera versión |

## Notas

- **Enlaces:** `#platos` y `#ajustes` abren esas pantallas (el botón atrás funciona). Atajos de la app instalada: «Enviar menú por WhatsApp» (`?action=share`) y «Mis platos».
- **Seguridad:** CSP estricta (sin scripts ni estilos inline) tanto en `_headers` como en una `<meta>` de respaldo, HSTS y `nosniff`. Los nombres de platos se insertan siempre como texto, nunca como HTML, y las copias importadas se validan.

- **Actualizaciones:** el service worker usa «red primero» (4 s) y cae a la caché sin conexión, así que los cambios publicados llegan solos. Si añades archivos nuevos a `public/`, agrégalos a la lista `CORE` de `sw.js` para que estén disponibles offline.
- **Datos y navegador:** al vivir en `localStorage`, se pierden si se borran los datos del sitio o se desinstala la app; algunos navegadores (Safari en iOS, por ejemplo) pueden limpiar datos de sitios poco usados. La app pide almacenamiento persistente al guardar, pero conviene hacer una copia desde *Ajustes* de vez en cuando. Los datos no se comparten entre dispositivos.
- **iPhone/iPad:** para instalarla, Compartir → «Añadir a pantalla de inicio».
