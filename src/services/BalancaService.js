/**
 * Conversa com a balança Urano UDC-CO pela porta serial.
 *
 * Na loja ela só manda o peso quando a pessoa aperta ENVIA. Ao ligar, o programa pergunta por 3 s se ela
 * responde sozinha; se responder, o peso passa a chegar o tempo todo (automatica = true).
 * Se o cabo sair ou a porta não abrir, tenta de novo sozinho até conseguir.
 */
const { EventEmitter } = require('events');

const CONFIG = { baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 2 };
const PERGUNTA = '$\r\n';
const PERGUNTA_A_CADA_MS = 500;
const TESTE_MS = 3000;

class BalancaService extends EventEmitter {
  constructor() {
    super();
    this.nome = '';
    this.porta = null;
    this.conectada = false;
    this.automatica = null; // null = ainda não se sabe
    this.recebido = '';
    this.respostas = 0;
    this.religarMs = 3000;
  }

  /** Usa esta porta (ex.: COM3). Se já é ela e está ligada, não mexe. */
  ligar(nome) {
    if (nome === this.nome && this.conectada) return;
    this.desligar();
    this.nome = nome || '';
    this.automatica = null;
    if (this.nome) this._abrir();
    else this.emit('estado', this.estado());
  }

  desligar() {
    clearTimeout(this.religar);
    this._pararDePerguntar();
    const porta = this.porta;
    this.porta = null; // antes de fechar: o aviso de "fechou" desta porta não conta mais
    this.conectada = false;
    if (porta && porta.isOpen) porta.close(() => {});
  }

  estado() {
    return { porta: this.nome, conectada: this.conectada, automatica: this.automatica };
  }

  _abrir() {
    let porta = null;
    try {
      const SerialPort = require('serialport');
      porta = new SerialPort(this.nome, CONFIG, (erro) => (erro ? this._caiu(porta, erro) : this._abriu(porta)));
      this.porta = porta;
      porta.on('error', (erro) => this._caiu(porta, erro));
      porta.on('close', () => this._caiu(porta));
      porta.on('data', (dados) => this._recebeu(dados));
    } catch (erro) {
      this.porta = porta;
      this._caiu(porta, erro);
    }
  }

  _abriu(porta) {
    if (porta !== this.porta) return;
    this.conectada = true;
    this.recebido = '';
    if (this.automatica === null) this._testar();
    else if (this.automatica) this._perguntarSempre();
    this.emit('estado', this.estado());
  }

  _caiu(porta, erro) {
    if (porta !== this.porta) return; // porta que já foi trocada
    if (erro) console.error('Balança:', erro.message);
    this.desligar();
    this.emit('estado', this.estado());
    this.religar = setTimeout(() => this._abrir(), this.religarMs);
  }

  _recebeu(dados) {
    this.recebido += dados.toString().trim();
    if (!this.recebido.includes('g')) return; // ainda falta o fim ("g" de gramas)
    const gramas = BalancaService.lerPeso(this.recebido);
    this.recebido = '';
    if (gramas === null) return;
    this.respostas += 1;
    this.emit('peso', gramas);
  }

  /** "PESO: 1500g", "1500 g" ou "1.5kg" → gramas. */
  static lerPeso(texto) {
    const g = texto.match(/PESO:\s*(\d+)g/i) || texto.match(/(\d+)\s*g/i);
    if (g) return Number(g[1]);
    const kg = texto.match(/(\d+\.?\d*)\s*kg/i);
    return kg ? Math.round(parseFloat(kg[1]) * 1000) : null;
  }

  _testar() {
    this.respostas = 0;
    this._perguntarSempre();
    this.teste = setTimeout(() => {
      this.automatica = this.respostas >= 2;
      if (!this.automatica) this._pararDePerguntar();
      this.emit('estado', this.estado());
    }, TESTE_MS);
  }

  _perguntarSempre() {
    clearInterval(this.pergunta);
    this.pergunta = setInterval(() => {
      if (this.porta && this.porta.isOpen) this.porta.write(PERGUNTA, () => {});
    }, PERGUNTA_A_CADA_MS);
  }

  _pararDePerguntar() {
    clearInterval(this.pergunta);
    clearTimeout(this.teste);
  }

  static async portas() {
    const portas = await require('serialport').list();
    return portas.map((p) => ({ nome: p.path, fabricante: p.manufacturer || '' }));
  }
}

module.exports = BalancaService;
