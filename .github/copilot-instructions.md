# Instruções para o Copilot

Leia o [README](../README.md) (onde fica cada coisa) e [docs/balcao/tela-de-toque.md](../docs/balcao/tela-de-toque.md)
(as regras e o porquê). O que não pode quebrar:

- A etiqueta está aprovada na loja: não mude o ZPL de `src/etiqueta.js`.
- `name`, `appId` e `productName` do `package.json` não mudam: guardam as configurações da loja.
- A tela só fala com o programa por `window.programa` (`contextIsolation` ligado, `nodeIntegration` desligado). O token
  nunca vai para a tela nem para o registro.
- Nome de produto entra na tela por `textContent`, nunca por `innerHTML`.
- Botão de toque com 48 px ou mais; texto em português que a pessoa do balcão entenda, sem termo técnico.
- Código e comentários em português. Rode `npm test` antes de entregar.
