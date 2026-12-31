'use strict';

// `programa` (preload.js) e `Etiqueta` (etiqueta.js) já são globais. Não redeclare: o Electron tranca o nome e a tela não abre.
const $ = (id) => document.getElementById(id);

// Depois deste tempo sem ninguém mexer, o peso some da tela: o próximo cliente nunca pega o peso do anterior.
const RECOMECA_MS = 90 * 1000;
const ENVIADA_MS = 1600;
const PRESA = 'A etiqueta está esperando a impressora. Veja se ela está ligada, com o cabo e com etiqueta: aí sai sozinha, não precisa imprimir de novo.';

const tela = {
  aba: 'balanca',
  produtos: [],
  buscando: true, // primeira busca ainda não voltou
  escolhido: { balanca: null, etiquetas: null }, // id do produto em cada aba
  filtro: '',
  gramas: null,
  impressa: false, // este peso já virou etiqueta
  naComanda: false, // este peso já foi para uma comanda
  imprimindo: 0, // etiquetas a caminho da impressora: o botão espera, para um toque duplo não sair em dobro
  enviada: false, // aviso rápido no botão, logo depois de imprimir
  presa: false, // o Windows aceitou a etiqueta, mas a impressora não está puxando
  quantidade: 1,
  balanca: { porta: '', conectada: false, automatica: null },
  imprimeAoEnviar: true,
};

// ---------- textos ----------

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dinheiro = (valor) => reais.format(valor);
const quilos = (gramas) => Etiqueta.pesoKg(gramas).replace('.', ',');
const simples = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const maiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
/** "cereja lyptos granel" → "Cereja lyptos". Só na tela: na etiqueta sai o nome do cadastro. */
const sabor = (nome) => maiuscula(nome.replace(/\bgranel\b/i, '').replace(/\s+/g, ' ').trim()).replace(/\//g, '/\u200b');

function escrever(elemento, texto) {
  if (elemento.textContent !== texto) elemento.textContent = texto;
}

/** Troca o texto do botão por uns segundos: o recado aparece onde a pessoa acabou de tocar. */
function responderNoBotao(botao, texto, ms = 2500) {
  const antes = botao.dataset.texto || botao.textContent;
  botao.dataset.texto = antes;
  botao.textContent = texto;
  clearTimeout(botao.relogio);
  botao.relogio = setTimeout(() => { botao.textContent = antes; }, ms);
}

// ---------- produtos ----------

const granel = (p) => /granel/i.test(p.nome);
const daAba = (aba) => (aba === 'balanca' ? tela.produtos.filter(granel) : tela.produtos);
const escolhido = () => tela.produtos.find((p) => p.id === tela.escolhido[tela.aba]) || null;

function receberProdutos({ lista, em, erro }) {
  const quando = em && new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  $('recado').hidden = !erro;
  $('recado').textContent = erro && quando ? `${erro} Estes são os produtos de ${quando}.` : erro;

  const novos = JSON.stringify(lista);
  if (novos === receberProdutos.antes) return filtrar();
  receberProdutos.antes = novos;
  tela.produtos = lista
    .map((p) => ({ ...p, chave: simples(`${p.nome} ${p.cod_barras}`), palavra: simples(p.nome).split(' ')[0] }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  montarGrade('balanca');
  montarGrade('etiquetas');
  montarFiltros();
  filtrar();
  return pintar();
}

function montarGrade(aba) {
  const grade = $(`grade-${aba}`);
  const itens = daAba(aba).map((p) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'item';
    botao.dataset.id = p.id;
    botao.setAttribute('aria-pressed', false);
    const nome = document.createElement('span');
    nome.textContent = aba === 'balanca' ? sabor(p.nome) : maiuscula(p.nome);
    botao.append(nome);
    if (aba === 'etiquetas') {
      const preco = document.createElement('small');
      preco.textContent = dinheiro(p.preco);
      botao.append(preco);
    }
    return botao;
  });
  const nada = document.createElement('p');
  nada.className = 'nada';
  grade.replaceChildren(...itens, nada);
  grade.classList.toggle('poucos', itens.length <= 12);
}

/** Botões com a primeira palavra que mais se repete (Bomba, Copo, Erva…): busca sem teclado. */
function montarFiltros() {
  const vezes = new Map();
  for (const { palavra } of tela.produtos) if (palavra.length > 2) vezes.set(palavra, (vezes.get(palavra) || 0) + 1);
  const palavras = [...vezes].filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([p]) => p);
  if (!palavras.includes(tela.filtro)) tela.filtro = '';
  $('filtros').replaceChildren(...['', ...palavras].map((palavra) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.dataset.palavra = palavra;
    const original = tela.produtos.find((p) => p.palavra === palavra);
    botao.textContent = palavra ? maiuscula(original.nome.split(' ')[0].toLowerCase()) : 'Tudo';
    return botao;
  }));
}

/** Mostra só o que combina com a busca e o filtro. Devolve os ids que ficaram. */
function filtrar() {
  const palavras = simples($('busca').value).split(' ').filter(Boolean);
  $('limpar').hidden = !palavras.length;
  const grade = $(`grade-${tela.aba}`);
  const passam = daAba(tela.aba)
    .filter((p) => palavras.every((w) => p.chave.includes(w)) && (tela.aba === 'balanca' || !tela.filtro || p.palavra === tela.filtro))
    .map((p) => p.id);
  const mostra = new Set(passam.map(String));
  for (const item of grade.querySelectorAll('.item')) item.hidden = !mostra.has(item.dataset.id);
  for (const botao of $('filtros').children) botao.setAttribute('aria-pressed', botao.dataset.palavra === tela.filtro);

  const nada = grade.querySelector('.nada');
  nada.hidden = passam.length > 0;
  if (!tela.produtos.length) nada.textContent = tela.buscando ? 'Buscando os produtos…' : 'Nenhum produto ainda. Toque em Atualizar.';
  else if (palavras.length) nada.textContent = `Nada com “${$('busca').value.trim()}”. Confira o nome ou toque em Limpar.`;
  else nada.textContent = 'Nenhum produto a granel. No cadastro do ClickExpress, o nome precisa ter a palavra “granel”.';
  return passam;
}

function limparBusca() {
  if (!$('busca').value) return;
  $('busca').value = '';
  filtrar();
}

// ---------- o que a pessoa faz ----------

function irPara(aba) {
  if (aba === tela.aba) return;
  tela.aba = aba;
  tela.enviada = false;
  document.body.dataset.aba = aba;
  for (const botao of document.querySelectorAll('.abas button')) botao.setAttribute('aria-pressed', botao.dataset.aba === aba);
  $('busca').value = '';
  falhar('');
  filtrar();
  pintar();
}

/** Outra pesagem: nada do peso anterior continua valendo. */
function novoPeso(gramas) {
  Object.assign(tela, { gramas, impressa: false, naComanda: false });
}

function escolher(id) {
  if (tela.aba === 'balanca') {
    // o peso que está na tela já foi usado: tocar num sabor começa outra pesagem
    if (tela.impressa || tela.naComanda) novoPeso(tela.balanca.automatica ? tela.gramas : null);
  } else if (tela.escolhido.etiquetas !== id) tela.quantidade = 1;
  tela.escolhido[tela.aba] = id;
  tela.enviada = false;
  falhar('');
  limparBusca();
  pintar();
}

function chegouPeso(gramas) {
  if (tela.balanca.automatica === false) { // alguém apertou ENVIA
    novoPeso(gramas);
    tela.enviada = false;
    irPara('balanca');
    if ($('teclado').open) $('teclado').close();
    falhar('');
    mexeu();
    if (tela.imprimeAoEnviar && gramas > 0 && escolhido()) imprimir();
  } else if (gramas !== tela.gramas) novoPeso(gramas);
  pintar();
}

async function imprimir() {
  const produto = escolhido();
  const { aba, gramas, quantidade } = tela;
  if (!produto || (aba === 'balanca' && !(gramas > 0))) return;
  falhar('');
  tela.imprimindo += 1;
  pintar();
  const resposta = aba === 'balanca'
    ? await programa.imprimirPeso({ id: produto.id, gramas })
    : await programa.imprimirProduto({ id: produto.id, quantidade });
  tela.imprimindo -= 1;
  if (!resposta.ok) {
    falhar(resposta.erro);
    pintar();
    return;
  }
  if (aba === 'balanca' && gramas === tela.gramas) tela.impressa = true;
  tela.enviada = true;
  clearTimeout(imprimir.relogio);
  imprimir.relogio = setTimeout(() => {
    tela.enviada = false;
    if (tela.quantidade === quantidade) tela.quantidade = 1; // um toque sem querer não repete as 20
    pintar();
  }, ENVIADA_MS);
  $('etiqueta').classList.remove('saiu');
  void $('etiqueta').offsetWidth; // recomeça a animação
  $('etiqueta').classList.add('saiu');
  pintar();
}

/** Mostra o problema. Com texto vazio, some, a não ser que a etiqueta continue presa na fila. */
function falhar(texto) {
  const mostrar = texto || (tela.presa ? PRESA : '');
  $('erro').hidden = !mostrar;
  escrever($('erro'), mostrar);
  document.body.classList.toggle('com-erro', Boolean(mostrar));
}

function mexeu() {
  clearTimeout(mexeu.relogio);
  mexeu.relogio = setTimeout(recomecar, RECOMECA_MS);
}

/** Tela limpa para o próximo cliente. Sabor escolhido que ainda espera o peso não se perde. */
function recomecar() {
  if (document.querySelector('dialog[open]')) return;
  if (tela.balanca.automatica ? !tela.impressa : tela.gramas === null) return;
  tela.escolhido.balanca = null;
  novoPeso(tela.balanca.automatica ? tela.gramas : null);
  falhar('');
  if (tela.aba === 'balanca') limparBusca();
  pintar();
}

// ---------- pintar ----------

function campo(elemento, texto, falta, agora = false) {
  elemento.classList.toggle('falta', falta);
  elemento.classList.toggle('agora', agora);
  escrever(elemento, texto);
}

function marcar(grade, id) {
  const antes = grade.querySelector('[aria-pressed="true"]');
  const agora = id === null ? null : grade.querySelector(`[data-id="${id}"]`);
  if (antes === agora) return;
  if (antes) antes.setAttribute('aria-pressed', false);
  if (agora) agora.setAttribute('aria-pressed', true);
}

function pintar() {
  const produto = escolhido();
  const { gramas, quantidade, balanca } = tela;
  const pesando = tela.aba === 'balanca';
  const pronta = Boolean(produto) && (!pesando || gramas > 0);
  marcar($(`grade-${tela.aba}`), tela.escolhido[tela.aba]);

  // a etiqueta
  if (produto) campo($('nome'), pesando ? sabor(produto.nome) : maiuscula(produto.nome), false);
  else campo($('nome'), pesando ? 'Toque no sabor' : 'Toque no produto', true, true);
  escrever($('preco'), produto && pesando ? `${dinheiro(produto.preco)} o quilo` : '');
  if (gramas !== null) {
    campo($('peso'), quilos(gramas), false);
    const kg = document.createElement('small');
    kg.textContent = 'kg';
    $('peso').append(kg);
  } else {
    let texto = 'Aperte ENVIA na balança';
    if (!balanca.porta) texto = 'Escolha a balança em Configurações';
    else if (balanca.ocupada) texto = 'Feche o outro programa que usa a balança';
    else if (!balanca.conectada) texto = 'Balança sem conexão: confira o cabo';
    else if (balanca.automatica) texto = 'Ponha o produto na balança';
    campo($('peso'), texto, true, Boolean(produto));
  }
  let rotulo = 'Total';
  if (!pesando) rotulo = 'Preço';
  else if (gramas === 0) rotulo = 'A balança mandou zero';
  escrever($('total-rotulo'), rotulo);
  let valor = '';
  let codigo = '';
  if (pronta) {
    valor = dinheiro(pesando ? Etiqueta.total(gramas, produto.preco) : produto.preco);
    codigo = pesando ? Etiqueta.codigoPeso(produto, gramas) : Etiqueta.codigoProduto(produto);
  }
  escrever($('total'), valor);
  escrever($('codigo'), codigo);

  // os botões
  escrever($('quantidade'), String(quantidade));
  $('ja-imprime').setAttribute('aria-pressed', tela.imprimeAoEnviar);
  $('so-mostra').setAttribute('aria-pressed', !tela.imprimeAoEnviar);
  $('ao-enviar').hidden = Boolean(balanca.automatica); // peso ao vivo: não existe "apertar ENVIA"
  $('abrir-comandas').disabled = !pronta || tela.naComanda; // o mesmo peso não entra duas vezes na conta

  const deNovo = pesando && tela.impressa;
  const uma = pesando || quantidade === 1;
  let acao = 'Imprimir etiqueta';
  if (!pesando) acao = uma ? 'Imprimir 1 etiqueta' : `Imprimir ${quantidade} etiquetas`;
  if (deNovo) acao = 'Imprimir de novo';
  if (tela.enviada) acao = uma ? 'Etiqueta enviada ✓' : 'Etiquetas enviadas ✓';
  escrever($('imprimir'), acao);
  $('imprimir').disabled = !pronta || tela.enviada || tela.imprimindo > 0;
  $('imprimir').classList.toggle('enviada', tela.enviada);
  $('imprimir').classList.toggle('de-novo', deNovo && !tela.enviada);

  let ligada = 'Balança conectada';
  if (!balanca.conectada) ligada = balanca.porta ? 'Balança sem conexão' : 'Falta escolher a balança';
  escrever($('ligada'), ligada);
  $('ligada').classList.toggle('sem', !balanca.conectada);
  if ($('comandas').open) resumirComanda();
}

// ---------- pôr na comanda ----------

let comandas = [];
let comanda = null;

const nomeComanda = (c) => (c.mesa ? `Mesa ${c.mesa}` : `Pedido ${c.idpedidovenda}`);

function resumirComanda() {
  const produto = escolhido();
  if (!produto || !(tela.gramas > 0)) return;
  escrever($('comandas-resumo'), `${quilos(tela.gramas)} kg de ${sabor(produto.nome)}, ${dinheiro(Etiqueta.total(tela.gramas, produto.preco))}`);
}

function dizer(id, texto, ruim = false) {
  $(id).textContent = texto;
  $(id).classList.toggle('ruim', ruim);
}

async function abrirComandas() {
  comandas = [];
  $('comandas-lista').replaceChildren();
  marcarComanda(null);
  resumirComanda();
  dizer('comandas-recado', 'Buscando as comandas abertas…');
  $('comandas').showModal();
  const resposta = await programa.comandas();
  if (!resposta.ok) {
    dizer('comandas-recado', resposta.erro, true);
    return;
  }
  comandas = resposta.dados;
  dizer('comandas-recado', comandas.length ? '' : 'Nenhuma comanda aberta agora.');
  $('comandas-lista').replaceChildren(...comandas.map((c) => {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'item';
    botao.dataset.id = c.idpedidovenda;
    const nome = document.createElement('span');
    nome.textContent = nomeComanda(c);
    const quem = document.createElement('small');
    quem.textContent = c.nome;
    botao.append(nome, quem);
    return botao;
  }));
}

function marcarComanda(id) {
  comanda = comandas.find((c) => String(c.idpedidovenda) === id) || null;
  marcar($('comandas-lista'), id);
  $('confirmar-comanda').disabled = !comanda;
  $('confirmar-comanda').textContent = comanda ? `Pôr na ${nomeComanda(comanda)}`.replace('na Pedido', 'no Pedido') : 'Escolha a comanda';
}

async function confirmarComanda() {
  const produto = escolhido();
  if (!comanda || !produto) return;
  $('confirmar-comanda').disabled = true;
  dizer('comandas-recado', 'Enviando…');
  const resposta = await programa.porNaComanda({ idpedidovenda: comanda.idpedidovenda, id: produto.id, gramas: tela.gramas });
  if (!resposta.ok) {
    $('confirmar-comanda').disabled = false;
    dizer('comandas-recado', resposta.erro, true);
    return;
  }
  tela.naComanda = true;
  responderNoBotao($('abrir-comandas'), `${nomeComanda(comanda)} ✓`, 4000);
  $('comandas').close();
  pintar();
}

// ---------- digitar o peso ----------

let digitado = 0;

function teclar(tecla) {
  if (/^\d$/.test(tecla)) digitado = digitado > 9999 ? digitado : digitado * 10 + Number(tecla);
  else if (tecla === 'Apagar') digitado = Math.trunc(digitado / 10);
  else digitado = 0;
  $('visor').textContent = quilos(digitado);
  $('usar-peso').disabled = !digitado;
}

function usarPesoDigitado() {
  if (!digitado) return;
  novoPeso(digitado);
  tela.enviada = false;
  $('teclado').close();
  falhar('');
  pintar();
}

// ---------- entrar no ClickExpress ----------

function receberConta({ loja, entrou, configurado }) {
  $('loja').textContent = entrou ? loja : 'Falta entrar com usuário e senha';
  $('abrir-entrada').textContent = entrou ? 'Entrar com outro usuário' : 'Entrar';
  if (!entrou) abrirEntrada();
  else if (!configurado) abrirAjustes();
}

function abrirEntrada() {
  if ($('entrar').open) return;
  $('form-entrar').reset();
  dizer('entrar-recado', '');
  $('entrar').showModal();
}

async function entrar(evento) {
  evento.preventDefault();
  const form = $('form-entrar');
  const botao = form.querySelector('.sim');
  botao.disabled = true; // cada tentativa conta para o bloqueio do sistema: um toque, uma tentativa
  dizer('entrar-recado', 'Entrando…');
  const resposta = await programa.entrar(Object.fromEntries(new FormData(form)));
  botao.disabled = false;
  if (!resposta.ok) {
    dizer('entrar-recado', resposta.erro, true);
    form.elements.senha.select();
    return;
  }
  $('entrar').close();
  form.reset(); // a senha não fica na tela
  receberProdutos(resposta.dados.produtos);
  receberConta(resposta.dados);
}

// ---------- configurações ----------

/** Opções do que o Windows acha agora, sem perder o que já estava escolhido. */
function opcoes(select, achados, atual) {
  const lista = [{ valor: '', texto: 'Escolha…' }, ...achados];
  if (atual && !achados.some((o) => o.valor === atual)) lista.push({ valor: atual, texto: `${atual} (não encontrada agora)` });
  select.replaceChildren(...lista.map((o) => new Option(o.texto, o.valor)));
  select.value = atual;
}

async function abrirAjustes() {
  if ($('ajustes').open) return;
  dizer('ajustes-recado', '');
  $('ajustes').showModal();
  const resposta = await programa.ajustes();
  if (!resposta.ok) {
    dizer('ajustes-recado', resposta.erro, true);
    return;
  }
  const a = resposta.dados;
  const form = $('form-ajustes').elements;
  opcoes(form.porta, a.portas.map((p) => ({ valor: p.nome, texto: p.fabricante ? `${p.nome} (${p.fabricante})` : p.nome })), a.porta);
  opcoes(form.impressora, a.impressoras.map((nome) => ({ valor: nome, texto: nome })), a.impressora);
  form.comOComputador.checked = a.comOComputador;
}

async function salvarAjustes(evento) {
  evento.preventDefault();
  dizer('ajustes-recado', 'Salvando…');
  const resposta = await programa.salvarAjustes(Object.fromEntries(new FormData($('form-ajustes'))));
  if (resposta.ok) $('ajustes').close();
  else dizer('ajustes-recado', resposta.erro, true);
}

function pintarAtualizacao({ fase, versao }) {
  const procurou = $('atualizacao').dataset.fase === 'procurando';
  $('atualizacao').textContent = {
    'em-dia': procurou ? 'Já é a última versão' : 'Procurar atualização',
    procurando: 'Procurando…',
    baixando: `Baixando a ${versao}…`,
    pronta: `Instalar a ${versao} agora`,
    falhou: 'Não deu para procurar. Tentar de novo',
  }[fase] || 'Procurar atualização';
  $('atualizacao').disabled = ['procurando', 'baixando', 'desligada'].includes(fase);
  $('atualizacao').dataset.fase = fase;
}

// ---------- ligações ----------

for (const botao of document.querySelectorAll('.abas button')) botao.onclick = () => irPara(botao.dataset.aba);
for (const aba of ['balanca', 'etiquetas']) {
  $(`grade-${aba}`).onclick = (e) => {
    const item = e.target.closest('.item');
    if (item) escolher(Number(item.dataset.id));
  };
}
$('filtros').onclick = (e) => {
  const botao = e.target.closest('button');
  if (!botao) return;
  tela.filtro = botao.dataset.palavra;
  $('grade-etiquetas').scrollTop = 0;
  filtrar();
};

$('busca').oninput = filtrar;
$('busca').onkeydown = (e) => {
  if (e.key !== 'Enter') return; // o leitor de código de barras digita o código e manda Enter
  const passam = filtrar();
  if (passam.length === 1) escolher(passam[0]);
};
$('limpar').onclick = limparBusca;
document.addEventListener('keydown', (e) => {
  mexeu();
  if (document.querySelector('dialog[open]')) {
    if ($('teclado').open && /^\d$/.test(e.key)) teclar(e.key);
    else if ($('teclado').open && e.key === 'Backspace') teclar('Apagar');
    else if ($('teclado').open && e.key === 'Enter') {
      e.preventDefault(); // senão o Enter também aperta a tecla em foco
      usarPesoDigitado();
    }
    return;
  }
  if (e.key === 'Escape') limparBusca();
  else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.altKey && !e.metaKey) $('busca').focus();
});
document.addEventListener('pointerdown', mexeu);

$('atualizar').onclick = async () => {
  $('atualizar').disabled = true;
  responderNoBotao($('atualizar'), 'Buscando…', 60000);
  const { dados } = await programa.atualizarProdutos();
  $('atualizar').disabled = false;
  responderNoBotao($('atualizar'), dados.erro ? 'Não deu' : 'Atualizado ✓');
  receberProdutos(dados);
};

$('imprimir').onclick = imprimir;
const mudarAoEnviar = (liga) => {
  tela.imprimeAoEnviar = liga;
  programa.imprimeAoEnviar({ liga });
  pintar();
};
$('ja-imprime').onclick = () => mudarAoEnviar(true);
$('so-mostra').onclick = () => mudarAoEnviar(false);
document.querySelector('.contador').onclick = (e) => {
  if (!e.target.dataset.soma) return;
  tela.quantidade = Math.min(100, Math.max(1, tela.quantidade + Number(e.target.dataset.soma)));
  pintar();
};
$('prontas').onclick = (e) => {
  if (!e.target.dataset.quantidade) return;
  tela.quantidade = Number(e.target.dataset.quantidade);
  pintar();
};

$('abrir-comandas').onclick = abrirComandas;
$('comandas-lista').onclick = (e) => {
  const item = e.target.closest('.item');
  if (item) marcarComanda(item.dataset.id);
};
$('confirmar-comanda').onclick = confirmarComanda;

$('abrir-teclado').onclick = () => { teclar('Zerar'); $('teclado').showModal(); };
$('teclas').onclick = (e) => { if (e.target.tagName === 'BUTTON') teclar(e.target.textContent); };
$('usar-peso').onclick = usarPesoDigitado;

$('abrir-entrada').onclick = abrirEntrada;
$('form-entrar').onsubmit = entrar;
$('abrir-ajustes').onclick = abrirAjustes;
$('form-ajustes').onsubmit = salvarAjustes;
$('atualizacao').onclick = () => {
  if ($('atualizacao').dataset.fase === 'pronta') programa.instalarAtualizacao();
  else programa.procurarAtualizacao();
};
for (const janela of document.querySelectorAll('dialog')) {
  janela.onclick = (e) => {
    const fora = e.target === janela && !janela.querySelector('form'); // tocou no escuro em volta
    if (fora || 'fechar' in e.target.dataset) janela.close();
  };
}

// ---------- começo ----------

programa.aoPesar(chegouPeso);
programa.aoMudarBalanca((estado) => { tela.balanca = estado; pintar(); });
programa.aoMudarFila((presa) => {
  if (presa === tela.presa) return;
  tela.presa = presa;
  falhar('');
});
programa.aoChegarProdutos((estado) => { tela.buscando = false; receberProdutos(estado); });
programa.aoMudarConta(receberConta);
programa.aoMudarAtualizacao(pintarAtualizacao);
programa.aoPedirAjustes(abrirAjustes);

(async () => {
  const { dados } = await programa.comecar();
  tela.balanca = dados.balanca;
  tela.imprimeAoEnviar = dados.imprimeAoEnviar;
  $('versao').textContent = `Versão ${dados.versao}`;
  pintarAtualizacao(dados.atualizacao);
  receberProdutos(dados.produtos);
  receberConta(dados.conta);
})();
