const test = require('node:test');
const assert = require('node:assert/strict');
const Etiqueta = require('../src/etiqueta');
const BalancaService = require('../src/services/BalancaService');

const cereja = { id: 664, nome: 'cereja lyptos granel', preco: 35, cod_barras: '102' };

test('etiqueta do peso igual à da 3.0.1, letra por letra', () => {
  assert.equal(Etiqueta.zplPeso(cereja, 284), `^XA
^PW540
^LL490
^CF0,30
^FO50,35^FD Terere Station - A granel ^FS
^FO50,70^FD Produto: cereja lyptos granel^FS
^FO50,105^FD Peso: 0.284 Kg ^FS
^FO50,140^FD Valor/Kg: R$ 35.00 ^FS
^FO50,175^FD Total: R$ 9.94 ^FS
^FO50,210^BCN,100,Y,N,N^FD102-0.284^FS
^XZ`);
});

test('etiqueta do produto igual à da 3.0.1, com as cópias num trabalho só', () => {
  const bomba = { nome: 'Bomba 5 anéis', preco: 69.9, cod_barras: '789' };
  const uma = `^XA
^PW540
^LL490
^CF0,30
^FO50,35^FD Terere Station ^FS
^FO50,70^FD Produto: Bomba 5 aneis^FS
^FO50,105^FD Valor: R$ 69.90 ^FS
^FO50,140^FD Obrigado pela escolha!^FS
^FO60,175^BCN,100,Y,N,N^FD789-1.000^FS
^XZ`;
  assert.equal(Etiqueta.zplProduto({ ...bomba, nome: 'Bomba 5 aneis' }, 1), uma);
  assert.equal(Etiqueta.zplProduto({ ...bomba, nome: 'Bomba 5 aneis' }, 20), uma.replace('^XZ', '^PQ20\n^XZ'));
  // nome com acento: a impressora precisa saber que é UTF-8
  assert.equal(Etiqueta.zplProduto(bomba, 1), uma.replace('^XA', '^XA\n^CI28').replace('aneis', 'anéis'));
});

test('nome com comando da impressora não estraga a etiqueta', () => {
  const zpl = Etiqueta.zplPeso({ ...cereja, nome: 'menta ^XZ~JA granel' }, 284);
  assert.equal(zpl.match(/\^XZ/g).length, 1);
  assert.ok(!zpl.includes('~'));
});

test('lê o peso que a balança manda', () => {
  for (const [texto, gramas] of [['PESO: 284g', 284], ['PESO:0g', 0], ['1500 g', 1500], ['1.5kg', 1500], ['0.284 kg', 284], ['TARA g', null]]) {
    assert.equal(BalancaService.lerPeso(texto), gramas, texto);
  }
});
