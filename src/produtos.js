/**
 * Lista de produtos da loja, guardada no computador: a tela abre com ela na hora, mesmo sem internet, e a
 * lista nova entra por cima quando chega. Falha ou lista vazia nunca apagam a que já existe.
 */
const fs = require('fs');

class Produtos {
  constructor(arquivo, buscar) {
    this.arquivo = arquivo;
    this.buscar = buscar;
    this.lista = [];
    this.em = null; // quando a lista chegou do ClickExpress
    this.erro = '';
    try {
      const guardado = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      this.lista = guardado.lista;
      this.em = guardado.em;
    } catch { /* primeira vez nesta máquina */ }
  }

  achar(id) {
    return this.lista.find((p) => p.id === id);
  }

  estado() {
    return { lista: this.lista, em: this.em, erro: this.erro };
  }

  /** Busca de novo. Pedidos ao mesmo tempo esperam a mesma resposta. */
  atualizar() {
    this.andando = this.andando || this._atualizar().finally(() => { this.andando = null; });
    return this.andando;
  }

  async _atualizar() {
    try {
      const vieram = await this.buscar();
      if (!Array.isArray(vieram) || !vieram.length) throw new Error('O ClickExpress não mandou nenhum produto.');
      this.lista = vieram.map((p) => ({
        id: Number(p.idproduto),
        nome: String(p.nome || 'Sem nome').trim(),
        preco: Number(p.preco) || 0,
        cod_barras: String(p.cod_barras || ''),
      }));
      this.em = Date.now();
      this.erro = '';
      fs.writeFileSync(this.arquivo, JSON.stringify({ em: this.em, lista: this.lista }));
    } catch (erro) {
      this.erro = erro.message;
    }
    return this.estado();
  }
}

module.exports = Produtos;
