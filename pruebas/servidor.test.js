import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const datos = mkdtempSync(join(tmpdir(), 'cj-'));
Object.assign(process.env, { DATOS: datos, CODIGO: 'Prueba 123', GEMINI_API_KEY: '' });
const base = await import('../servidor/base.js');
const { ordenar } = await import('../servidor/ia.js');
const { redactar } = await import('../servidor/avisos.js');
after(() => { base.cerrar(); rmSync(datos, { recursive: true, force: true }); });

let n = 0;
const op = (tipo, id, campos, oid = `op${++n}`) => ({ oid, tipo, id, campos });
const { llave } = base.crearDispositivo('Papá');
const papa = base.dispositivoDeLlave(llave);
const item = (id) => base.cambiosDesde(-1, 'otra').items.find((i) => i.id === id);

test('código sin importar mayúsculas, tildes ni espacios', () => {
  assert.ok(base.codigoCorrecto('PRUEBA123')); assert.ok(!base.codigoCorrecto('prueba124')); assert.ok(!base.codigoCorrecto(''));
  assert.ok(base.validarCodigo('abc').error); assert.equal(base.validarCodigo(' Mí Casa 7').codigo, 'micasa7');
});
test('una llave inventada no entra', () => assert.equal(base.dispositivoDeLlave('x'.repeat(43)), null));
test('añade, tacha y vuelve a pedir', () => {
  assert.deepEqual(base.aplicar([op('tienda', 't-consum', { nombre: 'Consum' }), op('item', 'a', { nombre: 'Leche', tienda: 't-consum', cantidad: '2' })], papa).pedidos, ['a']);
  assert.deepEqual(base.aplicar([op('item', 'a', { hecho: true })], papa).pedidos, []);
  assert.equal(item('a').hecho, 1);
  assert.deepEqual(base.aplicar([op('item', 'a', { hecho: false })], papa).pedidos, ['a'], 'volver a pedir avisa de nuevo');
});
test('un cambio reenviado tras un corte no se aplica dos veces', () => {
  base.aplicar([op('item', 'b', { nombre: 'Pan' }, 'mismo')], papa);
  base.aplicar([op('item', 'b', { nombre: 'Pan integral' })], papa);
  assert.equal(base.aplicar([op('item', 'b', { nombre: 'Pan' }, 'mismo')], papa).cambios, 0);
  assert.equal(item('b').nombre, 'Pan integral');
});
test('solo baja lo que ha cambiado', () => {
  const c = base.cambiosDesde(-1, base.meta.get('epoca'));
  base.aplicar([op('item', 'c', { nombre: 'Vino' })], papa);
  const d = base.cambiosDesde(c.v, c.epoca);
  assert.equal(d.completo, false); assert.deepEqual(d.items.map((i) => i.id), ['c']);
});
test('lo borrado no resucita por un cambio tardío, salvo al deshacer', () => {
  base.aplicar([op('item', 'c', { borrado: true })], papa);
  base.aplicar([op('item', 'c', { hecho: true })], papa); assert.equal(item('c'), undefined);
  base.aplicar([op('item', 'c', { borrado: false })], papa); assert.equal(item('c').nombre, 'Vino');
});
test('una corrección enseña el nombre bueno', () => {
  base.aplicar([op('item', 'd', { nombre: 'Lechuza', tienda: 't-consum' })], papa);
  base.aplicar([op('item', 'd', { nombre: 'Lechuga' })], papa);
  const h = base.productosHabituales(); assert.ok(h.includes('Lechuga')); assert.ok(!h.includes('Lechuza'));
});
test('ignora cambios mal formados', () => {
  assert.equal(base.aplicar([null, {}, { oid: 'z', tipo: 'item', id: '../x', campos: {} }, op('item', 'e', {}), op('otro', 'f', {})], papa).cambios, 0);
});
test('ordena la respuesta de la IA', () => {
  const r = ordenar({ transcripcion: 'x', grupos: [{ supermercado: 'consumo', productos: [{ nombre: 'vino', cantidad: '2 botellas' }, { nombre: '' }] }, { supermercado: '', productos: [{ nombre: 'pilas' }] }, { supermercado: 'casa pepe', productos: [{ nombre: 'jamón', cantidad: null }] }] }, ['Consum']);
  assert.deepEqual(r.grupos, [{ tienda: 'Consum', productos: [{ nombre: 'Vino', cantidad: '2 botellas' }] }, { tienda: null, productos: [{ nombre: 'Pilas', cantidad: '' }] }, { tienda: 'Casa pepe', productos: [{ nombre: 'Jamón', cantidad: '' }] }]);
  assert.deepEqual(ordenar(null, []).grupos, []);
});
test('texto del aviso', () => {
  const m = redactar('Mamá', [{ nombre: 'Vino', cantidad: '', nombreTienda: 'Consum' }, { nombre: 'Leche', cantidad: '2 litros', nombreTienda: 'Consum' }]);
  assert.deepEqual(m, { titulo: 'Mamá ha añadido 2 productos', cuerpo: 'Consum: Vino, Leche (2 litros)' });
});
