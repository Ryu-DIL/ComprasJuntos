import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

// Lee .env si existe (con Docker ya llegan como variables de entorno).
const env = join(RAIZ, '.env');
if (existsSync(env)) {
  for (const linea of readFileSync(env, 'utf8').split('\n')) {
    const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}
const e = process.env;

export const config = {
  puerto: Number(e.PUERTO) || 8095,
  escucha: e.ESCUCHA || '127.0.0.1',
  datos: e.DATOS || join(RAIZ, 'datos'),
  codigo: e.CODIGO || '',
  claveGemini: e.GEMINI_API_KEY || '',
  modelos: (e.GEMINI_MODELOS || 'gemini-3.8-flash,gemini-3.5-flash-lite').split(',').map((m) => m.trim()).filter(Boolean),
  urlGemini: e.GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta',
  contacto: e.CONTACTO || 'mailto:comprasjuntos@example.com',
  esperaAviso: Number(e.ESPERA_AVISO_MS) || 20000,
};
