/**
 * Atualização automática pelas versões publicadas no GitHub.
 * Baixa em segundo plano e instala sozinha só com o computador parado; ou na hora, pelo botão em Configurações.
 */
const PARADO_MS = 10 * 60 * 1000;
const PROCURAR_A_CADA_MS = 4 * 60 * 60 * 1000;
const DE_NOVO_MS = 10 * 60 * 1000;

function ligarAtualizacao({ app, powerMonitor, ultimoUso, avisar }) {
  let estado = { fase: app.isPackaged ? 'em-dia' : 'desligada', versao: '' };
  const mudar = (novo) => { estado = { ...estado, ...novo }; avisar(estado); };
  if (!app.isPackaged) return { estado: () => estado, procurar() {}, instalar() {} };

  const { autoUpdater } = require('electron-updater');
  let deNovo = null;
  autoUpdater.on('update-available', (i) => mudar({ fase: 'baixando', versao: i.version }));
  autoUpdater.on('update-not-available', () => mudar({ fase: 'em-dia', versao: '' }));
  autoUpdater.on('update-downloaded', (i) => mudar({ fase: 'pronta', versao: i.version }));
  autoUpdater.on('error', (erro) => {
    console.error('Atualização:', erro.message);
    mudar({ fase: 'falhou' });
    clearTimeout(deNovo);
    deNovo = setTimeout(procurar, DE_NOVO_MS); // sem internet agora não é motivo para esperar 4 horas
  });

  const procurar = () => {
    if (estado.fase === 'pronta' || estado.fase === 'baixando') return;
    mudar({ fase: 'procurando' });
    autoUpdater.checkForUpdates().catch(() => {}); // o erro já chega pelo evento acima
  };
  const instalar = () => { if (estado.fase === 'pronta') autoUpdater.quitAndInstall(true, true); };

  setTimeout(procurar, 15000); // primeiro a tela abre
  setInterval(procurar, PROCURAR_A_CADA_MS);
  setInterval(() => {
    const parado = Math.min(powerMonitor.getSystemIdleTime() * 1000, Date.now() - ultimoUso());
    if (parado > PARADO_MS) instalar();
  }, 60000);

  return { estado: () => estado, procurar, instalar };
}

module.exports = ligarAtualizacao;
