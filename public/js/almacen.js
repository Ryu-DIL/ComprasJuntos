// Datos de la lista en el móvil: funciona sin conexión y se pone al día con el servidor en cuanto puede.
import { clave, colorDeTienda, normalizar, CUALQUIERA } from './interprete.js';

const GUARDADO = 'cj-datos';
const VACIO = () => ({ v: -1, epoca: '', tiendas: {}, items: {}, historial: {}, cola: [] });
let d = VACIO();
try { d = { ...VACIO(), ...JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') }; } catch { /* se vuelve a bajar */ }

const oyentes = new Set();
export const alCambiar = (fn) => oyentes.add(fn);
const avisar = (motivo) => oyentes.forEach((fn) => fn(motivo));
let avisado = false; // varios cambios seguidos se pintan una sola vez
const avisarLocal = () => { if (!avisado) { avisado = true; queueMicrotask(() => { avisado = false; avisar('local'); }); } };
function guardar() { try { localStorage.setItem(GUARDADO, JSON.stringify(d)); } catch { /* memoria llena: sigue en marcha */ } }

export const estado = { conectado: true, fuera: false };
export const pendientesDeEnviar = () => d.cola.length;

// ---- Lo que se ve = lo confirmado por el servidor + lo que aún está en cola ----------------------
let memo = null;
function aplicarOp(v, op) {
  const t = op.tipo === 'item' ? v.items : v.tiendas;
  t[op.id] = { ...(t[op.id] ?? { id: op.id, hecho: 0, borrado: 0, cantidad: '', creado: op.cuando, orden: op.cuando }), ...op.campos, modificado: op.cuando };
}
export function vista() {
  if (memo) return memo;
  const v = { tiendas: { ...d.tiendas }, items: { ...d.items }, historial: { ...d.historial } };
  d.cola.forEach((op) => aplicarOp(v, op));
  v.listaTiendas = Object.values(v.tiendas).filter((t) => !t.borrado).sort((a, b) => a.orden - b.orden);
  v.porId = new Map(v.listaTiendas.map((t) => [t.id, t]));
  v.lista = Object.values(v.items).filter((i) => !i.borrado).map((i) => (v.porId.has(i.tienda) ? i : { ...i, tienda: CUALQUIERA }));
  return (memo = v);
}

let turno = 0;
export function cambiar(tipo, id, campos) {
  d.cola.push({ oid: crypto.randomUUID(), tipo, id, campos, cuando: Date.now() + (turno = (turno + 1) % 1000) / 1000 });
  memo = null; guardar(); avisarLocal(); pronto();
}

let reloj;
function pronto() { clearTimeout(reloj); reloj = setTimeout(sincronizar, 60); }

let enCurso = false, otraVez = false, espera = 2000;
export async function sincronizar() {
  if (estado.fuera) return;
  if (enCurso) { otraVez = true; return; }
  enCurso = true;
  const envio = d.cola.slice(0, 500);
  try {
    const r = await fetch('/api/sync', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ desde: d.v, epoca: d.epoca, ops: envio.map(({ oid, tipo, id, campos }) => ({ oid, tipo, id, campos })) }),
    });
    if (r.status === 401) { estado.fuera = true; avisar('fuera'); return; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j.completo) { d.tiendas = {}; d.items = {}; d.historial = {}; }
    for (const k of ['tiendas', 'items', 'historial']) for (const f of j[k]) { if (f.borrado) delete d[k][f.id]; else d[k][f.id] = f; }
    const enviados = new Set(envio.map((o) => o.oid));
    d.cola = d.cola.filter((o) => !enviados.has(o.oid));
    d.v = j.v; d.epoca = j.epoca;
    memo = null; guardar();
    espera = 2000; estado.conectado = true;
    avisar('servidor');
  } catch {
    estado.conectado = false; avisar('conexion');
    clearTimeout(reloj); reloj = setTimeout(sincronizar, espera); espera = Math.min(espera * 1.8, 60000);
  } finally {
    enCurso = false;
    if (otraVez || (estado.conectado && d.cola.length)) { otraVez = false; pronto(); }
  }
}

let fuente = null;
export function conectar() {
  estado.fuera = false;
  sincronizar();
  if (fuente && fuente.readyState !== 2) return;
  fuente = new EventSource('/api/eventos');
  fuente.addEventListener('cambio', (e) => { if (JSON.parse(e.data).v > d.v || !estado.conectado) sincronizar(); });
}
export function olvidarTodo() { fuente?.close(); fuente = null; d = VACIO(); memo = null; localStorage.removeItem(GUARDADO); }
addEventListener('online', () => { espera = 2000; if (fuente) conectar(); });
addEventListener('offline', () => { estado.conectado = false; avisar('conexion'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && fuente) { espera = 2000; conectar(); } });

// ---- Acciones ------------------------------------------------------------------------------------
const COLORES = ['verde', 'azul', 'naranja', 'rojo', 'morado', 'turquesa', 'rosa'];

export function asegurarTienda(nombre, color) {
  const v = vista(), n = normalizar(nombre);
  const ya = v.listaTiendas.find((t) => normalizar(t.nombre) === n);
  if (ya) return ya.id;
  let id = 't-' + n.replace(/ñ/g, 'n').replace(/[^a-z0-9]+/g, '-').slice(0, 40); // mismo nombre = misma tienda en los dos móviles
  if (id === 't-') id += crypto.randomUUID().slice(0, 8);
  if (v.tiendas[id] && !v.tiendas[id].borrado) id += '-' + crypto.randomUUID().slice(0, 4);
  const usados = v.listaTiendas.map((t) => t.color);
  const propio = colorDeTienda(nombre);
  const elegido = color ?? (propio && !usados.includes(propio) ? propio : COLORES.find((c) => !usados.includes(c)) ?? propio ?? 'azul');
  cambiar('tienda', id, { nombre: nombre.trim(), color: elegido, orden: Date.now(), borrado: false });
  return id;
}

/** Añade lo entendido. Si algo ya estaba en ese supermercado, lo vuelve a pedir en vez de repetirlo. */
export function anadir(grupos, porDefecto = CUALQUIERA) {
  const hechos = [];
  for (const g of grupos) {
    const tienda = g.tienda ? asegurarTienda(g.tienda) : porDefecto;
    for (const p of g.productos) {
      const k = clave(p.nombre);
      const ya = vista().lista.find((i) => i.tienda === tienda && clave(i.nombre) === k);
      if (ya) {
        hechos.push({ id: ya.id, antes: { hecho: Boolean(ya.hecho), cantidad: ya.cantidad, nombre: ya.nombre, tienda: ya.tienda }, estaba: !ya.hecho });
        cambiar('item', ya.id, { hecho: false, ...(p.cantidad && { cantidad: p.cantidad }) });
      } else {
        const id = crypto.randomUUID();
        cambiar('item', id, { nombre: p.nombre, cantidad: p.cantidad ?? '', tienda, hecho: false, borrado: false });
        hechos.push({ id, antes: null, estaba: false });
      }
    }
  }
  return hechos;
}
export function deshacerAnadido(hechos) {
  for (const h of hechos) cambiar('item', h.id, h.antes ?? { borrado: true });
}

/** Productos habituales de un supermercado (o de todos) que ahora mismo no están pedidos. */
export function habituales(tienda, filtro = '') {
  const v = vista(), f = normalizar(filtro);
  const pedidos = new Set(v.lista.filter((i) => !i.hecho && (!tienda || i.tienda === tienda)).map((i) => clave(i.nombre)));
  const vistos = new Set();
  return Object.values(v.historial)
    .filter((x) => (!tienda || x.tienda === tienda) && (!f || normalizar(x.nombre).includes(f)))
    .sort((a, b) => b.veces - a.veces || b.ultimo - a.ultimo)
    .filter((x) => { const k = clave(x.nombre); if (pedidos.has(k) || vistos.has(k)) return false; vistos.add(k); return true; });
}
