/**
 * Trava antes de publicar: a versão nova se instala sozinha no computador da loja, sem ninguém por perto.
 *
 * Instala a versão que está publicada, abre e imprime com ela; põe a nova por cima, com dois cliques, e confere que ela
 * abre uma só vez, guarda as configurações, manda a MESMA etiqueta para a fila do Windows, entra com usuário e senha,
 * avisa quando a impressora está parada, inicia junto com o computador, se atualiza sozinha e se desinstala sem deixar
 * rastro.
 *
 *   node script/ensaio-windows.mjs <instalador da versão publicada>
 *
 * Só na máquina descartável do GitHub: instala programa, cria impressora e mexe no perfil do Windows.
 * O ClickExpress é de mentira (localhost) e a impressora escreve num arquivo.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as espera } from 'node:timers/promises';
import { _electron } from 'playwright-core';

if (process.platform !== 'win32' || !process.env.GITHUB_ACTIONS) throw new Error('Só na máquina descartável do GitHub.');

const EXE = 'Gerenciador Balanca.exe';
const IMPRESSORA = 'Zebra de mentira';
const ATALHO = 'Gerenciador de Balança.lnk';
const INICIO = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const publicado = path.resolve(process.argv[2]);
const novo = path.resolve('dist', fs.readdirSync('dist').find((n) => /Setup.*\.exe$/.test(n)));
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const pasta = path.resolve('ensaio');
const papel = path.join(pasta, 'etiqueta.prn');
fs.mkdirSync(pasta, { recursive: true });

const powershell = (comando) => execFileSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; ${comando}`], { encoding: 'utf8' }).trim();
const feito = (texto) => console.log(`ok  ${texto}`);

/** Roda e devolve o código de saída, ou desiste em 2 minutos. */
async function rodar(exe, ...opcoes) {
  const [codigo] = await Promise.race([once(spawn(exe, opcoes, { stdio: 'ignore' }), 'exit'), espera(120000, ['parou no meio'])]);
  return codigo;
}

async function instalar(exe, ...opcoes) {
  const codigo = await rodar(exe, ...opcoes);
  if (codigo === 0) return;
  fotografarWindows('instalador');
  throw new Error(`Instalador ${path.basename(exe)}: ${codigo}`);
}

/** O que está aberto no Windows quando algo trava: a foto fica com o instalador, nos arquivos da rodada. */
function fotografarWindows(nome) {
  console.log(powershell("Get-Process | Where-Object { $_.Name -match 'Balanca|Uninstall|Setup|old-un|Un_' } | Format-Table Id, Name, MainWindowTitle, Path -AutoSize | Out-String -Width 220"));
  powershell(`Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $t = [System.Windows.Forms.SystemInformation]::VirtualScreen; $b = New-Object System.Drawing.Bitmap $t.Width, $t.Height; [System.Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save('${path.join(pasta, `${nome}.png`)}')`);
}

async function ate(oQue, condicao, ms = 60000) {
  for (const fim = Date.now() + ms; Date.now() < fim; await espera(200)) {
    const valor = await condicao();
    if (valor) return valor;
  }
  throw new Error(`Não aconteceu a tempo: ${oQue}`);
}

// ---------- ClickExpress de mentira, que também serve a atualização ----------

const SABOR = { idproduto: 1, nome: 'menta do ensaio granel', preco: 35, cod_barras: '102' };
const ACENTO = { idproduto: 2, nome: 'limão do ensaio granel', preco: 35, cod_barras: '103' };
const DO_COMPUTADOR = `jvb_${'a1'.repeat(32)}`;
const SENHA = 'senha do ensaio';
let aceita = 'ensaio'; // o token que a versão anterior deixou guardado
let buscas = 0;
const servidor = http.createServer(async (req, res) => {
  const arquivo = path.basename(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (req.url.startsWith('/atualizacao/')) {
    if (arquivo === 'latest.yml') return res.end(fs.readFileSync('dist/latest.yml', 'utf8').replace(/^version: .*/m, 'version: 99.0.0'));
    if (!fs.existsSync(path.join('dist', arquivo))) return res.writeHead(404).end();
    return fs.createReadStream(path.join('dist', arquivo)).pipe(res);
  }
  if (req.url === '/balanca/entrar') {
    const { nome, senha } = JSON.parse(Buffer.concat(await req.toArray()));
    if (nome !== 'balcao' || senha !== SENHA) return res.writeHead(400).end('{"result":"","error":"Nome e/ou senha não conferem"}');
    aceita = DO_COMPUTADOR;
    return res.end(JSON.stringify({ error: false, result: { token: aceita, idempresa: 4, loja: 'Loja do Ensaio' } }));
  }
  if (req.headers.authorization !== `Bearer ${aceita}`) return res.writeHead(401).end('{"error":"token inválido"}');
  buscas += 1;
  return setTimeout(() => res.end(JSON.stringify({ error: false, result: [SABOR, ACENTO] })), 500);
});
await new Promise((ok) => { servidor.listen(0, '127.0.0.1', ok); });
const endereco = `http://127.0.0.1:${servidor.address().port}/`;

// ---------- o programa ----------

function instalados() {
  const programas = path.join(process.env.LOCALAPPDATA, 'Programs');
  return [programas, process.env.ProgramFiles]
    .flatMap((raiz) => fs.readdirSync(raiz).map((nome) => path.join(raiz, nome, EXE)))
    .filter((exe) => fs.existsSync(exe));
}

/** Onde o Windows mostra o programa: a área de trabalho e o menu Iniciar, da pessoa e de todos. */
function atalhos() {
  const iniciar = ['Microsoft', 'Windows', 'Start Menu', 'Programs'];
  return [
    path.join(process.env.USERPROFILE, 'Desktop'), path.join(process.env.PUBLIC, 'Desktop'),
    path.join(process.env.APPDATA, ...iniciar), path.join(process.env.ProgramData, ...iniciar),
  ].flatMap((pasta) => fs.readdirSync(pasta).filter((nome) => /^Gerenciador.*lnk$/.test(nome)));
}

const comOComputador = () => powershell(`(Get-Item '${INICIO}').GetValue('com.jztech.gerenciador-balanca')`);
const comJanela = "Get-Process -Name 'Gerenciador Balanca' -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0";
const naTela = () => powershell(`@(${comJanela}).Count`) === '1'; // para o Windows, janela escondida não conta
const abertos = () => Number(powershell(`@(Get-CimInstance Win32_Process -Filter "Name='${EXE}'" | Where-Object { $_.CommandLine -notmatch '--type=' }).Count`));
const fechar = () => powershell("Stop-Process -Name 'Gerenciador Balanca' -Force -ErrorAction SilentlyContinue; Start-Sleep 2");
const impressoraFaz = (metodo) => powershell(`Get-CimInstance Win32_Printer -Filter "Name='${IMPRESSORA}'" | Invoke-CimMethod -MethodName ${metodo} | Out-Null`);

const versao = (exe) => powershell(`(Get-Item '${exe}').VersionInfo.ProductVersion`).replace(/(\d+\.\d+\.\d+)\.0$/, '$1');

/** Abre e espera os produtos na tela. Devolve também quanto demorou. Sem ninguém ter entrado, a tela convida: "Depois". */
async function abrir(exe) {
  const inicio = Date.now();
  const programa = await _electron.launch({ executablePath: exe });
  const tela = await programa.firstWindow();
  programa.on('console', (m) => console.log('[programa]', m.text()));
  tela.on('console', (m) => console.log('[tela]', m.text()));
  tela.on('pageerror', (e) => console.log('[tela]', e.message));
  await tela.getByText(/menta do ensaio/i).first().waitFor().catch((erro) => { fotografarWindows('abrir'); throw erro; });
  const ms = Date.now() - inicio;
  const convite = tela.locator('#entrar');
  if (await convite.isVisible()) await convite.getByText('Depois').click();
  return { programa, tela, ms };
}

/** Pesa 284 g pelo teclado da tela, escolhe o sabor e imprime. */
async function pesarEImprimir(tela, sabor) {
  await tela.locator('#abrir-teclado').click();
  for (const n of '284') await tela.locator('#teclas button', { hasText: n }).click();
  await tela.locator('#usar-peso').click();
  await tela.locator('#grade-balanca .item', { hasText: sabor }).click();
  await tela.locator('#imprimir').click();
  await tela.locator('#imprimir', { hasText: 'enviada' }).waitFor();
}

async function noPapel(imprimir) {
  fs.rmSync(papel, { force: true });
  await imprimir();
  return ate('etiqueta na impressora', () => fs.existsSync(papel) && fs.readFileSync(papel, 'utf8').includes('^XZ') && fs.readFileSync(papel, 'utf8'));
}

// ---------- ensaio ----------

powershell(`Add-PrinterDriver -Name 'Generic / Text Only'; Add-PrinterPort -Name '${papel}'; Add-Printer -Name '${IMPRESSORA}' -DriverName 'Generic / Text Only' -PortName '${papel}'`);
const perfil = path.join(process.env.APPDATA, 'gerenciador-balanca');
fs.mkdirSync(perfil, { recursive: true });
fs.writeFileSync(path.join(perfil, 'config.json'), JSON.stringify({ porta_balanca: 'COM3', zebra: IMPRESSORA, prefixoAPI: endereco, idEmpresa: '4', token: 'ensaio' }));

await instalar(publicado, '/S');
const [antes] = instalados();
await abrir(antes); // a 1ª abertura é mais lenta: não conta
fechar();
const velha = await abrir(antes);
const versaoVelha = versao(antes);
const etiquetaVelha = await noPapel(() => (versaoVelha.startsWith('3.') // a tela antiga era outra
  ? velha.tela.evaluate((produto) => window.electronAPI.printEtiqueta({ peso: 284, produto }), SABOR)
  : pesarEImprimir(velha.tela, 'Menta')));
feito(`${versaoVelha} instalada, aberta em ${velha.ms} ms e imprimindo`);

let vistas = buscas;
await instalar(novo); // dois cliques, sem pergunta nenhuma e com a antiga ainda aberta, como vai ser na loja
await ate('o programa abrir sozinho depois de instalado', () => buscas > vistas);
assert.deepEqual(instalados(), [antes], 'a nova tem que ficar no lugar da antiga');
assert.deepEqual(atalhos(), [ATALHO, ATALHO], 'um ícone na área de trabalho e um no menu Iniciar');
powershell('(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2');
fotografarWindows('area-de-trabalho');
fechar();
let { programa, tela, ms } = await abrir(antes);
assert.equal(versao(antes), version);
feito(`${version} instalada por cima, com a antiga aberta, sem pergunta; abriu em ${ms} ms`);

powershell(`(${comJanela}).CloseMainWindow()`); // o X da janela
await ate('o X esconder a janela', () => !naTela());
assert.equal(abertos(), 1, 'o X esconde, não fecha');
assert.deepEqual(await Promise.all([rodar(antes), rodar(antes), rodar(antes)]), [0, 0, 0]); // três cliques impacientes
await ate('a janela voltar', naTela);
assert.equal(abertos(), 1);
feito('aberto três vezes seguidas: continua um só, e a janela escondida volta');

const marcarInicio = async (liga) => {
  await tela.locator('#abrir-ajustes').click();
  await tela.evaluate(() => window.programa.ajustes()); // quando esta resposta chega, a da tela já chegou
  assert.equal(await tela.locator('[name=comOComputador]').isChecked(), !liga);
  await tela.locator('[name=comOComputador]').setChecked(liga);
  await tela.locator('#form-ajustes .sim').click();
  await tela.locator('#ajustes').waitFor({ state: 'hidden' });
};
assert.equal(comOComputador(), `"${antes}"`);
await marcarInicio(false);
assert.equal(comOComputador(), '');
await marcarInicio(true);
assert.equal(comOComputador(), `"${antes}"`);
feito('inicia junto com o computador, e a opção liga e desliga');

const { dados: ajustes } = await tela.evaluate(() => window.programa.ajustes());
assert.equal(ajustes.porta, 'COM3');
assert.equal(ajustes.impressora, IMPRESSORA);
assert.ok(ajustes.impressoras.includes(IMPRESSORA) && Array.isArray(ajustes.portas));
feito('configurações da loja guardadas; vê as impressoras e as portas');

assert.equal(await noPapel(() => pesarEImprimir(tela, 'Menta')), etiquetaVelha);
await tela.screenshot({ path: path.join(pasta, 'tela.png') });
feito('etiqueta que chega na impressora: igual à da versão anterior');
await tela.locator('#imprimir', { hasText: 'de novo' }).waitFor();
assert.match(await noPapel(() => pesarEImprimir(tela, 'Limão')), /^\^XA\n\^CI28\n[^]*Produto: limão do ensaio granel/);
feito('nome com acento chega em UTF-8');

impressoraFaz('Pause');
await noPapel(async () => {
  await tela.locator('#imprimir', { hasText: 'de novo' }).waitFor();
  await pesarEImprimir(tela, 'Menta');
  await tela.locator('#erro', { hasText: 'esperando a impressora' }).waitFor();
  assert.ok(!fs.existsSync(papel));
  impressoraFaz('Resume');
});
await tela.locator('#erro').waitFor({ state: 'hidden' });
feito('impressora parada: a tela avisa, a etiqueta sai depois e o aviso some');

const entrar = async (senha) => {
  await tela.locator('[name=nome]').fill('balcao');
  await tela.locator('[name=senha]').fill(senha);
  await tela.locator('#form-entrar .sim').click();
};
await tela.locator('#abrir-ajustes').click();
await tela.locator('#abrir-entrada').click();
await entrar('errada');
await tela.locator('#entrar-recado', { hasText: 'não conferem' }).waitFor();
await entrar(SENHA);
await tela.locator('#entrar').waitFor({ state: 'hidden' });
await tela.locator('#loja', { hasText: 'Loja do Ensaio' }).waitFor();
const guardado = fs.readFileSync(path.join(perfil, 'config.json'), 'utf8');
const { token: antigo, vinculo } = JSON.parse(guardado);
assert.equal(antigo, undefined, 'o token colado à mão sai do computador');
assert.equal(vinculo.cifrado, true);
assert.ok(![DO_COMPUTADOR, SENHA].some((segredo) => guardado.includes(segredo)));
feito('entra com usuário e senha: o computador ganha o token dele, cifrado pelo Windows, e o antigo sai');

// a próxima versão, servida daqui (é o mesmo instalador, dizendo que é a 99)
fs.writeFileSync(path.join(path.dirname(antes), 'resources', 'app-update.yml'), `provider: generic\nurl: ${endereco}atualizacao/\nupdaterCacheDirName: ensaio-updater\n`);
fechar();
vistas = buscas;
spawn(comOComputador(), { shell: true, stdio: 'ignore' }); // o que o Windows faz ao ligar
await ate('o programa abrir pelo início do Windows', () => buscas > vistas);
fechar();
({ programa, tela } = await abrir(antes));
await tela.locator('#abrir-ajustes').click();
await tela.locator('#atualizacao').click();
await tela.locator('#atualizacao', { hasText: 'Instalar a 99.0.0 agora' }).waitFor({ timeout: 120000 });
vistas = buscas;
await tela.locator('#atualizacao').click();
await ate('o programa voltar sozinho depois de se atualizar', () => buscas > vistas, 120000);
assert.ok(!fs.readFileSync(path.join(path.dirname(antes), 'resources', 'app-update.yml'), 'utf8').includes('generic'));
assert.equal(comOComputador(), `"${antes}"`);
feito('achou a versão nova, baixou, instalou e abriu de novo sozinha, sem pedir a senha outra vez');

spawn(path.join(path.dirname(antes), 'Uninstall Gerenciador Balanca.exe'), ['/S'], { stdio: 'ignore' });
await ate('desinstalar', () => !fs.existsSync(antes) && atalhos().length === 0 && comOComputador() === '');
assert.ok(fs.existsSync(path.join(perfil, 'config.json')));
feito('desinstala por inteiro e guarda as configurações para uma próxima vez');
process.exit(0);
