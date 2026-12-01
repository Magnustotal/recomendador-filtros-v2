# Equilibrio nutricional: fuentes, fórmula y límites

Este documento registra de dónde salen las reglas, cómo se calcula el indicador y qué no puede afirmar la app. Las reglas viven como datos en `public/nutri-rules.js` (versión `2026-12-01.1`) y se pueden actualizar sin tocar el motor.

## Fuentes consultadas

Los tres documentos se descargaron y se leyeron el 2026-12-01 (texto extraído con `pdftotext`). Las URL están en `SOURCES` de `nutri-rules.js`.

| Id | Documento | Qué se usa |
|---|---|---|
| `aesan2022` | AESAN, *Recomendaciones dietéticas saludables y sostenibles complementadas con recomendaciones de actividad física para la población española* (diciembre de 2022) | Raciones y frecuencias para la población general: verduras, fruta, legumbres, pescado, huevos, carne, frutos secos, cereales, lácteos, tubérculos, aceite de oliva y ultraprocesados |
| `aesanMercurio` | AESAN, *Recomendaciones de consumo de pescado por presencia de mercurio* (2019) | Pescado de mercurio alto que se evita en niños de hasta 10 años; alternar pescado blanco y azul |
| `aesanInfantil` | AESAN, *La alimentación saludable y sostenible en el primer ciclo de educación infantil (0 a 3 años)* | Pauta semanal del menú del mediodía de 1 a 3 años |

## Qué está verificado y qué no

- **Verificado con el texto de la fuente** (`verified: true`): los mínimos y máximos con cifra de la lista anterior (por ejemplo legumbres al menos 4 a la semana, pescado al menos 3, huevos como máximo 4, carne como máximo 3, frutos secos al menos 3) y la pauta infantil de 1 a 3 años.
- **Sin cifra oficial** (`verified: false` o recomendación cualitativa): la carne roja en adultos (AESAN la limita dentro del total de carne, sin cifra propia en ese documento), la carne procesada, los tubérculos, los ultraprocesados y los cereales integrales. Se muestran como «reducir» o «priorizar», nunca como objetivo numérico.
- **No es de AESAN:** qué especies cuentan como pescado blanco o azul y qué alimento aporta cuántos gramos por ración. Es una clasificación habitual de la cocina española, escrita a mano en `nutri-foods.js`. La trucha queda sin subgrupo porque no tengo una fuente clara que la sitúe.
- **Sin pauta cuantitativa propia:** en los documentos leídos no hay una pauta específica para niños de 4 a 9 años ni para adolescentes. La app usa la referencia de adultos y lo dice en pantalla. La pauta de 1 a 3 años es la del **menú del mediodía** de la escuela infantil, así que solo se evalúan almuerzos.
- **Atún:** se marca con mercurio «medio» y solo genera un aviso para niños pequeños, no un bloqueo. El pez espada, el atún rojo, el tiburón y el lucio sí se bloquean cuando hay alguien de menos de 10 años.

Todo esto conviene contrastarlo con las fuentes primarias antes de tomar decisiones de salud. La app no sustituye a un pediatra, médico o dietista.

## Cómo se cuenta una ración

1. Se leen los ingredientes del plato (texto libre con cantidades) y se busca cada uno en el diccionario de alimentos.
2. Los gramos de cada ingrediente se dividen entre las raciones de la receta y entre la ración de referencia del alimento. Resultado: raciones **por persona**.
3. Los grupos se acumulan sumando todos los ingredientes del mismo grupo. Si el total queda por debajo de **0,25 raciones** (cantidad testimonial) el grupo cuenta como **presencia**, no como ración. Un subgrupo suma también en su grupo padre (el pescado azul cuenta como pescado).
4. Sin cantidades se estima una ración por ingrediente principal (menos para verduras y condimentos) y el plato se marca como estimado. Sin ingredientes se usa el nombre, y la fiabilidad pasa a «baja» o «muy baja».
5. La corrección manual del plato manda sobre el cálculo.

Fiabilidad: alta (todas las cantidades), media (más de la mitad), baja (estimado o por nombre) y manual.

## Contadores y estados

- **Planificado** suma todo lo que hay en el plan. **Comido** suma solo las comidas marcadas como hechas.
- Mínimo: *cumplido*, *casi* (hay algo) o *pendiente*; si la semana ya pasó, *no cumplido*. Máximo: *dentro*, *en el límite* o *te pasas*. Intervalo: combina ambos.
- Los objetivos **diarios que incluyen otras comidas** (verduras, fruta, cereales, lácteos) quedan en *información insuficiente*, porque la app solo registra almuerzos y cenas. Solo se avisa de exceso si ya se supera el máximo solo con almuerzo y cena.
- «Comemos fuera» excluye la comida de la evaluación.

## Indicador global (orientativo)

`indicador = 100 × Σ(peso × puntuación) / Σ(peso)` sobre las reglas con cifra verificada:

| Regla | Peso |
|---|---|
| Legumbres | 2 |
| Pescado | 2 |
| Carne (máximo) | 1,5 |
| Huevos (máximo) | 1 |
| Frutos secos | 1 |
| Carne procesada (reducir) | 1 |

Puntuación de cada regla: mínimo → `min(1, valor/mínimo)`; máximo → 1 si no te pasas y `1 − exceso/máximo` (mínimo 0) si te pasas; intervalo → como mínimo por debajo y como máximo por encima; carne procesada → 1 sin raciones completas y 0,5 con alguna. Los pesos son una decisión de diseño de esta app, no de AESAN. Con menos de la mitad de las comidas planificadas se etiqueta «plan incompleto». Las etiquetas son: 85 o más «Muy equilibrada», 65 o más «Bastante equilibrada», 40 o más «Mejorable» y menos «Poco equilibrada».

## Sugerencias y completar semana

Puntuación determinista (pesos en `W` de `nutri-suggest.js`): suma por cubrir un objetivo pendiente (más peso para legumbres y pescado), pescado azul si aún no hay, carencias repetidas en las últimas semanas, encaje con la comida, temporada, favoritos y gustos; resta por pasar un límite (se descarta), repetir el mismo grupo el mismo día o en días contiguos, repetir plato, tardar más del tiempo disponible ese día, cenas contundentes y ingredientes que no le gustan a alguien. Exclusión dura: alergias y pescado de mercurio alto con niños de menos de 10 años. El resto de avisos infantiles (atragantamiento, sal, azúcar, crudos) se muestran, pero no excluyen.

## Persistencia y límites

- Todo se guarda en `localStorage` del móvil (`menu-semanal:v1`). La copia de seguridad es un JSON y el traspaso entre móviles es un código de texto. **No hay sincronización con Google Sheets** ni con ningún servicio, y tampoco lista de la compra ni despensa.
- Los estados antiguos siguen siendo válidos: `nutri` y los campos nuevos de cada plato son opcionales y se rellenan con valores por defecto. Las reglas por etiquetas de la 2.x ya no se muestran; siguen en los datos para no perder copias antiguas.
- El diccionario no cubre todos los alimentos. Si un ingrediente no se reconoce, no cuenta, y el plato queda con fiabilidad baja hasta que se corrija a mano.
- Las cantidades son orientativas (pesos en crudo, ración de adulto). Las raciones de niños pequeños son menores; la app no ajusta el tamaño por edad.
