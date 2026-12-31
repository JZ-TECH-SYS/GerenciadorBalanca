/** Liga o main.js inteiro com janela, balança, impressora e ClickExpress de mentira. Nada sai do computador. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { setTimeout: espera } = require('node:timers/promises');

const ANTIGO = 'token-fixo-que-a-3x-guardou';
const NOVO = `jvb_${'a1'.repeat(32)}`;
const SENHA = 'senha-de-teste';
const PRODUTOS = [
  { idproduto: 664, nome: 'cereja lyptos granel', preco: '35.00', cod_barras: '102' },
  { idproduto: 2901, nome: 'Bomba trots campeira tradicional', preco: 69.9, cod_barras: '7898782960017' },
];
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balanca-'));

// ---------- o que existe em volta do programa ----------

const api = { pedidos: [], fora: false, aceita: ANTIGO };
const servidor = http.createServer((req, res) => {
  let corpo = '';
  req.on('data', (d) => { corpo += d; });
  req.on('end', () => {
    api.pedidos.push({ url: req.url, corpo: corpo && JSON.parse(corpo), token: req.headers.authorization, versao: req.headers['x-jv-versao'] });
    const responder = (status, dados) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(dados)); };
    if (api.fora) return req.socket.destroy();
    if (req.url === '/balanca/entrar') {
      if (JSON.parse(corpo).senha !== SENHA) return responder(400, { error: 'Nome e/ou senha não conferem', result: '' });
      api.aceita = NOVO;
      return responder(200, { error: false, result: { token: NOVO, idempresa: 4, loja: 'Loja de Teste' } });
    }
    if (req.headers.authorization !== `Bearer ${api.aceita}`) return responder(401, { error: 'recusado', result: '' });
    if (req.url === '/4/getBalance') return responder(200, { error: false, result: PRODUTOS });
    if (req.url === '/list/4/comandabalance') return responder(200, { error: false, result: [{ idpedidovenda: 903, idmesa: 14, nome: 'Venda', celular: 'não vai para a tela' }] });
    return responder(200, { error: false, result: true });
  });
});

const impressora = { trabalhos: [], fila: [], falha: false };
class PortaFalsa extends EventEmitter {
  static todas = [];
  static ligadas = [{ path: 'COM3', manufacturer: 'wch.cn', vendorId: '1A86' }];
  static async list() { return PortaFalsa.ligadas; }
  constructor(nome, config, pronto) {
    super();
    Object.assign(this, { nome, config, isOpen: true });
    PortaFalsa.todas.push(this);
    const existe = PortaFalsa.ligadas.some((p) => p.path === nome);
    setImmediate(pronto, existe ? null : new Error(`Opening ${nome}: ${PortaFalsa.erro || 'File not found'}`));
  }
  write() {}
  close(fim) { this.isOpen = false; setImmediate(() => { this.emit('close'); fim(); }); }
}

const enviados = []; // tudo o que o programa manda para a tela
const pedidosDaTela = {};
const janela = Object.assign(new EventEmitter(), {
  mostrada: 0,
  recarregada: 0,
  webContents: Object.assign(new EventEmitter(), { send: (canal, dados) => enviados.push([canal, dados]), setWindowOpenHandler() {} }),
  isDestroyed: () => false, isMinimized: () => false, maximize() {}, hide() {}, focus() {}, loadFile() {},
  show() { this.mostrada += 1; },
  reload() { this.recarregada += 1; },
});
const app = Object.assign(new EventEmitter(), {
  isPackaged: false, requestSingleInstanceLock: () => true, whenReady: async () => {}, getPath: () => pasta, getVersion: () => 'teste', quit() {},
  setAppUserModelId() {},
  inicio: { openAtLogin: false, executableWillLaunchAtLogin: false }, // o que está no registro do Windows
  getLoginItemSettings: () => app.inicio,
  setLoginItemSettings: ({ openAtLogin }) => { app.inicio = { openAtLogin, executableWillLaunchAtLogin: openAtLogin }; },
});
const powerMonitor = Object.assign(new EventEmitter(), { getSystemIdleTime: () => 0 });
const guardado = { porta_balanca: 'COM3', zebra: 'Zebra', idEmpresa: '4', token: ANTIGO }; // como a 3.x deixou
const faz = {
  electron: {
    app,
    BrowserWindow: function BrowserWindow() { return janela; },
    Menu: { setApplicationMenu() {}, buildFromTemplate: (x) => x },
    Tray: class extends EventEmitter { setToolTip() {} setContextMenu() {} },
    ipcMain: { handle: (canal, fazer) => { pedidosDaTela[canal] = (dados) => fazer({}, dados); } },
    powerMonitor,
    safeStorage: { // o cofre do Windows
      isEncryptionAvailable: () => true,
      encryptString: (texto) => Buffer.from(texto).reverse(),
      decryptString: (bytes) => Buffer.from(bytes).reverse().toString(),
    },
  },
  'electron-store': class { get(chave, padrao) { return guardado[chave] ?? padrao; } set(chave, valor) { guardado[chave] = valor; } delete(chave) { delete guardado[chave]; } },
  serialport: PortaFalsa,
  printer: {
    getPrinters: () => [{ name: 'Zebra' }],
    printDirect: ({ printer, data, success, error }) => {
      if (impressora.falha) return error(new Error('spooler parado'));
      impressora.trabalhos.push({ printer, data });
      return success(impressora.trabalhos.length);
    },
    getJob: (_nome, id) => {
      if (!impressora.fila.includes(id)) throw new Error('Wrong job id or it was deleted');
      return { status: [] };
    },
  },
};
const carregar = Module._load;
Module._load = (nome, ...resto) => faz[nome] || carregar(nome, ...resto);

const escrito = [];
for (const saida of ['log', 'error', 'warn']) console[saida] = (...coisas) => escrito.push(coisas.join(' '));
// os relógios do programa andam 10 vezes mais rápido e não seguram o teste aberto
for (const relogio of ['setTimeout', 'setInterval']) {
  const original = global[relogio];
  global[relogio] = (fazer, ms, ...resto) => original(fazer, ms / 10, ...resto).unref();
}

const doCanal = (canal) => enviados.filter(([c]) => c === canal).map(([, dados]) => dados);
const buscasDeProduto = () => api.pedidos.filter((p) => p.url === '/4/getBalance').length;

test.before(async () => {
  await new Promise((ok) => { servidor.listen(0, '127.0.0.1', ok); });
  guardado.prefixoAPI = `http://127.0.0.1:${servidor.address().port}/`;
  require('../main.js');
  while (!doCanal('produtos').length) await espera(20);
});
test.after(() => {
  servidor.closeAllConnections();
  servidor.close();
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('abre com os produtos, a balança e as opções', async () => {
  const { ok, dados } = await pedidosDaTela.comecar();
  assert.equal(ok, true);
  assert.deepEqual(dados.produtos.lista[0], { id: 664, nome: 'cereja lyptos granel', preco: 35, cod_barras: '102' });
  assert.equal(dados.balanca.porta, 'COM3');
  assert.equal(dados.balanca.conectada, true);
  assert.equal(dados.imprimeAoEnviar, true);
  assert.deepEqual(dados.conta, { loja: '', entrou: false, configurado: true }, 'com o token da 3.x funciona, e a tela convida a entrar');
  assert.deepEqual(PortaFalsa.todas[0].config, { baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 2 });
});

test('o peso chega em pedaços e vai inteiro para a tela', () => {
  PortaFalsa.todas[0].emit('data', Buffer.from('PESO: 2'));
  PortaFalsa.todas[0].emit('data', Buffer.from('84g\r\n'));
  assert.deepEqual(doCanal('peso'), [284]);
});

test('10 etiquetas são um trabalho só e não baixam os produtos de novo', async () => {
  const antes = buscasDeProduto();
  assert.equal((await pedidosDaTela['imprimir-produto']({ id: 2901, quantidade: 10 })).ok, true);
  assert.equal((await pedidosDaTela['imprimir-peso']({ id: 664, gramas: 284 })).ok, true);
  assert.equal(impressora.trabalhos.length, 2);
  assert.match(impressora.trabalhos[0].data, /\^PQ10\n/);
  assert.match(impressora.trabalhos[1].data, /\^FD102-0\.284\^FS/);
  assert.equal(buscasDeProduto(), antes);
});

test('peso ou produto impossível não chega na impressora', async () => {
  for (const pedido of [{ id: 664, gramas: 0 }, { id: 664, gramas: -5 }, { id: 664, gramas: '284' }, { id: 1, gramas: 284 }, undefined]) {
    assert.equal((await pedidosDaTela['imprimir-peso'](pedido)).ok, false);
  }
  assert.equal(impressora.trabalhos.length, 2);
});

test('impressora com problema: a tela fica sabendo', async () => {
  impressora.falha = true;
  const { ok, erro } = await pedidosDaTela['imprimir-peso']({ id: 664, gramas: 284 });
  impressora.falha = false;
  assert.equal(ok, false);
  assert.match(erro, /^A etiqueta não saiu\. Confira se a impressora Zebra/);
});

test('trocar "imprime na hora" e salvar sem mudar a porta não derrubam a balança', async () => {
  await pedidosDaTela['imprime-ao-enviar']({ liga: false });
  assert.equal(guardado.imprimeAoEnviar, false);
  const { dados } = await pedidosDaTela.ajustes();
  await pedidosDaTela['salvar-ajustes'](dados);
  assert.equal(PortaFalsa.todas.length, 1);
});

test('cabo solto: avisa e religa sozinha', async () => {
  PortaFalsa.todas[0].isOpen = false;
  PortaFalsa.todas[0].emit('close');
  assert.equal(doCanal('balanca').at(-1).conectada, false);
  while (PortaFalsa.todas.length < 2) await espera(50);
  await espera(20);
  assert.equal(doCanal('balanca').at(-1).conectada, true);
  PortaFalsa.todas[1].emit('data', Buffer.from('PESO: 550g'));
  assert.equal(doCanal('peso').at(-1), 550);
});

test('cabo em outra entrada USB: acha a balança sozinha, e a porta gravada não muda', async () => {
  PortaFalsa.ligadas = [{ path: 'COM1' }, { path: 'COM5', vendorId: '1A86' }]; // COM1 é da placa, não é USB
  PortaFalsa.todas.at(-1).emit('close');
  const antes = PortaFalsa.todas.length;
  while (PortaFalsa.todas.length === antes) await espera(50);
  await espera(20);
  assert.equal(PortaFalsa.todas.at(-1).nome, 'COM5');
  assert.equal(doCanal('balanca').at(-1).conectada, true);
  assert.equal(guardado.porta_balanca, 'COM3');
});

test('outro programa com a balança: a tela fica sabendo', async () => {
  PortaFalsa.ligadas = [];
  PortaFalsa.erro = 'Access denied';
  PortaFalsa.todas.at(-1).emit('error', new Error('Reading from COM port (ReadIOCompletion): Access denied'));
  assert.equal(doCanal('balanca').at(-1).ocupada, false, 'cabo puxado não é outro programa');
  while (!doCanal('balanca').at(-1).ocupada) await espera(50);
  PortaFalsa.ligadas = [{ path: 'COM3', vendorId: '1A86' }];
  while (!doCanal('balanca').at(-1).conectada) await espera(50);
  assert.equal(doCanal('balanca').at(-1).ocupada, false);
});

test('o computador dormiu e acordou: abre a porta de novo', async () => {
  const dormiu = PortaFalsa.todas.at(-1);
  powerMonitor.emit('resume');
  assert.equal(dormiu.isOpen, false);
  while (!doCanal('balanca').at(-1).conectada) await espera(50);
  assert.notEqual(PortaFalsa.todas.at(-1), dormiu);
});

test('impressora desligada: a etiqueta fica na fila, a tela avisa e depois sabe que saiu', async () => {
  impressora.fila = [impressora.trabalhos.length + 1];
  await pedidosDaTela['imprimir-peso']({ id: 664, gramas: 284 });
  while (doCanal('fila').at(-1) !== true) await espera(50);
  impressora.fila = [];
  while (doCanal('fila').at(-1) !== false) await espera(50);
});

test('a tela caiu: abre de novo sozinha', () => {
  janela.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
  assert.equal(janela.recarregada, 1);
});

test('abrir junto com o computador: vem ligado, e o que a pessoa desligar fica desligado', async () => {
  app.isPackaged = true;
  const { dados } = await pedidosDaTela.ajustes();
  assert.equal(dados.comOComputador, false, 'fora do instalador não mexe no Windows');
  await pedidosDaTela['salvar-ajustes']({ ...dados, comOComputador: 'on' });
  assert.equal((await pedidosDaTela.ajustes()).dados.comOComputador, true);
  const { comOComputador, ...desmarcado } = dados;
  await pedidosDaTela['salvar-ajustes'](desmarcado);
  assert.equal((await pedidosDaTela.ajustes()).dados.comOComputador, false);
  assert.equal(guardado.abreComOComputador, false);
  app.isPackaged = false;
});

test('sem internet a lista continua, com o aviso, inclusive ao abrir de novo', async () => {
  api.fora = true;
  const { dados } = await pedidosDaTela['atualizar-produtos']();
  api.fora = false;
  assert.equal(dados.lista.length, 2);
  assert.equal(dados.erro, 'Sem internet ou o ClickExpress não respondeu.');
  const Produtos = require('../src/produtos');
  assert.equal(new Produtos(path.join(pasta, 'produtos.json')).achar(664).preco, 35);
});

test('comanda: só o necessário vai para a tela, e o peso vai em quilos', async () => {
  const { dados } = await pedidosDaTela.comandas();
  assert.deepEqual(dados, [{ idpedidovenda: 903, mesa: 14, nome: 'Venda' }]);
  await pedidosDaTela['por-na-comanda']({ idpedidovenda: 903, id: 664, gramas: 284 });
  const { url, corpo } = api.pedidos.at(-1);
  assert.equal(url, '/add/comandabalance');
  assert.deepEqual(corpo, { idempresa: 4, idpedidovenda: 903, idproduto: 664, quantidade: 0.284, obs: 'cereja lyptos granel - 0.284 kg' });
});

test('clicar no ícone com o programa escondido mostra a janela', () => {
  const antes = janela.mostrada;
  app.emit('second-instance');
  assert.equal(janela.mostrada, antes + 1);
});

test('entrar com a senha errada: diz por quê e não muda nada', async () => {
  const { ok, erro } = await pedidosDaTela.entrar({ nome: 'balcao', senha: 'errada' });
  assert.equal(ok, false);
  assert.equal(erro, 'Nome e/ou senha não conferem');
  assert.equal(guardado.token, ANTIGO);
  assert.equal(guardado.vinculo, undefined);
});

test('entrar: o computador ganha o token dele, cifrado, e o antigo sai', async () => {
  const { dados } = await pedidosDaTela.entrar({ nome: ' balcao ', senha: SENHA });
  assert.deepEqual([dados.loja, dados.entrou, dados.produtos.lista.length], ['Loja de Teste', true, 2]);
  const [entrada, busca] = api.pedidos.slice(-2);
  assert.deepEqual(entrada, { url: '/balanca/entrar', corpo: { nome: 'balcao', senha: SENHA, maquina: os.hostname() }, token: undefined, versao: 'teste' });
  assert.deepEqual([busca.url, busca.token], ['/4/getBalance', `Bearer ${NOVO}`]);
  assert.equal('token' in guardado, false, 'o token da 3.x não fica no computador');
  assert.ok(![NOVO, SENHA].some((segredo) => JSON.stringify(guardado).includes(segredo)));
});

test('desconectado no painel: a tela pede para entrar uma vez, e a lista continua', async () => {
  api.aceita = 'outro';
  const antes = doCanal('conta').length;
  await pedidosDaTela['atualizar-produtos']();
  const { dados } = await pedidosDaTela['atualizar-produtos']();
  assert.deepEqual(doCanal('conta').slice(antes), [{ loja: 'Loja de Teste', entrou: false, configurado: true }]);
  assert.equal(dados.lista.length, 2);
  assert.match(dados.erro, /Entre com usuário e senha em Configurações/);
  assert.equal((await pedidosDaTela.comandas()).erro, dados.erro);
  api.aceita = NOVO;
  assert.equal((await pedidosDaTela.comandas()).ok, true);
});

test('arquivo copiado de outro computador: nem pergunta ao ClickExpress, pede para entrar', async () => {
  const { safeStorage } = faz.electron;
  const abre = safeStorage.decryptString;
  safeStorage.decryptString = () => { throw new Error('Error while decrypting the ciphertext'); };
  const antes = api.pedidos.length;
  assert.equal((await pedidosDaTela.comandas()).ok, false);
  assert.equal((await pedidosDaTela.comecar()).dados.conta.entrou, false);
  assert.equal(api.pedidos.length, antes);
  safeStorage.decryptString = abre;
});

test('o endereço é sempre o do ClickExpress, com https, qualquer que a 3.x tenha gravado', async () => {
  const { prefixoAPI } = guardado;
  const { fetch } = global;
  const idas = [];
  global.fetch = async (url) => { idas.push(url); throw new Error('sem rede'); };
  for (const salvo of ['http://loja.exemplo/public', 'https://loja.exemplo/', 'http://127.0.0.1.exemplo/', '']) {
    guardado.prefixoAPI = salvo;
    assert.equal((await pedidosDaTela.entrar({ nome: 'x', senha: 'y' })).erro, 'Sem internet ou o ClickExpress não respondeu.');
  }
  global.fetch = fetch;
  guardado.prefixoAPI = prefixoAPI;
  assert.deepEqual(idas, Array(4).fill('https://api-clickexpress.jztech.com.br/public/balanca/entrar'));
});

test('nem token nem senha vão para a tela ou para o registro', async () => {
  const daTela = await Promise.all(['comecar', 'ajustes', 'atualizar-produtos'].map((canal) => pedidosDaTela[canal]()));
  const registro = fs.readFileSync(path.join(pasta, 'registro.txt'), 'utf8');
  assert.match(registro, /Etiqueta: cereja lyptos granel, 284 g\n/);
  assert.match(registro, /Ligado ao ClickExpress, loja Loja de Teste\n/);
  for (const segredo of [ANTIGO, NOVO, SENHA]) assert.ok(!JSON.stringify([daTela, enviados, escrito, registro]).includes(segredo));
});

test('aberto pela segunda vez: sai antes de carregar o resto', () => {
  const arquivo = require.resolve('../main.js');
  delete require.cache[arquivo];
  app.requestSingleInstanceLock = () => false;
  app.exit = () => { throw new Error('saiu'); }; // no Electron o processo acaba aqui
  const carregados = Object.keys(require.cache).length;
  assert.throws(() => require(arquivo), /^Error: saiu$/);
  assert.equal(Object.keys(require.cache).length, carregados);
});
