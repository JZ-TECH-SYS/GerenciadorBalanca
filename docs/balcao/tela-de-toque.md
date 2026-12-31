# A tela de toque (versão 4)

> Por que o programa ficou assim. Situação: em uso a partir da 4.0.0. Data: 31/12/2026.

## O problema

A 3.0.1 funcionava, e a etiqueta que ela imprime está aprovada. O que incomodava era o aplicativo: feito para mouse,
usado com o dedo num notebook de 11,6" (1366×768) ao lado da balança. Trocar "Etiqueta / Ver peso" derrubava a conexão
da balança por mais de 3 segundos, cada etiqueta de produto baixava a lista inteira de novo, a tela dizia "impressa com
sucesso" mesmo com a impressora desligada, e fechar no X escondia o programa sem jeito fácil de voltar: a pessoa abria
outro, e outro.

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
3.0.1 de propósito: não achamos documentação pública dele, e funciona.

## Um programa só

Abrir de novo, pelo ícone que for, traz para a frente o que já está aberto, mesmo escondido no X ou minimizado. A 3.0.1
já tinha essa trava, com dois defeitos: a janela escondida não voltava, e a segunda cópia montava janela, ícone e balança
antes de desistir. Na 4 ela sai antes de carregar qualquer coisa.

Abre junto com o computador. Vem ligado e se desliga em Configurações; quem desligar pelo Gerenciador de Tarefas do
Windows também é respeitado.

## Usuário e senha no lugar do token

Até a 3.x alguém colava nas Configurações o endereço, o código da empresa e um token. Na 4 a pessoa entra uma vez, com o
mesmo usuário e a mesma senha do sistema, e o computador ganha um token só dele: serve para ver os produtos, ver as comandas
abertas e pôr um item pesado na comanda, só naquela loja.

- O endereço do ClickExpress é um só para todas as lojas e fica no programa: um endereço errado gravado pela 3.x não atrapalha.
- Fica cifrado pelo Windows (`src/vinculo.js`). Copiado para outro computador ou outro usuário, não abre nada.
- A senha não é guardada, e nem ela nem o token vão para o registro.
- Computador perdido ou trocado: "Desconectar" no painel do ClickExpress, em Parametrização › Fila de impressão.
- **Quem vem da 3.x não para:** o token antigo continua valendo e, a cada vez que o programa abre, a tela convida a entrar.
  "Depois" fecha o convite. Ao entrar, o token antigo é apagado do computador.
- Se o ClickExpress deixa de aceitar o computador, a tela pede para entrar uma vez e segue com os produtos guardados: dá
  para pesar e imprimir; só a comanda espera.

## Quando algo falha

| O que aconteceu | O que o programa faz |
|---|---|
| Impressora desligada, sem cabo ou sem etiqueta | O Windows aceita a etiqueta e guarda na fila. Em 4 segundos a tela avisa que ela está esperando, e que sai sozinha: imprimir de novo sairia em dobro |
| Cabo da balança solto | Avisa e tenta religar a cada 3 segundos |
| Cabo da balança em outra entrada USB | O Windows troca o número da porta. Se a gravada sumiu e só existe uma porta USB, usa essa |
| Outro programa usando a balança | Diz para fechar o outro |
| Computador dormiu e acordou | Abre a porta da balança de novo: ela parecia aberta, mas não chegava peso |
| Internet fora, ou ainda chegando quando o computador liga | Usa os produtos guardados e tenta de novo a cada 30 segundos |
| A tela travou | Abre de novo sozinha |

Tudo isso fica em `%APPDATA%\gerenciador-balanca\registro.txt`, que é o que o suporte pede para a loja.

## A etiqueta não muda

`test/etiqueta.test.js` compara com a 3.0.1 letra por letra. Só duas diferenças, e nenhuma no desenho:

- nome com acento ganha `^CI28` (UTF-8); sem ele a Zebra imprime símbolos no lugar das letras;
- várias cópias vão num trabalho só (`^PQ`).

## Como a versão nova chega na loja

1. Aumentar a versão no `package.json` e juntar na `main`. O GitHub testa, monta o instalador e roda
   `script/ensaio-windows.mjs`: instala a versão publicada, põe a nova por cima, abre várias vezes, imprime, para a
   impressora, se atualiza sozinha e se desinstala. Só publica se tudo passar.
2. O programa procura versão nova 15 segundos depois de abrir e a cada 4 horas, baixa em segundo plano e instala com o
   computador parado há 10 minutos, ou na hora pelo botão em Configurações.
3. **Da 3.x para a 4 é na mão, uma vez só:** a 3.x não sabe se atualizar. Baixar o instalador na página de versões e dar
   dois cliques. Ele fecha o programa que estiver aberto, tira a cópia que a 3.x tenha posto "para todos os usuários"
   (`build/installer.nsh`) e abre a nova. Porta e impressora continuam gravadas.

O ensaio existe porque a loja recebe a versão sem ninguém nosso por perto. Na primeira rodada ele pegou dois defeitos que
nenhum teste em navegador mostrava: a troca de versão parava com o programa aberto, e a tela não ligava dentro do Electron.

Por isso `name`, `appId` e `productName` do `package.json` não podem mudar (`test/monta.test.js`): são eles que apontam
para a pasta onde essas configurações estão. O instalador não é assinado, então o Windows avisa na primeira vez:
"Mais informações" e "Executar assim mesmo".
