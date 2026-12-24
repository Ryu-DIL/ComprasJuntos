// Convierte una frase dictada en una lista de compra separada por supermercado.
// Lo usan el móvil (sin conexión o al escribir) y el servidor (cuando no hay IA).

export const CUALQUIERA = 'cualquiera';

// color: nombre de la paleta de la app. alias: cómo puede llegar mal escrito desde el dictado.
export const TIENDAS_CONOCIDAS = [
  { nombre: 'Mercadona', color: 'verde', alias: ['merca dona', 'mercadon', 'mercado na', 'mercadono', 'mercaona', 'marcadona'] },
  { nombre: 'Carrefour', color: 'azul', alias: ['carrefur', 'carreful', 'carrefu', 'karrefour', 'garrefour', 'garrefur', 'carfur', 'carfour', 'carreflur', 'carrefort', 'carre four'] },
  { nombre: 'Consum', color: 'naranja', alias: ['consumo', 'con sum', 'consun', 'consu', 'conzum', 'consumi', 'consume', 'cunsum'] },
  { nombre: 'Lidl', color: 'turquesa', alias: ['lidel', 'lidol', 'lidle', 'lidal', 'litel'] },
  { nombre: 'Aldi', color: 'morado', alias: ['al di', 'haldi', 'aldy'] },
  { nombre: 'Dia', color: 'rojo', alias: [] }, // regla propia: «del día» también es «pan del día»
  { nombre: 'Alcampo', color: 'rojo', alias: ['al campo', 'alcanpo'] },
  { nombre: 'Eroski', color: 'azul', alias: ['eroqui', 'erosqui', 'eroski'] },
  { nombre: 'Masymas', color: 'verde', alias: ['mas y mas', 'masimas', 'mas i mas'] },
  { nombre: 'El Corte Inglés', color: 'verde', alias: ['corte ingles'] },
  { nombre: 'Hipercor', color: 'verde', alias: [] },
  { nombre: 'Supercor', color: 'verde', alias: [] },
  { nombre: 'Ahorramas', color: 'rojo', alias: ['ahorra mas'] },
  { nombre: 'Coviran', color: 'rojo', alias: ['covirán'] },
  { nombre: 'Spar', color: 'rojo', alias: ['espar'] },
  { nombre: 'Charter', color: 'naranja', alias: ['chárter'] },
  { nombre: 'Hiperber', color: 'rojo', alias: [] },
  { nombre: 'Condis', color: 'rojo', alias: [] },
  { nombre: 'Caprabo', color: 'azul', alias: [] },
  { nombre: 'Bonpreu', color: 'rojo', alias: ['bon preu'] },
  { nombre: 'Gadis', color: 'azul', alias: [] },
  { nombre: 'Froiz', color: 'azul', alias: [] },
  { nombre: 'Makro', color: 'azul', alias: ['macro'] },
  { nombre: 'Costco', color: 'rojo', alias: ['cosco', 'costko'] },
  { nombre: 'Primaprix', color: 'rosa', alias: ['prima prix', 'primaprics'] },
  { nombre: 'Ikea', color: 'azul', alias: [] },
  { nombre: 'Mercado', color: 'turquesa', alias: [] },
  { nombre: 'Frutería', color: 'verde', alias: [] },
  { nombre: 'Carnicería', color: 'rojo', alias: [] },
  { nombre: 'Pescadería', color: 'turquesa', alias: [] },
  { nombre: 'Panadería', color: 'naranja', alias: [] },
  { nombre: 'Farmacia', color: 'verde', alias: [] },
  { nombre: 'Droguería', color: 'morado', alias: [] },
  { nombre: 'Ferretería', color: 'morado', alias: [] },
];

const lista = (s) => s.trim().split(/\s+/);

// Primeras palabras de producto. Sirven para cortar «huevos leche pan» en tres.
const PRODUCTOS = new Set(lista(`
aceite aceitunas acelgas agua aguacate ajo ajos albahaca albaricoque albondigas alcachofa alcohol algodon almejas almendra
almejas alubias amoniaco anchoas apio arandanos arroz arandano atun avellanas avena azafran azucar bacalao bacon baguette
bastoncillos bayeta berberechos berenjena berza bizcocho bocadillo boqueron boquerones bolleria bombilla bombones bonito
boniato brocoli brotes butifarra caballa cacahuetes cacao cafe calabacin calabaza calamares caldo canela canelones canonigos
caramelos cardo carne cebolla cebolleta cebollino cepillo cereales cereza cerveza champu champiñon chocolate chorizo chuleta
chuleton cigalas ciruela clara clementina coca cocacola coco cola colacao coliflor colonia colutorio compresas conejo coñac
cordero costillas crema cruasan croissant croquetas cuajada cuchillas cuscus dentifrico desodorante detergente donuts dorada
edamame embutido empanada empanadillas endivias ensalada ensaladilla escarola esparragos especias espinacas esponja espaguetis
estropajo fabada fairy fideos filete flan foie frambuesa fresa fresas friegasuelos fruta fuet galletas gambas garbanzos
gazpacho gel ginebra gominolas granada granola gominolas guisantes guindilla habas hamburguesa harina helado hielo higo
horchata huevo huevos hummus infusion jabon jamon judias kefir ketchup kiwi laurel langostinos lasaña lavavajillas leche
lechuga legumbres lejia lenguado lentejas levadura lima limon limones limpiacristales limpiador lomo longaniza lubina
macarrones madalena magdalenas mahonesa maiz mandarina mango mantequilla manzana manzanilla margarina masa mayonesa mejillones
melocoton melon membrillo menta merluza mermelada miel mojama morcilla mortadela mostaza mozzarella muesli muslo nabo naranja
nata natillas nectarina nocilla ñoquis nueces nutella oregano pan panceta panecillos pañales pañuelos papel papaya paraguaya
parmesano pasas pasta pastillas patata patatas pate pavo pechuga pepinillos pepino pera perejil pescadilla pescado picatostes
pienso pilas pimenton pimienta pimiento piña pinzas pipas pistachos pizza platano pollo polvos pomelo puerro pulpo pure quesitos queso
quinoa rabano rape refresco remolacha repollo requeson romero ron rucula sal salami salchicha salchichas salchichon salmon salmorejo salsa
sandia sardinas secreto sepia servilletas setas sidra sobrasada soja solomillo sopa suavizante surimi tabaco tampones tarta te
ternera tila tiritas toallitas tofu tomate tomates tomillo tonica tortilla tortillas torta tostadas trucha turron uva uvas
vainilla velas vinagre vino vodka vermut whisky yogur yogures yuca zanahoria zumo
`).map(raiz));

const COMPUESTOS = new Set([
  'coca cola', 'cola cao', 'pan rallado', 'comida gato', 'comida perro', 'pasta dientes', 'papel albal', 'papel aluminio',
  'papel higienico', 'papel cocina', 'bolsas basura', 'gel ducha', 'arena gato', 'crema solar', 'red bull', 'aquarius limon',
  'kas naranja', 'kas limon', 'fanta naranja', 'fanta limon', 'masa pizza', 'masa hojaldre', 'patatas fritas', 'cafe leche',
  'tortitas arroz', 'pan molde', 'pan pita', 'salsa soja', 'salsa tomate', 'nata cocinar', 'cola zero', 'tomate frito',
  'bebida avena', 'bebida soja', 'bebida almendra', 'filetes pollo', 'queso untar',
].map(clave));

// «pechuga pollo», «zumo naranja»: la segunda palabra completa a la primera aunque falte el «de».
const ABSORBE = {
  pechuga: 'pollo pavo', muslo: 'pollo pavo', filete: 'pollo pavo ternera merluza lomo', hamburguesa: 'pollo pavo ternera',
  salchicha: 'pollo pavo', lomo: 'merluza bacalao salmon', carne: 'ternera pollo cordero', costilla: 'cordero ternera',
  zumo: 'naranja piña melocoton manzana tomate limon uva', mermelada: 'fresa melocoton naranja frambuesa ciruela higo',
  yogur: 'fresa limon coco platano melocoton', leche: 'avena almendra soja coco', aceite: 'coco soja', harina: 'maiz avena garbanzo',
  crema: 'cacao calabacin calabaza', sopa: 'fideo cebolla', caldo: 'pollo pescado carne', helado: 'chocolate vainilla fresa nata',
  tarta: 'queso manzana chocolate', queso: 'cabra', salsa: 'tomate soja', galleta: 'chocolate avena', pizza: 'atun jamon queso',
  empanadilla: 'atun', croqueta: 'jamon pollo bacalao', ensalada: 'pasta', vinagre: 'manzana', pure: 'patata tomate', fideo: 'arroz',
  tortilla: 'maiz patata', copo: 'avena', lata: 'atun', te: 'menta limon', infusion: 'menta manzanilla', pastilla: 'lavavajilla caldo',
};
for (const k of Object.keys(ABSORBE)) ABSORBE[k] = new Set(lista(ABSORBE[k]).map(raiz));

const ENLACES = new Set(['de', 'del', 'con', 'sin', 'para', 'en', 'al', 'tipo', 'sabor', 'marca', 'a']);
const ARTICULOS = new Set(['el', 'la', 'los', 'las', 'lo', 'unos', 'unas', 'algo', 'mas', 'otro', 'otra', 'otros', 'otras']);

const NUMEROS = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11,
  doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20,
  veinticuatro: 24, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, doscientos: 200, trescientos: 300,
  quinientos: 500, doscientas: 200, trescientas: 300, quinientas: 500,
};
const UNIDADES = {
  litro: 'litro', l: 'litro', kilo: 'kilo', kg: 'kilo', kilogramo: 'kilo', gramo: 'gramo', g: 'gramo', gr: 'gramo', docena: 'docena',
  paquete: 'paquete', bote: 'bote', lata: 'lata', botella: 'botella', brik: 'brik', brick: 'brik', bric: 'brik', briks: 'brik', bricks: 'brik', packs: 'pack', carton: 'cartón',
  bolsa: 'bolsa', barra: 'barra', caja: 'caja', bandeja: 'bandeja', tarro: 'tarro', garrafa: 'garrafa', pack: 'pack', manojo: 'manojo',
  unidad: 'unidad', pieza: 'pieza', cabeza: 'cabeza', rollo: 'rollo', sobre: 'sobre', tarrina: 'tarrina', malla: 'malla', saco: 'saco',
  cuarto: 'cuarto', loncha: 'loncha', rodaja: 'rodaja', racimo: 'racimo', ristra: 'ristra', tableta: 'tableta', envase: 'envase', ramillete: 'ramillete',
};
const PLURAL = { cartón: 'cartones', unidad: 'unidades', pack: 'packs', brik: 'briks' };

const RELLENO = [
  'a la lista de la compra', 'en la lista de la compra', 'la lista de la compra', 'a la lista', 'en la lista', 'lista de la compra',
  'hay que comprar', 'hay que coger', 'hay que traer', 'tienes que comprar', 'tenemos que comprar', 'me hace falta', 'nos hace falta',
  'hace falta', 'hacen falta', 'por favor', 'por cierto', 'a ver', 'dos puntos', 'eso es todo', 'nada mas', 'ya esta', 'y ya', 'lo que falta es',
  'añade', 'añadir', 'añademe', 'añadid', 'agrega', 'agregar', 'apunta', 'apuntame', 'apuntar', 'pon', 'ponme', 'poner', 'mete', 'meter',
  'compra', 'comprar', 'compramos', 'comprame', 'necesito', 'necesitamos', 'quiero', 'queremos', 'falta', 'faltan', 'coge', 'coger',
  'trae', 'traer', 'oye', 'mira', 'bueno', 'vale', 'pues', 'eh', 'em', 'este', 'ah', 'gracias', 'hola',
].map((f) => f.split(' ')).sort((a, b) => b.length - a.length);

const ANTES_DE_TIENDA = new Set(['de', 'del', 'el', 'la', 'los', 'las', 'en', 'al', 'a', 'para', 'supermercado', 'super', 'tienda', 'lista', 'compra', 'y', 'e', 'luego', 'despues', 'tambien']);
const SEPARADORES = new Set(['y', 'e', 'tambien', 'ademas', 'luego', 'despues', 'incluso', 'o']);

/** Minúsculas, sin tildes (conserva la ñ) y sin signos. */
export function normalizar(s) {
  return String(s ?? '').toLowerCase()
    .replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ')
    .replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
}

/** Singular aproximado de una palabra ya normalizada. */
function raiz(p) {
  p = normalizar(p);
  if (p.length <= 3) return p;
  if (/ces$/.test(p)) return p.slice(0, -3) + 'z';
  if (/[^aeiou]es$/.test(p) && !/(ch|ll|rr|qu|t|c|v|b|j|m|p|nd)es$/.test(p)) return p.slice(0, -2);
  if (/[aeiou]s$/.test(p)) return p.slice(0, -1);
  return p;
}

/** Clave para reconocer el mismo producto: «Huevos» = «huevo», «Aceite de oliva» = «aceite oliva». */
export function clave(nombre) {
  return normalizar(nombre).split(' ').filter((p) => p && !['de', 'del', 'la', 'el', 'los', 'las'].includes(p)).map(raiz).join(' ');
}

export const mayuscula = (s) => (s ? s[0].toLocaleUpperCase('es') + s.slice(1) : s);

function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const act = [i];
    for (let j = 1; j <= b.length; j++) act[j] = Math.min(ant[j] + 1, act[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    ant = act;
  }
  return ant[b.length];
}

/** Devuelve el nombre bueno de un supermercado a partir de cómo haya llegado escrito, o null. */
export function reconocerTienda(texto, propias = [], tolerante = true) {
  const n = normalizar(texto).replace(/^(el|la) /, '');
  if (!n) return null;
  const limpio = (x) => normalizar(x).replace(/^(el|la) /, '');
  for (const p of propias) if (limpio(p) === n) return p;
  for (const t of TIENDAS_CONOCIDAS) {
    if (limpio(t.nombre) === n || t.alias.some((a) => normalizar(a) === n)) {
      return propias.find((p) => limpio(p) === limpio(t.nombre)) ?? t.nombre;
    }
  }
  if (tolerante && n.length >= 5 && !PRODUCTOS.has(raiz(n))) {
    const todas = [...propias, ...TIENDAS_CONOCIDAS.map((t) => t.nombre)];
    let mejor = null, d = 9;
    for (const t of todas) {
      const l = limpio(t);
      if (l.length < 5) continue;
      const x = distancia(n, l);
      if (x < d) { d = x; mejor = t; }
    }
    if (d <= (n.length >= 8 ? 2 : 1)) return mejor;
  }
  return null;
}

export function colorDeTienda(nombre) {
  const n = normalizar(nombre);
  return TIENDAS_CONOCIDAS.find((t) => normalizar(t.nombre) === n)?.color ?? null;
}

function trocear(texto) {
  const fichas = [];
  for (const m of String(texto).matchAll(/\d+(?:[.,]\d+)?\s?%|\d+(?:[.,]\d+)?|[\p{L}\p{N}'’]+|[,;.:\n!?]/gu)) {
    const t = m[0].replace(/\s/g, '');
    const sep = /^[,;.:\n!?]$/.test(t);
    fichas.push({ t, n: sep ? t : normalizar(t) || t, sep, num: /^\d/.test(t) && !t.endsWith('%') && parseFloat(t.replace(',', '.')) > 0 });
  }
  return fichas;
}

function buscarTiendas(f, propias) {
  const hallazgos = [];
  for (let i = 0; i < f.length; i++) {
    if (f[i].sep) continue;
    const previa = f[i - 1]?.n, previa2 = f[i - 2];
    const conPreposicion = ['del', 'de', 'en', 'el', 'al', 'la', 'para', 'supermercado'].includes(previa);
    // «Dia» solo es tienda en «en el Dia», «al Dia» o si «del Dia» abre la frase o el trozo.
    if (f[i].n === 'dia') {
      const abre = !previa2 || previa2.sep || SEPARADORES.has(previa2.n);
      if ((previa === 'el' && ['en', undefined].includes(previa2?.n)) || (previa === 'al') || previa === 'supermercado' || (previa === 'del' && abre)) {
        hallazgos.push({ i, fin: i + 1, nombre: reconocerTienda('dia', propias) });
      }
      continue;
    }
    for (let largo = 4; largo >= 1; largo--) {
      const tramo = f.slice(i, i + largo);
      if (tramo.length < largo || tramo.some((x) => x.sep)) continue;
      const dicho = tramo.map((x) => x.n).join(' ');
      if (largo === 1 && dicho === 'mercado' && !['del', 'el', 'al'].includes(previa)) continue;
      if (largo === 1 && ['macro', 'consume', 'consumo', 'charter'].includes(dicho) && !conPreposicion) continue;
      const nombre = reconocerTienda(dicho, propias, largo === 1 && conPreposicion);
      if (nombre) { hallazgos.push({ i, fin: i + largo, nombre }); i += largo - 1; break; }
    }
  }
  // Cada hallazgo se come las palabras de enlace que lleva delante («y del», «a la lista de la compra de»).
  let tope = 0;
  for (const h of hallazgos) {
    let ini = h.i;
    while (ini > tope && !f[ini - 1].sep && ANTES_DE_TIENDA.has(f[ini - 1].n)) ini--;
    h.ini = ini; tope = h.fin;
  }
  return hallazgos;
}

function quitarRelleno(f) {
  const out = [];
  for (let i = 0; i < f.length;) {
    const r = RELLENO.find((fr) => fr.every((p, k) => f[i + k] && !f[i + k].sep && f[i + k].n === p));
    if (r) { i += r.length; out.push({ sep: true, n: ',', t: ',' }); } else out.push(f[i++]);
  }
  return out;
}

function escribirCantidad(num, unidad) {
  const n = Number.isInteger(num) ? String(num) : String(num).replace('.', ',');
  if (!unidad) return n;
  const plural = num > 1 ? (PLURAL[unidad] ?? unidad + 's') : unidad;
  return `${num === 0.5 ? 'medio' : n} ${plural}`.replace('medio docena', 'media docena').replace(/medio (botella|barra|bolsa|caja|bandeja|garrafa|unidad|pieza|malla|lata)/, 'media $1');
}

/** Lee una cantidad que empieza en i. Devuelve {texto, sig, conUnidad} o null. */
function leerCantidad(f, i) {
  let num = null, j = i;
  const n = (k) => (f[k] && !f[k].sep ? f[k].n : undefined);
  if (n(i) === 'cuarto' && n(i + 1) === 'y' && n(i + 2) === 'mitad') return { texto: 'cuarto y mitad', sig: i + 3, conUnidad: true };
  if (n(i) === 'un' && n(i + 1) === 'cuarto' && n(i + 2) === 'y' && n(i + 3) === 'mitad') return { texto: 'cuarto y mitad', sig: i + 4, conUnidad: true };
  if (n(i) === 'tres' && n(i + 1) === 'cuartos') {
    const k = n(i + 2) === 'de' && raiz(n(i + 3) ?? '') === 'kilo' ? i + 4 : i + 2;
    return { texto: '¾ kilo', sig: k, conUnidad: true };
  }
  if (['un', undefined].includes(n(i)) || n(i) === 'cuarto') {
    const c = n(i) === 'cuarto' ? i : i + 1;
    if (n(c) === 'cuarto') {
      const k = n(c + 1) === 'de' && raiz(n(c + 2) ?? '') === 'kilo' ? c + 3 : c + 1;
      return { texto: '¼ kilo', sig: k, conUnidad: true };
    }
    if (n(i) === 'un' && n(i + 1) === 'par') return { texto: '2', sig: n(i + 2) === 'de' ? i + 3 : i + 2, conUnidad: false };
  }
  if (n(i) === 'medio' || n(i) === 'media') {
    const u = UNIDADES[raiz(n(i + 1) ?? '')];
    return u ? { texto: escribirCantidad(0.5, u), sig: i + 2, conUnidad: true } : null;
  }
  if (f[i]?.num) { num = parseFloat(f[i].t.replace(',', '.')); j = i + 1; }
  else if (NUMEROS[n(i)] !== undefined) {
    num = NUMEROS[n(i)]; j = i + 1;
    if (num >= 20 && n(j) === 'y' && NUMEROS[n(j + 1)] < 10) { num += NUMEROS[n(j + 1)]; j += 2; }
  }
  if (num === null) {
    // «kilo y medio de naranjas», «docena de huevos» (pero «bolsas de basura» es el producto)
    const u = UNIDADES[n(i) ?? ''];
    if (!u || u === 'cuarto' || ['basura', 'congelar', 'congelados'].includes(n(i + 2))) return null;
    if (n(i + 1) === 'y' && ['medio', 'media'].includes(n(i + 2))) return { texto: escribirCantidad(1.5, u), sig: i + 3, conUnidad: true };
    return n(i + 1) === 'de' && n(i + 2) ? { texto: escribirCantidad(1, u), sig: i + 1, conUnidad: true } : null;
  }
  const u = UNIDADES[raiz(n(j) ?? '')];
  if (u && !(u === 'sobre' && !n(j + 1))) {
    j++;
    if (n(j) === 'y' && ['medio', 'media'].includes(n(j + 1))) { num += 0.5; j += 2; }
    return { texto: escribirCantidad(num, u), sig: j, conUnidad: true };
  }
  return { texto: escribirCantidad(num), sig: j, conUnidad: false };
}

function extraerProductos(fichas) {
  const f = quitarRelleno(fichas);
  const items = [];
  let act = null; // {pal: [], cant: '', enlace: bool}
  const cerrar = () => {
    if (act) {
      while (act.pal.length && (ENLACES.has(act.pal.at(-1).n) || ARTICULOS.has(act.pal.at(-1).n))) act.pal.pop();
      if (act.pal.length) {
        const nombre = mayuscula(act.pal.map((p, k) => (k === 0 ? p.t.toLocaleLowerCase('es') : p.t)).join(' '));
        items.push({ nombre, cantidad: act.cant });
      }
    }
    act = null;
  };
  for (let i = 0; i < f.length;) {
    const x = f[i];
    if (x.sep) { cerrar(); i++; continue; }
    const enlazado = act && act.pal.length && (ENLACES.has(act.pal.at(-1).n) || (ARTICULOS.has(act.pal.at(-1).n) && act.pal.length > 1));

    if (!enlazado) {
      const c = leerCantidad(f, i);
      if (c) {
        const sig = f[c.sig];
        const alFinal = !sig || sig.sep || SEPARADORES.has(sig.n);
        if (act?.pal.length && !act.cant && (alFinal || (c.conUnidad && sig.n !== 'de'))) {
          act.cant = c.texto; i = c.sig; cerrar(); continue; // «huevos dos docenas»
        }
        cerrar();
        act = { pal: [], cant: c.texto };
        i = c.sig;
        while (f[i] && !f[i].sep && ['de', 'del'].includes(f[i].n)) i++;
        continue;
      }
      if (SEPARADORES.has(x.n)) { cerrar(); i++; continue; }
    }
    if (!act) act = { pal: [], cant: '' };
    if (!act.pal.length && (ARTICULOS.has(x.n) || ENLACES.has(x.n))) { i++; continue; }

    const esProducto = PRODUCTOS.has(raiz(x.n));
    if (esProducto && act.pal.length && !enlazado) {
      const previa = raiz(act.pal.at(-1).n), primera = raiz(act.pal[0].n);
      const compuesto = COMPUESTOS.has(`${previa} ${raiz(x.n)}`) || COMPUESTOS.has(`${primera} ${raiz(x.n)}`);
      const completa = act.pal.length === 1 && ABSORBE[primera]?.has(raiz(x.n)) && raiz(x.n) === x.n;
      if (!compuesto && !completa) { cerrar(); act = { pal: [], cant: '' }; }
    }
    act.pal.push(x);
    i++;
  }
  cerrar();
  return items;
}

/**
 * interpretar('del Consum vino y queso, del Mercadona lechuga', ['Consum'])
 *   → [{tienda:'Consum', productos:[{nombre:'Vino', cantidad:''}, …]}, {tienda:'Mercadona', …}]
 * tienda es null cuando no se ha nombrado ninguna.
 */
export function interpretar(texto, propias = []) {
  const f = trocear(texto);
  const h = buscarTiendas(f, propias);
  const grupos = [];
  const meter = (tienda, productos) => {
    if (!productos.length) return;
    let g = grupos.find((x) => x.tienda === tienda);
    if (!g) grupos.push((g = { tienda, productos: [] }));
    for (const p of productos) {
      const igual = g.productos.find((q) => clave(q.nombre) === clave(p.nombre));
      if (igual) { if (p.cantidad) igual.cantidad = p.cantidad; } else g.productos.push(p);
    }
  };
  if (!h.length) { meter(null, extraerProductos(f)); return grupos; }

  const tramos = [extraerProductos(f.slice(0, h[0].ini))];
  h.forEach((x, k) => tramos.push(extraerProductos(f.slice(x.fin, h[k + 1]?.ini ?? f.length))));

  if (tramos[0].length && !tramos.at(-1).length) {
    // «leche en el Mercadona y pan en el Carrefour»: el supermercado va detrás.
    h.forEach((x, k) => meter(x.nombre, tramos[k]));
    return grupos;
  }
  if (tramos[0].length) {
    if (!tramos[1].length) meter(h[0].nombre, tramos[0]); else meter(null, tramos[0]);
  }
  h.forEach((x, k) => meter(x.nombre, tramos[k + 1]));
  return grupos;
}

/** Une los trozos que devuelve el dictado de Android, que a veces repite lo ya dicho. */
export function unirTrozos(trozos) {
  const out = [];
  if (!trozos.some((x) => x.trim())) return '';
  for (const t of trozos.map((x) => x.trim()).filter(Boolean)) {
    const prev = out.at(-1);
    if (prev && normalizar(t).startsWith(normalizar(prev))) out[out.length - 1] = t; else if (prev && normalizar(prev).startsWith(normalizar(t))) continue; else out.push(t);
  }
  // Una pausa separa productos, salvo que la frase se haya quedado a medias («dos litros de… leche»).
  return out.reduce((a, t) => a + (/(^|\s)(de|del|con|sin|para|en|el|la|los|las|y|un|una|dos|tres|\d+)$/i.test(a) ? ' ' : ', ') + t);
}
