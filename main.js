/** Gerenciador de Balança: lê o peso na balança Urano e imprime a etiqueta na Zebra. */
const { app, BrowserWindow, Menu, Tray, ipcMain, powerMonitor } = require('electron');
const path = require('path');
const Store = require('electron-store');

const Api = require('./src/services/ApiService');
const BalancaService = require('./src/services/BalancaService');
const Impressora = require('./src/services/PrinterService');
const Etiqueta = require('./src/etiqueta');
const Produtos = require('./src/produtos');
const ligarAtualizacao = require('./src/atualizacao');

const PRODUTOS_A_CADA_MS = 10 * 60 * 1000;
const IMAGENS = path.join(__dirname, 'assets', 'img');

const store = new Store();
const balanca = new BalancaService();
let janela = null;
let bandeja = null; // guardada aqui para o ícone não sumir
let produtos = null;
let atualizacao = null;
let ultimoUso = Date.now();
let saindo = false;

const config = () => ({
  prefixoAPI: store.get('prefixoAPI', ''),
  idEmpresa: store.get('idEmpresa', ''),
  token: store.get('token', ''),
});

// ---------- janela ----------

function avisarTela(canal, dados) {
  if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dados);
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1200,
    height: 700,
    minWidth: 900,
    minHeight: 560,
    show: false,
    backgroundColor: '#edf1ee',
    icon: path.join(IMAGENS, 'balanca.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'src', 'preload', 'preload.js'),
    },
  });
  // a janela só mostra a nossa tela: nada de abrir outra, nem de trocar por um arquivo solto em cima dela
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (evento) => evento.preventDefault());
  janela.once('ready-to-show', () => {
    janela.maximize();
    janela.show();
  });
  // o X só esconde: o programa continua na bandeja, com a balança ligada
  janela.on('close', (evento) => {
    if (saindo) return;
    evento.preventDefault();
    janela.hide();
  });
  janela.loadFile(path.join(__dirname, 'assets', 'html', 'main.html'));
}

function mostrarJanela() {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
}

function criarBandeja() {
  bandeja = new Tray(path.join(IMAGENS, 'balanca.ico'));
  bandeja.setToolTip('Gerenciador de Balança');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: mostrarJanela },
    { label: 'Configurações', click: () => { mostrarJanela(); avisarTela('abrir-ajustes'); } },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]));
  bandeja.on('click', mostrarJanela);
}

// ---------- o que a tela pode pedir ----------

/** A tela recebe { ok, dados } ou { ok: false, erro } com um texto que a pessoa entende. */
function atender(canal, fazer) {
  ipcMain.handle(canal, async (_evento, pedido) => {
    try {
      return { ok: true, dados: await fazer(pedido || {}) };
    } catch (erro) {
      console.error(canal, erro.message);
      return { ok: false, erro: erro.message };
    }
  });
}

function acharProduto(id) {
  const produto = produtos.achar(id);
  if (!produto) throw new Error('Este produto não está mais na lista. Toque em Atualizar.');
  return produto;
}

function pesoValido(gramas) {
  if (!Number.isInteger(gramas) || gramas <= 0 || gramas > 99999) throw new Error('Peso inválido. Pese de novo.');
  return gramas;
}

const ajustes = () => ({
  porta: store.get('porta_balanca', ''),
  impressora: store.get('zebra', ''),
  prefixoAPI: store.get('prefixoAPI', ''),
  idEmpresa: store.get('idEmpresa', ''),
  temToken: Boolean(store.get('token', '')),
});

function atenderTela() {
  atender('comecar', () => ({
    produtos: produtos.estado(),
    balanca: balanca.estado(),
    imprimeAoEnviar: store.get('imprimeAoEnviar', true),
    configurado: Boolean(store.get('prefixoAPI', '') && store.get('idEmpresa', '')),
    versao: app.getVersion(),
    atualizacao: atualizacao.estado(),
  }));

  atender('atualizar-produtos', () => produtos.atualizar());

  atender('imprimir-peso', ({ id, gramas }) => {
    ultimoUso = Date.now();
    return Impressora.imprimir(store.get('zebra', ''), Etiqueta.zplPeso(acharProduto(id), pesoValido(gramas)));
  });

  atender('imprimir-produto', ({ id, quantidade }) => {
    ultimoUso = Date.now();
    const copias = Math.min(100, Math.max(1, Math.trunc(quantidade) || 1));
    return Impressora.imprimir(store.get('zebra', ''), Etiqueta.zplProduto(acharProduto(id), copias));
  });

  atender('comandas', async () => (await Api.comandas(config())).map((c) => ({
    idpedidovenda: c.idpedidovenda,
    mesa: c.idmesa || null,
    nome: c.nome || '',
  })));

  atender('por-na-comanda', ({ idpedidovenda, id, gramas }) => {
    const produto = acharProduto(id);
    const kg = pesoValido(gramas) / 1000;
    return Api.porNaComanda(config(), {
      idempresa: Number(config().idEmpresa),
      idpedidovenda,
      idproduto: produto.id,
      quantidade: kg,
      obs: `${produto.nome} - ${kg.toFixed(3)} kg`,
    }).then(() => true);
  });

  atender('imprime-ao-enviar', ({ liga }) => store.set('imprimeAoEnviar', Boolean(liga)));

  atender('ajustes', async () => ({
    ...ajustes(),
    portas: await BalancaService.portas(),
    impressoras: Impressora.impressoras(),
  }));

  atender('salvar-ajustes', (novo) => {
    store.set('porta_balanca', String(novo.porta || ''));
    store.set('zebra', String(novo.impressora || ''));
    store.set('prefixoAPI', String(novo.prefixoAPI || '').trim());
    store.set('idEmpresa', String(novo.idEmpresa || '').trim());
    if (novo.token) store.set('token', String(novo.token).trim());
    balanca.ligar(store.get('porta_balanca'));
    return produtos.atualizar();
  });

  atender('procurar-atualizacao', () => atualizacao.procurar());
  atender('instalar-atualizacao', () => atualizacao.instalar());
}

// ---------- partida ----------

function iniciar() {
  Menu.setApplicationMenu(null);
  produtos = new Produtos(path.join(app.getPath('userData'), 'produtos.json'), () => Api.produtos(config()));
  atualizacao = ligarAtualizacao({
    app,
    powerMonitor,
    ultimoUso: () => ultimoUso,
    avisar: (estado) => avisarTela('atualizacao', estado),
  });
  atenderTela();
  criarJanela();
  criarBandeja();

  balanca.on('estado', (estado) => avisarTela('balanca', estado));
  balanca.on('peso', (gramas) => {
    if (!balanca.automatica) ultimoUso = Date.now();
    avisarTela('peso', gramas);
  });
  balanca.ligar(store.get('porta_balanca', ''));

  const atualizarProdutos = async () => avisarTela('produtos', await produtos.atualizar());
  atualizarProdutos();
  setInterval(atualizarProdutos, PRODUTOS_A_CADA_MS);
}

if (app.requestSingleInstanceLock()) {
  // clicaram no ícone com o programa já aberto (ou escondido na bandeja)
  app.on('second-instance', mostrarJanela);
  app.on('before-quit', () => {
    saindo = true;
    balanca.desligar();
  });
  app.whenReady().then(iniciar);
} else {
  app.quit();
}

process.on('uncaughtException', (erro) => console.error('Erro não tratado:', erro));
