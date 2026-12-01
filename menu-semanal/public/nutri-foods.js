// Diccionario de alimentos: DATOS. Cada entrada dice a qué grupo(s) pertenece un ingrediente, cuánto pesa una ración
// y qué alérgenos o avisos infantiles lleva. Es una aproximación orientativa (no una tabla de composición de alimentos).
//
// Campos:
//  k      expresión (sin tildes, en minúsculas) que se busca al inicio de palabra en el texto del ingrediente.
//  g      grupos a los que cuenta (hojas de la jerarquía de nutri-rules.js; los padres se suman solos).
//  p      gramos (o ml) de una ración «de adulto» en el peso en que aparece en la receta (crudo, salvo que se indique).
//  u      gramos de una unidad (1 huevo, 1 zanahoria...). Sin él se usan 100 g.
//  can    gramos de una lata o bote.
//  e      raciones estimadas por persona cuando la receta no indica cantidad (por defecto 1).
//  role   'cond' = condimento o base que nunca cuenta como ración (aceite, especias, caldo...). Sin él, 'main'.
//  a      alérgenos de declaración obligatoria en la UE (14).
//  hg     'alto' o 'medio': contenido de mercurio. AESAN aconseja evitar los de nivel alto a niños hasta 10 años.
//  choke  riesgo de atragantamiento en niños pequeños. salt: aporta mucha sal. sugar: azúcar libre o ultraprocesado. raw: se suele comer crudo.
//  dry    se pesa en seco (si la receta dice «cocido» o «de bote» la ración pesa más).

const E = (k, g, p, o = {}) => ({ k, g, p, ...o });
const C = (k, o = {}) => ({ k, g: [], p: 0, role: 'cond', ...o });

export const FOODS = [
  // ---- Condimentos y bases (primero, para que «caldo de pollo» no cuente como carne) ----
  E('leche de avena|leche de soja|leche de almendras?|bebida vegetal|leche de coco', [], 0, { role: 'cond', a: ['soja'] }),
  E('aceite de oliva|aove', ['aceite_oliva'], 10, { role: 'cond', u: 10 }),
  C('aceite|manteca|mantequilla|margarina|nata para cocinar|nata liquida|nata', { a: ['lacteos'] }),
  C('caldo|fumet|pastilla de caldo|concentrado', { salt: true }),
  C('sal\\b|sal gorda|sal fina|pimienta|pimenton|comino|oregano|tomillo|romero|laurel|perejil|cilantro|albahaca|eneldo|canela|curcuma|azafran|nuez moscada|jengibre|especias?|hierbas?|clavo|curry'),
  C('ajos?|diente de ajo|cebollino'),
  C('vinagre|zumo de limon|limon|lima|agua\\b|hielo|levadura|gelatina|colorante'),
  C('vino|cerveza|brandy|conac|jerez', { a: ['sulfitos'] }),
  C('salsa de soja|soja|salsa worcestershire', { a: ['soja'], salt: true }),
  C('mostaza', { a: ['mostaza'] }),
  C('pan rallado|rebozado|harina|maicena|fecula|masa de empanadilla|obleas?', { a: ['gluten'] }),
  C('bechamel', { a: ['lacteos', 'gluten'] }),
  C('mayonesa|alioli|kechup|ketchup|salsa barbacoa|salsa de yogur|salsa verde|salsa rosa', { a: ['huevo'], salt: true }),
  C('sesamo|semillas', { a: ['sesamo'] }),
  C('aceitunas?|alcaparras?|pepinillos?|encurtidos?', { salt: true }),

  // ---- Legumbres ----
  E('lentejas?', ['legumbre'], 60, { dry: true }),
  E('garbanzos?', ['legumbre'], 60, { dry: true }),
  E('alubias?|judias blancas?|judias pintas?|judias rojas?|fabes?|frijoles?|habichuelas?', ['legumbre'], 60, { dry: true }),
  E('soja texturizada|edamame', ['legumbre'], 60, { a: ['soja'] }),
  E('tofu|tempeh', ['legumbre'], 100, { a: ['soja'] }),
  E('hummus|humus', ['legumbre'], 60, { a: ['sesamo'] }),
  E('altramuces?', ['legumbre'], 60, { a: ['altramuces'] }),

  // ---- Cereales ----
  E('arroz integral', ['arroz', 'cereal_integral'], 70, { dry: true }),
  E('arroz', ['arroz'], 70, { dry: true }),
  E('pasta integral|espaguetis integrales|macarrones integrales', ['pasta', 'cereal_integral'], 70, { dry: true, a: ['gluten'] }),
  E('pasta|macarrones?|espaguetis?|spaghetti|tallarines?|fideos?|lasana|lasagna|raviolis?|tortellini|canelones?|penne|fusilli|noquis|gnocchi|cuscus', ['pasta'], 70, { dry: true, a: ['gluten'] }),
  E('pan integral', ['cereal_integral'], 50, { u: 30, a: ['gluten'] }),
  E('pan|baguette|rebanadas?|tostadas?|bocadillo|picatostes|panecillo|colines|tortitas? de maiz|tortillas? de trigo|wrap', ['cereal'], 50, { u: 30, a: ['gluten'] }),
  E('avena integral|copos de avena|avena|muesli|cereales? integrales?', ['cereal_integral'], 40, { a: ['gluten'] }),
  E('quinoa|mijo|bulgur|trigo|cebada|centeno|espelta|polenta|maiz\\b|cereales?|galletas? integrales?', ['cereal'], 70, { dry: true, a: ['gluten'] }),

  // ---- Patatas y tubérculos ----
  E('patatas?|papas?', ['tuberculo'], 175, { u: 150 }),
  E('boniatos?|batatas?|yuca|chirivia', ['tuberculo'], 175, { u: 200 }),
  E('patatas fritas de bolsa|patatas chips|snacks?', ['dulce_ultra'], 30, { salt: true }),

  // ---- Verduras y hortalizas ----
  E('tomate frito|tomate triturado|salsa de tomate|tomate natural|pisto', ['verdura'], 200, { e: 0.5, can: 400 }),
  E('tomates?', ['verdura'], 175, { u: 150, e: 0.5, raw: true }),
  E('cebollas?|cebolletas?|puerros?|chalotas?', ['verdura'], 175, { u: 120, e: 0.3 }),
  E('crudites?|zanahoria cruda|zanahorias crudas|palitos de zanahoria', ['verdura'], 175, { e: 0.5, choke: true, raw: true }),
  E('zanahorias?', ['verdura'], 175, { u: 80, e: 0.5 }),
  E('calabacines?|calabacin', ['verdura'], 175, { u: 250, e: 0.5 }),
  E('calabazas?', ['verdura'], 175, { u: 300, e: 0.5 }),
  E('brocoli|brecol|coliflor|romanescu', ['verdura'], 175, { u: 300, e: 0.5 }),
  E('espinacas?|acelgas?|grelos?|borrajas?|kale|berros?|canonigos?|rucula', ['verdura'], 175, { e: 0.5 }),
  E('judias verdes?|vainas?|habas?|guisantes?|ejotes?', ['verdura'], 175, { e: 0.5 }),
  E('pimientos?', ['verdura'], 175, { u: 150, e: 0.4 }),
  E('berenjenas?', ['verdura'], 175, { u: 250, e: 0.5 }),
  E('lechuga|escarola|endibias?|lombarda|repollo|col\\b|coles de bruselas|col rizada|ensalada verde|mezclum|brotes?', ['verdura'], 100, { e: 0.5, raw: true }),
  E('pepinos?', ['verdura'], 175, { u: 200, e: 0.4, raw: true }),
  E('champinones?|setas?|hongos?|boletus|portobello|shiitake', ['verdura'], 175, { e: 0.5 }),
  E('alcachofas?|esparragos?|apio|remolacha|rabanos?|nabos?|hinojo|cardo|menestra|verduras?|hortalizas?|sofrito|salteado de verduras|crudites', ['verdura'], 175, { e: 0.7, u: 150 }),
  E('gazpacho|salmorejo', ['verdura'], 250, { e: 1, a: [] }),
  E('maiz dulce|maiz en lata', ['verdura'], 100, { e: 0.3, can: 150 }),

  // ---- Frutas ----
  E('manzanas?|peras?', ['fruta'], 150, { u: 180, e: 1 }),
  E('platanos?|bananas?', ['fruta'], 120, { u: 120 }),
  E('naranjas?|mandarinas?|clementinas?|pomelos?|kiwis?|melocotones?|nectarinas?|albaricoques?|ciruelas?|higos?|caquis?|granadas?|mangos?|papayas?|pinas?|membrillo', ['fruta'], 150, { u: 150 }),
  E('fresas?|fresones?|arandanos?|frambuesas?|moras?|cerezas?', ['fruta'], 150),
  E('melon|sandia', ['fruta'], 200, { u: 800 }),
  E('uvas?', ['fruta'], 150, { choke: true }),
  E('aguacates?', ['fruta'], 100, { u: 200, e: 0.5 }),
  E('pasas|datiles|datiles|orejones|frutas? secas?|ciruelas? pasas', ['fruta'], 30, { e: 0.3, choke: true }),
  E('fruta|macedonia|compota|zumo natural', ['fruta'], 150),

  // ---- Frutos secos ----
  E('cacahuetes?|mani\\b', ['fruto_seco'], 25, { a: ['cacahuete'], choke: true }),
  E('nueces?|almendras?|avellanas?|pistachos?|anacardos?|pinones?|pinones?|castanas?|castanas?|frutos? secos?', ['fruto_seco'], 25, { a: ['frutos_cascara'], choke: true }),
  E('crema de cacahuete|crema de almendras?|mantequilla de cacahuete', ['fruto_seco'], 25, { a: ['cacahuete'] }),

  // ---- Pescado y marisco ----
  E('pez espada|emperador|tiburon|cazon|marrajo|atun rojo|lucio', ['pescado_azul'], 140, { hg: 'alto', a: ['pescado'], u: 150 }),
  E('atun|bonito', ['pescado_azul'], 60, { hg: 'medio', a: ['pescado'], can: 80, u: 150 }),
  E('salmon|sardinas?|caballa|jurel|boquerones?|anchoas?|anchoa|arenque|trucha salmonada', ['pescado_azul'], 140, { a: ['pescado'], can: 80, u: 140 }),
  E('trucha', ['pescado'], 140, { a: ['pescado'], u: 250 }),
  E('merluza|bacalao|lubina|dorada|rape|gallo|pescadilla|lenguado|rodaballo|besugo|abadejo|mero|panga|tilapia|fletan|cabracho|pescado blanco|pescado', ['pescado_blanco'], 140, { a: ['pescado'], u: 150 }),
  E('gambas?|langostinos?|cangrejo|surimi|krill|cigalas?|bogavante|langosta|camarones?|centollo|percebes?', ['marisco'], 120, { a: ['crustaceos'] }),
  E('mejillones?|almejas?|berberechos?|navajas?|ostras?|calamares?|sepia|chipirones?|pulpo|choco|vieiras?|marisco', ['marisco'], 120, { a: ['moluscos'] }),

  // ---- Huevos ----
  E('huevos?|tortilla|claras?|yemas?', ['huevo'], 55, { u: 55, a: ['huevo'] }),

  // ---- Carnes ----
  E('salchichas?|frankfurt|perritos? calientes?', ['carne_procesada'], 60, { salt: true, choke: true, u: 20, e: 0.2 }),
  E('chorizo|salchichon|fuet|longaniza|morcilla|salchichas?|butifarra|mortadela|jamon cocido|jamon serrano|jamon iberico|jamon|lomo embuchado|bacon|panceta|beicon|fiambre|embutidos?|paleta|sobrasada|foie|pate|hamburguesa comprada|nuggets?|salami|cecina|chopped|pavo en lonchas|pechuga de pavo en lonchas', ['carne_procesada'], 60, { salt: true, u: 20, e: 0.2 }),
  E('pollo|pechuga|muslos?|contramuslos?|alitas?|pavo|conejo|codorniz|pato|gallina|capon', ['carne_blanca'], 110, { u: 150 }),
  E('ternera|vaca|buey|cerdo|cochinillo|lomo|costillas?|carrilleras?|solomillo|secreto|presa|cordero|cabrito|chuletas?|filetes? de ternera|entrecot|bistec|albondigas?|carne picada|carne de|carne|hamburguesas?|higado|rabo|callos|morro', ['carne_roja'], 110, { u: 150 }),

  // ---- Lácteos ----
  E('queso curado|queso manchego|queso semicurado|parmesano|queso rallado|queso azul|queso de cabra|idiazabal|cabrales|queso viejo|cheddar|emmental|gouda|gruyere', ['lacteo'], 50, { a: ['lacteos'], salt: true, e: 0.3 }),
  E('queso fresco|requeson|cuajada|mozzarella|burgos|ricotta|mascarpone|queso crema|queso', ['lacteo'], 60, { a: ['lacteos'], e: 0.5 }),
  E('yogures?|yogur|kefir|natillas|actimel', ['lacteo'], 125, { a: ['lacteos'], u: 125 }),
  E('leche', ['lacteo'], 200, { a: ['lacteos'], e: 0.5 }),

  // ---- Dulces y ultraprocesados ----
  E('azucar|miel|sirope|mermelada|nocilla|nutella|cacao en polvo|chocolate|bombones?|caramelos?|gominolas?|chucherias?', ['dulce_ultra'], 20, { sugar: true, role: 'cond', e: 0.2 }),
  E('galletas?|bollos?|bolleria|croissants?|donuts?|magdalenas?|napolitanas?|pasteles?|tartas?|helados?|flan|cola cao|refrescos?|zumos? envasados?|batidos?|cereales? de desayuno|pizza congelada|pizza|hamburguesa|kebab|croquetas? congeladas?|precocinados?|comida rapida|empanadillas? congeladas?', ['dulce_ultra'], 80, { sugar: true, salt: true }),
];

/** Platos compuestos conocidos: sirven cuando solo se tiene el nombre o la receta no detalla ingredientes. Raciones por persona. */
export const COMPOUNDS = [
  { k: 'cocido|puchero|olla podrida|pote gallego', g: { legumbre: 1, verdura: 0.7, carne_roja: 0.3, carne_blanca: 0.3 }, present: ['carne_procesada'] },
  { k: 'fabada|potaje|guiso de (lentejas|garbanzos|alubias)|lentejas|garbanzos|alubias|judias pintas', g: { legumbre: 1, verdura: 0.4 }, present: [] },
  { k: 'paella de marisco|arroz con marisco|arroz caldoso de marisco', g: { arroz: 1, marisco: 0.6, verdura: 0.3 }, present: [] },
  { k: 'paella|arroz con pollo|arroz con conejo', g: { arroz: 1, carne_blanca: 0.6, verdura: 0.4 }, present: [] },
  { k: 'arroz a la cubana', g: { arroz: 1, huevo: 1, verdura: 0.5 }, present: [] },
  { k: 'arroz con verduras|arroz tres delicias', g: { arroz: 1, verdura: 0.7 }, present: [] },
  { k: 'gazpacho|salmorejo', g: { verdura: 1.2 }, present: ['aceite_oliva'] },
  { k: 'tortilla de patata', g: { huevo: 1, tuberculo: 0.8 }, present: ['aceite_oliva'] },
  { k: 'tortilla (de|francesa)|revuelto|huevos? (fritos|cocidos|duros|rotos|al plato|a la flamenca)', g: { huevo: 1 }, present: [] },
  { k: 'ensalada de pasta', g: { pasta: 1, verdura: 0.6 }, present: [] },
  { k: 'ensalada mixta|ensalada verde|ensalada de tomate|ensalada', g: { verdura: 1 }, present: [] },
  { k: 'menestra|pisto|ratatouille|crema de verduras|crema de calabaza|crema de calabacin|sopa de verduras|verduras (salteadas|al vapor|asadas|gratinadas)|parrillada de verduras', g: { verdura: 1.3 }, present: [] },
  { k: 'espaguetis|macarrones|pasta|tallarines|fideua|fideos|lasana|canelones|raviolis', g: { pasta: 1 }, present: [] },
  { k: 'sopa de fideos|sopa de pasta', g: { pasta: 0.4 }, present: [] },
  { k: 'pizza', g: { cereal: 1, lacteo: 0.3 }, present: ['dulce_ultra'] },
  { k: 'hamburguesa|nuggets|albondigas|filete empanado|san jacobo|croquetas|empanadillas', g: { carne: 1 }, present: [] },
  { k: 'bocadillo de (jamon|chorizo|embutido)|sandwich mixto', g: { cereal: 1, carne_procesada: 0.3 }, present: ['carne_procesada'] },
  { k: 'bocadillo|sandwich|tostada|wrap|burrito|tacos?', g: { cereal: 1 }, present: [] },
  { k: 'pescado|merluza|bacalao|lubina|dorada|rape|lenguado|gallo|pescadilla', g: { pescado_blanco: 1 }, present: [] },
  { k: 'salmon|sardinas?|caballa|boquerones|atun', g: { pescado_azul: 1 }, present: [] },
  { k: 'gambas|langostinos|calamares|mejillones|pulpo|almejas|marisco', g: { marisco: 1 }, present: [] },
  { k: 'pollo|pavo|conejo', g: { carne_blanca: 1 }, present: [] },
  { k: 'ternera|cerdo|cordero|filete|chuleta|solomillo|carrillera|costilla|lomo|entrecot|estofado|carne', g: { carne_roja: 1 }, present: [] },
  { k: 'fruta|macedonia', g: { fruta: 1 }, present: [] },
  { k: 'yogur', g: { lacteo: 1 }, present: [] },
  { k: 'potaje de vigilia|espinacas con garbanzos', g: { legumbre: 1, verdura: 1 }, present: [] },
];

/** Alérgenos de declaración obligatoria (UE, 14) con su nombre en castellano. */
export const ALLERGENS = {
  gluten: 'Gluten', crustaceos: 'Crustáceos', huevo: 'Huevo', pescado: 'Pescado', cacahuete: 'Cacahuetes', soja: 'Soja',
  lacteos: 'Leche y lácteos', frutos_cascara: 'Frutos de cáscara', apio: 'Apio', mostaza: 'Mostaza', sesamo: 'Sésamo',
  sulfitos: 'Sulfitos', altramuces: 'Altramuces', moluscos: 'Moluscos',
};

export const FOODS_VERSION = '2026-12-01.1';
