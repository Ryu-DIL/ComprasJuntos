// Por si nadie recuerda el código: node servidor/cambiar-codigo.js nuevocodigo
import { meta, validarCodigo } from './base.js';
const nuevo = process.argv[2];
if (!nuevo) console.log('Código actual:', meta.get('codigo'));
else {
  const r = validarCodigo(nuevo);
  if (r.error) { console.error(r.error); process.exit(1); }
  meta.set('codigo', r.codigo);
  console.log('Código cambiado a:', r.codigo);
}
