# Projeto: App de Worldbuilding (nome provisório: "Atlas")

> Este documento é o ponto de partida para a IA de código. Leia-o inteiro antes de escrever qualquer coisa e consulte-o sempre que houver dúvida sobre o rumo do projeto.

## 1. Sobre quem está pedindo

- O dono do projeto **não programa**. Ele atua como diretor do produto: decide o que o app faz e como deve parecer.
- Explique tudo em **português simples**, sem jargão desnecessário.
- Ele mestra D&D há 7 anos, **sempre no improviso**, e já escreveu peças de teatro (hoje só em Google Docs).
- Ele já perdeu mapas e anotações de casas nobres duas vezes. **Perder dados é o pior erro possível** neste projeto.

## 2. Visão

Um app de desktop para criar e explorar mundos (campanhas de D&D, cenários de peças de teatro, etc.), com IA generativa para texto e imagens.

É uma alternativa ao World Anvil, que parece **preencher formulários**. Este app deve parecer **explorar e descobrir um mundo**.

O problema que resolve: ao improvisar, o mestre sente o mundo "raso" porque não há um mundo organizado em que se apoiar. O app deve ser a memória e o material de apoio do improviso.

## 3. Princípios de design

1. **O mapa é a porta de entrada.** O mundo é visto e explorado, não listado.
2. **Preencher não pode ser maçante.** Prefira perguntas curtas e cartas visuais a formulários com muitos campos. Todo campo é opcional; uma entidade pode ser só um nome e uma frase.
3. **Captura rápida.** Durante o jogo, registrar uma ideia deve levar poucos segundos.
4. **A IA conhece o mundo.** Ao gerar conteúdo, a IA deve consultar o que já existe no mundo e não contradizê-lo.
5. **Bonito e atrativo de olhar.** A aparência importa tanto quanto a função.

## 4. Três cenas de uso (os testes do produto)

1. **Durante a sessão:** os jogadores entram numa cidade não preparada. O mestre digita duas palavras e a IA sugere nome, clima, um segredo e um NPC, coerentes com o resto do mundo. Um clique salva o que foi inventado.
2. **Depois da sessão:** o mestre cola notas bagunçadas e o app atualiza o mundo, mostrando o que mudou e quais ganchos ficaram abertos.
3. **Teatro:** o mestre importa uma peça (texto de Google Docs) e vê personagens, cenários e relações, podendo pedir ideias de cenas no mesmo universo.

## 5. Estrutura do app

**Tela inicial:** lista de mundos como cartões com capa. O usuário escolhe um e entra.

**Dentro de cada mundo, abas** (cada mundo pode ativar ou desativar abas):

| Aba | O que mostra |
|---|---|
| Mapa | O mundo explorável, com marcadores ligados a cidades, casas e locais |
| Casas e facções | Cartas das casas nobres, com teia de alianças e rivalidades |
| Personagens | NPCs e figuras importantes |
| Itens | Objetos e relíquias, com imagem |
| Linha do tempo | Eventos do passado e da campanha |
| Radar | "O que aprofundar?": lacunas do mundo, com sugestões |
| Sessões | Notas soltas e captura rápida para o jogo |

Para mundos de teatro, poderão existir abas como Cenas, Atos e Cenários.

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
- O provedor de IA deve ser **trocável** (interface única, ex.: `generateText`), com a chave de API configurada pelo usuário. Deve ser possível usar também um modelo local (Ollama).

### IA de imagem (versão 2)
- Brasões, retratos, itens e locais, com um **estilo visual do mundo** reaproveitado nos pedidos para manter consistência.
- Mesma ideia de provedor trocável (`generateImage`).

## 8. Armazenamento e segurança dos dados

- **Um mundo = um arquivo** no computador do usuário (SQLite).
- **Salvamento automático** a cada alteração.
- **Backup automático** em uma pasta escolhida pelo usuário (ex.: pasta do Google Drive ou Dropbox), mantendo as últimas versões.
- **Exportação** para Markdown/texto comum, para o usuário nunca ficar refém do app.
- Antes de qualquer mudança destrutiva (apagar entidade, importar), pedir confirmação e permitir desfazer.

## 9. Stack técnica

Escolher sempre o caminho **mais comum e simples**:

- **Linguagem:** TypeScript
- **Interface:** React + Vite
- **Banco de dados:** SQLite (um arquivo por mundo)
- **Editor de texto com links `[[assim]]`:** TipTap
- **Mapa:** biblioteca de canvas simples (ex.: Konva) ou Leaflet em modo imagem
- **Início:** rodar como **app web local** no navegador. Quando estável, empacotar como app de desktop (Electron ou Tauri).
- Evite tecnologias exóticas ou muito novas.

## 10. Ordem de construção

Construir **uma etapa por vez**, só avançando quando a anterior estiver funcionando e testada pelo usuário.

1. Estrutura do projeto, tela de mundos (criar, abrir, apagar) e salvamento em SQLite
2. Aba **Mapa**: importar imagem, criar marcadores, ligar a entidades
3. Entidades básicas e aba **Casas e facções** (cartas)
4. Aba **Radar** (primeiro com regras simples, depois com IA)
5. Aba **Sessões** e captura rápida
6. Backup automático e exportação
7. IA de texto integrada ao mundo
8. Personagens, Itens, Linha do tempo
9. IA de imagem, importação de Google Docs, empacotamento como app de desktop

## 11. Como a IA de código deve trabalhar

- **Passos pequenos.** Faça uma coisa, mostre como testar e espere o retorno do usuário antes de seguir.
- **Explique como abrir e testar** cada etapa, com instruções passo a passo para quem não programa.
- **Use Git** e faça commits a cada etapa funcional, avisando o usuário em linguagem simples. Se algo quebrar, saiba voltar ao último estado que funcionava.
- **Não reescreva o que já funciona** sem necessidade. Não mude a stack sem perguntar.
- **Quando houver mais de um caminho**, apresente no máximo duas opções, com uma recomendação clara.
- **Se errar ou travar**, diga o que aconteceu de forma honesta e proponha a correção.
- **Mantenha este arquivo atualizado** com as decisões tomadas e o que já foi feito (seção abaixo).

## 12. Registro de progresso

*(a IA de código atualiza esta seção ao fim de cada etapa)*

- [x] Etapa 1
- [ ] Etapa 2
- [ ] Etapa 3
- [ ] Etapa 4
- [ ] Etapa 5
- [ ] Etapa 6
- [ ] Etapa 7
- [ ] Etapa 8
- [ ] Etapa 9

### Decisões tomadas

- **Etapa 1 (Estrutura, tela de mundos e SQLite):**
  - Projeto iniciado em TypeScript + React + Vite, com um servidor local simples em Express e SQLite nativo do Node.js (`node:sqlite`, sem necessidade de compiladores extras no Windows).
  - **Um mundo = um arquivo `.sqlite`**, salvo na pasta `mundos/` dentro do projeto. Cada arquivo já nasce com as tabelas compartilhadas `world_meta`, `entities` e `relations` para as próximas etapas.
  - Ao apagar um mundo, ele é movido para `mundos/_lixeira/` com opção de **Desfazer** na hora, evitando perda acidental de dados.
  - Adicionado o atalho `abrir-atlas.bat` para abrir o app com um duplo clique e iniciar no navegador em `http://localhost:5173`.
