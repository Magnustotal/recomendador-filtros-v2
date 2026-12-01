# Diseño de Menú semanal (2.2)

Decisiones de diseño y sus fuentes. El CSS está en `public/styles.css`, organizado por secciones y con tokens al principio.

## Concepto

- **Escena:** una persona de la familia planifica la semana en el sofá por la tarde-noche, con el móvil en una mano y luz cálida de salón; o en la encimera por la mañana, con prisa. Por eso: modo claro (decisión del usuario), objetivos táctiles grandes, jerarquía clara y pocos elementos competiendo.
- **Estética:** cuaderno de cocina. Papel cálido con cuadros vichy muy suaves, tinta marrón, terracota como acento, azafrán para el almuerzo y azul pizarra para la cena, salvia para las ideas. Motivos de cocina: tira de paño en cada día, ingredientes en la cabecera, ilustraciones propias en los estados vacíos.
- **Estrategia de color:** «comprometida» en superficies pequeñas (cada comida tiene su color) sobre neutros teñidos. Sin negro ni blanco puros.

## Qué cambió respecto a la 2.1

| Antes | Ahora | Motivo |
|---|---|---|
| Títulos con degradado y filtro de sombra | Texto sólido en tinta | Un degradado en texto es decoración sin significado |
| Desenfoque de fondo en barras | Superficies opacas con borde y sombra | El cristal esmerilado no aportaba función |
| Curva con rebote (`linear()` con sobrepaso) | Salida exponencial `cubic-bezier(0.16, 1, 0.3, 1)` | Movimiento fluido sin rebote |
| Tarjeta de día con tarjetas de comida dentro | Una tarjeta; cada comida es una fila con etiqueta de color y píldoras | Sin tarjetas anidadas |
| Número de día como texto pequeño | Número grande en serifa y nombre del día en dos líneas | Jerarquía editorial |
| Barra inferior pegada | Isla flotante con elemento activo en píldora | Patrón actual de navegación móvil |
| Color en hexadecimal sin sistema | Tokens OKLCH, escala de espaciado de 4 px, radios concéntricos | Coherencia y mantenimiento |
| Serifa del sistema (cambiaba por dispositivo) | Fraunces y Instrument Sans alojadas | Mismo aspecto en iOS, Android y escritorio |
| Todas las vistas con el mismo fundido | View Transitions entre pestañas y deslizamiento al cambiar de semana | Fluidez; respeta `prefers-reduced-motion` |
| Listas de platos como tarjetas sueltas | Una sola lista agrupada con separadores | Menos ruido visual |
| Día de hoy igual que los demás | En pantallas anchas ocupa dos columnas (composición tipo bento) | Jerarquía en escritorio |

## Tokens

- **Color:** `--paper`, `--card`, `--s2`, `--s3` (superficies); `--ink`, `--ink-2`, `--outline`, `--line` (tinta y bordes); `--primary`, `--primary-hi`, `--primary-container`; `--lunch`, `--dinner`, `--sage`; `--error*`; `--gold`.
- **Espaciado:** `--sp-1` a `--sp-12` (4 px a 48 px, en `rem`). **Radios:** `--r-1` 12, `--r-2` 16, `--r-3` 24, `--r-4` 32 px. El radio de un elemento interior es el del contenedor menos el relleno.
- **Tipografía:** Fraunces para títulos y números de día; Instrument Sans para el texto. Escala fluida con `clamp()` (`--fs-sm` a `--fs-2xl`). Cifras tabulares en fechas, contadores y barras.
- **Movimiento:** `--ease-out` (exponencial), `--t-fast` 140 ms, `--t-mid` 260 ms, `--t-slow` 480 ms. Solo se animan `transform` y `opacity`.

## Contraste (WCAG 2.1, calculado con OKLCH a sRGB)

Pares de texto y de componentes de interfaz medidos antes de fijar los tokens (mínimo 4,5:1 para texto y 3:1 para bordes de controles):

```
ink on paper             15.14 ok
ink on card              15.76 ok
ink2 on paper            7.69 ok
ink2 on card             8.01 ok
ink2 on s2               7.18 ok
ink2 on s3               6.55 ok
outline on paper         4.06 ok
outline on card          4.23 ok
primary on paper         5.99 ok
primary on card          6.23 ok
primary on s2            5.59 ok
paper on primary         5.99 ok
paper on primaryHi       8.41 ok
onpc on pc               11.09 ok
primary on pc            5.02 ok
onlunch on lunch         9.95 ok
ondinner on dinner       10.33 ok
onsage on sage           10.19 ok
onerrc on errc           11.00 ok
err on paper             6.14 ok
ink on s3                12.89 ok
primary on lunch         4.96 ok
outline on lunch         3.36 ok
outline on dinner        3.38 ok
```

`outline` sobre `paper` da 4,06:1 (cumple el 3:1 de componentes). axe-core no marca infracciones de contraste en las pantallas principales.

## Fuentes y licencias

| Recurso | Uso | Licencia | Origen |
|---|---|---|---|
| Fraunces (subconjunto latino, eje de peso) | Títulos | SIL OFL 1.1 | paquete npm `@fontsource-variable/fraunces`, copiado a `public/fonts/`. Descarga autorizada por el usuario el 2026-12-01 |
| Instrument Sans (subconjunto latino, eje de peso) | Texto | SIL OFL 1.1 | paquete npm `@fontsource-variable/instrument-sans`. Misma autorización |
| Lucide | Iconos | ISC (y MIT para los derivados de Feather) | `https://lucide.dev`, ver `THIRD-PARTY-NOTICES.txt` |

El catálogo de recursos (`~/.claude/recursos-ui.md`) está pensado para Tailwind y shadcn/ui. Este proyecto es JavaScript sin build, así que se usó solo como inspiración de composición; no se copió código de ahí. No se añadieron dependencias de ejecución.

## Reglas que comprueba `npm test`

Sin texto con degradado, sin `backdrop-filter`, sin bandas laterales de color (`border-left/right`), sin curvas de rebote, sin `#fff` ni `#000`; las fuentes existen, están en el precache y su licencia está citada.

## Comprobaciones de maquetación (`test/e2e-layout.mjs`)

En 320, 360, 390, 430, 768, 1024, 1280 y 1440 px, en Semana, Platos, Datos, Ajustes y cuatro diálogos: sin scroll horizontal, sin texto recortado, objetivos táctiles de 44 px o más, fuentes propias cargadas y sin errores de consola ni de CSP.

Excepciones medidas: las celdas del calendario mensual miden 34 a 40 px de ancho en pantallas de 320 a 360 px (siete columnas no admiten 44 px); superan el mínimo de 24 px de WCAG 2.2 AA.

## Límites conocidos

- Lighthouse en local (móvil simulado, servidor sin compresión): rendimiento 95, accesibilidad, buenas prácticas y SEO 100. El LCP sube de 2,1 s a 2,7 s con las fuentes propias porque el título se repinta al cargarlas. En Netlify, con compresión y caché, debería ser menor; no está medido allí.
- Las fuentes solo cubren el subconjunto latino. Caracteres fuera de él (por ejemplo, cirílico) caen en la fuente del sistema.
- No probado en iPhone ni Android reales; las capturas son de Chromium.

## Equilibrio nutricional (3.0)

- **Pestaña Equilibrio** (icono de balanza) sustituye a «Datos»; las estadísticas de uso siguen en la misma vista, debajo. La ruta antigua `#estadisticas` abre la misma pantalla.
- **Estado nunca solo con color:** cada estado lleva símbolo y texto (`↓ Pendiente`, `↑ Te pasas`, `✓ Cumplido`, `i Información insuficiente`) y cada medidor lleva su valor en texto y `aria-label`. Los chips reutilizan los tokens `ok`, `low` y `high`.
- **Pistas discretas:** un hueco libre muestra una segunda línea («Encaja: legumbres») dentro del propio botón de añadir; el `aria-label` del botón la incluye.
- **Marcas de comida:** hecha (✓, salvia) y bloqueada (candado, gris) son iconos con texto oculto para lectores de pantalla. El menú ⋯ de cada comida agrupa marcar como hecha, bloquear, intercambiar almuerzo y cena y el tiempo disponible para cocinar.
- **Diálogos** (completar semana, familia, reglas) son hojas inferiores como el resto; los controles tienen 48 px y se comprueban con axe-core y las pruebas de maquetación de ocho anchos.
- Sin degradados en texto, sin desenfoques decorativos y sin rebotes, como en el resto de la app.
