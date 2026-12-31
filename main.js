/** Gerenciador de Balança: lê o peso na balança Urano e imprime a etiqueta na Zebra. */
const { app, BrowserWindow, Menu, Tray, ipcMain, powerMonitor } = require('electron');

// Um programa só. Quem abre de novo chama o que já está aberto, que vem para a frente, e sai antes de carregar o resto.
if (!app.requestSingleInstanceLock()) app.exit();

const os = require('os');
const path = require('path');
const Store = require('electron-store');

const Api = require('./src/services/ApiService');
const BalancaService = require('./src/services/BalancaService');
const Impressora = require('./src/services/PrinterService');
const Etiqueta = require('./src/etiqueta');
const Produtos = require('./src/produtos');
const abrirRegistro = require('./src/registro');
const ligarAtualizacao = require('./src/atualizacao');
const abrirVinculo = require('./src/vinculo');

const API = 'https://api-clickexpress.jztech.com.br/public/';
const PRODUTOS_A_CADA_MS = 10 * 60 * 1000;
const SEM_PRODUTOS_MS = 30 * 1000; // junto com o computador, o programa abre antes de a internet chegar
const NA_FILA_MS = 4000;
const ICONE = path.join(__dirname, 'assets', 'img', 'balanca.ico');
const ESTE_PROGRAMA = { path: `"${process.execPath}"` }; // com aspas: o caminho tem espaços

const store = new Store();
const vinculo = abrirVinculo(store);
const balanca = new BalancaService();
const registrar = abrirRegistro(path.join(app.getPath('userData'), 'registro.txt'));
let janela = null;
let bandeja = null; // guardada aqui para o ícone não sumir
let produtos = null;
let atualizacao = null;
let ultimoUso = Date.now();
let saindo = false;
let proximaBusca = null;
let olharFila = null;
let recusado = false; // o ClickExpress não aceita este computador: só alguém entrando resolve

// ---------- ClickExpress ----------

const config = () => ({
  // o endereço é um só para todas as lojas: o que a 3.x deixava digitar não conta mais. Outro, só neste computador, nos testes
  prefixoAPI: /^http:\/\/127\.0\.0\.1:\d+\//.test(store.get('prefixoAPI', '')) ? store.get('prefixoAPI') : API,
  idEmpresa: store.get('idEmpresa', ''),
  // enquanto ninguém entra, vale o token que a 3.x guardou: a loja não para por causa da troca de versão
  token: vinculo.token() || store.get('token', ''),
  versao: app.getVersion(),
});

const conta = () => ({
  loja: vinculo.loja(),
  entrou: Boolean(vinculo.token()) && !recusado,
  configurado: Boolean(store.get('zebra', '')),
});

/** Toda consulta passa por aqui: se o ClickExpress deixou de aceitar este computador, a tela pede para entrar, uma vez. */
async function consultar(fazer) {
  try {
    const dados = await fazer(config());
    recusado = false;
    return dados;
  } catch (erro) {
    if (erro.faltaEntrar && !recusado) {
      recusado = true;
      avisarTela('conta', conta());
    }
    throw erro;
  }
}

/** A senha só passa por aqui: não é guardada nem registrada. */
async function entrar({ nome, senha }) {
  const { token, idempresa, loja } = await Api.entrar(config(), {
    nome: String(nome || '').trim(),
    senha: String(senha || ''),
    maquina: os.hostname(),
  });
  vinculo.guardar(token, loja);
  store.set('idEmpresa', String(idempresa));
  registrar(`Ligado ao ClickExpress, loja ${loja}`);
  await produtos.andando; // uma busca que já estava a caminho ia com o token anterior
  recusado = false;
  const lista = await buscarProdutos();
  return { ...conta(), produtos: lista };
}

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
    icon: ICONE,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'src', 'preload', 'preload.js'),
    },
  });
  // a janela só mostra a nossa tela: nada de abrir outra, nem de trocar por um arquivo solto em cima dela
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (evento) => evento.preventDefault());
  janela.webContents.on('console-message', (_evento, nivel, texto) => { if (nivel === 3) registrar(`Tela: ${texto}`); });
  janela.webContents.on('render-process-gone', (_evento, { reason }) => {
    if (saindo) return;
    registrar(`A tela caiu (${reason}) e foi aberta de novo`);
    janela.reload();
  });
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
  bandeja = new Tray(ICONE);
  bandeja.setToolTip('Gerenciador de Balança');
  bandeja.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir', click: mostrarJanela },
    { label: 'Configurações', click: () => { mostrarJanela(); avisarTela('abrir-ajustes'); } },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]));
  bandeja.on('click', mostrarJanela);
}

// ---------- junto com o computador ----------

/** O que vale agora no Windows, inclusive se desligaram pelo Gerenciador de Tarefas. */
const abreComOComputador = () => Boolean(app.getLoginItemSettings(ESTE_PROGRAMA).executableWillLaunchAtLogin);

function abrirComOComputador(liga) {
  store.set('abreComOComputador', liga);
  if (app.isPackaged) app.setLoginItemSettings({ ...ESTE_PROGRAMA, openAtLogin: liga });
}

/** Vem ligado. Também refaz a entrada que sumiu ou aponta para outra pasta, sem religar o que a pessoa desligou. */
function acertarInicio() {
  const liga = store.get('abreComOComputador', true);
  if (app.getLoginItemSettings(ESTE_PROGRAMA).openAtLogin !== liga) abrirComOComputador(liga);
}

// ---------- imprimir ----------

async function imprimir(zpl, etiqueta) {
  ultimoUso = Date.now();
  const impressora = store.get('zebra', '');
  const trabalho = await Impressora.imprimir(impressora, zpl);
  registrar(`Etiqueta: ${etiqueta}`);
  vigiarFila(impressora, trabalho);
}

/** O Windows aceita a etiqueta mesmo com a impressora desligada: ela fica na fila, e a tela precisa dizer isso. */
function vigiarFila(impressora, trabalho) {
  clearTimeout(olharFila);
  olharFila = setTimeout(() => {
    const presa = Impressora.naFila(impressora, trabalho);
    if (presa) registrar(`Etiqueta presa na fila da impressora ${impressora}`);
    avisarTela('fila', presa);
    if (presa) vigiarFila(impressora, trabalho);
  }, NA_FILA_MS);
}

// ---------- o que a tela pode pedir ----------

/** A tela recebe { ok, dados } ou { ok: false, erro } com um texto que a pessoa entende. */
function atender(canal, fazer) {
  ipcMain.handle(canal, async (_evento, pedido) => {
    try {
      return { ok: true, dados: await fazer(pedido || {}) };
    } catch (erro) {
      registrar(`${canal}: ${erro.message}`);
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

function atenderTela() {
  atender('comecar', () => ({
    produtos: produtos.estado(),
    balanca: balanca.estado(),
    imprimeAoEnviar: store.get('imprimeAoEnviar', true),
    conta: conta(),
    versao: app.getVersion(),
    atualizacao: atualizacao.estado(),
  }));

  atender('entrar', entrar);
  atender('atualizar-produtos', () => produtos.atualizar());

  atender('imprimir-peso', ({ id, gramas }) => {
    const produto = acharProduto(id);
    return imprimir(Etiqueta.zplPeso(produto, pesoValido(gramas)), `${produto.nome}, ${gramas} g`);
  });

  atender('imprimir-produto', ({ id, quantidade }) => {
    const produto = acharProduto(id);
    const copias = Math.min(100, Math.max(1, Math.trunc(quantidade) || 1));
    return imprimir(Etiqueta.zplProduto(produto, copias), `${produto.nome}, ${copias} un.`);
  });

  atender('comandas', async () => (await consultar(Api.comandas)).map((c) => ({
    idpedidovenda: c.idpedidovenda,
    mesa: c.idmesa || null,
    nome: c.nome || '',
  })));

  atender('por-na-comanda', ({ idpedidovenda, id, gramas }) => {
    const produto = acharProduto(id);
    const kg = pesoValido(gramas) / 1000;
    return consultar((com) => Api.porNaComanda(com, {
      idempresa: Number(com.idEmpresa),
      idpedidovenda,
      idproduto: produto.id,
      quantidade: kg,
      obs: `${produto.nome} - ${kg.toFixed(3)} kg`,
    })).then(() => true);
  });

  atender('imprime-ao-enviar', ({ liga }) => store.set('imprimeAoEnviar', Boolean(liga)));

  atender('ajustes', async () => ({
    porta: store.get('porta_balanca', ''),
    impressora: store.get('zebra', ''),
    comOComputador: abreComOComputador(),
    portas: await BalancaService.portas(),
    impressoras: Impressora.impressoras(),
  }));

  atender('salvar-ajustes', (novo) => {
    store.set('porta_balanca', String(novo.porta || ''));
    store.set('zebra', String(novo.impressora || ''));
    abrirComOComputador(Boolean(novo.comOComputador));
    balanca.ligar(store.get('porta_balanca'));
  });

  atender('procurar-atualizacao', () => atualizacao.procurar());
  atender('instalar-atualizacao', () => atualizacao.instalar());
}

// ---------- partida ----------

async function buscarProdutos() {
  const estado = await produtos.atualizar();
  avisarTela('produtos', estado);
  clearTimeout(proximaBusca);
  proximaBusca = setTimeout(buscarProdutos, estado.erro && !recusado ? SEM_PRODUTOS_MS : PRODUTOS_A_CADA_MS);
  return estado;
}

function iniciar() {
  registrar(`Aberto, versão ${app.getVersion()}`);
  Menu.setApplicationMenu(null);
  if (app.isPackaged) acertarInicio();
  produtos = new Produtos(path.join(app.getPath('userData'), 'produtos.json'), () => consultar(Api.produtos));
  atualizacao = ligarAtualizacao({
    app,
    powerMonitor,
    ultimoUso: () => ultimoUso,
    avisar: (estado) => avisarTela('atualizacao', estado),
  });
  atenderTela();
  criarJanela();
  criarBandeja();

  balanca.on('estado', (estado) => {
    if (estado.conectada) registrar(`Balança conectada em ${balanca.caminho}`);
    avisarTela('balanca', estado);
  });
  balanca.on('peso', (gramas) => {
    if (!balanca.automatica) ultimoUso = Date.now();
    avisarTela('peso', gramas);
  });
  balanca.ligar(store.get('porta_balanca', ''));

  buscarProdutos();

  powerMonitor.on('resume', () => {
    balanca.reabrir();
    buscarProdutos();
  });
}

const { error: noConsole } = console;
console.error = (...partes) => {
  noConsole(...partes);
  registrar(partes.map((p) => (p && p.stack) || p).join(' '));
};
process.on('uncaughtException', (erro) => console.error('Erro não tratado:', erro));

app.setAppUserModelId('com.jztech.gerenciador-balanca'); // o appId do instalador: um ícone só na barra do Windows
app.on('second-instance', mostrarJanela);
app.on('before-quit', () => {
  saindo = true;
  balanca.desligar();
});
app.whenReady().then(iniciar);
