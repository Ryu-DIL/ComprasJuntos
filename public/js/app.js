import * as datos from './almacen.js';
import { interpretar, mayuscula, clave, CUALQUIERA } from './interprete.js';
import { grabar, dictar, hayDictado, hayGrabacion } from './voz.js';

// ---- Piezas pequeñas -----------------------------------------------------------------------------
const $ = (s, en = document) => en.querySelector(s);
function h(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const TRAZOS = {
  ajustes: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5', teclado: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10M18.5 10h.01',
  mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', cerrar: 'M6 6l12 12M18 6L6 18', hecho: 'M5 12.5l4.5 4.5L19 7.5', arriba: 'M12 19V5M6 11l6-6 6 6',
  papelera: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', campana: 'M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4', lapiz: 'M4 20l1-4L16 5l3 3L8 19z',
};
const icono = (n) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icono');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', TRAZOS[n]); s.append(p);
  return s;
};
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const pref = {
  get: (k, x = null) => { try { return JSON.parse(localStorage.getItem('cj-' + k)) ?? x; } catch { return x; } },
  set: (k, v) => { try { localStorage.setItem('cj-' + k, JSON.stringify(v)); } catch { /* sin memoria */ } },
};
const instalada = () => matchMedia('(display-mode: standalone)').matches;

async function pedir(ruta, cuerpo, opciones = {}) {
  let r;
  try {
    r = await fetch(ruta, {
      method: cuerpo === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(opciones.plazo ?? 15000),
      ...(cuerpo instanceof Blob ? { body: cuerpo, headers: { 'content-type': cuerpo.type } }
        : cuerpo !== undefined && { body: JSON.stringify(cuerpo), headers: { 'content-type': 'application/json' } }),
    });
  } catch { throw Object.assign(new Error('No hay conexión con el servidor. Comprueba internet y prueba otra vez.'), { red: true }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error ?? 'El servidor no responde. Prueba dentro de un momento.'), { estado: r.status, ...j });
  return j;
}

let relojTostada;
function tostada(texto, accion, alPulsar) {
  const t = $('#tostada');
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(t); // por encima de la hoja abierta
  t.replaceChildren(h('p', {}, texto), accion ? h('button', { type: 'button', onclick: () => { t.classList.remove('ver'); alPulsar(); } }, accion) : '');
  t.classList.add('ver');
  clearTimeout(relojTostada);
  relojTostada = setTimeout(() => t.classList.remove('ver'), accion ? 7000 : 3800);
}

/** Hoja que sube desde abajo. Se cierra con el botón atrás del móvil o tocando fuera. */
function hoja(clase, contenido, alCerrar) {
  const d = h('dialog', { class: 'hoja ' + clase }, contenido);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { if (d.contains($('#tostada'))) document.body.append($('#tostada')); d.remove(); alCerrar?.(); });
  $('#hojas').append(d);
  d.showModal();
  return d;
}
const cabecera = (titulo, d) => h('header', { class: 'hoja-cab' }, h('h2', {}, titulo),
  h('button', { type: 'button', class: 'redondo', 'aria-label': 'Cerrar', onclick: () => d().close() }, icono('cerrar')));

// Código de barras: en reposo es un dibujo; al escuchar, cada barra es un instante de voz.
const PATRON = '3121132112312113211231121321123113211213211231';
const barras = () => h('span', { class: 'barras', 'aria-hidden': 'true' }, [...PATRON].map((a) => h('i', { class: 'b' + a })));
function moverBarras(caja, niveles) {
  const bs = caja.children;
  for (let i = 0; i < bs.length; i++) bs[i].style.transform = `scaleY(${(0.12 + 0.88 * (niveles[i] ?? 0)).toFixed(3)})`;
}

// ---- Estado de pantalla --------------------------------------------------------------------------
let ficha = pref.get('ficha');
let filtro = 'todo';
const recien = new Set(); // recién tachados: se quedan en su sitio para que la lista no salte bajo el dedo
let relojRecien, avisoInstalar = null;
const nombreTienda = (id) => (id === CUALQUIERA ? 'Cualquiera' : datos.vista().porId.get(id)?.nombre ?? 'Cualquiera');
const colorTienda = (id) => (id === CUALQUIERA ? 'gris' : datos.vista().porId.get(id)?.color ?? 'gris');

// ---- Entrar --------------------------------------------------------------------------------------
function pintarEntrada() {
  const error = h('p', { class: 'error', role: 'alert' });
  const codigo = h('input', { id: 'codigo', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'next', required: true });
  const nombre = h('input', { id: 'nombre', autocomplete: 'off', maxlength: '24', enterkeyhint: 'go', required: true });
  const boton = h('button', { class: 'principal' }, 'Entrar en la lista');
  const form = h('form', {
    novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault(); error.textContent = '';
      if (!codigo.value.trim()) { error.textContent = 'Escribe el código compartido.'; return codigo.focus(); }
      if (!nombre.value.trim()) { error.textContent = 'Escribe tu nombre o toca uno.'; return nombre.focus(); }
      boton.disabled = true;
      try { fijarFicha(await pedir('/api/entrar', { codigo: codigo.value, nombre: nombre.value })); datos.conectar(); pintarLista(); }
      catch (err) { error.textContent = err.message; boton.disabled = false; }
    },
  },
  h('label', { for: 'codigo' }, 'Código compartido'), codigo,
  h('p', { class: 'ayuda' }, 'Es el mismo en los dos móviles y solo se pone esta vez.'),
  h('label', { for: 'nombre' }, '¿Quién eres?'), nombre,
  h('div', { class: 'fichas' }, ['Papá', 'Mamá'].map((n) => h('button', { type: 'button', onclick: () => { nombre.value = n; } }, n))),
  error, boton);
  $('#app').replaceChildren(h('main', { class: 'entrada' }, h('div', { class: 'etiqueta' }, h('h1', {}, 'ComprasJuntos'), barras()), form));
}
function fijarFicha(f) { ficha = f; pref.set('ficha', f); }

// ---- Lista ---------------------------------------------------------------------------------------
// Si llega un cambio con el dedo puesto en la pantalla, se espera a que lo levante: así no se pierde el toque.
let dedo = false, repintar = false;
addEventListener('pointerdown', () => { dedo = true; }, true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { dedo = false; if (repintar) setTimeout(() => { if (repintar && ficha) pintarLista(); }, 60); }, true);

/** Cambia el contenido solo si es distinto del que ya se ve. */
function poner(caja, hijos) {
  const nuevo = h(caja.tagName, {}, hijos);
  if (nuevo.innerHTML !== caja.innerHTML) caja.replaceChildren(...nuevo.childNodes);
}

function pintarLista() {
  if (dedo) { repintar = true; return; }
  repintar = false;
  if (!$('#lista')) {
    $('#app').replaceChildren(
      h('header', { class: 'cab' },
        h('h1', {}, 'ComprasJuntos'),
        h('button', { type: 'button', class: 'redondo', 'aria-label': 'Ajustes', onclick: abrirAjustes }, icono('ajustes'))),
      h('div', { class: 'fijo' }, h('nav', { id: 'filtros', 'aria-label': 'Supermercados' }), h('p', { id: 'conexion', role: 'status' })),
      h('main', { id: 'lista' }),
      h('footer', { class: 'pie' },
        h('button', { type: 'button', class: 'hablar', id: 'hablar', onclick: () => escuchar() }, h('span', { class: 'hablar-txt' }, 'Toca y di qué falta'), barras()),
        h('button', { type: 'button', class: 'escribir', 'aria-label': 'Añadir escribiendo', onclick: () => abrirEscribir() }, icono('teclado'))));
  }
  const v = datos.vista();
  if (filtro !== 'todo' && filtro !== CUALQUIERA && !v.porId.has(filtro)) filtro = 'todo';
  const de = (id) => v.lista.filter((i) => i.tienda === id);
  const faltan = (id) => (id === 'todo' ? v.lista : de(id)).filter((i) => !i.hecho).length;

  const ficha1 = (id, texto) => h('button', {
    type: 'button', class: 'filtro', 'data-color': id === 'todo' ? undefined : colorTienda(id), 'aria-pressed': String(filtro === id), 'data-id': id,
    onclick: () => { filtro = id; recien.clear(); pintarLista(); scrollTo(0, 0); $(`#filtros [data-id="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }); },
  }, texto, faltan(id) ? h('b', {}, String(faltan(id))) : '');
  const nav = $('#filtros'), corrido = nav.scrollLeft;
  poner(nav, [ficha1('todo', 'Todo'), ...v.listaTiendas.map((t) => ficha1(t.id, t.nombre)), (de(CUALQUIERA).length || filtro === CUALQUIERA) && ficha1(CUALQUIERA, 'Cualquiera')]);
  nav.scrollLeft = corrido;
  nav.hidden = !v.listaTiendas.length;

  const ids = [...v.listaTiendas.map((t) => t.id), CUALQUIERA].filter((id) => (filtro === 'todo' ? de(id).length : id === filtro));
  const foco = document.activeElement?.dataset?.foco;
  poner($('#lista'), [...tarjetasInicio(), ...(ids.length ? ids.map((id) => balda(id, de(id))) : [vacia()])]);
  if (foco) $(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  pintarConexion();
}

function pintarConexion() {
  const c = $('#conexion'); if (!c) return;
  const n = datos.pendientesDeEnviar();
  c.textContent = datos.estado.conectado ? '' : n ? `Sin conexión. ${plural(n, 'cambio guardado aquí', 'cambios guardados aquí')}, se enviará${n === 1 ? '' : 'n'} al volver.` : 'Sin conexión. Puedes seguir usando la lista.';
}

const vacia = () => h('section', { class: 'vacia' }, h('h2', {}, 'No falta nada'),
  h('p', {}, 'Toca la etiqueta amarilla y di el supermercado y lo que hace falta. Por ejemplo:'),
  h('blockquote', {}, 'Del Consum, vino y queso. Del Mercadona, dos litros de leche.'));

function balda(id, items) {
  const orden = (a, b) => a.creado - b.creado;
  const arriba = items.filter((i) => !i.hecho || recien.has(i.id)).sort(orden);
  const abajo = items.filter((i) => i.hecho && !recien.has(i.id)).sort((a, b) => b.modificado - a.modificado);
  const n = items.filter((i) => !i.hecho).length;
  return h('section', { class: 'balda', 'data-id': id, 'data-color': colorTienda(id), 'aria-label': nombreTienda(id) },
    h('h2', {}, h('span', {}, nombreTienda(id)), h('small', {}, n ? plural(n, 'por comprar', 'por comprar') : items.length ? 'Todo comprado' : '')),
    h('ul', {}, arriba.map(fila), abajo.map(fila)),
    h('div', { class: 'balda-pie' },
      h('button', { type: 'button', onclick: () => abrirEscribir(id) }, icono('mas'), 'Añadir'),
      items.some((i) => i.hecho) && h('button', { type: 'button', onclick: () => limpiar(id) }, 'Quitar lo tachado')));
}

function fila(i) {
  return h('li', { class: i.hecho ? 'hecho' : '' },
    h('button', {
      type: 'button', class: 'marca', role: 'checkbox', 'aria-checked': String(Boolean(i.hecho)), 'data-foco': 'm' + i.id,
      'aria-label': `${i.nombre}${i.cantidad ? ', ' + i.cantidad : ''}`,
      onclick: () => {
        const hecho = !i.hecho;
        if (hecho) recien.add(i.id); else recien.delete(i.id);
        clearTimeout(relojRecien);
        relojRecien = setTimeout(() => { if (recien.size && !document.querySelector('dialog[open]')) { recien.clear(); pintarLista(); } }, 9000);
        navigator.vibrate?.(12);
        datos.cambiar('item', i.id, { hecho });
      },
    }, h('span', { class: 'caja' }, icono('hecho')), h('span', { class: 'nombre' }, i.nombre), i.cantidad ? h('span', { class: 'cantidad' }, i.cantidad) : ''),
    h('button', { type: 'button', class: 'editar', 'aria-label': `Cambiar ${i.nombre}`, onclick: () => abrirEditar(i.id) }, icono('lapiz')));
}

function limpiar(id) {
  const quitar = datos.vista().lista.filter((i) => i.tienda === id && i.hecho);
  quitar.forEach((i) => datos.cambiar('item', i.id, { borrado: true }));
  tostada(`${plural(quitar.length, 'producto quitado', 'productos quitados')} de ${nombreTienda(id)}`, 'Deshacer', () => quitar.forEach((i) => datos.cambiar('item', i.id, { borrado: false })));
}

// ---- Avisos e instalación ------------------------------------------------------------------------
function tarjetasInicio() {
  const t = [];
  if (avisoInstalar && !instalada() && !pref.get('noInstalar')) t.push(tarjeta('Pon ComprasJuntos junto a tus otras aplicaciones para abrirla de un toque.', 'Instalar', async () => {
    avisoInstalar.prompt(); await avisoInstalar.userChoice; avisoInstalar = null; pintarLista();
  }, 'noInstalar'));
  if (ficha && 'Notification' in window && 'PushManager' in window && !ficha.yo.avisos && Notification.permission !== 'denied' && !pref.get('noAvisos')) {
    t.push(tarjeta('Entérate cuando la otra persona añada algo a la lista.', 'Activar avisos', () => activarAvisos().then(() => tostada('Avisos activados')).catch((e) => tostada(e.message)), 'noAvisos'));
  }
  return t;
}
const tarjeta = (texto, accion, alPulsar, olvidar) => h('aside', { class: 'sugerencia' }, h('p', {}, texto),
  h('div', {}, h('button', { type: 'button', class: 'principal', onclick: alPulsar }, accion),
    h('button', { type: 'button', class: 'suave', onclick: () => { pref.set(olvidar, true); pintarLista(); } }, 'Ahora no')));

const aBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function activarAvisos() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('El móvil no ha dado permiso para los avisos. Actívalo en Ajustes del móvil, Aplicaciones, ComprasJuntos, Notificaciones.');
  const reg = await navigator.serviceWorker.ready;
  const opciones = { userVisibleOnly: true, applicationServerKey: aBytes(ficha.clavePublica) };
  let s;
  try { s = await reg.pushManager.subscribe(opciones); }
  catch { await (await reg.pushManager.getSubscription())?.unsubscribe(); s = await reg.pushManager.subscribe(opciones); } // clave antigua
  await pedir('/api/suscripcion', { suscripcion: s.toJSON() });
  await traerFicha(); pintarLista();
}
async function desactivarAvisos() {
  await pedir('/api/suscripcion', { suscripcion: null });
  await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
  await traerFicha(); pintarLista();
}
async function traerFicha() {
  try { fijarFicha(await pedir('/api/yo')); return true; } catch (e) { if (e.entrar) salirAEntrada(); return false; }
}
function salirAEntrada() {
  datos.olvidarTodo(); localStorage.removeItem('cj-ficha'); ficha = null; filtro = 'todo';
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  pintarEntrada();
}

// ---- Hablar --------------------------------------------------------------------------------------
let escuchando = false, iaCaida = 0;
const usarIA = () => ficha?.ia && hayGrabacion && pref.get('voz', 'auto') === 'auto' && !(hayDictado && Date.now() - iaCaida < 600000);

async function escuchar() {
  if (escuchando) return;
  if (!navigator.onLine) return tostada('Sin conexión no puedo entender la voz.', 'Escribir', () => abrirEscribir());
  if (!usarIA() && !hayDictado) return tostada('Este navegador no sabe escuchar. Instala la aplicación desde Chrome.', 'Escribir', () => abrirEscribir());
  escuchando = true;
  let sesion = null, cerrada = false;
  const titulo = h('h2', { 'aria-live': 'polite' }, 'Te escucho');
  const texto = h('p', { class: 'dicho' }, 'Di el supermercado y luego lo que hace falta.');
  const bs = barras();
  const listo = h('button', { type: 'button', class: 'principal', onclick: () => sesion?.terminar() }, 'Listo');
  const cancelar = h('button', { type: 'button', class: 'suave', onclick: () => d.close() }, 'Cancelar');
  const acciones = h('div', { class: 'acciones' }, cancelar, listo);
  const d = hoja('voz', [titulo, bs, texto, acciones], () => { cerrada = true; escuchando = false; sesion?.cancelar(); });
  const niveles = Array(PATRON.length).fill(0);
  let techo = 0, vuelta = 0;
  const latido = () => {
    if (cerrada || !bs.isConnected) return;
    if (++vuelta % 3 === 0) { niveles.push(techo); niveles.shift(); techo *= 0.6; moverBarras(bs, niveles); }
    requestAnimationFrame(latido);
  };
  latido();
  const problema = (t, detalle, otra = 'Hablar otra vez') => {
    bs.remove(); titulo.textContent = t; texto.textContent = detalle; texto.classList.remove('vivo');
    acciones.replaceChildren(h('button', { type: 'button', class: 'suave', onclick: () => { d.close(); abrirEscribir(); } }, 'Escribir'),
      h('button', { type: 'button', class: 'principal', onclick: () => { d.close(); setTimeout(escuchar, 50); } }, otra));
  };
  const al = { nivel: (n) => { techo = Math.max(techo, n); }, texto: (t) => { if (t) { texto.textContent = mayuscula(t); texto.classList.add('vivo'); } } };

  try {
    const conIA = usarIA();
    const s = conIA ? await grabar(al) : dictar(al);
    if (cerrada) return s.cancelar();
    sesion = s;
    const r = await sesion.fin;
    sesion = null;
    if (cerrada || r.cancelado) return;
    if (r.error) return problemaVoz(r.error, problema);
    if (r.nada) return problema('No te he oído', 'Acércate un poco el móvil y prueba otra vez.');
    titulo.textContent = 'Apuntando';
    d.classList.add('pensando'); acciones.replaceChildren(cancelar);
    if (conIA) texto.textContent = 'Un momento, estoy separando los productos.';
    let res;
    try { res = await enviarVoz(r, () => cerrada); }
    catch (err) {
      if (cerrada) return;
      if (err.sinIA) { iaCaida = Date.now(); return problema('No lo he podido entender', hayDictado ? 'La inteligencia artificial no responde. Dilo otra vez y usaré el dictado del móvil.' : err.message); }
      if (err.red && r.audio) {
        problema('Se ha cortado la conexión', 'Lo que has dicho sigue aquí.', 'Reintentar');
        acciones.lastChild.replaceWith(h('button', { type: 'button', class: 'principal', onclick: () => { d.close(); reintentar(r); } }, 'Reintentar'));
        return;
      }
      return problema('No lo he podido entender', err.message);
    }
    if (cerrada) return;
    if (!res.grupos.length) return problema('No he reconocido ningún producto', res.texto ? `He oído: «${res.texto}»` : 'Prueba a decirlo un poco más despacio.');
    d.close();
    apuntar(res);
  } catch (err) {
    problemaVoz(err.name === 'NotAllowedError' ? 'not-allowed' : err.name, problema);
  }
}
function problemaVoz(error, problema) {
  if (['not-allowed', 'service-not-allowed'].includes(error)) return problema('Falta el permiso del micrófono', 'En el móvil: Ajustes, Aplicaciones, ComprasJuntos (o Chrome), Permisos, Micrófono, Permitir.');
  if (error === 'network') return problema('Se ha cortado la conexión', 'El dictado necesita internet.');
  problema('El micrófono no responde', 'Cierra otras aplicaciones que lo estén usando y prueba otra vez.');
}
async function enviarVoz(r) {
  if (r.audio) return pedir('/api/entender', r.audio, { plazo: 50000 });
  try { return await pedir('/api/entender', { texto: r.texto }, { plazo: 45000 }); }
  catch (e) { if (e.estado === 401) throw e; return { texto: r.texto, grupos: interpretar(r.texto, datos.vista().listaTiendas.map((t) => t.nombre)) }; }
}
async function reintentar(r) {
  tostada('Enviando lo que has dicho');
  try { const res = await enviarVoz(r); if (res.grupos.length) apuntar(res); else tostada('No he reconocido ningún producto.', 'Hablar', escuchar); }
  catch { tostada('Sigue sin haber conexión.', 'Reintentar', () => reintentar(r)); }
}

/** Añade lo entendido y abre la hoja para revisarlo. */
function apuntar({ grupos, texto }) {
  navigator.vibrate?.([20, 40, 20]);
  const hechos = datos.anadir(grupos);
  filtro = 'todo'; pintarLista();
  revisar(hechos, texto);
}

function selectorTienda(actual, alElegir) {
  const s = h('select', { 'aria-label': 'Supermercado', onchange: () => {
    if (s.value !== '+') { alElegir(s.value); return; }
    s.value = actual;
    pedirTienda((id) => { s.insertBefore(h('option', { value: id }, nombreTienda(id)), s.lastChild); s.value = id; alElegir(id); });
  } }, datos.vista().listaTiendas.map((t) => h('option', { value: t.id }, t.nombre)), h('option', { value: CUALQUIERA }, 'Cualquiera'), h('option', { value: '+' }, 'Otro supermercado…'));
  s.value = actual;
  return s;
}

function revisar(hechos, texto) {
  let d;
  const cuerpo = h('div', { class: 'revisar-lista' });
  const pintar = () => {
    const v = datos.vista();
    const filas = hechos.map((x) => ({ ...x, i: v.items[x.id] })).filter((x) => x.i && !x.i.borrado);
    if (!filas.length) return d?.close();
    const ids = [...new Set(filas.map((x) => x.i.tienda))];
    cuerpo.replaceChildren(...ids.map((t) => h('section', { 'data-color': colorTienda(t) }, h('h3', {}, nombreTienda(t)),
      filas.filter((x) => x.i.tienda === t).map(({ i, estaba }) => h('div', { class: 'revisar-fila' },
        h('input', { class: 'r-nombre', value: i.nombre, 'aria-label': 'Producto', enterkeyhint: 'done', autocomplete: 'off', onkeydown: soltarConIntro,
          onchange: (e) => { const n = e.target.value.trim(); if (n) datos.cambiar('item', i.id, { nombre: mayuscula(n) }); else e.target.value = i.nombre; } }),
        h('input', { class: 'r-cantidad', value: i.cantidad, placeholder: 'Cantidad', 'aria-label': `Cantidad de ${i.nombre}`, enterkeyhint: 'done', autocomplete: 'off', onkeydown: soltarConIntro,
          onchange: (e) => datos.cambiar('item', i.id, { cantidad: e.target.value.trim() }) }),
        selectorTienda(i.tienda, (id) => { datos.cambiar('item', i.id, { tienda: id }); pintar(); }),
        h('button', { type: 'button', class: 'redondo', 'aria-label': `Quitar ${i.nombre}`, onclick: () => { datos.deshacerAnadido(hechos.filter((x) => x.id === i.id)); hechos = hechos.filter((x) => x.id !== i.id); pintar(); } }, icono('cerrar')),
        estaba && h('p', { class: 'ayuda' }, 'Ya estaba en la lista.'))))));
  };
  pintar();
  d = hoja('revisar', [
    cabecera(`He apuntado ${plural(hechos.length, 'producto', 'productos')}`, () => d),
    texto && h('p', { class: 'ayuda' }, `Has dicho: «${texto}»`),
    h('p', { class: 'ayuda' }, 'Toca lo que esté mal para cambiarlo.'),
    cuerpo,
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'suave', onclick: () => { datos.deshacerAnadido(hechos); d.close(); tostada('No se ha añadido nada'); } }, 'Quitar todo'),
      h('button', { type: 'button', class: 'principal', autofocus: true, onclick: () => d.close() }, 'Está bien')),
  ]);
}
const soltarConIntro = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };

// ---- Escribir ------------------------------------------------------------------------------------
function abrirEscribir(tienda = filtro === 'todo' ? CUALQUIERA : filtro) {
  let d;
  const campo = h('input', { id: 'nuevo', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Huevos, 2 litros de leche…', autofocus: true, oninput: () => sugerir() });
  const sugerencias = h('div', { class: 'fichas' });
  const sugerir = () => {
    const l = datos.habituales(tienda === CUALQUIERA ? null : tienda, campo.value.split(/[,;]/).at(-1)).slice(0, 12);
    sugerencias.replaceChildren(...l.map((x) => h('button', { type: 'button', onclick: () => { datos.anadir([{ tienda: null, productos: [{ nombre: x.nombre, cantidad: '' }] }], tienda); tostada(`${x.nombre} en ${nombreTienda(tienda)}`); campo.value = ''; sugerir(); } }, x.nombre)));
    titulo.hidden = !l.length;
  };
  const titulo = h('p', { class: 'ayuda' }, 'Lo que soléis comprar');
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const grupos = interpretar(campo.value, datos.vista().listaTiendas.map((t) => t.nombre));
      if (!grupos.length) { if (campo.value.trim()) tostada('Escribe un producto.'); return campo.focus(); }
      const hechos = datos.anadir(grupos, tienda);
      tostada(hechos.length === 1 ? `${datos.vista().items[hechos[0].id].nombre} en ${nombreTienda(datos.vista().items[hechos[0].id].tienda)}` : `${hechos.length} productos añadidos`, 'Deshacer', () => datos.deshacerAnadido(hechos));
      campo.value = ''; campo.focus(); sugerir();
    },
  },
  h('label', { for: 'nuevo' }, 'Qué hace falta'), campo,
  h('label', {}, 'Dónde', selectorTienda(tienda, (id) => { tienda = id; sugerir(); })),
  titulo, sugerencias,
  h('div', { class: 'acciones' }, h('button', { class: 'principal' }, 'Añadir')));
  d = hoja('escribir-hoja', [cabecera('Añadir escribiendo', () => d), form]);
  sugerir(); campo.focus();
}

/** «2 litros» +1 → «3 litros»; vacío +1 → «2». */
export function ajustar(texto, paso) {
  const m = texto.trim().match(/^(\d+(?:[.,]\d+)?)(.*)$/s);
  if (!texto.trim()) return paso > 0 ? '2' : '';
  if (!m) return texto;
  const n = Math.max(0, parseFloat(m[1].replace(',', '.')) + paso);
  if (n <= 0) return '';
  let resto = m[2];
  if (n === 1) resto = resto.replace(/^(\s*\p{L}+?)(ones|es|s)(?=\s|$)/u, (t, a, f) => (f === 'ones' ? a + 'ón' : f === 'es' && !/(unidad|cart)$/.test(a) ? a + 'e' : a));
  else if (n === 2 && paso > 0) resto = resto.replace(/^(\s*)(litro|kilo|gramo|docena|paquete|bote|lata|botella|brik|bolsa|barra|caja|bandeja|tarro|garrafa|pack|manojo|pieza|sobre|tarrina)(?=\s|$)/u, '$1$2s');
  return String(n).replace('.', ',') + resto;
}

function abrirEditar(id) {
  const i = datos.vista().items[id]; if (!i) return;
  let d, tienda = datos.vista().lista.find((x) => x.id === id)?.tienda ?? CUALQUIERA;
  const nombre = h('input', { id: 'e-nombre', value: i.nombre, autocomplete: 'off', enterkeyhint: 'done' });
  const cantidad = h('input', { id: 'e-cantidad', value: i.cantidad, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Por ejemplo, 2 litros' });
  const paso = (n, txt, ic) => h('button', { type: 'button', class: 'redondo', 'aria-label': txt, onclick: () => { cantidad.value = ajustar(cantidad.value, n); } }, icono(ic));
  d = hoja('editar-hoja', [cabecera('Cambiar producto', () => d), h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      if (!nombre.value.trim()) return nombre.focus();
      datos.cambiar('item', id, { nombre: mayuscula(nombre.value.trim()), cantidad: cantidad.value.trim(), tienda });
      d.close();
    },
  },
  h('label', { for: 'e-nombre' }, 'Producto'), nombre,
  h('label', { for: 'e-cantidad' }, 'Cantidad'), h('div', { class: 'pasos' }, paso(-1, 'Uno menos', 'menos'), cantidad, paso(1, 'Uno más', 'mas')),
  h('label', {}, 'Dónde', selectorTienda(tienda, (t) => { tienda = t; })),
  h('div', { class: 'acciones' },
    h('button', { type: 'button', class: 'suave', onclick: () => {
      datos.cambiar('item', id, { borrado: true }); d.close(); tostada(`${i.nombre} borrado`, 'Deshacer', () => datos.cambiar('item', id, { borrado: false }));
    } }, 'Borrar'),
    h('button', { class: 'principal' }, 'Guardar')))]);
}

// ---- Supermercados -------------------------------------------------------------------------------
const COLORES = ['verde', 'azul', 'naranja', 'rojo', 'morado', 'turquesa', 'rosa'];
function pedirTienda(alCrear, id = null) {
  const t = id ? datos.vista().porId.get(id) : null;
  let d, color = t?.color ?? null;
  const nombre = h('input', { id: 't-nombre', value: t?.nombre ?? '', maxlength: '40', autocomplete: 'off', enterkeyhint: 'done' });
  const paleta = h('div', { class: 'paleta', role: 'group', 'aria-label': 'Color' });
  const pintar = () => paleta.replaceChildren(...COLORES.map((c) => h('button', { type: 'button', 'data-color': c, 'aria-label': mayuscula(c), 'aria-pressed': String(c === color), onclick: () => { color = c; pintar(); } })));
  pintar();
  d = hoja('tienda-hoja', [cabecera(t ? 'Cambiar supermercado' : 'Nuevo supermercado', () => d), h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const n = mayuscula(nombre.value.trim()); if (!n) return nombre.focus();
      let nuevo = id;
      if (t) datos.cambiar('tienda', id, { nombre: n, ...(color && { color }) }); else nuevo = datos.asegurarTienda(n, color ?? undefined);
      d.close(); alCrear?.(nuevo);
    },
  }, h('label', { for: 't-nombre' }, 'Nombre'), nombre, h('p', { class: 'rotulo' }, 'Color'), paleta,
  h('div', { class: 'acciones' },
    t && h('button', { type: 'button', class: 'suave', onclick: () => {
      const suyos = datos.vista().lista.filter((i) => i.tienda === id);
      suyos.forEach((i) => datos.cambiar('item', i.id, i.hecho ? { borrado: true } : { tienda: CUALQUIERA }));
      datos.cambiar('tienda', id, { borrado: true }); d.close(); alCrear?.(null);
      const quedan = suyos.filter((i) => !i.hecho).length;
      tostada(`${t.nombre} borrado.${quedan ? ' Lo pendiente está en Cualquiera.' : ''}`, 'Deshacer', () => {
        datos.cambiar('tienda', id, { borrado: false }); suyos.forEach((i) => datos.cambiar('item', i.id, { tienda: id, borrado: false })); alCrear?.(id);
      });
    } }, 'Borrar'),
    h('button', { class: 'principal' }, 'Guardar')))]);
  nombre.focus();
}

// ---- Ajustes -------------------------------------------------------------------------------------
async function abrirAjustes() {
  let d;
  const cuerpo = h('div', { class: 'ajustes' });
  const intenta = (fn, bien) => async () => { try { await fn(); if (bien) tostada(bien); } catch (e) { tostada(e.message); } pintar(); };
  const interruptor = (texto, detalle, valor, alCambiarlo) => h('label', { class: 'interruptor' }, h('span', {}, texto, h('small', {}, detalle)), h('input', { type: 'checkbox', role: 'switch', checked: valor, onchange: (e) => alCambiarlo(e.target.checked) }));
  const pintar = () => {
    if (!ficha) return;
    const v = datos.vista();
    const nombre = h('input', { id: 'a-nombre', value: ficha.yo.nombre, maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', onkeydown: soltarConIntro,
      onchange: (e) => intenta(async () => fijarFicha(await pedir('/api/nombre', { nombre: e.target.value })), 'Nombre guardado')() });
    const negados = 'Notification' in window && Notification.permission === 'denied';
    cuerpo.replaceChildren(
      h('section', {}, h('h3', {}, 'Avisos'),
        negados ? h('p', {}, 'Los avisos están bloqueados. Actívalos en Ajustes del móvil, Aplicaciones, ComprasJuntos, Notificaciones.')
          : ficha.yo.avisos ? h('div', { class: 'fila-botones' }, h('button', { type: 'button', onclick: intenta(() => pedir('/api/probar-aviso', {}), 'Aviso de prueba enviado') }, 'Probar aviso'), h('button', { type: 'button', onclick: intenta(desactivarAvisos, 'Avisos desactivados') }, 'Desactivar'))
            : h('div', { class: 'fila-botones' }, h('button', { type: 'button', onclick: intenta(activarAvisos, 'Avisos activados') }, 'Activar avisos'))),
      h('section', {}, h('h3', {}, 'Voz'),
        interruptor('Escuchar nada más abrir', 'Al abrir la aplicación ya puedes hablar, sin tocar nada.', pref.get('auto', false), (x) => pref.set('auto', x)),
        ficha.ia && hayDictado && interruptor('Entender con inteligencia artificial', 'Reconoce mejor los acentos. Si la quitas, se usa el dictado del móvil.', pref.get('voz', 'auto') === 'auto', (x) => { pref.set('voz', x ? 'auto' : 'movil'); iaCaida = 0; })),
      h('section', {}, h('h3', {}, 'Supermercados'),
        h('ul', { class: 'gestion' }, v.listaTiendas.map((t, n) => h('li', { 'data-color': t.color }, h('span', { class: 'punto' }), h('span', { class: 'crece' }, t.nombre),
          n > 0 && h('button', { type: 'button', class: 'redondo', 'aria-label': `Subir ${t.nombre}`, onclick: () => { const a = v.listaTiendas[n - 1]; const b = v.listaTiendas[n - 2]; datos.cambiar('tienda', t.id, { orden: b ? (a.orden + b.orden) / 2 : a.orden - 1000 }); pintar(); } }, icono('arriba')),
          h('button', { type: 'button', class: 'redondo', 'aria-label': `Cambiar ${t.nombre}`, onclick: () => pedirTienda(pintar, t.id) }, icono('lapiz'))))),
        h('div', { class: 'fila-botones' }, h('button', { type: 'button', onclick: () => pedirTienda(pintar) }, 'Añadir supermercado'))),
      h('section', {}, h('h3', {}, 'Código compartido'), h('p', { class: 'codigo' }, ficha.codigo),
        h('p', { class: 'ayuda' }, 'Solo se pide al entrar en un móvil nuevo. Si lo cambias, los móviles que ya están dentro siguen igual.'),
        h('div', { class: 'fila-botones' }, h('button', { type: 'button', onclick: () => cambiarCodigo(pintar) }, 'Cambiar código'))),
      h('section', {}, h('h3', {}, 'Móviles con esta lista'), h('label', { for: 'a-nombre' }, 'Tu nombre'), nombre,
        h('ul', { class: 'gestion' }, ficha.moviles.filter((m) => m.id !== ficha.yo.id).map((m) => h('li', {}, h('span', { class: 'crece' }, m.nombre, h('small', {}, `${hace(m.visto)}. ${m.avisos ? 'Recibe avisos' : 'Sin avisos'}`)),
          h('button', { type: 'button', class: 'redondo', 'aria-label': `Quitar el móvil de ${m.nombre}`, onclick: () => confirmar(`¿Quitar el móvil de ${m.nombre}?`, 'Tendrá que poner el código para volver a entrar.', 'Quitar', intenta(async () => fijarFicha(await pedir('/api/quitar-movil', { id: m.id })), 'Móvil quitado')) }, icono('papelera')))))),
      h('div', { class: 'fila-botones' }, h('button', { type: 'button', onclick: () => confirmar('¿Salir de esta lista?', 'La lista no se borra. Para volver a entrar en este móvil hará falta el código.', 'Salir', intenta(async () => { await desactivarAvisos().catch(() => {}); await pedir('/api/salir', {}); salirAEntrada(); })) }, 'Salir en este móvil')));
  };
  pintar();
  d = hoja('alta', [cabecera('Ajustes', () => d), cuerpo]);
  if (await traerFicha() && d.open && !cuerpo.contains(document.activeElement)) pintar();
}
function hace(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 5) return 'Ahora mismo';
  if (m < 60) return `Hace ${m} minutos`;
  if (m < 1440) return `Hace ${plural(Math.round(m / 60), 'hora', 'horas')}`;
  return `Hace ${plural(Math.round(m / 1440), 'día', 'días')}`;
}
function confirmar(titulo, texto, si, alSi) {
  const d = hoja('pregunta', [h('h2', {}, titulo), h('p', {}, texto), h('div', { class: 'acciones' },
    h('button', { type: 'button', class: 'suave', onclick: () => d.close() }, 'Cancelar'), h('button', { type: 'button', class: 'principal', onclick: () => { d.close(); alSi(); } }, si))]);
}
function cambiarCodigo(alAcabar) {
  let d; const error = h('p', { class: 'error', role: 'alert' });
  const c = h('input', { id: 'c-nuevo', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done' });
  d = hoja('codigo-hoja', [cabecera('Cambiar código', () => d), h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { fijarFicha(await pedir('/api/codigo', { codigo: c.value })); d.close(); tostada('Código cambiado'); alAcabar(); } catch (err) { error.textContent = err.message; }
  } }, h('label', { for: 'c-nuevo' }, 'Código nuevo'), c, h('p', { class: 'ayuda' }, 'Al menos 6 letras o números. Da igual mayúsculas o espacios.'), error,
  h('div', { class: 'acciones' }, h('button', { class: 'principal' }, 'Guardar')))]);
  c.focus();
}

// ---- Arranque ------------------------------------------------------------------------------------
datos.alCambiar((motivo) => {
  if (motivo === 'fuera') return salirAEntrada();
  if (!ficha) return;
  if (motivo === 'conexion') pintarConexion(); else pintarLista();
});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); avisoInstalar = e; if (ficha && $('#lista')) pintarLista(); });
addEventListener('appinstalled', () => { avisoInstalar = null; if (ficha) pintarLista(); });

let oculta = 0, renovar = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { oculta = Date.now(); recien.clear(); return; }
  if (renovar && !$('dialog[open]')) return location.reload();
  if (!ficha) return;
  pintarLista(); traerFicha();
  if (pref.get('auto', false) && Date.now() - oculta > 300000 && !$('dialog[open]')) escuchar();
});
if ('serviceWorker' in navigator) {
  const habia = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('/sw.js').then((r) => setInterval(() => r.update().catch(() => {}), 3600000)).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { renovar = habia; });
}

const quiereHablar = new URLSearchParams(location.search).has('hablar');
history.replaceState(null, '', '/');
if (ficha) {
  pintarLista(); datos.conectar();
  traerFicha().then((ok) => { if (ok && ficha) pintarLista(); });
  const recarga = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  if (quiereHablar || (pref.get('auto', false) && !recarga)) escuchar();
} else pintarEntrada();
