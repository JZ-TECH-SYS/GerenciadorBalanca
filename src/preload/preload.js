/** A ponte entre a tela e o programa. Todo pedido devolve { ok, dados } ou { ok: false, erro }. */
const { contextBridge, ipcRenderer } = require('electron');

const pedir = (canal) => (dados) => ipcRenderer.invoke(canal, dados);
const ouvir = (canal) => (fazer) => { ipcRenderer.on(canal, (_evento, dados) => fazer(dados)); };

contextBridge.exposeInMainWorld('programa', {
  comecar: pedir('comecar'),
  entrar: pedir('entrar'),
  atualizarProdutos: pedir('atualizar-produtos'),
  imprimirPeso: pedir('imprimir-peso'),
  imprimirProduto: pedir('imprimir-produto'),
  comandas: pedir('comandas'),
  porNaComanda: pedir('por-na-comanda'),
  imprimeAoEnviar: pedir('imprime-ao-enviar'),
  ajustes: pedir('ajustes'),
  salvarAjustes: pedir('salvar-ajustes'),
  procurarAtualizacao: pedir('procurar-atualizacao'),
  instalarAtualizacao: pedir('instalar-atualizacao'),

  aoPesar: ouvir('peso'),
  aoMudarBalanca: ouvir('balanca'),
  aoMudarFila: ouvir('fila'),
  aoChegarProdutos: ouvir('produtos'),
  aoMudarConta: ouvir('conta'),
  aoMudarAtualizacao: ouvir('atualizacao'),
  aoPedirAjustes: ouvir('abrir-ajustes'),
});
