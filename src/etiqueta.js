/**
 * O texto das etiquetas (ZPL) e a conta do valor, num lugar só: o programa imprime daqui e a tela
 * mostra daqui, então o total que a pessoa vê é o que sai no papel.
 *
 * A etiqueta foi aprovada na loja e não muda: test/etiqueta.test.js compara com a 3.0.1 letra por letra.
 * Só o nome com acento ganha ^CI28 (UTF-8), porque sem ele a Zebra imprime "limão" com símbolos.
 */
(function (raiz) {
  const pesoKg = (gramas) => (gramas / 1000).toFixed(3);
  const total = (gramas, preco) => (parseFloat(pesoKg(gramas)) * preco).toFixed(2);

  // ^ e ~ são comandos da impressora: no nome do produto, estragariam a etiqueta inteira
  const limpo = (nome) => String(nome).replace(/[\^~]/g, ' ');

  function montar(nome, linhas, copias = 1) {
    return [
      '^XA',
      ...(/[^\x20-\x7E]/.test(nome) ? ['^CI28'] : []),
      '^PW540',
      '^LL490',
      '^CF0,30',
      ...linhas,
      ...(copias > 1 ? [`^PQ${copias}`] : []),
      '^XZ',
    ].join('\n');
  }

  /** Etiqueta do que foi pesado. */
  function zplPeso(produto, gramas) {
    const nome = limpo(produto.nome);
    return montar(nome, [
      '^FO50,35^FD Terere Station - A granel ^FS',
      `^FO50,70^FD Produto: ${nome}^FS`,
      `^FO50,105^FD Peso: ${pesoKg(gramas)} Kg ^FS`,
      `^FO50,140^FD Valor/Kg: R$ ${produto.preco.toFixed(2)} ^FS`,
      `^FO50,175^FD Total: R$ ${total(gramas, produto.preco)} ^FS`,
      `^FO50,210^BCN,100,Y,N,N^FD${codigoPeso(produto, gramas)}^FS`,
    ]);
  }

  /** Etiqueta do produto embalado, sem peso. As cópias vão num trabalho só (^PQ). */
  function zplProduto(produto, copias) {
    const nome = limpo(produto.nome);
    return montar(nome, [
      '^FO50,35^FD Terere Station ^FS',
      `^FO50,70^FD Produto: ${nome}^FS`,
      `^FO50,105^FD Valor: R$ ${produto.preco.toFixed(2)} ^FS`,
      '^FO50,140^FD Obrigado pela escolha!^FS',
      `^FO60,175^BCN,100,Y,N,N^FD${codigoProduto(produto)}^FS`,
    ], copias);
  }

  // o caixa do ClickExpress lê "código-quantidade"
  const codigoPeso = (produto, gramas) => `${produto.cod_barras}-${pesoKg(gramas)}`;
  const codigoProduto = (produto) => `${produto.cod_barras}-1.000`;

  const api = { pesoKg, total, codigoPeso, codigoProduto, zplPeso, zplProduto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Etiqueta = api;
})(this);
