/** Rotas do ClickExpress usadas pela balança. `config` = { prefixoAPI, idEmpresa, token, versao }. */

/** O erro que só se resolve com alguém entrando: ninguém entrou ainda, ou o computador foi desconectado no painel. */
const faltaEntrar = () => Object.assign(
  new Error('Este computador não está ligado ao ClickExpress. Entre com usuário e senha em Configurações.'),
  { faltaEntrar: true },
);

async function chamar({ prefixoAPI, token, versao }, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(prefixoAPI.replace(/\/*$/, '/') + caminho, {
      method: corpo ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-JV-Versao': versao, ...(token && { Authorization: `Bearer ${token}` }) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch (erro) {
    console.error('API:', caminho, erro.message);
    throw new Error('Sem internet ou o ClickExpress não respondeu.');
  }
  if (resposta.status === 401) throw faltaEntrar();
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok || !dados || dados.error) {
    console.error('API:', caminho, resposta.status);
    const motivo = dados && [dados.error, dados.result].find((texto) => texto && typeof texto === 'string');
    throw new Error(motivo || 'O ClickExpress não respondeu direito. Tente de novo.');
  }
  return dados.result;
}

async function comToken(config, ...pedido) {
  if (!config.token) throw faltaEntrar();
  return chamar(config, ...pedido);
}

module.exports = {
  /** Usuário e senha viram { token, idempresa, loja }. */
  entrar: ({ prefixoAPI, versao }, dados) => chamar({ prefixoAPI, versao }, 'balanca/entrar', dados),
  produtos: (config) => comToken(config, `${config.idEmpresa}/getBalance`),
  comandas: (config) => comToken(config, `list/${config.idEmpresa}/comandabalance`),
  porNaComanda: (config, item) => comToken(config, 'add/comandabalance', item),
};
