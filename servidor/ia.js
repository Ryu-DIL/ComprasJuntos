// Entiende el audio (o el texto dictado) con Gemini. Si no hay clave, se usan las reglas de interprete.js.
import { config } from './config.js';
import { interpretar, mayuscula, reconocerTienda } from '../public/js/interprete.js';

export const hayIA = () => Boolean(config.claveGemini);

const ESQUEMA = {
  type: 'object',
  properties: {
    transcripcion: { type: 'string', description: 'Lo que ha dicho la persona, en castellano y ya corregido.' },
    grupos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          supermercado: { type: 'string', description: 'Nombre del supermercado o tienda, o cadena vacía si no ha dicho ninguno.' },
          productos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                nombre: { type: 'string', description: 'Producto, sin la cantidad.' },
                cantidad: { type: 'string', description: 'Cantidad dicha, por ejemplo «2 litros» o «6». Vacía si no la ha dicho.' },
              },
              required: ['nombre', 'cantidad'],
            },
          },
        },
        required: ['supermercado', 'productos'],
      },
    },
  },
  required: ['transcripcion', 'grupos'],
};

function instrucciones(tiendas, habituales) {
  return `Eres el oído de una lista de la compra familiar en España. Recibes lo que una persona dicta en castellano y lo conviertes en productos agrupados por supermercado.

Quien habla puede tener acento marcado, comerse letras, dudar, hacer pausas o hablar con ruido de fondo. Usa el contexto (es una compra de supermercado en España) para deducir la palabra que quería decir. Si algo suena a una palabra rara y se parece a un producto común, elige el producto común.

Supermercados que ya usa esta familia: ${tiendas.length ? tiendas.join(', ') : '(ninguno todavía)'}.
Otros habituales en España: Mercadona, Carrefour, Consum, Lidl, Aldi, Dia, Alcampo, Eroski, Masymas, El Corte Inglés, Charter, frutería, carnicería, pescadería, panadería, farmacia.
${habituales.length ? `Productos que suelen comprar (úsalos para desambiguar, no los añadas si no se dicen): ${habituales.join(', ')}.` : ''}

Reglas:
- Cada producto va al último supermercado nombrado antes que él, salvo que la frase diga claramente lo contrario («leche en el Mercadona y pan en el Carrefour»).
- Los productos dichos sin ningún supermercado van en un grupo con supermercado "".
- Escribe el supermercado con su nombre correcto. Si coincide con uno de la familia, cópialo igual.
- Separa los productos aunque se digan sin pausa: «huevos leche pan» son tres. No partas nombres compuestos: «aceite de oliva», «pan de molde», «café con leche».
- La cantidad va aparte y con cifras: «dos litros de leche» es nombre "Leche", cantidad "2 litros"; «media docena de huevos» es nombre "Huevos", cantidad "media docena".
- Conserva marca, tipo o tamaño dentro del nombre: «leche desnatada», «yogures de fresa».
- Si la persona se corrige («no, mejor dos», «quita el pan»), aplica la corrección y deja solo el resultado final.
- Ignora saludos, muletillas y órdenes como «añade a la lista de la compra».
- No inventes. Si no se entiende ningún producto o no se oye a nadie, devuelve grupos vacío.
- Nombres con mayúscula inicial, en castellano, sin punto final.

Responde solo con el JSON.`;
}

function leerJSON(t) {
  const limpio = t.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(limpio); } catch { /* sigue */ }
  const a = limpio.indexOf('{'), b = limpio.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(limpio.slice(a, b + 1));
  throw new Error('respuesta sin JSON');
}

async function llamar(modelo, partes, sistema, sencillo, plazo) {
  const generationConfig = sencillo
    ? { responseMimeType: 'application/json' }
    : { responseFormat: { text: { mimeType: 'application/json', schema: ESQUEMA } }, thinkingConfig: { thinkingLevel: 'low' } };
  const r = await fetch(`${config.urlGemini}/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': config.claveGemini },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: partes }], generationConfig }),
    signal: AbortSignal.timeout(plazo),
  });
  if (!r.ok) {
    const detalle = (await r.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(`${modelo}: HTTP ${r.status} ${detalle}`), { estado: r.status });
  }
  const j = await r.json();
  const t = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  if (!t) throw new Error(`${modelo}: respuesta vacía`);
  return leerJSON(t);
}

/** Deja la respuesta en la misma forma que interpretar() y descarta lo que no encaje. */
export function ordenar(res, tiendas) {
  const grupos = [];
  for (const g of Array.isArray(res?.grupos) ? res.grupos.slice(0, 20) : []) {
    const dicho = String(g?.supermercado ?? '').trim().slice(0, 40);
    const sinTienda = !dicho || /^(cualquiera|ninguno|sin supermercado|desconocido|null)$/i.test(dicho);
    const tienda = sinTienda ? null : reconocerTienda(dicho, tiendas) ?? mayuscula(dicho);
    const productos = (Array.isArray(g?.productos) ? g.productos : []).slice(0, 80).map((p) => ({
      nombre: mayuscula(String(p?.nombre ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)),
      cantidad: String(p?.cantidad ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
    })).filter((p) => p.nombre);
    if (!productos.length) continue;
    const ya = grupos.find((x) => x.tienda === tienda);
    if (ya) ya.productos.push(...productos); else grupos.push({ tienda, productos });
  }
  return { texto: String(res?.transcripcion ?? '').trim().slice(0, 1500), grupos };
}

/** entrada: {texto} o {audio: Buffer, tipo: 'audio/wav'} */
export async function entender(entrada, tiendas, habituales) {
  if (!hayIA()) {
    if (!entrada.texto) throw Object.assign(new Error('sin IA no se puede entender audio'), { sinIA: true });
    return { texto: entrada.texto, grupos: interpretar(entrada.texto, tiendas), con: 'reglas' };
  }
  const partes = entrada.audio
    ? [{ inlineData: { mimeType: entrada.tipo, data: entrada.audio.toString('base64') } }, { text: 'Convierte este audio en la lista.' }]
    : [{ text: `Dictado reconocido por el móvil (puede tener palabras mal oídas):\n«${entrada.texto}»` }];
  const sistema = instrucciones(tiendas, habituales);
  const fin = Date.now() + 40_000;
  let ultimo;
  for (const modelo of config.modelos) {
    for (const sencillo of [false, true]) {
      const plazo = Math.min(22_000, fin - Date.now());
      if (plazo < 2000) break;
      try {
        return { ...ordenar(await llamar(modelo, partes, sistema, sencillo, plazo), tiendas), con: modelo };
      } catch (err) {
        ultimo = err;
        console.error('[ia]', err.message);
        if (err.estado !== 400) break; // solo se repite sin esquema si el modelo no acepta la petición
      }
    }
  }
  if (entrada.texto) return { texto: entrada.texto, grupos: interpretar(entrada.texto, tiendas), con: 'reglas' };
  throw ultimo ?? new Error('la IA no ha respondido');
}
