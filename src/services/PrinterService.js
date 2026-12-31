/** Manda ZPL cru para a impressora de etiquetas, pela fila do Windows. */
function imprimir(impressora, zpl) {
  if (!impressora) return Promise.reject(new Error('Nenhuma impressora escolhida. Escolha em Configurações.'));
  return new Promise((ok, falhou) => {
    require('printer').printDirect({
      printer: impressora,
      data: zpl,
      success: ok,
      error: (erro) => {
        console.error('Impressora:', (erro && erro.message) || erro);
        falhou(new Error(`A etiqueta não saiu. Confira se a impressora ${impressora} está ligada e com o cabo no lugar.`));
      },
    });
  });
}

const impressoras = () => require('printer').getPrinters().map((p) => p.name);

module.exports = { imprimir, impressoras };
