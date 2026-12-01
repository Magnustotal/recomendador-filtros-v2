// Recetario básico de ejemplo: recetas habituales de la cocina española con ingredientes para 4 raciones.
// Son propuestas genéricas escritas para esta app (no se copian de ninguna web). El usuario las añade a sus platos con un toque
// y puede editar sus ingredientes. Sirven al motor de sugerencias cuando faltan platos propios de un grupo.
// Campos: cost 1 (económico) a 3; season: estaciones en las que encaja mejor (vacío = todo el año); freeze: admite congelar; left: da sobras aprovechables.

const ALL = [];
const R = (name, meal, ingredients, minutes, level, cost, o = {}) => ALL.push({ name, meal, ingredients, minutes, level, cost, season: [], freeze: false, left: false, ...o });

// Legumbres
R('Lentejas con verduras', 'lunch', '300 g lentejas, 2 zanahorias, 1 cebolla, 1 pimiento, 2 dientes de ajo, 4 cucharadas de aceite de oliva, pimentón, sal', 50, 'facil', 1, { freeze: true, left: true, season: ['otono', 'invierno'] });
R('Garbanzos con espinacas y bacalao', 'lunch', '300 g garbanzos, 400 g espinacas, 300 g bacalao desalado, 2 dientes de ajo, pimentón, 3 cucharadas de aceite de oliva', 60, 'media', 2, { season: ['invierno'] });
R('Potaje de garbanzos con verduras', 'lunch', '300 g garbanzos, 300 g acelgas, 2 patatas, 1 cebolla, 1 tomate, pimentón, aceite de oliva', 60, 'facil', 1, { freeze: true, left: true, season: ['otono', 'invierno'] });
R('Alubias blancas con verduras', 'lunch', '300 g alubias blancas, 2 zanahorias, 1 puerro, 1 pimiento, 1 cebolla, aceite de oliva', 60, 'facil', 1, { freeze: true, left: true, season: ['otono', 'invierno'] });
R('Hummus con crudités y pan de pita', 'dinner', '300 g garbanzos cocidos, 2 cucharadas de sésamo, 2 zanahorias, 1 pepino, 4 panes de pita, aceite de oliva', 15, 'facil', 1);
R('Ensalada de garbanzos con tomate y atún', 'dinner', '300 g garbanzos cocidos, 3 tomates, 2 latas de atún, 1 cebolleta, aceite de oliva', 10, 'facil', 1, { season: ['primavera', 'verano'] });
R('Crema de lentejas con zanahoria', 'dinner', '250 g lentejas, 3 zanahorias, 1 cebolla, 1 patata, aceite de oliva', 35, 'facil', 1, { freeze: true, season: ['otono', 'invierno'] });
R('Lentejas estofadas con arroz', 'lunch', '250 g lentejas, 150 g arroz, 1 cebolla, 1 pimiento, 1 tomate, pimentón, aceite de oliva', 45, 'facil', 1, { season: ['otono', 'invierno'] });
R('Falafel al horno con ensalada', 'dinner', '300 g garbanzos cocidos, 1 cebolla, perejil, comino, 3 tomates, 1 lechuga, aceite de oliva', 40, 'media', 1);

// Pescado
R('Merluza con patatas', 'lunch', '4 filetes de merluza, 600 g patatas, 1 cebolla, perejil, aceite de oliva', 35, 'facil', 2);
R('Merluza en salsa verde con guisantes', 'lunch', '4 filetes de merluza, 300 g guisantes, 2 dientes de ajo, perejil, 1 cebolla, aceite de oliva', 30, 'media', 2);
R('Salmón con arroz integral y brócoli', 'lunch', '4 filetes de salmón, 280 g arroz integral, 500 g brócoli, aceite de oliva', 40, 'facil', 3);
R('Salmón al horno con verduras', 'dinner', '4 filetes de salmón, 2 calabacines, 2 pimientos, 1 cebolla, aceite de oliva', 30, 'facil', 3);
R('Bacalao con tomate y pimientos', 'lunch', '600 g bacalao desalado, 400 g tomate triturado, 2 pimientos, 1 cebolla, aceite de oliva', 35, 'media', 2);
R('Dorada al horno con patatas', 'dinner', '2 doradas, 600 g patatas, 1 cebolla, 1 limón, aceite de oliva', 45, 'facil', 3);
R('Lubina a la plancha con ensalada', 'dinner', '4 filetes de lubina, 1 lechuga, 2 tomates, 1 pepino, aceite de oliva', 20, 'facil', 3, { season: ['primavera', 'verano'] });
R('Sardinas a la plancha con ensalada de tomate', 'dinner', '600 g sardinas, 4 tomates, 1 cebolleta, aceite de oliva', 20, 'facil', 1, { season: ['primavera', 'verano'] });
R('Caballa al horno con pisto', 'dinner', '4 filetes de caballa, 400 g pisto, aceite de oliva', 30, 'facil', 2);
R('Pescadilla rebozada al horno con ensalada', 'dinner', '600 g pescadilla, pan rallado, 1 huevo, 1 lechuga, 2 tomates, aceite de oliva', 30, 'facil', 2, { freeze: true });
R('Pasta con atún y tomate', 'dinner', '280 g pasta, 3 latas de atún, 400 g tomate triturado, 1 cebolla, aceite de oliva', 25, 'facil', 1);
R('Ensalada de pasta con atún', 'dinner', '280 g pasta, 2 latas de atún, 2 tomates, 1 lechuga, 1 cebolleta, aceite de oliva', 20, 'facil', 1, { season: ['primavera', 'verano'], left: true });
R('Arroz con calamares y verduras', 'lunch', '280 g arroz, 400 g calamares, 1 pimiento, 200 g guisantes, 1 cebolla, aceite de oliva', 40, 'media', 2);
R('Mejillones al vapor con patatas', 'dinner', '1 kg mejillones, 500 g patatas, limón, perejil', 25, 'facil', 2);

// Huevo
R('Tortilla de patatas', 'dinner', '6 huevos, 600 g patatas, 1 cebolla, aceite de oliva', 40, 'media', 1, { left: true });
R('Tortilla de calabacín', 'dinner', '6 huevos, 2 calabacines, 1 cebolla, aceite de oliva', 25, 'facil', 1);
R('Revuelto de espinacas y gambas', 'dinner', '4 huevos, 300 g espinacas, 200 g gambas, 1 diente de ajo, aceite de oliva', 15, 'facil', 2);
R('Huevos al plato con tomate y verduras', 'dinner', '4 huevos, 400 g tomate triturado, 1 pimiento, 1 cebolla, aceite de oliva', 20, 'facil', 1);
R('Menestra de verduras con huevo duro', 'lunch', '600 g menestra de verduras, 4 huevos, 1 patata, aceite de oliva', 35, 'facil', 1, { season: ['primavera'] });

// Carne
R('Pollo con arroz y verduras', 'lunch', '500 g pollo, 280 g arroz, 400 g verduras variadas, aceite de oliva', 45, 'facil', 2);
R('Pollo asado con patatas y verduras', 'lunch', '8 muslos de pollo, 600 g patatas, 2 calabacines, 1 cebolla, aceite de oliva', 60, 'facil', 2, { left: true });
R('Pechuga de pavo a la plancha con ensalada', 'dinner', '500 g pechuga de pavo, 1 lechuga, 2 tomates, 1 zanahoria, aceite de oliva', 20, 'facil', 2);
R('Pollo al curry con arroz', 'lunch', '500 g pollo, 280 g arroz, 1 cebolla, 1 pimiento, curry, 200 ml leche de coco', 35, 'media', 2);
R('Carrilleras de cerdo en salsa', 'lunch', '800 g carrilleras de cerdo, 2 cebollas, 2 zanahorias, 200 ml vino tinto, caldo, aceite de oliva', 120, 'media', 2, { freeze: true, left: true, season: ['otono', 'invierno'] });
R('Albóndigas de ternera con salsa de tomate', 'lunch', '500 g carne picada de ternera, 1 huevo, pan rallado, 400 g tomate triturado, 1 cebolla, aceite de oliva', 50, 'media', 2, { freeze: true });
R('Hamburguesas de pollo caseras con ensalada', 'dinner', '500 g carne picada de pollo, 1 huevo, pan rallado, 1 lechuga, 2 tomates, aceite de oliva', 25, 'facil', 2, { freeze: true });
R('Estofado de ternera con patatas y zanahorias', 'lunch', '600 g ternera, 600 g patatas, 3 zanahorias, 1 cebolla, aceite de oliva', 90, 'media', 3, { freeze: true, left: true, season: ['invierno'] });
R('Pollo en pepitoria', 'lunch', '8 muslos de pollo, 2 huevos, 50 g almendras, 1 cebolla, caldo, aceite de oliva', 60, 'media', 2, { season: ['otono', 'invierno'] });

// Verduras y cereales
R('Crema de calabacín', 'dinner', '800 g calabacín, 1 puerro, 1 patata, 2 quesitos, aceite de oliva', 30, 'facil', 1, { freeze: true });
R('Crema de calabaza', 'dinner', '1 kg calabaza, 1 cebolla, 1 zanahoria, aceite de oliva', 35, 'facil', 1, { freeze: true, season: ['otono', 'invierno'] });
R('Gazpacho', 'dinner', '1 kg tomate, 1 pepino, 1 pimiento, 1 diente de ajo, 50 ml aceite de oliva, vinagre', 15, 'facil', 1, { season: ['verano'] });
R('Menestra de verduras', 'lunch', '800 g menestra de verduras, 100 g jamón serrano, aceite de oliva', 30, 'facil', 2, { season: ['primavera'] });
R('Pisto con huevo', 'dinner', '2 calabacines, 2 pimientos, 1 berenjena, 400 g tomate triturado, 1 cebolla, 4 huevos, aceite de oliva', 40, 'facil', 1, { freeze: true, left: true });
R('Berenjenas rellenas de verduras y queso', 'dinner', '4 berenjenas, 1 cebolla, 1 pimiento, 400 g tomate triturado, 100 g queso rallado, aceite de oliva', 50, 'media', 1);
R('Ensalada completa de arroz', 'dinner', '280 g arroz, 3 tomates, 2 latas de atún, 2 huevos, 1 pimiento, aceite de oliva', 25, 'facil', 1, { season: ['verano'], left: true });
R('Espaguetis con verduras', 'dinner', '280 g espaguetis, 2 calabacines, 1 pimiento, 1 cebolla, 2 dientes de ajo, aceite de oliva', 25, 'facil', 1);
R('Macarrones integrales con tomate y pavo', 'lunch', '280 g macarrones integrales, 300 g pavo picado, 400 g tomate triturado, 1 cebolla, aceite de oliva', 30, 'facil', 1);
R('Lasaña de verduras', 'lunch', '12 láminas de lasaña, 2 calabacines, 1 berenjena, 400 g tomate triturado, bechamel, 100 g queso rallado, aceite de oliva', 70, 'media', 2, { freeze: true, left: true });
R('Arroz con verduras', 'lunch', '280 g arroz, 400 g verduras variadas, 1 tomate, 1 cebolla, aceite de oliva', 35, 'facil', 1);
R('Paella de marisco', 'lunch', '320 g arroz, 400 g gambas, 400 g mejillones, 1 pimiento, 1 tomate, azafrán, aceite de oliva', 55, 'dificil', 3);
R('Cuscús con verduras y garbanzos', 'dinner', '280 g cuscús, 200 g garbanzos cocidos, 2 calabacines, 2 zanahorias, 1 cebolla, aceite de oliva', 25, 'facil', 1);
R('Sopa de verduras con fideos', 'dinner', '1 puerro, 2 zanahorias, 1 calabacín, 80 g fideos, caldo, aceite de oliva', 30, 'facil', 1, { freeze: true, season: ['otono', 'invierno'] });
R('Sándwich de pavo y queso con ensalada', 'dinner', '8 rebanadas de pan integral, 200 g pechuga de pavo en lonchas, 100 g queso fresco, 1 lechuga, 2 tomates', 10, 'facil', 1);
R('Tortillas de trigo con verduras y pollo', 'dinner', '8 tortillas de trigo, 400 g pollo, 2 pimientos, 1 cebolla, aceite de oliva', 30, 'facil', 2);
R('Crema de verduras con picatostes', 'dinner', '800 g verduras variadas, 1 patata, 4 rebanadas de pan, aceite de oliva', 30, 'facil', 1, { freeze: true });
R('Patatas a la riojana vegetarianas', 'lunch', '800 g patatas, 2 pimientos, 1 cebolla, pimentón, aceite de oliva', 45, 'facil', 1, { season: ['otono', 'invierno'] });

export const RECETARIO = Object.freeze(ALL.map((r, i) => Object.freeze({ id: `rec-${i + 1}`, ...r })));
export const RECETARIO_VERSION = '2026-12-01.1';
