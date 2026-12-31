/** Rotas do ClickExpress usadas pela balança. `config` = { prefixoAPI, idEmpresa, token }. */
async function chamar(config, caminho, corpo) {
  if (!config.prefixoAPI || !config.idEmpresa) {
    throw new Error('Falta ligar o programa ao ClickExpress. Preencha em Configurações.');
  }
  let resposta;
  try {
    resposta = await fetch(config.prefixoAPI.replace(/\/*$/, '/') + caminho, {
      method: corpo ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch (erro) {
    console.error('API:', caminho, erro.message);
    throw new Error('Sem internet ou o ClickExpress não respondeu.');
  }
  const dados = await resposta.json().catch(() => null);
  if (resposta.status === 401) {
    throw new Error('O ClickExpress não aceitou o token. Confira em Configurações.');
  }
  if (!resposta.ok || !dados || dados.error) {
    console.error('API:', caminho, resposta.status, dados && dados.error);
    throw new Error(dados && typeof dados.error === 'string' ? dados.error : 'O ClickExpress não respondeu direito. Tente de novo.');
  }
  return dados.result;
}

module.exports = {
  produtos: (config) => chamar(config, `${config.idEmpresa}/getBalance`),
  comandas: (config) => chamar(config, `list/${config.idEmpresa}/comandabalance`),
  porNaComanda: (config, item) => chamar(config, 'add/comandabalance', item),
};
