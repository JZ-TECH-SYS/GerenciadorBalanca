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

/** A etiqueta ainda espera na fila do Windows? Ela some da fila quando termina de ir para a impressora. */
function naFila(impressora, trabalho) {
  try {
    return !require('printer').getJob(impressora, trabalho).status.includes('PRINTED');
  } catch {
    return false; // não existe mais: foi impressa
  }
}

const impressoras = () => require('printer').getPrinters().map((p) => p.name);

module.exports = { imprimir, naFila, impressoras };
