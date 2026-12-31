const test = require('node:test');
const assert = require('node:assert');
test('o nome interno não muda: é ele que guarda a porta, a impressora e o token já configurados na loja', () => {
  const p = require('../package.json');
  assert.equal(p.name, 'gerenciador-balanca');
  assert.equal(p.productName, undefined);
  assert.equal(p.build.appId, 'com.jztech.gerenciador-balanca');
  assert.equal(p.build.productName, 'Gerenciador Balanca');
});
