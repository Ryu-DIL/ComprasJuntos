import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { config, RAIZ } from './config.js';
import * as base from './base.js';
import * as avisos from './avisos.js';
import { entender, hayIA } from './ia.js';

// ---- Archivos de la app (se cargan en memoria al arrancar) -----------------------------------
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const PUBLICO = join(RAIZ, 'public');
const recorrer = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? recorrer(p) : [p]; });
const archivos = new Map();
const suma = createHash('sha256');
for (const p of recorrer(PUBLICO).sort()) {
  const ruta = '/' + relative(PUBLICO, p).split(sep).join('/');
  const cuerpo = readFileSync(p);
  suma.update(ruta).update(cuerpo);
  archivos.set(ruta, { cuerpo, tipo: TIPOS[extname(p)] ?? 'application/octet-stream' });
}
const VERSION = suma.digest('hex').slice(0, 12);
const sw = archivos.get('/sw.js');
sw.cuerpo = Buffer.from(sw.cuerpo.toString()
  .replace('__VERSION__', VERSION)
  .replace('__ARCHIVOS__', JSON.stringify([...archivos.keys()].filter((r) => !['/sw.js', '/fuentes/LICENCIAS.txt'].includes(r)))));
for (const a of archivos.values()) {
  a.etag = `"${createHash('sha256').update(a.cuerpo).digest('hex').slice(0, 20)}"`;
  if (/text|manifest|svg/.test(a.tipo)) a.gz = gzipSync(a.cuerpo);
}

const CABECERAS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()', 'x-robots-tag': 'noindex, nofollow',
};

function servirArchivo(req, res, ruta) {
  const a = archivos.get(ruta === '/' ? '/index.html' : ruta);
  if (!a) return responder(res, 404, { error: 'No existe.' });
  const cab = { ...CABECERAS, 'content-type': a.tipo, etag: a.etag, 'cache-control': 'no-cache' };
  if (req.headers['if-none-match'] === a.etag) { res.writeHead(304, cab); return res.end(); }
  const gz = a.gz && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  res.writeHead(200, { ...cab, vary: 'accept-encoding', ...(gz && { 'content-encoding': 'gzip' }) });
  res.end(req.method === 'HEAD' ? undefined : gz ? a.gz : a.cuerpo);
}

// ---- Utilidades ------------------------------------------------------------------------------
class Fallo extends Error { constructor(estado, mensaje, extra) { super(mensaje); this.estado = estado; this.extra = extra; } }
function responder(res, estado, datos, extra = {}) {
  res.writeHead(estado, { ...CABECERAS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(datos));
}
async function cuerpo(req, max) {
  const trozos = []; let n = 0;
  for await (const t of req) { n += t.length; if (n > max) throw new Fallo(413, 'Demasiado grande.'); trozos.push(t); }
  return Buffer.concat(trozos);
}
async function json(req, max = 512 * 1024) {
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new Fallo(415, 'Formato no válido.');
  try { const j = JSON.parse((await cuerpo(req, max)).toString()); if (j && typeof j === 'object') return j; } catch (e) { if (e instanceof Fallo) throw e; }
  throw new Fallo(400, 'Datos no válidos.');
}
const nombreValido = (n) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);

/** Límite de intentos en una ventana de tiempo. */
function limite(max, ms) {
  const usos = new Map();
  setInterval(() => { for (const [k, t] of usos) if (t.at(-1) < Date.now() - ms) usos.delete(k); }, ms).unref();
  return {
    lleno: (k) => (usos.get(k) ?? []).filter((t) => t > Date.now() - ms).length >= max,
    sumar: (k) => usos.set(k, [...(usos.get(k) ?? []).filter((t) => t > Date.now() - ms), Date.now()]),
  };
}
const fallosIP = limite(8, 15 * 60e3), fallosTotal = limite(60, 60 * 60e3), dictados = limite(120, 60 * 60e3);
// Detrás de Tailscale la IP real llega en x-forwarded-for.
const ipDe = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || req.socket.remoteAddress;

const GALLETA = 'cj';
const ponerGalleta = (llave) => `${GALLETA}=${llave}; Path=/; Max-Age=${llave ? 34_000_000 : 0}; HttpOnly; Secure; SameSite=Strict`;
const leerGalleta = (req) => (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(GALLETA + '='))?.slice(GALLETA.length + 1);

// ---- Avisar en directo a los móviles con la app abierta ---------------------------------------
const abiertos = new Set();
function emitir(evento, datos, menosEste) {
  for (const c of abiertos) if (c.disp !== menosEste) c.res.write(`event: ${evento}\ndata: ${JSON.stringify(datos)}\n\n`);
}
setInterval(() => { for (const c of abiertos) c.res.write(': sigo aquí\n\n'); }, 25_000).unref();

const fichaDe = (d) => ({
  yo: { id: d.id, nombre: d.nombre, avisos: Boolean(d.suscripcion) }, codigo: base.meta.get('codigo'), ia: hayIA(), clavePublica: avisos.clavePublica,
  moviles: base.dispositivos().map((x) => ({ id: x.id, nombre: x.nombre, visto: x.visto, avisos: Boolean(x.suscripcion) })),
});

// ---- API -------------------------------------------------------------------------------------
async function api(req, res, ruta) {
  const llave = leerGalleta(req);
  const post = req.method === 'POST';
  if (post && req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) throw new Fallo(403, 'Origen no permitido.');

  if (ruta === '/api/entrar' && post) {
    const ip = ipDe(req);
    if (fallosIP.lleno(ip) || fallosTotal.lleno('*')) throw new Fallo(429, 'Demasiados intentos. Espera un cuarto de hora y vuelve a probar.');
    const { codigo, nombre } = await json(req, 2048);
    const n = nombreValido(nombre);
    if (!n) throw new Fallo(400, 'Escribe tu nombre.');
    if (!base.codigoCorrecto(String(codigo ?? ''))) { fallosIP.sumar(ip); fallosTotal.sumar('*'); throw new Fallo(401, 'Ese código no es correcto. Revísalo y prueba otra vez.'); }
    const nuevo = base.crearDispositivo(n);
    return responder(res, 200, fichaDe(base.dispositivoDeLlave(nuevo.llave)), { 'set-cookie': ponerGalleta(nuevo.llave) });
  }

  const disp = base.dispositivoDeLlave(llave);
  if (!disp) throw new Fallo(401, 'Hace falta el código compartido.', { entrar: true });

  if (ruta === '/api/yo' && !post) return responder(res, 200, fichaDe(disp), { 'set-cookie': ponerGalleta(llave) });

  if (ruta === '/api/sync' && post) {
    const { desde, epoca, ops } = await json(req);
    let r = null;
    if (Array.isArray(ops) && ops.length) {
      r = base.aplicar(ops.slice(0, 500), disp);
      if (r.cambios) emitir('cambio', { v: r.v }, disp.id);
      avisos.anotar(disp, r.pedidos);
    }
    return responder(res, 200, base.cambiosDesde(Number(desde), epoca));
  }

  if (ruta === '/api/eventos' && !post) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    res.write(`retry: 3000\nevent: cambio\ndata: {"v":${base.meta.get('v')}}\n\n`);
    const c = { res, disp: disp.id };
    abiertos.add(c);
    req.on('close', () => abiertos.delete(c));
    return;
  }

  if (ruta === '/api/entender' && post) {
    if (dictados.lleno(disp.id)) throw new Fallo(429, 'Demasiados dictados seguidos. Prueba dentro de un rato.');
    dictados.sumar(disp.id);
    const tipo = (req.headers['content-type'] ?? '').split(';')[0];
    let entrada;
    if (tipo.startsWith('audio/')) {
      entrada = { audio: await cuerpo(req, 8 * 1024 * 1024), tipo };
      if (entrada.audio.length < 1000) throw new Fallo(400, 'El audio está vacío.');
    } else {
      entrada = { texto: String((await json(req, 16 * 1024)).texto ?? '').slice(0, 3000) };
      if (!entrada.texto.trim()) throw new Fallo(400, 'No hay nada que entender.');
    }
    try {
      return responder(res, 200, await entender(entrada, base.nombresTiendas(), base.productosHabituales()));
    } catch (err) {
      console.error('[entender]', err.message);
      throw new Fallo(503, 'La inteligencia artificial no responde ahora mismo.', { sinIA: true });
    }
  }

  if (ruta === '/api/suscripcion' && post) {
    const { suscripcion: s } = await json(req, 8192);
    let ok = s === null;
    try { ok ||= new URL(s.endpoint).protocol === 'https:' && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string'; } catch { /* no válida */ }
    if (!ok) throw new Fallo(400, 'Suscripción no válida.');
    base.guardarSuscripcion(disp.id, s);
    return responder(res, 200, { ok: true });
  }
  if (ruta === '/api/probar-aviso' && post) {
    const ok = await avisos.enviar(disp, { titulo: 'Los avisos funcionan', cuerpo: 'Así te llegará cuando la otra persona añada algo.' });
    if (!ok) throw new Fallo(502, 'No se ha podido enviar el aviso de prueba.');
    return responder(res, 200, { ok });
  }
  if (ruta === '/api/codigo' && post) {
    const r = base.validarCodigo((await json(req, 2048)).codigo);
    if (r.error) throw new Fallo(400, r.error);
    base.meta.set('codigo', r.codigo);
    return responder(res, 200, fichaDe(disp));
  }
  if (ruta === '/api/nombre' && post) {
    const n = nombreValido((await json(req, 2048)).nombre);
    if (!n) throw new Fallo(400, 'Escribe un nombre.');
    base.renombrarDispositivo(disp.id, n);
    return responder(res, 200, fichaDe(base.dispositivoDeLlave(llave)));
  }
  if (ruta === '/api/quitar-movil' && post) {
    base.borrarDispositivo(String((await json(req, 2048)).id ?? ''));
    return responder(res, 200, fichaDe(disp));
  }
  if (ruta === '/api/salir' && post) {
    base.borrarDispositivo(disp.id);
    return responder(res, 200, { ok: true }, { 'set-cookie': ponerGalleta('') });
  }
  throw new Fallo(404, 'No existe.');
}

const servidor = createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta === '/salud') return responder(res, 200, { ok: true, version: VERSION });
    if (ruta.startsWith('/api/')) return await api(req, res, ruta);
    if (!['GET', 'HEAD'].includes(req.method)) throw new Fallo(405, 'No permitido.');
    servirArchivo(req, res, ruta);
  } catch (err) {
    if (!(err instanceof Fallo)) console.error(err);
    if (res.headersSent) return res.end();
    responder(res, err.estado ?? 500, { error: err instanceof Fallo ? err.message : 'Algo ha fallado en el servidor.', ...err.extra });
  }
});
servidor.requestTimeout = 60_000;
servidor.listen(config.puerto, config.escucha, () => {
  console.log(`ComprasJuntos ${VERSION} en http://${config.escucha}:${servidor.address().port}`);
  console.log(hayIA() ? `Voz: Gemini (${config.modelos.join(', ')})` : 'Voz: dictado del móvil (sin clave de Gemini)');
  if (base.codigoRecienCreado) console.log(`\n  CÓDIGO COMPARTIDO: ${base.codigoRecienCreado}\n`);
});

base.limpiar();
setInterval(base.limpiar, 864e5).unref();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { for (const c of abiertos) c.res.end(); servidor.close(); base.cerrar(); process.exit(0); });
