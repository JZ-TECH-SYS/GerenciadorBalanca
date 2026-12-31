# Gerenciador de Balança

Programa de balcão para Windows: lê o peso da balança **Urano UDC-CO 30/5** pela porta serial, busca os produtos no
ClickExpress e imprime a etiqueta numa **Zebra** (ZPL). Feito em Electron, para tela de toque.

- **Balança:** toca no sabor, aperta ENVIA na balança, a etiqueta sai. Ou só mostra o peso.
- **Etiquetas:** etiqueta de qualquer produto, na quantidade que precisar.
- **Comanda:** o que foi pesado entra na comanda aberta.
- Abre junto com o computador, uma vez só, com os produtos na hora, mesmo sem internet. E se atualiza sozinho.

O porquê de cada decisão está em [docs/](docs/README.md).

## Instalar na loja

Baixe o `Gerenciador-Balanca-Setup-x.y.z.exe` da [última versão](https://github.com/JZ-TECH-SYS/GerenciadorBalanca/releases/latest)
e dê dois cliques: ele instala sem perguntar nada e abre. Vindo de uma versão antiga é igual: fecha o programa que estiver
aberto e as configurações continuam.

Na primeira vez, entre com o **usuário e a senha do ClickExpress** (os mesmos do sistema) e escolha em Configurações a porta
da balança e a impressora. O computador fica ligado àquela loja até alguém clicar em "Desconectar" no painel do
ClickExpress, em Parametrização › Fila de impressão.

O programa fica na bandeja do Windows, ao lado do relógio. Fechar no X só esconde, e o ícone da área de trabalho traz de
volta; para sair, botão direito no ícone da bandeja e "Sair".

Para o suporte: o que aconteceu no programa (balança, etiquetas, erros) fica em `%APPDATA%\gerenciador-balanca\registro.txt`.

## Desenvolver

Node 20 ou mais novo. No Windows, os módulos `serialport` e `printer` são compilados na instalação e pedem Python 3.11 e
o Visual Studio Build Tools 2022 (carga "Desenvolvimento para desktop com C++").

```bash
npm install
npm start     # abre o programa
npm test      # liga o programa inteiro com balança, impressora e API de mentira (roda em qualquer sistema)
npm run build # monta o instalador em dist/ (só no Windows)
```

| Onde | O quê |
|---|---|
| `main.js` | janela, bandeja e o que a tela pode pedir |
| `src/preload/preload.js` | a ponte entre a tela e o programa (`window.programa`) |
| `src/etiqueta.js` | o texto da etiqueta e a conta do valor, usados pelo programa e pela tela |
| `src/produtos.js` | a lista de produtos guardada no computador |
| `src/atualizacao.js` | a atualização automática |
| `src/vinculo.js` | o token deste computador, cifrado pelo Windows |
| `src/registro.js` | o arquivo de texto para o suporte |
| `src/services/` | balança, impressora e ClickExpress |
| `assets/` | a tela e o ícone |
| `build/` | o que é nosso no instalador e o desenho do ícone |

## Publicar

Aumente a versão (`npm run bump`) e junte na `main`: o GitHub testa, monta, ensaia a instalação num Windows de verdade e
publica. As lojas com a versão 4 em diante recebem sozinhas.
