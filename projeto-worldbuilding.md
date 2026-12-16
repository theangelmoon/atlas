# Projeto: App de Worldbuilding (nome provisório: "Atlas")

> Este documento é o ponto de partida para a IA de código. Leia-o inteiro antes de escrever qualquer coisa e consulte-o sempre que houver dúvida sobre o rumo do projeto.

## 1. Sobre quem está pedindo

- O dono do projeto **não programa**. Ele atua como diretor do produto: decide o que o app faz e como deve parecer.
- Explique tudo em **português simples**, sem jargão desnecessário.
- Ele mestra D&D há 7 anos, **sempre no improviso**, e já escreveu peças de teatro (hoje só em Google Docs).
- Ele já perdeu mapas e anotações de casas nobres duas vezes. **Perder dados é o pior erro possível** neste projeto.

## 2. Visão

Um app de desktop para criar e explorar mundos, com IA generativa para texto e imagens. Suporta três tipos de projeto, cada um com sua organização: **campanhas de RPG** (com mapas, fichas de personagem, rolador de dados e, numa segunda fase, mesas online), **peças de teatro** e **livros** (ambos com editor de escrita estilo máquina de escrever).

É uma alternativa ao World Anvil, que parece **preencher formulários**. Este app deve parecer **explorar e descobrir um mundo**.

O problema que resolve: ao improvisar, o mestre sente o mundo "raso" porque não há um mundo organizado em que se apoiar. O app deve ser a memória e o material de apoio do improviso.

## 3. Princípios de design

1. **O mapa é a porta de entrada.** O mundo é visto e explorado, não listado.
2. **Preencher não pode ser maçante.** Prefira perguntas curtas e cartas visuais a formulários com muitos campos. Todo campo é opcional; uma entidade pode ser só um nome e uma frase.
3. **Captura rápida.** Durante o jogo, registrar uma ideia deve levar poucos segundos.
4. **A IA conhece o mundo.** Ao gerar conteúdo, a IA deve consultar o que já existe no mundo e não contradizê-lo.
5. **Bonito e atrativo de olhar.** A aparência importa tanto quanto a função.
6. **Pensado para o momento da narração.** As telas usadas durante o jogo (principalmente o Escudo do Mestre) precisam ser rápidas, com poucos cliques, sem janelas de confirmação desnecessárias e sem nunca obrigar o mestre a parar de narrar.

## 4. Três cenas de uso (os testes do produto)

1. **Durante a sessão:** os jogadores entram numa cidade não preparada. O mestre digita duas palavras e a IA sugere nome, clima, um segredo e um NPC, coerentes com o resto do mundo. Um clique salva o que foi inventado.
2. **Depois da sessão:** o mestre cola notas bagunçadas e o app atualiza o mundo, mostrando o que mudou e quais ganchos ficaram abertos.
3. **Teatro:** o mestre importa uma peça (texto de Google Docs) e vê personagens, cenários e relações, podendo pedir ideias de cenas no mesmo universo.

## 5. Tipos de projeto e organização das abas

**Tela inicial:** lista de projetos como cartões com capa (sem o botão flutuante de dados na tela inicial). Ao criar um projeto novo, o usuário escolhe o **tipo**: **World Building** (código interno `rpg`), **Peça de teatro** (`teatro`) ou **Livro** (`livro`). O tipo define quais grupos e abas vêm ligados por padrão, embora o usuário possa ligar ou desligar grupos inteiros ou abas individuais a qualquer momento na **Visão geral**, além de **reordenar as abas arrastando** na barra superior (com a ordem salva no projeto).

Todos os tipos compartilham a mesma base de dados (entidades, relações, mapas, linha do tempo). O que muda é **a organização e as ferramentas**.

As abas do Atlas ficam organizadas em **4 grupos** (a antiga aba *Capítulos* foi removida e substituída por *Escrita* + *Estrutura*, e *Mapa* + *Locais e mapa* foram unificadas em *Locais e mapas*):

### Grupo 1 — Escrita
| Aba | O que mostra |
|---|---|
| **Escrita** | Editor limpo em tela cheia (pergunta apenas *"Livro ou roteiro?"* ao criar), formato e classificação opcional por texto, botões avançados dentro de **Ferramentas** |
| **Estrutura** | Monta a obra em blocos numerados selecionados da Escrita (arrastar ou setas) com leitura contínua em **Ver inteiro** |
| Personagens | NPCs, elenco e personagens da história, com cartas e teia de relações |
| Linha do tempo | Eventos do passado, cronologia da história e do projeto |

### Grupo 2 — World Building
| Aba | O que mostra |
|---|---|
| **Locais e mapas** | O mundo explorável, com marcadores ligados a cidades, casas e locais (unifica *Mapa* e *Locais e mapa*) |
| Casas e facções | Cartas das casas nobres e grupos, com teia de alianças e rivalidades |
| Cenários | Locais, ambientes e planta opcional do palco |
| Itens | Objetos, artefatos e relíquias, com imagem |
| **Fichas** | Gerenciador de fichas individuais (jogadores e NPCs), com rolador de dados integrado |
| **Dados** | Rolador de dados (também acessível pelo botão flutuante dentro de qualquer projeto) |
| **Escudo do Mestre** | Painel de uso durante a narração: onde o grupo está, atalhos de personagens, fichas rápidas de monstros (ver seção 7) |
| Sessões | Notas soltas e captura rápida para o jogo |
| **Mesa online** | *(Fase 2, só na versão web)* Salas com mapa de grid, tokens, dados e fichas do Atlas (ver seção 14) |

### Grupo 3 — Teatro
| Aba | O que mostra |
|---|---|
| **Escaleta** | Lista numerada e reordenável de cenas da peça com título e anotações rápidas |
| **Props** | Objetos de cena e adereços (usa os **mesmos dados** de Itens, com título *"Props (objetos de cena)"*) |

### Grupo 4 — Extras
| Aba | O que mostra |
|---|---|
| Notas | Pesquisa, ideias soltas e referências do projeto |
| Radar | "O que aprofundar?": lacunas do universo, com sugestões |

**Padrões ao criar um projeto novo:**
- **Livro (`livro`):** inicia com o grupo **Escrita** ligado e abre direto na aba **Escrita**.
- **Peça de teatro (`teatro`):** inicia com os grupos **Escrita** + **Teatro** ligados e abre direto na aba **Escrita**.
- **World Building (`rpg`):** inicia com os grupos **Escrita** + **World Building** ligados, com **Personagens** e **Radar** ligados por padrão; lembra a última aba usada e, na primeira vez, abre em **Locais e mapas**.

## 6. REGRA CRÍTICA: dados compartilhados

As abas são **janelas diferentes para os mesmos dados**, nunca compartimentos separados.

- Cada coisa do mundo (casa, personagem, local, item, evento) é uma **entidade única** no banco de dados.
- Se a "Casa Valdren" aparece no mapa, na teia de casas e na linha do tempo, é **a mesma entidade**. Editar em um lugar atualiza todos os outros.
- Entidades se ligam por **relações** (ex.: "governa", "é rival de", "mora em"). Escrever `[[Nome]]` em um texto cria o vínculo automaticamente.
- **Não crie cada aba como um mini-app isolado.**

## 7. Funcionalidades principais

### Mapa
- Importar uma imagem como base (desenho à mão, foto de desenho em papel, imagem gerada por IA).
- Colocar marcadores ligados a entidades. Clicar abre a ficha.
- Mais tarde: mapas aninhados (continente, cidade, taverna) e camadas.

### Cartas de entidades
- Casas nobres, personagens e locais aparecem como **cartas visuais** (imagem, lema, resumo, relações).
- Preencher funciona por **perguntas curtas** (ex.: "Quem essa casa trairia?"), não por campos vazios.

### Radar de profundidade
- O app analisa o mundo e aponta o que está vazio ou raso. Exemplos: "Esta região não tem nome nem clima", "A Casa Valdren não tem rivais", "Esta cidade tem um NPC, mas nenhum segredo".
- Cada alerta oferece uma sugestão de IA que o usuário pode aceitar, editar ou descartar.

### Sessões e captura rápida
- Campo de captura rápida sempre acessível.
- Colar notas de sessão e a IA extrair NPCs, locais e promessas feitas aos jogadores, propondo criar ou atualizar entidades (sempre pedindo confirmação).

### IA de texto
- Expandir, sugerir ganchos, gerar NPCs e locais no estilo do mundo.
- Sempre usar como contexto as entidades relevantes do mundo.
- O provedor de IA deve ser **trocável** (interface única, ex.: `generateText`), com suporte a **Ollama (local)**, **Claude (Anthropic)**, **Google Gemini**, **OpenAI (ChatGPT)** e provedores compatíveis. As chaves ficam apenas localmente (nunca entram em backups, exportações ou Git) e o app pede a chave quando faltar.

### IA de imagem (versão 2)
- Brasões, retratos, itens e locais, com um **estilo visual do mundo** reaproveitado nos pedidos para manter consistência.
- Mesma ideia de provedor trocável (`generateImage`).

### Escudo do Mestre (World Building)
Uma aba pensada para ser usada **enquanto o mestre narra**. Deve ser rápida, clara e exigir pouquíssimos cliques. É um painel único, organizado em áreas, que o mestre consegue ler de relance.

**1. Onde estamos (faixa fixa no topo):**
- Mostra a **localização atual do grupo** em níveis, por exemplo: *Região X › Reino X › Cidade X › Taverna do Fulano*. Os níveis seguem a hierarquia do mapa e das entidades do mundo.
- Clicar em qualquer nível abre a ficha daquele lugar em um **painel lateral**, sem sair do Escudo.
- Trocar de lugar deve ser instantâneo: uma busca rápida (digitar o nome do lugar) ou clicar no mapa em miniatura. O app lembra os últimos lugares visitados.
- Campo de **situação atual** em texto livre (ex.: "noite, chuva forte, o grupo está sendo seguido") e etiquetas rápidas (clima, hora do dia, clima social).
- O que está fixado aqui fica **salvo na sessão**, e ao reabrir o app o mestre volta exatamente de onde parou.

**2. Atalhos de personagens:**
- O mestre **arrasta** (ou adiciona por busca) fichas de jogadores e NPCs do mundo para o Escudo, e eles viram **cartões compactos**: nome, retrato, CA, PV atuais/máximos e condições (ex.: envenenado, caído).
- Os PV podem ser alterados direto no cartão (botões de + e −, ou digitando um número), sem abrir a ficha completa.
- Clicar no cartão abre a ficha completa no painel lateral.
- **Regra de dados compartilhados (seção 6):** o cartão é apenas uma janela para a ficha real. Mudar os PV no Escudo muda na ficha, e vice-versa.

**3. Fichas rápidas (monstros e figurantes criados na hora):**
- Botão sempre visível para criar uma **ficha simplificada em segundos**, com: nome, PV, CA, os seis atributos, ataques (nome, bônus para acertar e dano) e uma linha de notas.
- Os **ataques têm botão de rolar**: um clique rola o ataque e o dano usando o rolador de dados.
- **Duplicar com numeração automática**: criar "Goblin" uma vez e pedir 4 cópias gera Goblin 1, Goblin 2, Goblin 3 e Goblin 4, cada um com seus próprios PV.
- O app deve oferecer **modelos rápidos** (ex.: "criatura pequena", "criatura média", "chefe"), que o mestre pode ajustar e salvar como seus próprios modelos.
- Fichas rápidas são **temporárias por padrão** e podem ser descartadas ao fim do encontro. Um botão permite **salvá-las como entidades permanentes** do mundo (por exemplo, um monstro que virou vilão recorrente).

**4. Ferramentas de apoio no mesmo painel:**
- **Rolador de dados** sempre à mão.
- **Rastreador de iniciativa** simples e opcional: ordem de turnos, indicação de quem está agindo e contagem de rodadas.
- **Notas rápidas** para anotar o que acabou de ser inventado, com ligação a entidades por `[[Nome]]`.
- Atalho de teclado para busca rápida de qualquer entidade do mundo.

**Como deve ser usado:**
- As áreas podem ser **reorganizadas e redimensionadas** pelo mestre, e o layout fica salvo.
- Ter um **modo narração**: interface mais limpa, com texto maior e menos elementos, só o essencial.
- Tudo é salvo automaticamente. Nenhuma ação comum (alterar PV, trocar de lugar, adicionar cartão) deve pedir confirmação. Ações destrutivas (apagar) devem permitir **desfazer**.

### Escrita estilo máquina de escrever (Teatro, Livro e World Building)
- Tela limpa: sem textos criados, exibe apenas o botão central **Novo**; quando há textos, exibe a lista simples **Textos** (móvel para esquerda ou direita) com **+ Novo** no topo e a meta de palavras com barra de progresso na lateral.
- Botão **Novo** faz uma única pergunta — **"Livro ou roteiro?"** — e abre imediatamente o texto em **tela cheia** com `X` no canto superior esquerdo (`Esc` também fecha), título automático, salvamento automático constante e início sempre do topo.
- **Formato e classificação por texto:** cada texto guarda seu próprio formato (`prosa`/Livro ou `roteiro`) e uma classificação opcional (**Sem classificação**, **Capítulo**, **Cena** ou **Anotação**). Os botões e atalhos de roteiro (Personagem, Fala, Rubrica) aparecem apenas em textos no formato roteiro.
- **Barra enxuta e botão "Ferramentas":** na barra principal ficam apenas negrito, itálico, sublinhado, alinhamentos (e papéis de roteiro quando aplicável), botão **Ferramentas** e tela cheia. Todas as ferramentas avançadas (tamanho e cor da fonte, Emoções, IA, histórico de versões, sons de teclas, rolagem "typewriter", modo foco, Google Docs e exportação) ficam dentro do botão **Ferramentas**. Emoções e rolagem "typewriter" começam desligadas por padrão.
- **Estrutura em blocos e "Ver inteiro":** na aba **Estrutura**, o botão **Selecionar** escolhe textos da Escrita para montar blocos numerados com resumo opcional e ordem separada da lista da Escrita (arrastar ou setas; `X` tira apenas da Estrutura sem apagar o texto); o botão **"Ver inteiro"** mostra todos os blocos em sequência como um documento único em tela cheia.
- **Teatro — Escaleta e Props:** a aba **Escaleta** oferece lista numerada e reordenável de cenas com título e anotações (**+ Nova cena**, setas, arrastar, apagar com desfazer); a aba **Props** exibe *"Props (objetos de cena)"* compartilhando os mesmos registros de **Itens**.
- **Fonte monoespaçada**, contagem de palavras, meta por texto e **Histórico de versões** para restaurar rascunhos anteriores a qualquer momento.
- **Formatação simples e atalhos:** negrito (`Ctrl+B`), itálico (`Ctrl+I`), sublinhado (`Ctrl+U`), alinhamentos (`Ctrl+Shift+L/E/R/J`), tamanho (`Ctrl+Shift+>/<`) e cor (`Alt+C`), com `Cmd` no Mac.
- **Painel didático de atalhos no canto da tela:** começa visível e recolhível, mostrando em azul o que está ligado no cursor e lembrando a escolha de recolher ou esconder.
- A formatação é **mantida no salvamento e na exportação** para PDF e Word.
- **World Building:** o mesmo editor é usado nas abas Escrita e Sessões, para crônicas, lore e notas de jogo.
- Menções `[[Nome]]` a personagens, locais e itens dentro do texto, ligadas às entidades do projeto.
- Exportação para **PDF** e **Word (.docx)**, além de Markdown (ver "Exportação de textos" abaixo).
- A IA pode ser chamada de dentro do editor (ex.: "continue este trecho", "sugira falas para este personagem"), **sempre como sugestão**, nunca inserindo texto sozinha.

### Marcação de emoções (Peça de teatro)
Ferramenta para marcar **qual emoção domina cada trecho do roteiro**, usando uma cor de fundo suave atrás do texto.

- O usuário **seleciona um trecho** (uma fala, uma rubrica ou várias linhas) e escolhe a emoção em um pequeno menu que aparece junto à seleção. O trecho ganha um **fundo colorido fraquinho**, sem atrapalhar a leitura. O sublinhado e as demais formatações são independentes e não precisam ser usados para marcar emoções.
- **Emoções já incluídas** (o usuário pode editá-las ou apagá-las): Alegria (amarelo), Tristeza (azul), Raiva (vermelho), Medo (roxo), Surpresa (laranja), Nojo (verde) e Amor (rosa).
- **Criar emoção própria:** botão "Nova emoção", onde o usuário dá um **nome** e escolhe uma **cor**. A nova emoção entra na lista e fica disponível para marcar outros trechos. Emoções criadas ficam salvas no projeto e podem ser **renomeadas, recoloridas ou apagadas**. Apagar uma emoção remove apenas a marcação de cor, **nunca o texto**.
- Selecionar um trecho que já tem emoção e escolher outra **troca** a marcação. Existe também a opção **"Remover emoção"**.
- As cores de fundo devem ser **translúcidas**, legíveis tanto no tema claro quanto no escuro.
- O painel de atalhos do canto da tela também mostra as emoções, para uso rápido (ex.: atalhos numéricos para as primeiras emoções da lista).
- **Extras simples e opcionais:** uma **legenda** com as emoções usadas, e a opção de **ver apenas os trechos de uma emoção** (ex.: encontrar todas as falas de Raiva) ou **o resumo emocional por cena** (que emoções predominam em cada cena).
- Ao exportar, o usuário escolhe se as cores de emoção **aparecem ou não** no PDF e no Word.
- Esta ferramenta é feita para o teatro, mas pode ficar disponível também no Livro e na Campanha de RPG, se for fácil de ativar.

### Exportação de textos (Teatro, Livro e Campanha de RPG)
- Qualquer texto escrito no editor estilo máquina de escrever pode ser exportado para **PDF** ou **Word (.docx)**, em qualquer tipo de projeto.
- O usuário escolhe **o que exportar**: o texto inteiro, um capítulo, um ato, uma cena ou uma sessão.
- A formatação (negrito, itálico, sublinhado, cor, tamanho) é mantida. As marcações de emoção são opcionais, como descrito acima.
- **Aparência do documento:** fonte de máquina de escrever, margens confortáveis, numeração de páginas e título do projeto. No **teatro**, respeitar a formatação de roteiro (nome do personagem, falas e rubricas bem distinguidos). No **livro**, capítulos começando em página nova.
- O arquivo gerado deve abrir corretamente no Word, no Google Docs e em leitores de PDF.
- Usar bibliotecas prontas para gerar os arquivos, em vez de criar o formato do zero.
- O usuário escolhe onde salvar o arquivo.

### Fichas de personagem (World Building)
Um **gerenciador de fichas individuais**. Cada ficha pertence a um personagem (jogador ou NPC) e pode ser ligada à entidade correspondente no mundo.

**Fichas totalmente personalizáveis:**
- A ficha é feita de **seções** (ex.: "Atributos", "Perícias", "Inventário"), e cada seção contém **campos**.
- O usuário pode **criar, renomear, reordenar e apagar** seções e campos livremente.
- Tipos de campo: texto curto, texto longo, número, caixa de marcar, lista (ex.: inventário), barra (ex.: pontos de vida atuais/máximos) e **campo calculado**.
- **Campos calculados** usam fórmulas que referenciam outros campos (ex.: `modificador = floor((valor - 10) / 2)`). Alterar um valor atualiza automaticamente tudo que depende dele.
- O usuário pode **salvar uma ficha como template** e reutilizá-la, e criar fichas para outros sistemas, não só D&D.

**Aba "História" dentro da ficha:**
- Cada ficha tem **duas abas internas**: **Ficha** (a parte mecânica, com atributos, perícias, ataques e afins) e **História** (a parte narrativa).
- A aba História tem espaço para **história do personagem**, **personalidade** e **aparência descrita**, cada um em sua própria seção com texto livre. Usa o mesmo editor de texto do app, com formatação e menções `[[Nome]]` a outras entidades do mundo.
- O usuário pode **adicionar seções próprias** à aba História (ex.: "Medos", "Relações importantes", "Segredos"), como já faz na parte mecânica.
- Pode incluir uma **imagem de retrato** do personagem.
- Vale para **todas as fichas**, não só a de D&D 5e. O template de D&D 5e já vem com a aba História pronta.
- O que é escrito ali alimenta a **ficha do personagem no mundo**, o **Radar** (ex.: "este NPC não tem aparência descrita") e o **contexto da IA**, para que ela respeite a personalidade do personagem.

**Template de D&D 5e (já incluído):**
- Informações básicas: nome, classe, raça, antecedente, alinhamento, nível, experiência.
- Seis atributos (Força, Destreza, Constituição, Inteligência, Sabedoria, Carisma) com **modificadores calculados automaticamente**.
- **Bônus de proficiência** calculado a partir do nível.
- Salvaguardas e as 18 perícias, com marcação de proficiência e **bônus total calculado automaticamente**.
- Classe de Armadura, iniciativa, deslocamento, pontos de vida (atual, máximo, temporário), dados de vida e salvaguardas contra a morte.
- Ataques, magias (truques, espaços de magia por nível e lista de magias), equipamento e moedas, características e talentos, traços de personalidade, história.
- **Cada perícia, atributo, salvaguarda e ataque pode ser clicado para rolar** o dado correspondente (ex.: clicar em "Furtividade" rola 1d20 + bônus daquela perícia).
- Usar apenas regras e termos do SRD 5.1 (licença aberta CC-BY 4.0). **Não copiar texto de livros oficiais protegidos por direitos autorais.**

### Rolador de dados
- Todos os dados comuns: **d4, d6, d8, d10, d12, d20 e d100**, além de **dado com número de lados personalizado** (ex.: d3, d30).
- Escolher a **quantidade** de dados e um **modificador** (ex.: 3d6 + 2).
- Aceitar **notação por texto** (ex.: `2d8+3`, `4d6 menor 3` descartando o menor resultado).
- **Vantagem e desvantagem** em d20 com um clique (rola dois e fica com o maior ou o menor).
- Mostrar cada dado individualmente e o total, com uma animação simples e agradável.
- **Histórico de rolagens** da sessão.
- Rolagens usam um gerador de números aleatórios de qualidade (`crypto.getRandomValues`), garantindo resultados justos, e cada lado tem exatamente a mesma chance.
- Acessível de dois jeitos: pela aba **Dados** e por um **botão flutuante** em qualquer tela, para uso rápido durante o jogo.

## 8. Aparência e tema

**Identidade visual do Atlas:**
- **Cor principal: azul `#22a2e0`.**
- **Cor secundária: branco acinzentado `#e5e7ea`.**
- Botões, destaques, ícones ativos e a aba selecionada usam o azul principal. Fundos e textos usam variações do `#e5e7ea` (no tema claro e no escuro).

**Símbolo (logotipo) do Atlas:**
- Uma **rosa dos ventos** simples e minimalista, na cor **`#e5e7ea`**, sobre um **fundo azul `#22a2e0`**.
- Sugestão de desenho: quadrado com cantos arredondados (formato de ícone de aplicativo), rosa dos ventos centralizada com as quatro pontas principais (norte, sul, leste e oeste) e, se ficar elegante, quatro pontas menores nas diagonais. A ponta do norte pode ser um pouco mais longa. Um pequeno círculo ou ponto no centro é opcional. Linhas retas, sem sombras, sem degradês e sem textos.
- Criar o logotipo como **SVG** (imagem vetorial que não perde qualidade) e gerar também as versões necessárias (PNG e ícone do aplicativo) para o ícone do app de desktop.
- Usar o logotipo no **ícone do app, na tela inicial e na aba do navegador** (favicon).
- Em versões pequenas, a rosa dos ventos deve continuar legível. Se necessário, simplificar para só as quatro pontas principais.

**Seletor de tema em menu (4 opções):**
- Um botão **Tema** no topo abre um menu com amostras visuais de cor e **4 opções**: **Tema escuro**, **Tema cinza**, **Tema claro** e **Tema papel** (tons bege, como papel envelhecido). Fecha com `Esc` ou clique fora.
- A escolha do usuário fica **salva** e é aplicada sempre que o app abre.
- O azul **`#22a2e0`** permanece como cor de destaque em **todos os 4 temas** (junto ao `#e5e7ea` como cor secundária), definido por uma **variável única centralizada** (`--accent-rgb`) para manter consistência em todo o app.

**Cuidados de legibilidade:**
- O azul `#22a2e0` tem pouco contraste como cor de texto pequeno em fundo claro. Usá-lo para **botões, ícones, bordas e destaques**, e usar um tom mais escuro de azul quando for necessário texto azul.
- Texto em cima de botões azuis deve ser escuro ou branco, escolhendo o de melhor contraste.

## 9. Armazenamento e segurança dos dados

- **Um mundo = um arquivo** no computador do usuário (SQLite).
- **Salvamento automático** a cada alteração.
- **Backup automático** em uma pasta escolhida pelo usuário (ex.: pasta do Google Drive ou Dropbox), mantendo as últimas versões.
- **Exportação** para Markdown/texto comum e para PDF e Word, para o usuário nunca ficar refém do app.
- Antes de qualquer mudança destrutiva (apagar entidade, importar), pedir confirmação e permitir desfazer.

## 10. Stack técnica

Escolher sempre o caminho **mais comum e simples**:

- **Linguagem:** TypeScript
- **Interface:** React + Vite
- **Banco de dados:** SQLite (um arquivo por mundo)
- **Editor de texto com links `[[assim]]` e formatação:** TipTap, com as extensões de negrito, itálico, sublinhado, cor e tamanho de fonte
- **Fórmulas das fichas:** biblioteca pronta de avaliação de expressões matemáticas (ex.: mathjs ou expr-eval), sem inventar um interpretador próprio
- **Mapa:** biblioteca de canvas simples (ex.: Konva) ou Leaflet em modo imagem
- **Início:** rodar como **app web local** no navegador. Quando estável, empacotar como app de desktop (Electron ou Tauri).
- Evite tecnologias exóticas ou muito novas.

## 11. Ordem de construção

Construir **uma etapa por vez**, só avançando quando a anterior estiver funcionando e testada pelo usuário. O usuário pode reordenar etapas se quiser.

1. Estrutura do projeto, tela de projetos (criar, abrir, apagar, escolher o tipo **World Building / Peça / Livro**), salvamento em SQLite, **identidade visual (cores `#22a2e0` / `#e5e7ea` e logotipo em rosa dos ventos) e menu de tema com 4 opções**
2. **Rolador de dados** (pequeno e útil desde cedo; depois é reaproveitado pelas fichas e pelo Escudo do Mestre)
3. Aba **Locais e mapas**: importar imagem, criar marcadores, ligar a entidades
4. Entidades básicas e aba **Casas e facções** (cartas)
5. **Fichas de personagem**: seções e campos personalizáveis, **aba História** (história, personalidade e aparência), campos calculados, depois o **template de D&D 5e** com rolagem integrada
6. **Escudo do Mestre** e **segundo monitor (segunda janela sincronizada)**: faixa "Onde estamos", cartões de personagens, fichas rápidas de monstros, iniciativa e notas rápidas, apoiados por estado compartilhado para abrir em segunda janela logo após a etapa base
7. Aba **Radar** (primeiro com regras simples, depois com IA)
8. Aba **Sessões**, **Diário de campanha** (baseado na entidade Evento) e captura rápida
9. Backup automático e exportação
10. **Editor estilo máquina de escrever** (fluxo focado "Livro ou roteiro?", formato e classificação por texto, **Estrutura** em blocos com **Ver inteiro**, botão **Ferramentas** e painel de atalhos), **exportação para PDF e Word**, **marcação de emoções** e ferramentas de **Teatro** (**Escaleta** e **Props**) e **Livro**
11. IA de texto integrada ao mundo (incluindo Ollama, Claude, Gemini e OpenAI)
12. Itens, Linha do tempo, **Grafo de relações** e demais abas
13. IA de imagem, importação de Google Docs, empacotamento como app de desktop
14. **Exportação como site estático (somente público):** gera versão navegável em HTML/arquivos apenas das entidades, textos e registros marcados com visibilidade `"público"`, sem nunca expor segredos privados, de mestre ou de jogadores

> **Atenção:** as Etapas 1 a 14 formam a **Fase 1** (app local, em desktop). A **Fase 2** (Atlas Web, contas e mesas online, seção 14) **só começa depois que a Fase 1 estiver pronta e testada**. As regras de preparação da seção 14.1, porém, valem **desde a Etapa 1**.

## 12. Como a IA de código deve trabalhar

- **Passos pequenos.** Faça uma coisa, mostre como testar e espere o retorno do usuário antes de seguir.
- **Explique como abrir e testar** cada etapa, com instruções passo a passo para quem não programa.
- **Use Git** e faça commits a cada etapa funcional, avisando o usuário em linguagem simples. Se algo quebrar, saiba voltar ao último estado que funcionava.
- **Não reescreva o que já funciona** sem necessidade. Não mude a stack sem perguntar.
- **Quando houver mais de um caminho**, apresente no máximo duas opções, com uma recomendação clara.
- **Se errar ou travar**, diga o que aconteceu de forma honesta e proponha a correção.
- **Testes e comandos com limite de tempo.** Nunca rodar testes ou comandos sem limite de tempo; usar sempre modo sem *watch*; se algo passar de 5 minutos, parar e avisar o usuário.
- **Mantenha este arquivo atualizado** com as decisões tomadas e o que já foi feito (seção abaixo).

## 13. Registro de progresso

*(a IA de código atualiza esta seção ao fim de cada etapa)*

- [x] Etapa 1
- [x] Etapa 2
- [x] Etapa 3
- [x] Etapa 4
- [x] Etapa 5
- [x] Etapa 6
- [x] Etapa 7
- [x] Etapa 8
- [x] Etapa 9
- [x] Etapa 10
- [x] Etapa 11
- [x] Etapa 12
- [x] Etapa 13

### Decisões tomadas

- **Etapa 1 (Estrutura, projetos por tipo, SQLite, identidade visual e preparação 14.1):**
  - Projeto em TypeScript + React + Vite com servidor local Express e SQLite nativo (`node:sqlite`), além do atalho `abrir-atlas.bat`.
  - **Camada compartilhada e isolamento de dados (14.1):** os tipos e regras dos projetos ficam em `shared/`, separados da interface (`src/`) e do banco (`server/`). O acesso ao banco segue o contrato `WorldRepository` (`shared/repository.ts`), implementado hoje pelo SQLite local (`SqliteWorldRepository`).
  - **UUIDs e datas em todo registro (14.1):** cada projeto, entidade, relação e mídia (`assets`) recebe um UUID v4 gerado com `crypto.randomUUID()` e guarda `created_at` e `updated_at`. Projetos criados antes desta atualização são convertidos automaticamente para UUID ao abrir, sem perda de dados.
  - **Três tipos de projeto:** Campanha de RPG, Peça de teatro e Livro, cada um com suas abas padrão configuráveis.
  - **Identidade visual e tema:** cor principal azul `#22a2e0`, secundária `#e5e7ea`, logotipo minimalista em rosa dos ventos (`public/atlas-logo.svg`, `public/atlas-favicon.svg`, PNGs e `.ico`) e slider de tema com 3 posições fixas (Tema claro, Meio-termo e Tema escuro) e preferência salva no navegador.

- **Etapa 2 (Rolador de dados):**
  - Motor de rolagem independente da interface em `shared/dice.ts` (pronto para ser reaproveitado nas fichas, no Escudo do Mestre e na futura versão web, conforme a seção 14.1).
  - Sorteio com `crypto.getRandomValues` e amostragem por rejeição para garantir chances exatamente iguais para cada lado do dado.
  - Suporte a `d4, d6, d8, d10, d12, d20, d100`, dado com lados personalizados, quantidade, modificador, vantagem/desvantagem em `d20` e texto (como `2d8+3` e `4d6 menor 3`).
  - Acessível pela aba **Dados** e por um botão flutuante em qualquer tela, compartilhando o mesmo histórico da sessão.

- **Etapa 3 (Aba Mapa):**
  - Canvas interativo construído com `Konva` / `react-konva` (já alinhado com a seção 14.5 para futuro reaproveitamento de mapas e tokens na Fase 2).
  - Imagens importadas (desenhos à mão, fotos ou imagens de IA) são salvas na tabela `assets` por UUID (sem depender de caminhos do computador) e servidas por `/api/worlds/:id/assets/:assetId`.
  - Tabelas `maps` e `map_markers` com UUID, `created_at` e `updated_at`; coordenadas `(x, y)` normalizadas (`0..1`) para o pino nunca sair do lugar com zoom ou tamanho de tela.
  - Cada marcador aponta para uma entidade compartilhada da tabela `entities` (criada na hora ou ligada a uma entidade já existente), com painel lateral de edição automática, arrasto do pino no mapa, opção de travar/destravar pinos, tamanho ajustável (`pin_scale`), seletor de cor com roda de cores e hexcode, renomeação direta do mapa no Atlas e remoção com confirmação + **Desfazer**.

- **Etapa 4 (Entidades básicas, aba Casas e facções e aba Personagens):**
  - Diretório **Entidades deste mundo** integrado à aba **Visão geral** para listar, buscar, filtrar por tipo, criar, editar e apagar qualquer entidade do projeto (com confirmação e **Desfazer** que restaura UUID, imagem, relações e vínculos do mapa).
  - Abas **Casas e facções** e **Personagens** construídas com o componente compartilhado `EntityCollectionTab` em modo **Cartas** (retrato/brasão circular com recorte, tamanho ajustável, snap no centro e transparência PNG sobre a cor escolhida, lema/objetivo, perguntas curtas opcionais e relações) e modo **Teia de relações / alianças e rivalidades** interativa em `Konva`.

- **Etapa 5 (Fichas de personagem):**
  - Módulo de fichas, fórmulas e templates independente da interface em `shared/sheets.ts` (reaproveitável no Escudo do Mestre e na futura versão web, conforme a seção 14.1), usando `expr-eval` para avaliar campos calculados em cascata.
  - Suporte aos 7 tipos de campo (texto curto, texto longo, número, caixa de marcar, lista, barra atual/máximo e campo calculado), com criação, renomeação, reordenação e exclusão de seções e campos.
  - Aba interna **História** (História do personagem, Personalidade, Aparência descrita e seções personalizadas) com retrato circular, menções `[[Nome]]` e sincronização com a entidade de personagem vinculada no mundo.
  - Template de **D&D 5e (SRD 5.1, CC-BY 4.0)** incluído com atributos, bônus de proficiência, salvaguardas, 18 perícias, ataques, magias e rolagem integrada ao Rolador de dados; mais sistema de templates próprios salvos no SQLite (`sheet_templates` e `character_sheets`).
  - Recomendações de resolução exibidas nos envios de imagem (capa: `900×450 px`, mapa: `1600×900` a `2400×1600 px`, brasão/retrato: `512×512 px`).
  - Ficha compartilhada (`EntityDetailDrawer`) que sincroniza automaticamente menções `[[Nome]]` para criar vínculos na tabela `relations` e permite navegar clicando nas entidades ligadas.

- **Etapa 6 (Escudo do Mestre):**
  - Estado e regras do painel compartilhados em `shared/gmScreen.ts` e persistidos no SQLite (`gm_screen_state` e `quick_creature_templates`) com UUIDs e datas.
  - Faixa fixa **Onde estamos** com trilha hierárquica clicável (abre o painel lateral da entidade sem sair do Escudo), troca rápida por lista ou miniatura interativa do **Mapa** com pinos, histórico de **Lugares recentes**, **situação atual** e tags rápidas.
  - **Atalhos de personagens** vinculados diretamente às fichas reais (`character_sheets`): alteração direta de PV (`-5 / -1 / +1 / +5` ou número) e CA já atualiza a ficha verdadeira; condições rápidas e abertura da ficha completa em modal sem sair do Escudo.
  - **Fichas rápidas (monstros e figurantes)** com modelos prontos (*Criatura pequena*, *Criatura média*, *Chefe*), modelos customizáveis salvos pelo mestre, duplicação com numeração automática (`Goblin 1..4` com PV independente), rolagem de ataque + dano em 1 clique e botão para **Salvar no mundo** como entidade permanente.
  - Ferramentas integradas no mesmo painel (**Rolador de dados**, **Rastreador de iniciativa** com turnos e rodadas, **Notas rápidas** com links `[[Nome]]` e atalho **`Ctrl+K`** de busca rápida), organização/redimensionamento dos painéis salvo automaticamente, **Modo narração** e **Desfazer** com confirmação apenas em ações destrutivas.

- **Etapa 7 (Aba Radar — regras simples):**
  - Motor de análise independente em `shared/radar.ts` que lê entidades, relações, mapas/marcadores e fichas (inclusive a aba interna História/Aparência) para calcular o índice de profundidade do mundo e apontar lacunas (locais sem clima/descrição, casas sem rivais/lema/objetivo, personagens sem aparência/motivação ou isolados, fichas sem vínculo e pinos sem entidade).
  - Alertas descartados persistidos no SQLite (`radar_dismissed_alerts`) com UUID e datas, podendo ser restaurados na visão **Descartados** ou via **Desfazer**.
  - Cada alerta traz uma sugestão prática que pode ser **aceita em 1 clique**, **editada antes de salvar** ou usada para abrir o painel lateral da entidade/ficha sem sair do Radar (a geração de sugestões por IA será plugada na Etapa 11).

- **Etapa 8 (Aba Sessões e Captura rápida):**
  - Tabelas `sessions` e `quick_captures` no SQLite com UUIDs e datas (`shared/sessions.ts`), alimentando a aba **Sessões** (Campanha de RPG) e a aba **Notas** (Peça de teatro e Livro).
  - **Captura rápida sempre acessível:** botão flutuante global (`FloatingQuickCapture`, atalho `Alt+Q`) em qualquer tela do projeto para salvar ideias, NPCs, locais e promessas em poucos segundos, com opção de criar a entidade no mesmo clique.
  - Extração assistida de notas de sessão (`extractSessionProposals`): analisa menções `[[Nome]]`, entidades já existentes e pistas (`NPC:`, `Local:`, `Promessa:`) propondo criar, atualizar entidades ou adicionar ganchos — **sempre pedindo confirmação explícita** do usuário (a IA da Etapa 11 ampliará essa extração para textos livres).

- **Etapa 9 (Backup automático e Exportação):**
  - Exportação completa de qualquer projeto em **Markdown (`.md`)**, **Texto comum (`.txt`)**, **JSON (`.json`)** ou cópia fiel do **SQLite (`.sqlite`)** via `shared/backup.ts`, incluindo entidades, relações, mapas, fichas, sessões, capturas e notas do Escudo do Mestre.
  - **Backup automático em pasta escolhida pelo usuário** (com detecção de pastas locais/nuvem como Google Drive, OneDrive e Dropbox, ou pasta padrão `_backups`), retenção configurável das últimas versões por mundo (`keepVersions`), execução periódica automática e restauração segura com cópia prévia em `_lixeira` e confirmação explícita.
  - A exportação para **PDF** e **Word (.docx)** formatados será entregue na Etapa 10 junto ao editor estilo máquina de escrever.

- **Etapa 10 (Editor estilo máquina de escrever, Emoções, Exportação PDF/Word, Teatro e Livro):**
  - Editor TipTap em `src/components/WritingTab.tsx` e `shared/writing.ts` com fonte monoespaçada, **rolagem centralizada** (*typewriter*), **modo foco**, tela cheia, som opcional de teclas (desligado por padrão), contagem de palavras, meta diária, salvamento automático constante e menções `[[Nome]]` clicáveis.
  - Formatação limpa (`Ctrl+B` negrito, `Ctrl+I` itálico, `Ctrl+U` sublinhado, `Ctrl+Shift+>/<` tamanho, `Alt+C` cor da fonte) acompanhada pelo **Painel didático de atalhos** no canto da tela que acende em azul o que está ligado no cursor e lembra a escolha de recolher/esconder.
  - **Histórico de versões** (`writing_versions`) para salvar rascunhos e restaurar versões anteriores a qualquer momento.
  - **Marcação de emoções** independente das demais formatações, com as 7 emoções iniciais (Alegria, Tristeza, Raiva, Medo, Surpresa, Nojo e Amor), criação/edição/exclusão sem apagar texto, barra junto à seleção, atalhos numéricos, legenda, filtro de trechos por emoção e resumo emocional por cena.
  - **Teatro e Livro completos:** roteiro teatral (Personagem, Fala, Rubrica), aba **Estrutura** (Atos e Cenas) e **Cenários** (planta do palco/locais); aba **Capítulos** reordenável por arrasto ou setas no Livro.
  - Exportação formatada para **PDF** (`pdfkit`) e **Word (`.docx`)** (`docx`) em `server/documentExport.ts`, com escolha de escopo (texto atual ou completo), inclusão opcional das marcações de emoção, numeração de páginas, formatação de roteiro e quebra de página por capítulo.

- **Etapa 11 (IA de texto integrada ao mundo):**
  - Camada única e trocável em `shared/ai.ts` e `server/aiProvider.ts` (`StandardAiTextProvider` / `AiTextProvider`), suportando **Ollama (local no computador sem chave)**, **Google Gemini**, **OpenAI (ChatGPT)** e provedores compatíveis.
  - Chaves de API guardadas apenas localmente no arquivo `atlas-ai-config.json` dentro de `mundos/` (ignorado pelo Git) e retornadas mascaradas na interface (`AiConfigModal.tsx`).
  - Todo pedido injeta automaticamente o contexto atual do projeto (`buildWorldContextSummary`: entidades, relações, história das fichas e situação do Escudo) para não contradizer o universo.
  - Integrada como sugestão (nunca alterando nada sem confirmação) em quatro pontos: **Improvisar lugar + clima + segredo + NPC em duas palavras** (`AiImprovModal.tsx`, também no **Escudo do Mestre**), **Radar** (*Sugerir com IA*), **Sessões** (*Analisar texto livre com IA* antes de confirmar) e **Escrita** (*Continuar trecho*, *Sugerir falas* ou pedido livre com botão *Inserir no cursor*).
- **Etapa 12 (Itens, Linha do tempo e conclusão de todas as abas):**
  - `ItemsTab.tsx` implementa a aba **Itens** com cartas visuais para entidades compartilhadas do tipo `item` (`aparencia`, `origem`, imagem circular via `CircularCrest`, filtro por busca, vínculo com personagens/casas/locais, criação rápida e gaveta lateral `EntityDetailDrawer` com confirmação + desfazer).
  - `TimelineTab.tsx` implementa a aba **Linha do tempo** com faixa cronológica visual para entidades compartilhadas do tipo `evento` (`quando`, `consequencia`, `era`, ordem numérica `ordem`), filtros por era e busca, reordenação para cima/baixo salva no banco, abertura em detalhes, criação rápida e confirmação + desfazer.
  - Todas as abas definidas para **RPG**, **Peça de teatro** e **Livro** (`WORLD_TABS`) passam a funcionar diretamente sobre as tabelas SQLite e camada compartilhada.
- **Etapa 13 (IA de imagem, importação de Google Docs e empacotamento desktop — fim da Fase 1):**
  - **IA de imagem (`shared/ai.ts`, `server/aiProvider.ts`, `AiImageModal.tsx`):** camada trocável (`generateImage`) com suporte a OpenAI, Google Gemini (Imagen/Flash Image) e provedores compatíveis; campo `visualStyle` salvo no projeto (`world_meta.visual_style`) e injetado automaticamente nos pedidos junto ao contexto da entidade, disponível nos detalhes da entidade e na aba Mapa (com prévia antes de aplicar).
  - **Importação de Google Docs (`shared/googleDocsImport.ts`, `server/googleDocsImporter.ts`, `GoogleDocsImportModal.tsx`):** aceita texto colado, arquivo baixado (`.docx`, `.txt`, `.md`) com leitura nativa de Word via `node:zlib` ou link compartilhado do Google Docs; separa atos, cenas e capítulos (com formatação teatral automática), detecta personagens, cenários e relações sugeridas reaproveitando entidades existentes, exige confirmação em lista revisável e salva lote `import_batches` com **Desfazer** em 1 clique.
  - **Empacotamento desktop (`electron/main.ts`, `tsconfig.electron.json`, `electron-builder`):** aplicativo Windows próprio usando Electron (`Atlas.exe` com ícone de rosa dos ventos `atlas-icon.ico`), rodando o servidor Express e `node:sqlite` localmente sem exigir navegador manual, guardando projetos em `Documentos/Atlas/mundos` no app empacotado (ou `./mundos` em desenvolvimento / modo portátil) e com scripts `npm run desktop`, `npm run desktop:pack` e `npm run desktop:installer`.
- **Melhorias pós-Fase 1 — Bloco A (`minhas-melhorias` — abertura do projeto, novo texto focado e barra enxuta):**
  - **Abertura por tipo (`WorldWorkspace.tsx`):** projetos de **Livro** e **Peça de teatro** abrem direto na aba **Escrita**; projetos de **RPG / World Building** lembram a última aba usada (salva no navegador) e, na primeira vez, abrem na aba de mapas.
  - **Fluxo de criação focado e formato por texto (`shared/writing.ts`, `server/worldStore.ts`, `WritingTab.tsx`):** botão **Novo** pergunta apenas **"Livro ou roteiro?"** e abre o texto imediatamente em **tela cheia** com botão `X` no canto superior esquerdo (`Esc` também fecha), título automático (`Sem título — dd/mm`) e salvamento automático; nova coluna `format` em `writing_documents` (`prosa` ou `roteiro`, com textos antigos seguindo o tipo do projeto); botões de roteiro visíveis apenas em textos no formato roteiro e seletores discretos de formato e classificação (`Sem classificação`, `Capítulo`, `Ato`, `Cena`, `Anotação`) no cabeçalho do texto.
  - **Barra enxuta e padrões (`WritingTab.tsx`, `index.css`):** ferramentas avançadas (tamanho, cor, Emoções, IA, Versões, Sons, Máquina de escrever, Foco, Meta, Google Docs e Exportar) reunidas no botão **Ferramentas**; Emoções e rolagem máquina de escrever começam desligadas por padrão; o texto sempre começa do topo; o painel de atalhos de formatação começa visível e recolhível.
  - **Backup e importação JSON sem perda (`shared/backup.ts`, `server/worldStore.ts`, `BackupAndExportModal.tsx`):** `WorldExportBundle` e importação de `.json` (`POST /api/worlds/import-json`) agora incluem `writingDocuments` e `emotionTags`, preservando `format` e classificação (`kind`).
- **Melhorias pós-Fase 1 — Bloco B (`minhas-melhorias` — tela da Escrita limpa, remoção de Capítulos e Estrutura em blocos):**
  - **Tela da Escrita limpa e barra móvel (`WritingTab.tsx`, `index.css`):** sem textos, esconde a barra lateral e mostra apenas o botão central **Novo**; com textos, exibe lista simples **Textos** com **+ Novo** no topo e botão para mover a lista entre esquerda e direita (escolha salva em `localStorage`), além da **Meta do texto** com barra de progresso em tempo real na barra lateral.
  - **Editor de formatação sincronizado (`WritingTab.tsx`, `index.css`):** sincronização instantânea dos botões e painel de atalhos via `onTransaction`, preservação do foco e das `storedMarks` ao clicar nos botões (`onMouseDown` sem roubar foco) e fallback de atalhos `Ctrl+B`, `Ctrl+I` e `Ctrl+U`.
  - **Remoção de Capítulos e classificação simplificada (`shared/world.ts`, `server/worldStore.ts`, `WritingTab.tsx`):** aba `capitulos` removida e convertida automaticamente para `estrutura` por `normalizeEnabledTabs` em projetos antigos; seletor de classificação simplificado para **Sem classificação**, **Capítulo**, **Cena** e **Anotação** (preservando classificações antigas existentes).
  - **Estrutura em blocos numerados e leitura contínua (`shared/repository.ts`, `shared/backup.ts`, `server/worldStore.ts`, `server/index.ts`, `WritingTab.tsx`):** botão **Selecionar** escolhe textos da Escrita para montar blocos numerados com resumo opcional, reordenáveis por arrastar ou setas (`GET/PUT /api/worlds/:id/writing-structure`, chave `structure_doc_ids` em `writing_meta_flags` separada da lista da Escrita e preservada em exportação/importação JSON), botão `X` para remover apenas da Estrutura sem apagar o texto e **Ver inteiro** para ler todos os blocos em sequência em tela cheia.
- **Melhorias pós-Fase 1 — Bloco C (`minhas-melhorias` — World Building, grupos de abas, reordenação, Escaleta e Props):**
  - **World Building e junção de mapas (`shared/world.ts`, `shared/radar.ts`, `App.tsx`, `WorldWorkspace.tsx`):** tipo `rpg` passa a se chamar **World Building** na interface (mantendo `rpg` internamente); abas `mapa` e `locais_mapa` unificadas em **Locais e mapas** com conversão automática por `normalizeEnabledTabs` em projetos antigos e importações JSON sem perda.
  - **4 grupos de abas e padrões por tipo (`shared/world.ts`, `WorldWorkspace.tsx`, `index.css`):** abas organizadas em **Escrita** (Escrita, Estrutura, Personagens, Linha do tempo), **World Building** (Locais e mapas, Casas e facções, Cenários, Itens, Fichas, Dados, Escudo do Mestre, Sessões), **Teatro** (Escaleta, Props) e **Extras** (Notas, Radar); Livro inicia com Escrita, World Building inicia com Escrita + World Building + Radar (com Personagens e Radar ligados), e Peça inicia com Escrita + Teatro. Na Visão geral, é possível ligar/desligar grupos inteiros ou aba por aba.
  - **Barra agrupada e reordenável (`WorldWorkspace.tsx`, `index.css`):** barra superior exibe os grupos separados com título do grupo e permite arrastar abas para reordená-las, salvando a ordem no projeto (`enabledTabs`).
  - **Escaleta e Props (`EscaletaTab.tsx`, `ItemsTab.tsx`, `shared/writing.ts`, `shared/backup.ts`, `shared/repository.ts`, `server/worldStore.ts`, `server/index.ts`):** nova aba **Escaleta** com lista de cenas (título, anotações, **+ Nova cena**, setas, arrastar, exclusão com **Desfazer**, salvamento automático em `writing_meta_flags` chave `escaleta`, rotas `GET/PUT /api/worlds/:id/escaleta` e backup/importação JSON); aba **Props** reutiliza `ItemsTab` com título **Props (objetos de cena)** sobre os mesmos dados de Itens.
- **Melhorias pós-Fase 1 — Bloco D (`minhas-melhorias` — menu de 4 temas, tema papel, variável única e contraste):**
  - **Botão "Tema" com 4 opções (`src/theme.ts`, `src/components/ThemeSlider.tsx`, `src/index.css`):** controle deslizante substituído pelo botão **Tema** com menu de amostras de cor para **Tema escuro**, **Tema cinza**, **Tema claro** e **Tema papel** (bege envelhecido), fechamento por `Esc` ou clique fora, preferência salva em `atlas_theme_id` (com migração automática de `0`/`1`/`2`) e adaptação de `useAtlasCanvasTheme` para a teia em Konva.
  - **Variável única e contraste acessível (`src/index.css`):** paleta principal definida uma única vez em `:root` (`--accent-rgb: 34, 162, 224` e `--secondary-rgb: 229, 231, 234`) herdada por todos os 4 temas; `--accent-text` escuro nos temas **Claro** (`#0d6ea0`) e **Papel** (`#0b5d8a`), remoção de azul claro em textos pequenos e ajuste de `.primary-button` para `--on-accent`; logotipo em rosa dos ventos (`AtlasLogo.tsx`, `atlas-logo.svg`, `atlas-favicon.svg`) conferido conforme a seção 8.
- **Melhorias pós-Fase 1 — Bloco E (`minhas-melhorias` — Claude na IA, tela inicial limpa e botão Criar imagem):**
  - **Claude (Anthropic) em Configurar IA (`shared/ai.ts`, `server/aiProvider.ts`, `server/worldStore.ts`, `AiConfigModal.tsx`):** adicionado provedor `claude` com modelo padrão `claude-sonnet-5-5` (editável), endpoint `https://api.anthropic.com/v1/messages` (`x-api-key` e `anthropic-version`), suporte opcional a `ANTHROPIC_API_KEY`, bloqueio de chaves em backups/exportações/Git, limpeza de chave antiga ao trocar de provedor e solicitação explícita da chave quando faltar.
  - **Tela inicial e Novo projeto (`App.tsx`, `CreateWorldModal.tsx`):** botão flutuante de **Dados** oculto na tela inicial (mantido dentro dos projetos); removidos os placeholders com textos de exemplo nos campos de nome e descrição; botão **Criar imagem** ao lado de *"Ou enviar imagem do computador"* copia um pedido de capa `900×450` com o nome e o tipo do projeto para a área de transferência e abre o Gemini em nova aba.
- **Melhorias pós-Fase 1 — Regra 1 (`minhas-melhorias` — visibilidade incremental em entidades, Escrita e Escaleta):**
  - **Modelo e migração segura (`shared/world.ts`, `shared/writing.ts`, `server/worldStore.ts`):** adicionado `VisibilityLevel` (`"privado"`, `"mestre"`, `"jogadores"`, `"público"`, com `"privado"` como padrão) em `WorldEntity`, `WritingDocument` e `EscaletaScene`; migração automática por `ALTER TABLE ... DEFAULT 'privado'` nas tabelas `entities` e `writing_documents` e normalização das cenas em `escaleta`, preservando visibilidade em restauração (**Desfazer**) e exportação/importação JSON.
  - **Seletores discretos (`EntityDetailDrawer.tsx`, `WritingTab.tsx`, `EscaletaTab.tsx`):** seletor compacto de visibilidade na gaveta de entidades, no cabeçalho discreto da Escrita (sem alterar o fluxo focado **Novo → Livro ou roteiro?**) e nos cartões da Escaleta.
- **Melhorias pós-Fase 1 — Regra 2 (`minhas-melhorias` — Evento como entidade própria compartilhada):**
  - **Modelo retrocompatível (`shared/world.ts`, `server/worldStore.ts`):** aproveitado `type: "evento"` em `entities` (com UUID, datas, relações, menções `[[Nome]]` e visibilidade da Regra 1), padronizando `EventOrigin` (`"manual"`, `"gm_screen"`, `"session_extract"`), `sessao_id`, `quando`, `texto` e `readEventMetadata`; eventos antigos preservados como `"manual"`, vínculo `sessao_id` limpo ao excluir uma sessão e marcação automática de eventos extraídos de notas (`applySessionProposals`).
  - **Mesma base em Linha do tempo, Diário/Sessões e Escudo (`EntityDetailDrawer.tsx`, `TimelineTab.tsx`, `SessionsTab.tsx`, `GmScreenTab.tsx`):** bloco **Dados do acontecimento** na gaveta da entidade; **Linha do tempo** exibindo origem, sessão vinculada e texto; aba **Sessões** com **Acontecimentos desta sessão** e visão **Diário de campanha** sobre os mesmos eventos; botão rápido **Registrar evento** no Escudo do Mestre.
- **Melhorias pós-Fase 1 — Regra 3 (`minhas-melhorias` — Estado do Escudo separado da tela e segunda janela):**
  - **Sincronização ao vivo sem duplicar dados (`server/index.ts`, `src/api/worlds.ts`, `src/hooks/useGmScreenStore.ts`, `src/context/DiceContext.tsx`):** canal SSE `/api/worlds/:id/events` com identificação por janela (`X-Atlas-Client-Id`), estado do Escudo extraído para `useGmScreenStore` com proteção contra sobrescrita durante digitação e envio `keepalive` ao fechar, além de rolador de dados sincronizado entre janelas via `BroadcastChannel`.
  - **Botão "Abrir em nova janela" e suporte desktop (`GmScreenTab.tsx`, `App.tsx`, `index.css`, `electron/main.ts`):** rota `#/mundo/:id/escudo` abrindo em segunda janela limpa e já em **Modo narração** (sem afetar a janela principal), permitindo manter o Escudo em um monitor e o mapa ou fichas em outro; multi-janela nativa liberada no Electron sem derrubar o servidor enquanto alguma janela estiver aberta.
- **Melhorias pós-Fase 1 — Aba Diário (`minhas-melhorias` — Cronologia por sessão e registro automático no Escudo):**
  - **Nova aba no grupo World Building (`shared/world.ts`, `WorldWorkspace.tsx`):** adicionada a aba `"diario"` junto de `"sessoes"` e ligada por padrão apenas em projetos novos de *World Building* (sem alterar sozinhos os projetos antigos via `normalizeEnabledTabs`), além de `timeLabel` (`data.hora`) em `readEventMetadata`.
  - **Cronologia unificada e interativa (`DiaryTab.tsx`, `SessionsTab.tsx`, `TimelineTab.tsx`):** cronologia organizada por sessão sobre os mesmos eventos (`type: "evento"`) da Linha do tempo e do Escudo, com filtros por sessão, entidade envolvida e busca, menções `[[Nome]]` clicáveis com criação automática de vínculo, visibilidade (Regra 1) e sincronização ao vivo entre abas/janelas.
  - **Captura sem parar de narrar (`GmScreenTab.tsx`):** registro automático de chegada (`"O grupo chegou a <Local> (HH:mm)"`) ao trocar de local no Escudo (com interruptor **Auto-diário**) e botão inline **Nota rápida** (também no **Modo narração** e segunda janela) salvando direto no Diário.
- **Melhorias pós-Fase 1 — Aba Grafo e teia unificada (`minhas-melhorias` — Etapa 12 concluída):**
  - **Nova aba `"grafo"` no grupo World Building (`shared/world.ts`, `WorldWorkspace.tsx`, `GraphTab.tsx`):** ligada por padrão em projetos novos de *World Building*, opcional nos projetos antigos (via `normalizeEnabledTabs`) e utilizável nos três tipos de projeto (*World Building*, *Peça* e *Livro*).
  - **Componente único e escalável (`RelationGraph.tsx`, `EntityCollectionTab.tsx`):** substituída a cópia duplicada em Konva da *Teia de alianças e rivalidades* (*Casas e facções*) e da *Teia de relações* (*Personagens*) pelo componente único `<RelationGraph>`; posicionamento em clusters sem sobreposição para 200+ entidades, zoom/pan, filtros por tipo e região/local, **Modo foco** (1 ou 2 saltos), 7 cores distintas por tipo de relação, linhas paralelas para múltiplos vínculos entre os mesmos nós e rótulos alinhados ao ângulo da conexão sem ficar de ponta-cabeça.

## 14. Fase 2: Atlas Web e mesas online

> **Esta seção descreve uma fase futura. Não implementar nada daqui antes de a Fase 1 estar concluída**, exceto as preparações da seção 14.1, que devem ser respeitadas desde o início.

### 14.1 Preparação desde já (regras para toda a Fase 1)
Para que a Fase 2 não exija refazer o app, a Fase 1 deve seguir estas regras:
- **Todo item** (mundo, entidade, ficha, mapa, marcador, etc.) recebe um **identificador único universal (UUID)**, nunca um número sequencial.
- Todo registro guarda **data de criação** e **data da última alteração**.
- O acesso ao banco de dados fica **isolado em uma camada própria** (nenhuma tela fala direto com o SQLite). Assim, no futuro, essa camada pode ler e gravar também na nuvem.
- Dados não devem depender de **caminhos de arquivos do computador** (use referências internas para imagens, que possam ser enviadas à nuvem depois).
- As **fichas de personagem** e as **rolagens de dados** devem ser módulos independentes da interface, para serem reaproveitados na versão web.
- O código deve ficar organizado de modo que parte dele (interface, fichas, dados) possa ser compartilhada entre o app desktop e a versão web.
- **Regra nova (a) — Visibilidade em toda entidade, texto da Escrita e cena da Escaleta:** todo registro criativo tem campo de visibilidade com 4 níveis — **`"privado"`** (padrão para qualquer item novo ou já existente, só o dono vê), **`"mestre"`** (só o mestre numa sala), **`"jogadores"`** (visível aos jogadores da mesa) e **`"público"`** (liberado para site estático / enciclopédia pública) — impedindo vazamento de segredos.
- **Regra nova (b) — Evento como entidade própria:** cada acontecimento da campanha é salvo como entidade estruturada com sessão vinculada, data no mundo (*in-universe*), texto, lista de entidades envolvidas (relações) e origem (manual, registrada pelo Escudo do Mestre ou extraída de notas), servindo de base compartilhada para o **Diário de campanha** e a **Linha do tempo**.
- **Regra nova (c) — Estado do Escudo do Mestre separado da tela:** o estado do Escudo (local atual, situação, cartões de personagens, fichas rápidas, iniciativa e notas) fica persistido e sincronizado fora do componente de tela, permitindo abrir o Escudo em uma **segunda janela (segundo monitor)** sempre sincronizada.

### 14.2 Contas e integração entre Atlas Web e Atlas Desktop
- O usuário pode **criar uma conta por e-mail e senha** (login com Google como opção futura) e **entrar com a mesma conta no app de desktop e no Atlas Web**.
- **Conta opcional no desktop (decisão registrada):** o app local continua funcionando 100% offline sem conta. A conta serve para **sincronizar quaisquer projetos escolhidos** (campanhas, peças, livros e fichas) caso o usuário baixe o Atlas em outro computador e queira acessar e editar seus projetos de lá.
- **Sincronização** entre desktop e nuvem: o usuário escolhe quais mundos e fichas sincronizar. Quando houver internet, sincroniza automaticamente ou sob demanda. O app local **nunca deixa de funcionar** por falta de conta.
- Em caso de conflito (a mesma ficha alterada em dois lugares), manter **as duas versões** e avisar o usuário, em vez de apagar uma silenciosamente. Manter **histórico de versões** que permita recuperar.
- Na versão web, o primeiro escopo é: **conta, biblioteca de personagens e fichas sincronizadas, e as mesas online**. Edição completa de mundos pelo navegador pode vir depois.
- Dados privados por padrão: **nada do mundo de um usuário é público ou visível a outros** sem ele compartilhar.
- Incluir recuperação de senha, **exclusão de conta com remoção dos dados**, política de privacidade e aviso de uso de dados, em linha com a LGPD.

### 14.3 Mesas online (salas)
**Salas:**
- O mestre **cria uma sala**, define uma **senha de entrada** e recebe um **link** para compartilhar.
- Jogadores entram com o link e a senha. Podem entrar **sem conta (como convidados)**, mas, **com conta Atlas, podem trazer os próprios personagens e fichas**.
- O mestre pode **expulsar** jogadores, **trocar a senha** e **fechar a sala**. A sala **guarda seu estado** (mapa e tokens), para a mesa ser retomada na sessão seguinte.

**Mapa de grid:**
- O mestre cria um mapa a partir de uma **imagem** (do computador, ou das imagens de mapa do próprio Atlas) ou de um **grid vazio**.
- Configuração do **tamanho da célula**, alinhamento do grid com a imagem, **encaixe dos tokens no grid** (ligável e desligável), **zoom** e **arrastar a visão**, e uma **régua** para medir distâncias.
- Grid quadrado no início. Grid hexagonal fica para depois.

**Tokens:**
- Criar tokens com **imagem** (do computador ou o retrato de uma ficha do Atlas), com **nome**.
- **Mover arrastando**, **redimensionar** (tamanhos prontos como 1x1, 2x2, 3x3 casas, e livre) e **rotacionar**.
- **Camadas**: mapa, objetos e tokens, e uma camada de **anotações só do mestre**.
- O mestre pode **ocultar** tokens dos jogadores e **travar** tokens para não serem movidos sem querer.
- **Permissões:** jogadores movem **apenas os próprios tokens**. O mestre move todos.
- Tudo se atualiza **em tempo real** para todos na sala.

**Fichas do Atlas na sala:**
- O jogador com conta **escolhe um personagem do Atlas** e o vincula a um token.
- O jogador abre a ficha em um painel lateral e **rola dados a partir dela** (perícias, ataques, etc.).
- A sala **referencia a ficha real do jogador**, em vez de copiá-la. Alterar os PV na sala altera a ficha, de acordo com a regra de dados compartilhados (seção 6).
- O mestre vê o que os jogadores **liberarem para a sala**, e esse acesso termina quando o jogador sai.
- O mestre pode transformar uma **ficha rápida do Escudo do Mestre** (um monstro, por exemplo) em um **token com um clique**.
- O mestre escolhe **o que os jogadores veem** nos tokens de monstros (por exemplo, esconder PV exatos).

**Dados e comunicação:**
- **Rolador de dados compartilhado**: todos veem o resultado de cada rolagem, com o nome de quem rolou. O mestre pode fazer **rolagens secretas**.
- **Histórico de rolagens** e um **chat de texto simples** na sala.
- Opcional: **iniciativa compartilhada** e um "ping" para apontar um local no mapa.

**Fora do escopo por enquanto:** voz e vídeo (os jogadores usam Discord ou similar), névoa de guerra dinâmica e iluminação, automação de regras.

### 14.4 Segurança
- A **senha da sala** é guardada de forma segura (nunca em texto puro).
- As **permissões são conferidas no servidor**, e não apenas na tela. Um jogador não deve conseguir mexer no que não é dele mesmo adulterando o navegador.
- Limitar o **tamanho e o tipo de arquivos enviados** (imagens), para evitar abusos.
- Nenhuma chave secreta pode ficar no código da página.

### 14.5 Abordagem técnica (sugestão)
- Esta fase exige **um servidor, um banco de dados online, autenticação e comunicação em tempo real**. Em vez de construir tudo do zero, **preferir um serviço pronto** que ofereça banco de dados, login, armazenamento de imagens e tempo real (**Supabase** selecionado como caminho recomendado frente ao Firebase por já unir login por e-mail, PostgreSQL alinhado aos UUIDs do Atlas, armazenamento de arquivos e tempo real em plano gratuito sem cartão inicial).
- Conferir **limites e custos dos planos gratuitos** antes de ativar em produção (no Supabase gratuito: até 50.000 usuários/mês, 500 MB de banco e 1 GB de arquivos; projetos sem acesso por 7 dias pausam no painel gratuito, e envio intenso de e-mails pode pedir serviço SMTP próprio como Resend).
- Mapa e tokens: reaproveitar a mesma biblioteca de canvas usada no mapa do Atlas (Konva ou similar).
- A **inspiração é a experiência de uso do Owlbear Rodeo**. Não copiar código, nome, textos ou identidade visual de nenhum produto existente.

### 14.6 Ordem de construção da Fase 2
1. Contas (cadastro, login, recuperação de senha) no Atlas Web e login no app desktop
2. Sincronização de fichas e personagens entre web e desktop
3. Salas com senha, link e entrada de jogadores
4. Mapa de grid com imagem de fundo
5. Tokens (criar, mover, redimensionar, camadas, permissões)
6. Rolador de dados compartilhado e chat
7. Vincular fichas do Atlas aos tokens e rolar a partir delas
8. Integração com o Escudo do Mestre (fichas rápidas viram tokens)
9. Extras: iniciativa compartilhada, ping, ocultar PV de monstros, grid hexagonal

Registro de progresso da Fase 2:

- [ ] Etapa 1
- [ ] Etapa 2
- [ ] Etapa 3
- [ ] Etapa 4
- [ ] Etapa 5
- [ ] Etapa 6
- [ ] Etapa 7
- [ ] Etapa 8
- [ ] Etapa 9
