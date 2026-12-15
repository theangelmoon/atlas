# Alterações sugeridas por Davi

Sugestões de mudança no Atlas, anotadas para avaliação. Os itens marcados com ✅ já foram feitos no branch local `melhorias-escrita` (ainda sem commit e sem envio ao GitHub); cada item descreve o que mudar, por quê e onde fica no código, para ser revisado antes de implementar.

Onde algo ficou em aberto, está marcado com **A confirmar**.

---

## Leva 1 — 13/12/2026

### Tela inicial

#### 1. Trocar o seletor de tema (deslizante) por uma escolha de tema padrão

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** o tema é escolhido num controle deslizante (`ThemeSlider`) com 3 posições: claro, meio-termo e escuro.
- **Sugestão:** o deslizante não ficou bom. Trocar por um seletor comum: um botão "Tema" que abre uma lista (ou menu) com 4 opções:
  1. Tema escuro
  2. Tema cinza (o meio-termo atual)
  3. Tema claro
  4. **Tema papel** (novo): tons bege, como papel envelhecido
- **Onde fica:**
  - `src/components/ThemeSlider.tsx` (o controle atual), usado em `src/App.tsx`, cerca da linha 198
  - `src/theme.ts` (`ThemeStep` é 0 | 1 | 2; o tema papel exige um quarto valor e o nome `"papel"` em `THEME_NAMES` / `THEME_LABELS`)
  - `src/index.css` (variáveis de cor por `:root[data-theme="..."]`; seria preciso criar o bloco `:root[data-theme="papel"]`)

#### 2. "Configurar IA": adicionar o Claude como provedor

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** os provedores de texto são Ollama, Google Gemini, OpenAI e "outro compatível com OpenAI". O Gemini já existe.
- **Sugestão:** adicionar o **Claude (Anthropic)** à lista, para dar para vincular o app ao Claude.
- **Onde fica:**
  - `shared/ai.ts` (`AiProviderKind`, `AI_PROVIDER_LABELS`, `DEFAULT_MODELS_BY_PROVIDER`, `DEFAULT_URLS_BY_PROVIDER`)
  - `server/aiProvider.ts` (a chamada ao provedor; a API do Claude tem formato próprio, não é compatível com a da OpenAI)
  - `src/components/AiConfigModal.tsx` (a tela de configuração)

#### 3. Tirar os "Dados" da tela inicial

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** retirar os dados da tela inicial (antes de abrir ou criar um projeto). **O código continua existindo**, só não aparece mais ali.
- **Onde fica (provável):** o rolador de dados flutuante aparece em todas as telas, inclusive na inicial: `src/App.tsx`, cerca da linha 310 (`<FloatingDiceRoller hidden={...} />`). Bastaria escondê-lo quando nenhum projeto estiver aberto.
- **A confirmar:** se "aba de dados" é mesmo o rolador de dados flutuante ou outro elemento da tela inicial.

### Criar novo projeto

#### 4. Tirar os nomes de exemplo

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** remover os textos de exemplo dos campos (ex.: "Ex.: Valenora, O Mercador de Bruma, Crônicas do Sul..." e "Ex.: Casas nobres disputam as últimas minas de sal...").
- **Onde fica:** `src/components/CreateWorldModal.tsx`, atributos `placeholder` (cerca das linhas 120 e 152)

#### 5. Renomear "Campanha de RPG" para "World Building"

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** o tipo de projeto "Campanha de RPG" passa a se chamar **"World Building"**. Só o nome muda.
- **Onde fica:**
  - `shared/world.ts`, `WORLD_KIND_LABELS.rpg` (cerca da linha 252)
  - `src/App.tsx`, cerca da linha 232 (texto da tela vazia, que menciona "campanha de RPG")

#### 6. Opção "Criar imagem" ao lado de "Enviar imagem do computador"

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** na escolha da imagem de capa, além de "Ou enviar imagem do computador", adicionar o botão **"Criar imagem"**, que abre um link para o Gemini, para criar a imagem lá.
- **Onde fica:** `src/components/CreateWorldModal.tsx`, cerca da linha 182
- **Observação:** o app já tem um gerador de imagem por IA (`src/components/AiImageModal.tsx`, com Gemini como opção). Vale avaliar se o botão deve só abrir o site do Gemini (ex.: gemini.google.com, talvez já com um texto sugerido a partir do nome e da descrição do projeto) ou usar esse gerador interno.


### Abas do projeto

#### 7. Juntar "Mapa" e "Locais e mapa"

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** as duas abas são a mesma coisa. Fica uma só: **"Locais e mapas"**, no grupo World Building (item 9).
- **Onde fica:** `shared/world.ts`, `WORLD_TABS` (abas `mapa` e `locais_mapa`) e `DEFAULT_TABS_BY_KIND`; componentes `src/components/MapTab.tsx` e `src/components/EntityCollectionTab.tsx`

#### 8. Remover a aba "Capítulos"

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** a aba "Capítulos" é inútil: tudo o que ela faz passa a ser feito pela Escrita (item 12) e pela Estrutura (item 14). Pode sair.
- **Onde fica:** `shared/world.ts` (aba `capitulos`) e `src/components/WritingTab.tsx` (a "visão de estrutura" que serve às abas Capítulos e Estrutura começa cerca da linha 758)

#### 9. Organizar as abas em grupos

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Ideia:** o app tem que ser prático a ponto de a pessoa não precisar pensar. Para quem escreve, quanto menos empecilho, melhor para a criação. Mas, se a pessoa quiser algo mais complexo, tem que ter como desenvolver. O meio-termo: em vez de uma lista solta de abas, organizar as abas em **grupos**, e cada grupo pode ser ligado ou desligado de uma vez (com a opção de ligar ou desligar aba por aba dentro dele).
- **Hoje:** `WORLD_TABS` em `shared/world.ts` é uma lista plana de abas, e a escolha de abas ativas fica em `src/components/WorldWorkspace.tsx` (cerca da linha 435).
- **Proposta de grupos** (o Davi pediu para não tomar a lista como fechada, e sim usar o bom senso; a distribuição abaixo já segue isso):

| Grupo | Abas | Observações |
|---|---|---|
| **Escrita** | Escrita, Estrutura, Personagens, Linha do tempo | O coração do app (itens 11 a 15). |
| **World Building** | Locais e mapas, Casas e facções, Cenários, Itens, Fichas, Dados, Escudo do Mestre, Sessões | Construção do mundo e mesa de RPG. "Sessões" (notas e captura rápida durante o jogo) é coisa de RPG, por isso fica aqui. |
| **Teatro** | Escaleta (item 17), Props | "Props" é a aba **Itens** reaproveitada com outro nome no teatro: a mesma aba aparece no World Building e no Teatro. |
| **Extras** | Notas, Radar | Coisas de apoio, que não são nem mundo nem texto. |

- **Padrão ao criar o projeto** (para casar com a ideia de "prático"):
  - Livro: só o grupo **Escrita** ligado
  - World Building (antigo RPG): grupos **Escrita** e **World Building** ligados
  - Peça de teatro: grupos **Escrita** e **Teatro** ligados
- **A confirmar:**
  - **Personagens:** o Davi tirou Personagens do World Building mas não disse para onde vai. Ficou em **Escrita**, porque personagem é parte da história.
  - **Radar:** não foi mencionado. Ficou em **Extras**.
- **Onde fica:** `shared/world.ts` (`WORLD_TABS` ganharia um campo de grupo, e `DEFAULT_TABS_BY_KIND` passaria a pensar em grupos) e `src/components/WorldWorkspace.tsx` (barra de abas e painel de abas ativas)

#### 10. Reordenar as abas arrastando

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** poder mudar a ordem das abas na barra só arrastando. Exemplo: hoje aparece "Escrita, Estrutura, Capítulos, Sessões"; o Davi quer poder arrastar "Escrita" para depois de "Sessões".
- **Detalhe:** a ordem escolhida fica salva no projeto (junto com `enabledTabs`), para continuar igual na próxima vez.
- **Onde fica:** `src/components/WorldWorkspace.tsx`, barra de abas (cerca das linhas 253–265); a ordem pode ser a própria ordem da lista `enabledTabs` salva no projeto

### Escrita: o foco do app

> **Princípio do Davi:** se eu quiser ignorar tudo e só escrever, eu tenho como. Às vezes a pessoa só quer escrever e ver no que vai dar. Cada escolha, botão ou campo a mais antes de escrever é um empecilho. As ferramentas mais complexas continuam existindo, mas só aparecem para quem for buscar.
>
> O Davi citou como inspiração uma aplicação de escrita que vinham usando como referência (tela cheia, prática, com o botão de fechar no canto). **A confirmar:** o nome ou link dessa aplicação, para quem for implementar poder olhar.

#### 11. Abrir o projeto direto na Escrita

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** ao abrir ou criar um projeto, a primeira tela é a "Visão geral".
- **Sugestão:** o projeto abre **direto na aba Escrita**, com as abas já ligadas automaticamente pelo tipo de projeto (item 9), que é o que a maioria (uns 90%) vai usar. A "Visão geral" continua existindo como o lugar de **configurar** o projeto (abas, capa, etc.), mas não é mais o começo.
- **Onde fica:** `src/components/WorldWorkspace.tsx`, `useState<ActiveTab>("visao_geral")` (linha 74) e os outros pontos que voltam para `"visao_geral"` (linhas 94 e 177)

#### 12. Tela da Escrita mais limpa, com o "Novo" no centro

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** a aba Escrita mostra lista lateral, ferramentas e opções de teatro e de livro misturadas. Está confusa.
- **Sugestão:**
  - Quando não há texto, a tela mostra só um botão **"Novo"** grande, **centralizado**.
  - Quando já há textos, a lista de textos fica numa coluna simples, com o "Novo" no topo. Nas configurações dá para mudar a posição da lista (por exemplo, para o lado).
  - Nada de metas, emoções, versões, IA etc. na tela principal (ver item 15).
- **Onde fica:** `src/components/WritingTab.tsx` (estado vazio cerca da linha 823; layout principal a partir da linha 1267)

#### 13. Criar um texto: só uma pergunta, e depois tela cheia

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** ao criar um texto, a pessoa escolhe tipo (Capítulo, Cena, Anotação), título e "dentro de qual capítulo" antes de escrever.
- **Sugestão:**
  1. Clicou em **Novo** → uma única pergunta: **"Livro ou roteiro?"** (formato de prosa ou formato de roteiro). Mais nada.
  2. O editor abre **em tela cheia**, só com o texto, e um **X pequeno no canto superior esquerdo** para fechar.
  3. Título é opcional: se a pessoa não der um, o texto ganha um nome automático (ex.: a primeira linha, ou "Sem título — 13/12").
  4. Salva sozinho, sem botão de salvar.
  5. Classificar o texto (Capítulo, Cena ou Anotação) é **opcional e depois**, na lista de textos (substitui o antigo item 10).
- **Onde fica:** `src/components/WritingTab.tsx`, formulário de novo texto (cerca das linhas 974–1045) e o modo tela cheia que já existe (`fullscreen`, cerca da linha 1648); tipos em `shared/writing.ts` (`WritingDocKind`, `WRITING_DOC_KIND_LABELS`)

#### 14. Estrutura: montar a obra com blocos de texto

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** a Estrutura passa a ser o lugar onde se **junta** o que foi escrito na Escrita.
  - Botão **"Selecionar"**: abre a lista dos textos já escritos na aba Escrita, para escolher quais entram.
  - Cada texto escolhido vira um **bloco**, como hoje. Os blocos podem ser **trocados de ordem** (arrastando).
  - Botão **"Ver inteiro"**: mostra todos os blocos juntos, em sequência, **como um arquivo só**, para ler a obra de ponta a ponta.
- **Observação:** o Davi falou em "os arquivos MD que são gerados na Escrita". Hoje os textos ficam salvos no banco do app (SQLite), não em arquivos .md. Para a Estrutura isso não muda nada: ela só lista os textos da Escrita.
- **Onde fica:** `src/components/WritingTab.tsx`, visão de estrutura (a partir da linha 758)

#### 15. Separar as ferramentas de livro e de teatro, e esconder as avançadas

> ✅ **Implementado em boa parte** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Hoje:** o editor mostra ao mesmo tempo ferramentas de teatro (papéis de roteiro: personagem, fala, rubrica), marcação de emoções, metas de palavras, versões, IA, sons de tecla, rolagem de máquina de escrever, cores, atalhos etc.
- **Sugestão:**
  - **Livro** mostra só o que serve a prosa. **Roteiro** mostra só o que serve roteiro (personagem, fala, rubrica). Um não aparece no outro.
  - **Marcação de emoções** sai do padrão. Fica como ferramenta avançada, ligada à mão por quem quiser (talvez ligada por padrão só em teatro).
  - **O básico, sempre visível:** o texto, a contagem de palavras discreta e o salvamento automático.
  - **O resto** (emoções, metas, versões, IA, sons, máquina de escrever, cores, tamanho de fonte, importar do Google Docs, exportar) fica num botão **"Ferramentas"** (ou "⋯"), fechado por padrão.
- **Onde fica:** `src/components/WritingTab.tsx` (estados das ferramentas entre as linhas 141–206; barra de ferramentas cerca das linhas 1600–1660)

#### 16. Proposta de ordem de implementação

Para chegar rápido no "só escrever" sem quebrar o resto:

1. Item 11 (abrir na Escrita) e item 13 (Novo → livro ou roteiro → tela cheia)
2. Item 15 (esconder ferramentas avançadas)
3. Item 12 (tela da Escrita limpa)
4. Item 8 (tirar Capítulos) e item 14 (nova Estrutura)
5. Itens 9 e 10 (grupos de abas e reordenar arrastando)
6. O resto (tema, IA, tela inicial, novo projeto)

### Teatro

#### 17. Escaleta

> ✅ **Implementado** no branch `melhorias-escrita` (ver "O que já foi implementado" no fim).

- **Sugestão:** criar uma aba **Escaleta** dentro do grupo Teatro.
- **Detalhes:** _a preencher pelo Davi._ Por enquanto foi feita uma versão inicial (ver o fim do arquivo).

---

## O que já foi implementado (branch `melhorias-escrita`)

Primeira parte, focada no "só escrever" (itens 11, 13 e 15, e um pedaço do 12):

- **Projeto abre na Escrita** (item 11): se a aba Escrita está ativa, o projeto abre nela; senão, na Visão geral. `src/components/WorldWorkspace.tsx` (`initialTabFor`).
- **Novo texto** (item 13): o botão "Novo" abre só a pergunta "Livro ou roteiro?". O texto é criado na hora com o título "Sem título — data", sem classificação, e abre **em tela cheia** com um **X no canto superior esquerdo** (Esc também fecha). O cursor já fica no texto. Salvamento automático, como antes.
- **Formato por texto** (itens 13 e 15): cada texto agora guarda o seu formato, "prosa" (livro) ou "roteiro". Os botões e atalhos de roteiro (Personagem, Fala, Rubrica, Alt+1/2/3) aparecem só em textos de roteiro, em qualquer tipo de projeto. Textos antigos, sem formato, seguem o tipo do projeto (teatro = roteiro).
  - Banco: nova coluna `format` em `writing_documents`, criada automaticamente ao abrir o projeto (`server/worldStore.ts`). Tipos em `shared/writing.ts` (`WritingDocFormat`).
  - Limitação: backup/importação de JSON ainda não leva o formato; textos restaurados assim voltam a seguir o tipo do projeto.
- **Classificar depois** (item 13): no cabeçalho do texto há dois seletores pequenos: formato (Livro/Roteiro) e classificação (Sem classificação, Capítulo ou Ato, Cena). Na lista, textos sem classificação não mostram etiqueta.
- **Ferramentas escondidas** (item 15): na barra ficam só negrito, itálico, sublinhado, os botões de roteiro (se for roteiro), "Ferramentas" e tela cheia. O botão **Ferramentas** mostra o resto (tamanho e cor da fonte, alinhamento, Centro, Foco, sons, Emoções, IA, Versões, Exportar e a meta de palavras). A escolha fica salva no navegador.
  - Emoções começam desligadas, inclusive em teatro.
  - O painel de atalhos começa escondido (fica só o botão "Atalhos" no canto).
- **Tela da Escrita** (parte do item 12): projeto sem textos mostra só "Comece a escrever" e um botão **Novo** no centro, sem barra lateral. A lista lateral passou a se chamar "Textos".

Segunda parte, o resto da Escrita (itens 8, 12 e 14):

- **Aba "Capítulos" removida** (item 8): saiu de `WORLD_TABS`. Projetos de livro novos vêm com "Escrita" e "Estrutura". Projetos antigos que tinham "Capítulos" ligada passam a mostrar "Estrutura" no lugar (`normalizeEnabledTabs` em `shared/world.ts`, usado em `WorldWorkspace.tsx`).
- **Lista de textos de qualquer lado** (item 12): botão ⇄ no topo da lista leva a lista para a direita ou de volta para a esquerda. A escolha fica salva no navegador.
- **Estrutura em blocos** (item 14):
  - **Selecionar textos**: lista todos os textos da Escrita com caixas de marcar. Os que já estavam mantêm a ordem; os novos entram no fim.
  - Cada texto escolhido vira um **bloco numerado**, com resumo opcional. A ordem muda **arrastando** ou pelas setas. O X tira o bloco da estrutura (o texto continua na Escrita). "Escrever" abre o texto no editor.
  - **Ver inteiro**: abre em tela cheia todos os blocos em sequência, com o título de cada um, como um arquivo só. X ou Esc fecha.
  - A ordem da Estrutura é separada da ordem da lista da Escrita. Fica salva no próprio projeto (tabela `writing_meta_flags`, chave `structure_doc_ids`), pelas rotas `GET/PUT /api/worlds/:id/writing-structure`.

Terceira parte, o resto da leva (itens 1–7, 9, 10 e 17):

- **Tema** (item 1): o deslizante virou um botão "Tema" com um menu de 4 opções e amostras de cor: escuro, cinza, claro e **papel** (novo, bege). Fecha com Esc ou clique fora. `src/components/ThemeSlider.tsx`, `src/theme.ts`, bloco `:root[data-theme="papel"]` em `src/index.css`.
- **Claude no Configurar IA** (item 2): novo provedor "Claude (Anthropic)", modelo padrão `claude-opus-5-5`, endereço `https://api.anthropic.com/v1`. A chave é colada na tela (ou vem da variável `ANTHROPIC_API_KEY`). Chama `POST /messages` com os cabeçalhos `x-api-key` e `anthropic-version`. `shared/ai.ts`, `server/aiProvider.ts`, `server/worldStore.ts`, `src/components/AiConfigModal.tsx`. A IA de imagem continua igual (Claude não gera imagem). Não testei com uma chave de verdade: só que salva, recarrega e pede a chave quando falta.
- **Dados fora da tela inicial** (item 3): o botão flutuante de dados não aparece mais na lista de projetos; dentro de um projeto continua. Também segue existindo a aba "Dados" no grupo World Building. `src/App.tsx`.
- **Novo projeto** (itens 4, 5 e 6): sem os textos de exemplo; "Campanha de RPG" virou **World Building** (só o nome; por dentro o tipo continua `rpg`); botão **Criar imagem** ao lado do envio de imagem: abre o Gemini numa aba nova e copia para a área de transferência um pedido de capa 900×450 com o nome e o tipo do projeto. Depois é só baixar a imagem e enviar. `src/components/CreateWorldModal.tsx`.
- **Locais e mapas** (item 7): fica uma aba só. Projetos antigos que tinham "Mapa" e "Locais e mapa" passam a mostrar uma só, sem perder nada (as duas já abriam a mesma tela). `shared/world.ts` (`normalizeEnabledTabs`).
- **Grupos de abas** (item 9): na Visão geral, o painel "Abas ativas" está dividido em Escrita, World Building, Teatro e Extras, como na tabela do item 9. Cada grupo tem uma caixa que liga ou desliga o grupo inteiro, e cada aba tem a sua. Os padrões por tipo de projeto seguem o item 9. Personagens em Escrita e Radar em Extras continuam **a confirmar**.
- **Arrastar abas** (item 10): as abas da barra podem ser arrastadas para mudar a ordem; a ordem fica salva no projeto.
- **Escaleta e Props** (item 17): a aba **Escaleta** é uma lista de cenas da peça: cada cena tem título e anotações, com "Nova cena", setas, arrastar e apagar. Salva sozinha (chave `escaleta` em `writing_meta_flags`; rotas `GET/PUT /api/worlds/:id/escaleta`). **Props** é a aba de Itens com o título "Props (objetos de cena)", e os dados são os mesmos de Itens. A Escaleta é uma primeira versão: falta o Davi dizer o que mais ela precisa ter.

Como foi testado: numa cópia separada do app (porta 5174, com cópia dos projetos), no navegador: os 4 temas, Claude na tela de IA, a tela inicial sem dados, o novo projeto, um projeto de teatro novo (Escaleta: criar, reordenar, recarregar; Props), ligar o grupo World Building inteiro e arrastar abas. Também passaram a checagem de tipos e o build.

Quarta parte, acertos depois que o Davi testou (14/12/2026):

- **Personagens desligada por padrão:** continua no grupo Escrita, mas não vem ligada ao criar o projeto (como o Davi pediu no começo). Liga-se na Visão geral. `shared/world.ts` (`OFF_BY_DEFAULT`).
- **Classificação do texto sem "Capítulo":** o seletor no topo do texto agora tem só **Sem classificação, Cena e Anotação**. "Anotação" é um tipo novo (`anotacao`). Textos antigos que já eram Capítulo, Ato ou Crônica continuam mostrando a sua classificação. `shared/writing.ts`, `server/worldStore.ts`, `src/components/WritingTab.tsx`.
- **Barra de abas separada por grupo:** além do painel da Visão geral, a barra de abas no topo agora mostra cada grupo separado, com o nome do grupo antes (ESCRITA, WORLD BUILDING, TEATRO, EXTRAS) e uma linha entre eles. Se não cabe numa linha, cada grupo vai para a linha de baixo, em vez de esconder abas no fim. Arrastar continua mudando a ordem dentro do grupo. `src/components/WorldWorkspace.tsx`, `src/index.css`.

## Leva 2 — 14/12/2026

Pedidos do Davi depois de testar, já feitos no branch `melhorias-escrita`:

- **Capítulo de volta na classificação:** o seletor no topo do texto tem **Sem classificação, Capítulo, Cena e Anotação**.
- **Texto começa do topo:** o modo "máquina de escrever" (que mantém a linha atual no meio da tela) vinha ligado e colocava um espaço grande em cima, então o texto começava no meio. Agora ele vem desligado (fica em "Ferramentas") e, mesmo ligado, o texto começa no topo; só sobra espaço embaixo. `src/components/WritingTab.tsx`, `src/index.css`.
- **Registro de escrita (writing log):** botão **Registro** na barra do editor e um ícone no topo da lista de textos. Mostra palavras escritas hoje, dias seguidos escrevendo, palavras da semana, tempo escrevendo hoje, um mapa das últimas 18 semanas (cada quadrado é um dia; mais escuro = mais palavras) e a lista dos últimos dias com quanto foi escrito em cada texto.
  - Como conta: a cada salvamento automático, o servidor soma a diferença de palavras do dia (tabela nova `writing_log` no banco do projeto). O tempo soma os intervalos curtos entre salvamentos (até 2 min), ou seja, o tempo digitando.
  - Só conta a partir de agora: o que foi escrito antes não tinha registro.
  - **A confirmar:** o Davi pediu "que nem no site padrão". Não sei qual é o site, então fiz um registro no estilo comum desses apps. Se ele disser o nome, dá para aproximar mais.
  - `server/worldStore.ts` (`writing_log`, `recordWritingLog`, `getWritingLog`), rota `GET /api/worlds/:id/writing-log`, `src/components/WritingLogModal.tsx`.
- **Visual novo:** saiu o azul e preto. Paleta quente:
  - **Escuro:** carvão morno com dourado.
  - **Cinza:** grafite com dourado.
  - **Claro:** branco morno com âmbar escuro.
  - **Papel:** continua igual.
  - A cor de destaque agora é uma variável só (`--accent-rgb`), usada em tudo que antes tinha o azul fixo. O logo, o ícone da aba e a capa padrão ("Âmbar Atlas") acompanham.
- **Movimento e acessibilidade:**
  - Janelas abrem com um leve fade e zoom, as abas trocam com fade, a aba ativa ganha um sublinhado dourado que desliza, e os cartões sobem um pouco no hover.
  - Quem usa teclado vê sempre um contorno dourado no item em foco.
  - Se o sistema pede "reduzir movimento", as animações são desligadas.
  - O cursor do editor é dourado, e as barras de rolagem são discretas.

### Registro de escrita no estilo do Writing Log do BYOK Studio (14/12/2026)

O "site padrão" é o BYOK Studio (app.byok.io). O Registro ficou parecido com o Writing Log dele. Ele mede por dia e por texto, e guarda só contagens, nunca o texto:

- **Tempo escrevendo:** intervalos menores que 2 min contam inteiros; depois de uma pausa, a retomada conta 5 s.
- **De onde vieram as palavras:** digitadas, coladas, importadas (Google Docs) e movidas (arrastadas dentro do texto), separadas, mais as removidas.
- **Edição:**
  - revisões (digitar por cima de um trecho selecionado)
  - correções ortográficas (sugestão do corretor aceita)
  - teclas
  - correções (Backspace/Delete)
  - saltos (o cursor pula para outro ponto)
- **Ritmo de digitação:** histograma do intervalo entre teclas, em faixas de <0,1s, 0,1s, 0,2s, 0,35s, 0,6s, 1s, 2s e 5s+.
- **Maiores trechos colados do dia:** até 6, de 15 palavras ou mais, com a hora e o texto onde foram colados.
- **O que já existia continua:** palavras hoje, semana, dias seguidos e o mapa de dias. Clicar num dia do mapa (ou da lista) mostra o detalhe dele.

Onde fica e como funciona:

- O editor mede (`src/components/writingActivityTracker.ts`) e envia a cada 15 s, ao trocar de texto e ao sair da página: `POST /api/worlds/:id/writing-log/activity`.
- O servidor soma na tabela `writing_log` (colunas novas criadas automaticamente).
- As palavras importadas são contadas na importação do Google Docs.

Limites conhecidos:

- "Digitadas" conta uma palavra quando ela termina (espaço, pontuação ou Enter). A última palavra antes de parar só entra quando vem o próximo espaço.
- Um texto arrastado de fora do app conta como colado.

## Leva 3 — 14/12/2026

- ✅ **Registro de escrita na Visão geral:** aparece como uma seção própria. O botão "Registro" no editor continua.
- ✅ **Setinhas para recolher:** em "Abas ativas neste projeto" (tudo), em cada grupo (Escrita, World Building, Teatro, Extras), em "Entidades deste mundo" e no Registro. O navegador lembra o que ficou recolhido.
- ✅ **Lixeira na lista de textos:** cada texto tem uma lixeira. Ela pede confirmação, e dá para desfazer logo depois.
- ✅ **Três fontes no editor**, sempre visíveis na barra, junto com o tamanho:
  - Roteiro: Courier Prime, máquina de escrever. É a padrão dos roteiros.
  - Livro: Literata, serifada e mais amigável. É a padrão dos livros e das notas.
  - Leitura fácil: Atkinson Hyperlegible, pensada para acessibilidade.
  - Cada texto lembra a fonte escolhida, salva no navegador.
- **Correções encontradas no teste:**
  - Excluir o último texto deixava a tela preta, por causa do menu flutuante do editor.
  - Desfazer a exclusão trazia o roteiro de volta como livro.
