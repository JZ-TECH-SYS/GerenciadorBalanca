# A tela de toque (versão 4)

> Por que o programa ficou assim. Situação: em uso a partir da 4.0.0. Data: 31/12/2026.

## O problema

A 3.0.1 funcionava, e a etiqueta que ela imprime está aprovada. O que incomodava era o aplicativo: feito para mouse,
usado com o dedo num notebook de 11,6" (1366×768) ao lado da balança. Trocar "Etiqueta / Ver peso" derrubava a conexão
da balança por mais de 3 segundos, cada etiqueta de produto baixava a lista inteira de novo, a tela dizia "impressa com
sucesso" mesmo com a impressora desligada, e fechar no X escondia o programa sem jeito fácil de voltar.

## Como a tela é organizada

- **Esquerda, escolher.** Aba Balança: todos os sabores a granel de uma vez, sem rolar. Aba Etiquetas: todos os produtos,
  com filtro de um toque pela primeira palavra do nome. A busca é uma só: qualquer tecla cai nela, e o leitor de código
  de barras também funciona.
- **Direita, a etiqueta como ela vai sair.** Os campos vazios dizem o que falta fazer ("Toque no sabor", "Aperte ENVIA na
  balança"). O total da tela e o do papel saem da mesma conta (`src/etiqueta.js`).
- Fundo claro porque a luz do balcão bate na tela. Sem sombra, degradê nem animação além da etiqueta saindo: o computador
  é fraco.

**"A granel"** é o produto com a palavra *granel* no nome do cadastro. Na tela a palavra some; na etiqueta sai o nome
inteiro.

## Regras da pesagem

1. ENVIA na balança traz o peso. Com "Imprime na hora" ligado e o sabor escolhido, a etiqueta já sai.
2. Peso primeiro, sabor depois também vale: aí a etiqueta sai pelo botão, para um toque errado não gastar papel.
3. Peso que já virou etiqueta ou já foi para a comanda não serve para outro sabor: tocar em outro começa outra pesagem.
   O mesmo peso não entra duas vezes na comanda.
4. Com peso na tela e 90 segundos sem ninguém mexer, tudo se limpa para o próximo cliente. Sabor que ainda espera o peso
   não se perde.
5. Sem balança, "Digitar o peso" resolve: digita o que o visor dela mostra.

## A balança

A Urano UDC-CO da loja só manda o peso quando a pessoa aperta ENVIA. Ao conectar, o programa pergunta por 3 segundos se
ela responde sozinha; se responder, o peso passa a ser ao vivo e a opção "Ao apertar ENVIA" some. O protocolo é o mesmo da
3.0.1 de propósito: não achamos documentação pública dele, e funciona. Se o cabo soltar, o programa avisa e tenta religar
a cada 3 segundos.

## A etiqueta não muda

`test/etiqueta.test.js` compara com a 3.0.1 letra por letra. Só duas diferenças, e nenhuma no desenho:

- nome com acento ganha `^CI28` (UTF-8); sem ele a Zebra imprime símbolos no lugar das letras;
- várias cópias vão num trabalho só (`^PQ`).

## Como a versão nova chega na loja

1. Aumentar a versão no `package.json` e juntar na `main`. O GitHub testa, monta o instalador e roda
   `script/ensaio-windows.mjs`: instala a versão publicada, põe a nova por cima, imprime e se atualiza sozinha. Só publica
   se tudo passar.
2. O programa procura versão nova 15 segundos depois de abrir e a cada 4 horas, baixa em segundo plano e instala com o
   computador parado há 10 minutos, ou na hora pelo botão em Configurações.
3. **Da 3.x para a 4 é na mão, uma vez só:** a 3.x não sabe se atualizar. Baixar o instalador na página de versões e
   instalar por cima; ele fecha o programa que estiver aberto (`build/installer.nsh`). Porta, impressora e token
   continuam gravados.

O ensaio existe porque a loja recebe a versão sem ninguém nosso por perto. Na primeira rodada ele pegou dois defeitos que
nenhum teste em navegador mostrava: a troca de versão parava com o programa aberto, e a tela não ligava dentro do Electron.

Por isso `name`, `appId` e `productName` do `package.json` não podem mudar (`test/monta.test.js`): são eles que apontam
para a pasta onde essas configurações estão. O instalador não é assinado, então o Windows avisa na primeira vez:
"Mais informações" e "Executar assim mesmo".
