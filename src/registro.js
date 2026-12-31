/**
 * O que aconteceu, num arquivo de texto para o suporte: %APPDATA%\gerenciador-balanca\registro.txt.
 * Aviso repetido (balança sem cabo, a cada 3 segundos) entra uma vez só. Ao abrir com mais de 500 KB, recomeça e
 * guarda o anterior em registro-antigo.txt.
 */
const fs = require('fs');

const LIMITE = 500 * 1024;

function abrirRegistro(arquivo) {
  let ultimo = '';
  try {
    if (fs.statSync(arquivo).size > LIMITE) fs.renameSync(arquivo, arquivo.replace(/\.txt$/, '-antigo.txt'));
  } catch { /* primeira vez nesta máquina */ }
  return (texto) => {
    if (texto === ultimo) return;
    ultimo = texto;
    try {
      fs.appendFileSync(arquivo, `${new Date().toLocaleString('pt-BR')}  ${texto}\n`);
    } catch { /* sem registro o programa continua */ }
  };
}

module.exports = abrirRegistro;
