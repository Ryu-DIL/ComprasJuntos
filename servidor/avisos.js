// Notificaciones push a los demás móviles, agrupadas para no mandar una por producto.
import * as webpush from 'web-push';
import { config } from './config.js';
import { dispositivos, guardarSuscripcion, itemsPorId, meta } from './base.js';

if (!meta.get('vapid')) meta.set('vapid', JSON.stringify(webpush.generateVAPIDKeys()));
const vapid = JSON.parse(meta.get('vapid'));
webpush.setVapidDetails(config.contacto, vapid.publicKey, vapid.privateKey);
export const clavePublica = vapid.publicKey;

export async function enviar(disp, mensaje) {
  if (!disp.suscripcion) return false;
  try {
    await webpush.sendNotification(JSON.parse(disp.suscripcion), JSON.stringify(mensaje), { TTL: 86400, urgency: 'high' });
    return true;
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) guardarSuscripcion(disp.id, null); // desinstalada o permiso quitado
    else console.error('[aviso]', disp.nombre, err.statusCode ?? '', err.body || err.message);
    return false;
  }
}

export function redactar(autor, items) {
  const n = items.length;
  const porTienda = new Map();
  for (const i of items) {
    const t = i.nombreTienda;
    porTienda.set(t, [...(porTienda.get(t) ?? []), i.nombre + (i.cantidad ? ` (${i.cantidad})` : '')]);
  }
  return {
    titulo: `${autor} ha añadido ${n === 1 ? '1 producto' : `${n} productos`}`,
    cuerpo: [...porTienda].map(([t, ps]) => `${t}: ${ps.slice(0, 8).join(', ')}${ps.length > 8 ? ` y ${ps.length - 8} más` : ''}`).join('\n'),
  };
}

const pendientes = new Map(); // id del móvil que añade → {ids, reloj, desde}
export function anotar(autor, ids) {
  if (!ids.length) return;
  const p = pendientes.get(autor.id) ?? { ids: new Set(), desde: Date.now() };
  ids.forEach((i) => p.ids.add(i));
  clearTimeout(p.reloj);
  const espera = Date.now() - p.desde > config.esperaAviso * 6 ? 0 : config.esperaAviso;
  p.reloj = setTimeout(() => soltar(autor), espera);
  pendientes.set(autor.id, p);
}

async function soltar(autor) {
  const p = pendientes.get(autor.id);
  pendientes.delete(autor.id);
  const items = itemsPorId([...p.ids]); // lo que se corrigió o borró mientras tanto ya sale bien
  if (!items.length) return;
  const todos = dispositivos();
  const nombre = todos.find((d) => d.id === autor.id)?.nombre ?? autor.nombre;
  const mensaje = redactar(nombre, items);
  await Promise.all(todos.filter((d) => d.id !== autor.id).map((d) => enviar(d, mensaje)));
}
