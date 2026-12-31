/**
 * Trava antes de publicar: a versão nova se instala sozinha no computador da loja, sem ninguém por perto.
 *
 * Instala a versão que está publicada, abre e imprime com ela; põe a nova por cima e confere que ela abre, guarda as
 * configurações, manda a MESMA etiqueta para a fila do Windows e se atualiza sozinha.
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
const publicado = path.resolve(process.argv[2]);
const novo = path.resolve('dist', fs.readdirSync('dist').find((n) => /Setup.*\.exe$/.test(n)));
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const pasta = path.resolve('ensaio');
const papel = path.join(pasta, 'etiqueta.prn');
fs.mkdirSync(pasta, { recursive: true });

const powershell = (comando) => execFileSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; ${comando}`], { encoding: 'utf8' }).trim();
const feito = (texto) => console.log(`ok  ${texto}`);

async function instalar(exe) {
  const [codigo] = await Promise.race([once(spawn(exe, ['/S'], { stdio: 'ignore' }), 'exit'), espera(120000, ['parou no meio'])]);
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
let buscas = 0;
const servidor = http.createServer((req, res) => {
  const arquivo = path.basename(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (req.url.startsWith('/atualizacao/')) {
    if (arquivo === 'latest.yml') return res.end(fs.readFileSync('dist/latest.yml', 'utf8').replace(/^version: .*/m, 'version: 99.0.0'));
    if (!fs.existsSync(path.join('dist', arquivo))) return res.writeHead(404).end();
    return fs.createReadStream(path.join('dist', arquivo)).pipe(res);
  }
  if (req.headers.authorization !== 'Bearer ensaio') return res.writeHead(401).end('{"error":"token inválido"}');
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

const versao = (exe) => powershell(`(Get-Item '${exe}').VersionInfo.ProductVersion`).replace(/(\d+\.\d+\.\d+)\.0$/, '$1');

/** Abre e espera os produtos na tela. Devolve também quanto demorou. */
async function abrir(exe) {
  const inicio = Date.now();
  const programa = await _electron.launch({ executablePath: exe });
  const tela = await programa.firstWindow();
  programa.on('console', (m) => console.log('[programa]', m.text()));
  tela.on('console', (m) => console.log('[tela]', m.text()));
  tela.on('pageerror', (e) => console.log('[tela]', e.message));
  await tela.getByText(/menta do ensaio/i).first().waitFor().catch((erro) => { fotografarWindows('abrir'); throw erro; });
  return { programa, tela, ms: Date.now() - inicio };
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

await instalar(publicado);
const [antes] = instalados();
await (await abrir(antes)).programa.evaluate(() => process.exit(0)).catch(() => {}); // a 1ª abertura é mais lenta: não conta
await espera(2000);
const velha = await abrir(antes);
const versaoVelha = versao(antes);
const etiquetaVelha = await noPapel(() => (versaoVelha.startsWith('3.') // a tela antiga era outra
  ? velha.tela.evaluate((produto) => window.electronAPI.printEtiqueta({ peso: 284, produto }), SABOR)
  : pesarEImprimir(velha.tela, 'Menta')));
feito(`${versaoVelha} instalada, aberta em ${velha.ms} ms e imprimindo`);

await instalar(novo); // com a antiga ainda aberta, como vai estar na loja
assert.deepEqual(instalados(), [antes], 'a nova tem que ficar no lugar da antiga');
await (await abrir(antes)).programa.evaluate(() => process.exit(0)).catch(() => {});
await espera(2000);
let { programa, tela, ms } = await abrir(antes);
assert.equal(versao(antes), version);
feito(`${version} instalada por cima, com a antiga aberta; abriu em ${ms} ms`);

const { dados: ajustes } = await tela.evaluate(() => window.programa.ajustes());
assert.equal(ajustes.porta, 'COM3');
assert.equal(ajustes.impressora, IMPRESSORA);
assert.equal(ajustes.temToken, true);
assert.ok(ajustes.impressoras.includes(IMPRESSORA) && Array.isArray(ajustes.portas));
feito('configurações da loja guardadas; vê as impressoras e as portas');

assert.equal(await noPapel(() => pesarEImprimir(tela, 'Menta')), etiquetaVelha);
await tela.screenshot({ path: path.join(pasta, 'tela.png') });
feito('etiqueta que chega na impressora: igual à da versão anterior');
await tela.locator('#imprimir', { hasText: 'de novo' }).waitFor();
assert.match(await noPapel(() => pesarEImprimir(tela, 'Limão')), /^\^XA\n\^CI28\n[^]*Produto: limão do ensaio granel/);
feito('nome com acento chega em UTF-8');

// a próxima versão, servida daqui (é o mesmo instalador, dizendo que é a 99)
fs.writeFileSync(path.join(path.dirname(antes), 'resources', 'app-update.yml'), `provider: generic\nurl: ${endereco}atualizacao/\nupdaterCacheDirName: ensaio-updater\n`);
await programa.evaluate(() => process.exit(0)).catch(() => {});
await espera(2000);
({ programa, tela } = await abrir(antes));
await tela.locator('#abrir-ajustes').click();
await tela.locator('#atualizacao').click();
await tela.locator('#atualizacao', { hasText: 'Instalar a 99.0.0 agora' }).waitFor({ timeout: 120000 });
const buscasAntes = buscas;
await tela.locator('#atualizacao').click();
await ate('o programa voltar sozinho depois de se atualizar', () => buscas > buscasAntes, 120000);
assert.ok(!fs.readFileSync(path.join(path.dirname(antes), 'resources', 'app-update.yml'), 'utf8').includes('generic'));
feito('achou a versão nova, baixou, instalou e abriu de novo sozinha');
process.exit(0);
