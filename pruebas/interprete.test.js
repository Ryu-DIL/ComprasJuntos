import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretar, unirTrozos, clave, reconocerTienda } from '../public/js/interprete.js';

const corto = (t, propias) => interpretar(t, propias).map((g) => `${g.tienda ?? '-'}: ${g.productos.map((p) => p.nombre + (p.cantidad ? ` [${p.cantidad}]` : '')).join(', ')}`);
const casos = [
  ['añade a la lista de la compra de carrefour huevos, leche, pan. Del Consum vino, queso. Del Mercadona compra lechuga, tomate', ['Carrefour: Huevos, Leche, Pan', 'Consum: Vino, Queso', 'Mercadona: Lechuga, Tomate']],
  ['añade a la lista de la compra de carrefour huevos leche pan del consum vino queso del mercadona compra lechuga tomate', ['Carrefour: Huevos, Leche, Pan', 'Consum: Vino, Queso', 'Mercadona: Lechuga, Tomate']],
  ['del consumo dos litros de leche desnatada y media docena de huevos pan de molde integral y del carrefur aceite de oliva', ['Consum: Leche desnatada [2 litros], Huevos [media docena], Pan de molde integral', 'Carrefour: Aceite de oliva']],
  ['compra leche en el mercadona y pan en el carrefour', ['Mercadona: Leche', 'Carrefour: Pan']],
  ['leche en el mercadona, y del consum vino y cerveza', ['Mercadona: Leche', 'Consum: Vino, Cerveza']],
  ['huevos leche y papel higiénico', ['-: Huevos, Leche, Papel higiénico']],
  ['apunta pilas y del merca dona pechugas pollo yogures fresa zumo naranja', ['-: Pilas', 'Mercadona: Pechugas pollo, Yogures fresa, Zumo naranja']],
  ['pan del día y del dia tomates', ['-: Pan del día', 'Dia: Tomates']],
  ['en el Lidl kilo y medio de naranjas, un cuarto de jamón york, 3 latas de atún, coca cola', ['Lidl: Naranjas [1,5 kilos], Jamón york [¼ kilo], Atún [3 latas], Coca cola']],
  ['de la frutería dos kilos de patatas un manojo de perejil y una lechuga', ['Frutería: Patatas [2 kilos], Perejil [1 manojo], Lechuga [1]']],
  ['huevos dos docenas leche 6 litros', ['-: Huevos [2 docenas], Leche [6 litros]']],
  ['en Consum leche sin lactosa dos bricks', ['Consum: Leche sin lactosa [2 briks]']],
  ['docena de huevos y bolsas de basura', ['-: Huevos [1 docena], Bolsas de basura']],
  ['treinta y dos pañales y un par de lechugas', ['-: Pañales [32], Lechugas [2]']],
  ['cerveza 0,0 y leche 0%', ['-: Cerveza 0,0, Leche 0%']],
  ['eh pues nada más', []],
  ['', []],
];
for (const [frase, esperado] of casos) test(frase || '(vacío)', () => assert.deepEqual(corto(frase), esperado));

test('supermercado propio de la familia', () => assert.deepEqual(corto('del Superverd manzanas y peras', ['Superverd']), ['Superverd: Manzanas, Peras']));
test('no repite un producto dicho dos veces', () => assert.deepEqual(corto('del consum leche, pan y dos litros de leche'), ['Consum: Leche [2 litros], Pan']));
test('supermercados mal oídos', () => {
  for (const [mal, bien] of [['carreful', 'Carrefour'], ['mercadonna', 'Mercadona'], ['consun', 'Consum'], ['lidel', 'Lidl'], ['al campo', 'Alcampo']]) assert.equal(reconocerTienda(mal), bien);
  assert.equal(reconocerTienda('tomates'), null);
});
test('mismo producto en singular y plural', () => { assert.equal(clave('Huevos'), clave('huevo')); assert.equal(clave('Aceite de oliva'), clave('aceite oliva')); assert.notEqual(clave('Leche'), clave('Leche desnatada')); });
test('dictado de Android que repite lo ya dicho', () => {
  assert.equal(unirTrozos(['del consum', 'del consum vino', 'del consum vino y queso', 'del mercadona pan']), 'del consum vino y queso, del mercadona pan');
  assert.equal(unirTrozos(['del consum dos litros de', 'leche']), 'del consum dos litros de leche');
  assert.equal(unirTrozos(['', ' ']), '');
});
