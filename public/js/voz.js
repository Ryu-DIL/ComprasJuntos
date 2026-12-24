// Escucha: graba audio para la IA del servidor o usa el dictado propio del móvil.
import { unirTrozos } from './interprete.js';

const Dictado = window.SpeechRecognition || window.webkitSpeechRecognition;
export const hayDictado = Boolean(Dictado);
export const hayGrabacion = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

const SILENCIO = 3500;   // tras hablar, cuánto callar para dar por terminado
const SIN_VOZ = 12000;   // si no se oye a nadie
const MAXIMO = 90000;

/**
 * Graba hasta que se calla quien habla o se toca «Listo».
 * al.nivel(0..1) se llama en cada fotograma. Devuelve {fin, terminar(), cancelar()};
 * fin resuelve a {audio: Blob} | {nada: true} | {cancelado: true}.
 */
export async function grabar(al) {
  const pista = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
  const analiza = ctx.createAnalyser();
  analiza.fftSize = 1024;
  ctx.createMediaStreamSource(pista).connect(analiza);
  const mide = ctx.state === 'running';
  const muestras = new Float32Array(analiza.fftSize);
  const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(pista, { mimeType: tipo, audioBitsPerSecond: 64000 });
  const trozos = [];
  rec.ondataavailable = (e) => e.data.size && trozos.push(e.data);

  let motivo = null, cuadro, ultimaVoz = 0, seguidos = 0, suelo = 0.01;
  const inicio = performance.now();
  const fin = new Promise((ok) => {
    rec.onstop = async () => {
      cancelAnimationFrame(cuadro);
      pista.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      if (motivo === 'cancelar') return ok({ cancelado: true });
      if (motivo === 'nada' || !trozos.length) return ok({ nada: true });
      const bruto = new Blob(trozos, { type: tipo });
      try { ok({ audio: await aWav(bruto) }); } catch { ok({ audio: bruto }); }
    };
  });
  const parar = (m) => { if (!motivo) { motivo = m; if (rec.state !== 'inactive') rec.stop(); } };
  const mirar = () => {
    const ahora = performance.now();
    if (mide) {
      analiza.getFloatTimeDomainData(muestras);
      const rms = Math.sqrt(muestras.reduce((s, x) => s + x * x, 0) / muestras.length);
      suelo = rms < suelo ? suelo * 0.9 + rms * 0.1 : suelo * 0.999 + rms * 0.001; // ruido de fondo del sitio
      const hayVoz = rms > Math.max(0.012, suelo * 2.6);
      seguidos = hayVoz ? seguidos + 1 : 0;
      if (seguidos >= 4) ultimaVoz = ahora;
      al.nivel?.(Math.min(1, rms * 7));
      if (ultimaVoz && ahora - ultimaVoz > SILENCIO) return parar('listo');
      if (!ultimaVoz && ahora - inicio > SIN_VOZ) return parar('nada');
    }
    if (ahora - inicio > MAXIMO) return parar('listo');
    cuadro = requestAnimationFrame(mirar);
  };
  rec.start(500);
  mirar();
  return { fin, terminar: () => parar('listo'), cancelar: () => parar('cancelar') };
}

/** Pasa la grabación a WAV mono de 16 kHz, el formato más compatible para reconocer voz. */
async function aWav(blob) {
  const datos = await blob.arrayBuffer();
  const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(datos);
  const n = audio.length, canales = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
  const b = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (p, s) => [...s].forEach((c, i) => b.setUint8(p + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true);
  b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  txt(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, canales.reduce((a, c) => a + c[i], 0) / canales.length));
    b.setInt16(44 + i * 2, s * 32767, true);
  }
  return new Blob([b], { type: 'audio/wav' });
}

/** Dictado del propio móvil (Chrome en Android). fin resuelve a {texto} | {nada} | {cancelado} | {error}. */
export function dictar(al) {
  const r = new Dictado();
  r.lang = 'es-ES'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  let previos = [], firmes = [], motivo = null, reloj, error = null;
  const inicio = Date.now();
  const actual = () => unirTrozos([...previos, ...firmes]);
  const callado = (ms) => { clearTimeout(reloj); reloj = setTimeout(() => parar('listo'), ms); };
  const parar = (m) => { if (!motivo) { motivo = m; clearTimeout(reloj); m === 'cancelar' ? r.abort() : r.stop(); } };
  const fin = new Promise((ok) => {
    r.onresult = (e) => {
      firmes = []; let vivo = '';
      for (const x of e.results) { if (x.isFinal) firmes.push(x[0].transcript); else vivo = x[0].transcript; }
      al.texto?.(unirTrozos([...previos, ...firmes, vivo])); al.nivel?.(0.35 + Math.random() * 0.5);
      callado(SILENCIO);
    };
    r.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) error = e.error; };
    r.onend = () => {
      // Android corta en cada pausa: si aún no ha pasado el silencio, sigue escuchando.
      if (!motivo && !error && Date.now() - inicio < MAXIMO && (actual() || Date.now() - inicio < SIN_VOZ)) {
        previos = [...previos, ...firmes]; firmes = [];
        try { r.start(); return; } catch { /* termina abajo */ }
      }
      clearTimeout(reloj);
      const texto = actual();
      ok(motivo === 'cancelar' ? { cancelado: true } : error ? { error } : texto ? { texto } : { nada: true });
    };
  });
  callado(SIN_VOZ);
  r.start();
  return { fin, terminar: () => parar('listo'), cancelar: () => parar('cancelar') };
}
