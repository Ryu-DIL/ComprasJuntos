// Todo lo que se guarda: supermercados, productos, historial y móviles enlazados.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { clave, colorDeTienda, normalizar, CUALQUIERA } from '../public/js/interprete.js';
import { config } from './config.js';

mkdirSync(config.datos, { recursive: true });
const db = new DatabaseSync(join(config.datos, 'compras.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA busy_timeout = 3000;
  CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, valor TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tiendas (
    id TEXT PRIMARY KEY, nombre TEXT NOT NULL, color TEXT NOT NULL, orden REAL NOT NULL,
    borrado INTEGER NOT NULL DEFAULT 0, v INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY, tienda TEXT NOT NULL, nombre TEXT NOT NULL, cantidad TEXT NOT NULL DEFAULT '',
    hecho INTEGER NOT NULL DEFAULT 0, borrado INTEGER NOT NULL DEFAULT 0, autor TEXT NOT NULL DEFAULT '',
    creado INTEGER NOT NULL, modificado INTEGER NOT NULL, v INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS historial (
    id TEXT PRIMARY KEY, nombre TEXT NOT NULL, tienda TEXT NOT NULL, veces INTEGER NOT NULL,
    ultimo INTEGER NOT NULL, borrado INTEGER NOT NULL DEFAULT 0, v INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS dispositivos (
    id TEXT PRIMARY KEY, llave TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL, creado INTEGER NOT NULL,
    visto INTEGER NOT NULL, suscripcion TEXT);
  CREATE TABLE IF NOT EXISTS hechas (oid TEXT PRIMARY KEY, cuando INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS items_v ON items(v);
`);

const q = (sql) => db.prepare(sql);
const leer = q('SELECT valor FROM meta WHERE k = ?');
const poner = q('INSERT INTO meta VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET valor = excluded.valor');
export const meta = {
  get: (k) => leer.get(k)?.valor ?? null,
  set: (k, valor) => poner.run(k, String(valor)),
};

export function transaccion(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (err) { db.exec('ROLLBACK'); throw err; }
}

// ---- Primera vez -----------------------------------------------------------------------------
if (!meta.get('epoca')) meta.set('epoca', randomBytes(8).toString('hex'));
if (!meta.get('v')) meta.set('v', 1);
if (!meta.get('vMinima')) meta.set('vMinima', 0);
export let codigoRecienCreado = null;
if (!meta.get('codigo')) {
  const palabras = ['tomate', 'limon', 'cereza', 'mango', 'melon', 'canela', 'naranja', 'aceite', 'lechuga', 'pepino'];
  const inicial = normalizarCodigo(config.codigo) || `${palabras[randomInt(palabras.length)]}${randomInt(1000, 9999)}`;
  meta.set('codigo', inicial);
  if (!config.codigo) codigoRecienCreado = inicial;
}

// ---- Código compartido y móviles -------------------------------------------------------------
export function normalizarCodigo(c) { return normalizar(c).replace(/ /g, ''); }
export function validarCodigo(c) {
  const n = normalizarCodigo(c);
  if (n.length < 6) return { error: 'El código necesita al menos 6 letras o números.' };
  if (n.length > 40) return { error: 'El código es demasiado largo.' };
  return { codigo: n };
}
const huella = (s) => createHash('sha256').update(s).digest();
export const codigoCorrecto = (c) => timingSafeEqual(huella(normalizarCodigo(c)), huella(meta.get('codigo')));

const porLlave = q('SELECT * FROM dispositivos WHERE llave = ?');
const verDisp = q('UPDATE dispositivos SET visto = ? WHERE id = ?');
export function crearDispositivo(nombre) {
  const llave = randomBytes(32).toString('base64url');
  const id = randomBytes(8).toString('hex'), ahora = Date.now();
  q('INSERT INTO dispositivos (id, llave, nombre, creado, visto) VALUES (?, ?, ?, ?, ?)').run(id, huella(llave).toString('hex'), nombre, ahora, ahora);
  return { id, llave };
}
export function dispositivoDeLlave(llave) {
  if (!llave) return null;
  const d = porLlave.get(huella(llave).toString('hex'));
  if (d && Date.now() - d.visto > 60_000) verDisp.run(Date.now(), d.id);
  return d ?? null;
}
export const dispositivos = () => q('SELECT * FROM dispositivos ORDER BY creado').all();
export const borrarDispositivo = (id) => q('DELETE FROM dispositivos WHERE id = ?').run(id).changes > 0;
export const renombrarDispositivo = (id, nombre) => q('UPDATE dispositivos SET nombre = ? WHERE id = ?').run(nombre, id);
export const guardarSuscripcion = (id, s) => q('UPDATE dispositivos SET suscripcion = ? WHERE id = ?').run(s ? JSON.stringify(s) : null, id);

// ---- Sincronización --------------------------------------------------------------------------
const COLORES = ['verde', 'azul', 'naranja', 'rojo', 'morado', 'turquesa', 'rosa', 'gris'];
const texto = (x, max) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : undefined);
const bit = (x) => (typeof x === 'boolean' ? Number(x) : undefined);
const ID = /^[\w-]{1,60}$/;

const itemDe = q('SELECT * FROM items WHERE id = ?');
const tiendaDe = q('SELECT * FROM tiendas WHERE id = ?');
const verHecha = q('SELECT 1 FROM hechas WHERE oid = ?');
const anotarHecha = q('INSERT INTO hechas VALUES (?, ?)');
const guardarItem = q(`INSERT INTO items VALUES (:id, :tienda, :nombre, :cantidad, :hecho, :borrado, :autor, :creado, :modificado, :v)
  ON CONFLICT(id) DO UPDATE SET tienda = :tienda, nombre = :nombre, cantidad = :cantidad, hecho = :hecho, borrado = :borrado, modificado = :modificado, v = :v`);
const guardarTienda = q(`INSERT INTO tiendas VALUES (:id, :nombre, :color, :orden, :borrado, :v)
  ON CONFLICT(id) DO UPDATE SET nombre = :nombre, color = :color, orden = :orden, borrado = :borrado, v = :v`);
const contar = q(`INSERT INTO historial VALUES (?, ?, ?, 1, ?, 0, ?)
  ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, veces = MAX(veces, 0) + 1, ultimo = excluded.ultimo, borrado = 0, v = excluded.v`);
const descontar = q('UPDATE historial SET veces = veces - 1, borrado = (veces <= 1), v = ? WHERE id = ?');
const claveHistorial = (i) => `${i.tienda}:${clave(i.nombre)}`.slice(0, 200);

/** Aplica los cambios de un móvil. Devuelve los ids de productos pedidos (nuevos o vueltos a pedir). */
export function aplicar(ops, disp) {
  return transaccion(() => {
    let v = Number(meta.get('v'));
    const pedidos = []; let cambios = 0;
    for (const op of ops) {
      if (!op || !ID.test(op.oid ?? '') || !ID.test(op.id ?? '') || typeof op.campos !== 'object' || !op.campos) continue;
      if (verHecha.get(op.oid)) continue; // reenviada tras un corte de conexión
      const c = op.campos, ahora = Date.now();
      if (op.tipo === 'item') {
        const a = itemDe.get(op.id);
        const nombre = texto(c.nombre, 80) || a?.nombre;
        if (!nombre || (a?.borrado && c.borrado !== false)) { anotarHecha.run(op.oid, ahora); continue; }
        const n = {
          id: op.id, nombre, tienda: ID.test(c.tienda ?? '') ? c.tienda : a?.tienda ?? CUALQUIERA,
          cantidad: texto(c.cantidad, 40) ?? a?.cantidad ?? '', hecho: bit(c.hecho) ?? a?.hecho ?? 0,
          borrado: bit(c.borrado) ?? a?.borrado ?? 0, autor: a?.autor ?? disp.nombre,
          creado: a?.creado ?? ahora + cambios / 1000, modificado: ahora, v: ++v,
        };
        n.creado = Math.round(n.creado);
        guardarItem.run(n);
        const pedido = !n.hecho && !n.borrado, estabaPedido = a && !a.hecho && !a.borrado;
        // Lo corregido o quitado nada más dictarlo no debe quedar aprendido con el nombre equivocado.
        const corregido = estabaPedido && pedido && claveHistorial(a) !== claveHistorial(n);
        const arrepentido = estabaPedido && n.borrado && ahora - a.creado < 600_000;
        if (corregido || arrepentido) descontar.run(++v, claveHistorial(a));
        if ((pedido && !estabaPedido) || corregido) contar.run(claveHistorial(n), n.nombre, n.tienda, ahora, ++v);
        if (pedido && !estabaPedido) pedidos.push(n.id);
      } else if (op.tipo === 'tienda' && op.id !== CUALQUIERA) {
        const a = tiendaDe.get(op.id);
        const nombre = texto(c.nombre, 40) || a?.nombre;
        if (!nombre) continue;
        guardarTienda.run({
          id: op.id, nombre, color: COLORES.includes(c.color) ? c.color : a?.color ?? colorDeTienda(nombre) ?? 'gris',
          orden: Number.isFinite(c.orden) ? c.orden : a?.orden ?? ahora, borrado: bit(c.borrado) ?? a?.borrado ?? 0, v: ++v,
        });
      } else continue;
      anotarHecha.run(op.oid, ahora);
      cambios++;
    }
    meta.set('v', v);
    return { pedidos, cambios, v };
  });
}

export function cambiosDesde(desde, epoca) {
  const v = Number(meta.get('v'));
  const completo = epoca !== meta.get('epoca') || !(desde >= Number(meta.get('vMinima'))) || desde > v;
  const d = completo ? -1 : desde;
  const filtro = completo ? 'AND borrado = 0' : '';
  return {
    v, epoca: meta.get('epoca'), completo,
    tiendas: q(`SELECT * FROM tiendas WHERE v > ? ${filtro}`).all(d),
    items: q(`SELECT * FROM items WHERE v > ? ${filtro}`).all(d),
    historial: q(`SELECT * FROM historial WHERE v > ? ${filtro} ORDER BY veces DESC, ultimo DESC LIMIT 400`).all(d),
  };
}

export const nombresTiendas = () => q('SELECT nombre FROM tiendas WHERE borrado = 0 ORDER BY orden').all().map((t) => t.nombre);
export const productosHabituales = () => q('SELECT nombre, MAX(veces) n FROM historial WHERE borrado = 0 GROUP BY nombre ORDER BY n DESC, ultimo DESC LIMIT 120').all().map((p) => p.nombre);
export function itemsPorId(ids) {
  return ids.map((id) => itemDe.get(id)).filter((i) => i && !i.borrado && !i.hecho)
    .map((i) => { const t = tiendaDe.get(i.tienda); return { ...i, nombreTienda: t && !t.borrado ? t.nombre : 'Cualquiera' }; });
}

/** Una vez al día: olvida lo borrado hace más de 60 días. */
export function limpiar() {
  transaccion(() => {
    const limite = Date.now() - 60 * 864e5;
    const viejo = q('SELECT MAX(v) v FROM items WHERE borrado = 1 AND modificado < ?').get(limite)?.v;
    if (viejo) {
      q('DELETE FROM items WHERE borrado = 1 AND modificado < ?').run(limite);
      meta.set('vMinima', Math.max(viejo, Number(meta.get('vMinima'))));
    }
    q('DELETE FROM hechas WHERE cuando < ?').run(limite);
  });
}
export const cerrar = () => db.close();
