/**
 * O vínculo deste computador com a loja. Alguém entra uma vez, com o usuário e a senha do ClickExpress, e o computador
 * ganha um token só dele, que só serve para a balança daquela loja. Fica cifrado pelo Windows: o arquivo copiado para
 * outro computador não abre nada. O token e a senha nunca vão para a tela nem para o registro.
 */
const { safeStorage } = require('electron');

module.exports = (store) => ({
  loja: () => store.get('vinculo', {}).loja || '',

  /** Vazio quando ninguém entrou, ou quando o arquivo veio de outro computador ou de outro usuário do Windows. */
  token() {
    const { cifrado, valor } = store.get('vinculo', {});
    if (!valor) return '';
    try {
      return cifrado ? safeStorage.decryptString(Buffer.from(valor, 'base64')) : valor;
    } catch (erro) {
      console.error('Vínculo ilegível neste computador, precisa entrar de novo:', erro.message);
      return '';
    }
  },

  guardar(token, loja) {
    const cifrado = safeStorage.isEncryptionAvailable();
    if (!cifrado) console.error('O Windows não cifrou o vínculo: guardado sem cifra');
    store.set('vinculo', { cifrado, valor: cifrado ? safeStorage.encryptString(token).toString('base64') : token, loja });
    store.delete('token'); // o token colado à mão da 3.x
  },
});
