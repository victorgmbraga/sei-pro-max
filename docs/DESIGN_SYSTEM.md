# SEI Pro Max: sistema de design

Referências de linguagem: Linear (densidade e teclado), Outlook (três colunas e leitor), Notion (tipografia calma) e
GitHub (selos e listas). O mockup fornecido com a especificação do projeto orientou a composição em três colunas.

## Tokens (fonte única)

Arquivo: `area-trabalho/src/ui/estilos/tokens.css`. Todos com prefixo `--sm-`, definidos em `.sm-raiz` e sobrescritos em
`.sm-raiz[data-tema="escuro"]` e `[data-densidade="compacta"]`.

| Grupo | Tokens |
|---|---|
| Tipografia | `--sm-fonte` (fontes do sistema), `--sm-fonte-mono`, `--sm-texto-xs`…`--sm-texto-2xl` (11–24 px), `--sm-peso-*` |
| Espaçamento | `--sm-e-2`…`--sm-e-9` (escala de 4 a 32 px) |
| Raios e sombras | `--sm-raio-sm/md/lg/total`, `--sm-sombra-1/2/3` |
| Superfícies | `--sm-fundo`, `--sm-superficie`, `--sm-superficie-2`, `--sm-elevada`, `--sm-borda`, `--sm-borda-forte` |
| Texto | `--sm-texto`, `--sm-texto-suave`, `--sm-texto-fraco` |
| Acento e estados | `--sm-acento(-forte/-suave/-texto)`, `--sm-selecao`, `--sm-perigo`, `--sm-aviso`, `--sm-ok`, `--sm-info` (com variantes `-suave`) |
| Marcadores do SEI | `--sm-mc-<cor>` (as cores dos ícones de marcador do SEI) |
| Densidade | `--sm-linha` (38/30 px), `--sm-linha-compacta-lista` (52/44 px) |

Componentes leem só tokens; nenhuma cor literal fora de `tokens.css` (exceto o botão flutuante, que vive na página do
SEI e tem o seu próprio Shadow DOM).

### Contraste medido (WCAG 2.2, texto normal ≥ 4,5:1)

| Par | Claro | Escuro |
|---|---|---|
| texto / fundo | 16,6 | 15,8 |
| texto-suave / superfície | 7,1 | 8,2 |
| texto-fraco / superfície-2 (pior caso) | 4,9 | 5,1 |
| acento / superfície | 6,3 | 5,7 |
| texto sobre acento | 6,3 | 6,2 |
| perigo / aviso / ok sobre superfície | 5,6 / 5,6 / 5,4 | 7,4 / 9,7 / 9,9 |

Não medidos: selos e marcadores sobre fundos tingidos (`-suave`). Pendente.

## Componentes (`area-trabalho/src/ui/componentes/basicos.tsx`)

`Botao`, `BotaoIcone` (sempre com `aria-label`), `Kbd`, `Selo`, `Marcador`, `Esqueleto`, `Carregando`, `Vazio`,
`Alerta`, `MenuEscolha` (menu acessível com `menuitemradio`/`menuitemcheckbox`, setas, Home/End, Esc devolve o foco),
`Divisor` (`role="separator"`, arrastar ou setas do teclado).

Padrões de tela (em `ui/workspace/`):

- **Grade da lista**: `role="grid"` com `aria-rowcount`, `aria-activedescendant` e `aria-sort` nos cabeçalhos. A lista
  compacta é um `listbox`; a marca de seleção de cada item (`.sm-item-marca`) é só visual (`aria-hidden`), porque uma
  opção não pode conter controles: o estado vai em `aria-selected` e o teclado usa `x`.
- **Cabeçalhos de diálogo e de coluna do quadro**: `div` (`.sm-dialogo-cab`, `.sm-coluna-cab`), não `header`/`section`,
  para não criar marcos (`banner`, `region`) dentro do Shadow DOM.
- **Páginas** (Configurações, Pesquisa): um `h1` (`.sm-pagina > h1`); as seções usam `h2`.
- **Região rolável sem foco próprio** (tramitações): `tabIndex={0}`, `role="region"` e `aria-label`, para o teclado
  chegar ao conteúdo.
- **Abas**: `tablist`/`tab`/`tabpanel`, navegação por setas.
- **Paleta**: diálogo com `combobox` e `listbox`. Abre pelo botão "Busca global" do topo, que leva o Ctrl+K; a caixa ao
  lado só filtra a lista aberta e mostra a própria tecla (`/`, ou a escolhida). As duas não dividem ícone nem dica.
- **Avisos**: `role="status"`/`alert`.
- **Esqueletos** durante a carga; estados vazios e de erro com ação de saída ("Abrir no SEI", "Tentar de novo").

## Movimento, temas e acessibilidade

- Temas claro, escuro e automático (`prefers-color-scheme`). O botão de tema muda a aparência já no primeiro clique.
- No tema escuro, o documento gerado no SEI acompanha (filtro de inversão no quadro, imagens nas cores originais;
  `ui/documentoEscuro.ts`). Botão de lua no cabeçalho do leitor (`aria-pressed`) e Configurações → Aparência desligam.
- **Movimento** (`ui/movimento.ts` e `ui/estilos/movimento.css`; curva `--sm-curva`, 120 a 260 ms, só opacidade e
  transformação, fora a largura da navegação e a altura dos recolhíveis). Ícones de botões se mexem ao passar o mouse ou
  receber foco; o indicador da aba, do modo e da navegação desliza; painel, menus, diálogos, avisos, cartões e troca de
  visão têm entrada. A lista anima o contêiner, nunca linha a linha (é virtualizada). Na saída, menu, diálogo e aviso
  (`<Saida />`) deixam uma cópia inerte que some em 130 ms; painel e leitor não, porque copiar o quadro pediria o
  documento ao SEI outra vez.
- **Controles no tema**: `Selecao` é o `<select>` nativo com `appearance: base-select` (Chromium 135+; antes disso, o
  select comum), com a cor do marcador em cada opção; caixas, rádios e interruptores são os `<input>` nativos com
  `appearance: none` (em `forced-colors`, os do sistema); barras de rolagem em `--sm-rolagem`. A barra de dentro de um
  documento do SEI continua a do navegador.
- **Dicas**: o `title` vira um balão do tema após 350 ms; o atributo volta ao sair. Sem mouse, só nos botões de ícone
  com foco pelo teclado.
- `prefers-reduced-motion`: animações desligadas. `forced-colors`: seleção e item atual com contorno do sistema.
- Foco sempre visível (`:focus-visible` com o acento). O teclado cobre toda a navegação: atalhos com `?`.
- Idioma `pt-BR` em todo texto; números e datas no formato brasileiro.
- Larguras das colunas: a navegação vai de 180 a 340 px e o painel de 340 a 1.100 px, ambos redimensionáveis e guardados nas preferências.
- A tabela tira colunas por prioridade quando falta espaço (`ui/colunas.ts`).
- Tela cheia do processo: o painel cobre navegação e lista (que ficam `inert`). Três colunas: árvore e tramitações
  (240–300 px), leitor e dados do processo (280–340 px); abaixo de 1.100 px os dados viram gaveta sobre o leitor e
  abaixo de 760 px a árvore fica acima do leitor. Ao entrar pelo teclado o foco vai ao título; ao sair, volta para onde
  estava.

- Ações do processo (`ui/workspace/Acoes.tsx`): botão "Ações" no cabeçalho do processo (painel e tela cheia; tecla
  `a`), menu só com as ações que o SEI oferece. Diálogo modal (`role="dialog"`, `aria-modal`, foco preso, Esc fecha
  exceto durante a gravação, clique fora não fecha) em três etapas: formulário ("Revisar") → prévia (tabela
  campo/antes/depois, foco no título "Confira antes de gravar", nunca no botão) → resultado. "Confirmar e gravar no
  SEI" fica vermelho nas ações de impacto. Ao fechar, o foco volta ao botão de origem.
- Fase 2:
  - **Filtros lembrados** (`.sm-lembrados`): indicação discreta na barra de filtros da visão, com "Limpar filtros
    desta visão".
  - **Atalhos** (Configurações → "Atalhos de teclado", `.sm-atalhos`): "Alterar" captura a próxima tecla (mensagem em
    `aria-live`; Esc cancela; conflito não grava); "Restaurar padrão" por item e geral. A ajuda (`?`), a paleta
    (`Kbd` nas opções) e os `title` mostram a tecla configurada.
  - **Estrela** (`.sm-favorito`, `aria-pressed`, cheia em `--sm-aviso`) no cabeçalho do processo; na linha, estrela só
    de estado (`.sm-estrela-linha`, não clicável). "Favoritar selecionados" na barra de seleção.
  - **Nota local** (`.sm-nota-local`): na aba Detalhes e na coluna de dados da tela cheia; contador, salvar explícito
    (botão ou Ctrl+Enter), Esc descarta; indicador `.sm-nota-linha` na coluna Sinais (ou junto ao número se ela não
    couber). "Apagar todas as notas" pede confirmação na própria tela (`alertdialog`).
  - **Novos** (`.sm-novo` na linha, `.sm-nav-novos` na navegação, bloco `.sm-novidades` na visão geral): a dica diz
    de onde vem a contagem. A coluna do processo tem no mínimo 240 px para caber número, estrela e "novo".
  - **Prévia do documento** (`.sm-previa-doc`, `role="tooltip"` ligado por `aria-describedby`): 500 ms de mouse
    parado ou foco pelo teclado (`:focus-visible`); Esc, sair, clicar ou rolar fecham.
- Entrega 3:
  - **Selecionar para PDF** (`.sm-docs-barra`, `.sm-pdf`, `role="region"`): barra no topo da aba Documentos (e da
    árvore na tela cheia) com contagem em `aria-live`, "Todos", "Nenhum", "Gerar PDF (N)" (primário) e fechar.
    Documentos viram linhas marcáveis (`.sm-doc-marcavel`, caixa de seleção); cancelado e sigiloso ficam desabilitados
    (`.fora`, com dica). O resultado (`.sm-pdf-estado`, `role="status"`) traz "Baixar PDF" e "Abrir em nova aba"; o que o SEI
    deixou de fora fica em `.sm-pdf-fora`.
  - **Incluir documento** (item do menu "Ações", ícone `documentoMais`): tipos com filtro digitável
    (`.sm-tipos-documento`), campos curtos lado a lado (`.sm-campos-lado`), nível com hipótese legal quando restrito.
    No fim, "Abrir no SEI para editar". Erro sem gravação: alerta "Nada foi gravado no SEI" e volta ao formulário.
  - **Candidatas do envio** (`.sm-candidatas`, `role="group"`): botões "Usar SIGLA - Nome" abaixo do erro da prévia.
  - **Marcador escolhido** (`.sm-marcador-escolhido`): o marcador com a cor do SEI no formulário e na prévia.
  - **Mover no quadro**: cartão arrastável; coluna que aceita fica tracejada em `--sm-acento` (`.aceita-soltar`,
    `.sobre` com `--sm-acento-suave`), a que recusa fica a 60% com dica (`.recusa-soltar`, `.sm-nao-aceita`). Pelo
    teclado: botão `.sm-mover` no cartão, menu de contexto ou Shift+F10 abrem `.sm-menu-mover` (`role="menu"`, setas,
    Esc), cada item anuncia o que a ação preenchida vai propor.

## Contraste medido (08/12/2026)

Medição no Chromium, na demonstração, em 1440×900, temas claro e escuro: todo texto visível (2.182 ocorrências em sete
telas: lista com painel, prévia de anotação, prévia de concluir, incluir documento, PDF pronto, quadro e visão geral),
cor do texto contra o fundo efetivo (camadas semitransparentes compostas). Texto desabilitado ou esmaecido de propósito
fica fora, como na WCAG. **Nenhum abaixo do mínimo AA** (4,5:1; 3:1 para texto grande). Os menores:

| Par | Claro | Escuro |
|---|---|---|
| Número do documento na seleção para PDF (`.num` sobre `--sm-acento-suave`) | 4,8 | 4,55 |
| `--sm-acento` sobre `--sm-acento-suave` (item ativo da navegação, selo "demonstração", selo "novo") | 4,89 | 4,67 |
| Selos tingidos (perigo, aviso) | 4,92 | 4,67 |
| Botão "Confirmar e gravar no SEI" vermelho | 5,62 | 8,06 |
| Células "depois" da prévia | 15,68 | 12,05 |
| Marcadores | 7,08 | 8,17 |

Com 4,55:1 no escuro, o número do documento marcado está no limite: ao mudar `--sm-acento-suave` ou `--sm-texto-fraco`
do tema escuro, meça de novo.

## Ícone (08/12/2026)

Duas setas para cima (o "Max"), brancas sobre `--sm-acento` claro (`#4f46e5`), quadrado de cantos arredondados; a
seta de trás com 55% de opacidade. Fontes em `area-trabalho/icones/`:

- `icone.svg`: desenho-mestre (128), usado em 48 e 128 px.
- `icone-32.svg`: traço mais fino e setas mais afastadas, para não se fundirem em 32 px; é também o logo de 24 px do
  cabeçalho (`.sm-logo`, com as cores do tema: no escuro, setas escuras sobre o acento claro) e o favicon da
  demonstração e da aba do SEI enquanto o workspace está aberto (`conteudo/favicon.ts`, embutido como `data:`; um
  teste confere que é o mesmo da demonstração).
- `icone-16.svg`: desenhado no grid de pixels (`crispEdges`) para a barra do navegador.

`npm run icones` gera os PNG (Chromium do Playwright, fundo transparente). Só o pacote (`npm run empacotar`) usa o
ícone: o `dist/` continua com o do SEI Pro Lab, porque o nome e o manifesto de lá controlam o comportamento do SEI Pro.

## Auditoria automática (08/12/2026)

`tests/e2e/acessibilidade.spec.ts` roda o axe-core (WCAG 2.0/2.1/2.2 A e AA e boas práticas) em 32 telas da
demonstração, nos dois temas: lista, painel (documentos, prévia, leitor, tramitações, detalhes, PDF), tela cheia,
ações (menu, formulário, prévia), incluir documento, paleta, ajuda, lista compacta, quadro (colunas, mover para),
visões (inclusive o acompanhamento especial, com a coluna própria dele, os blocos de assinatura, com os documentos de um bloco abertos, e os de reunião e internos, com os processos de um bloco abertos), Configurações com o roteiro e o aviso de erro. **Zero violações.** O que ele achou e foi corrigido: contraste
do aviso de erro (texto branco sobre o vermelho a 2,28:1), região rolável sem foco, caixa de seleção dentro de
`option`, marcos repetidos (`header`, `section`), falta de `h1`. O axe não substitui o leitor de tela real.

## Pendências

- Diálogo de ação abaixo de 760 px: conferido a 600 px (prévia e incluir documento cabem; o corpo rola, o rodapé fica).
  `forced-colors`: só com a emulação do Chromium, que aplica as regras do `@media (forced-colors: active)` (contornos no
  item ativo, na célula "depois" e nos documentos marcados) mas não a paleta do sistema; falta conferir no Windows com
  alto contraste.
- Fase 2: captura de tecla com leitor de tela real e teclados com tecla morta.
- Entrega 3: arrastar com toque (só mouse e teclado testados).

- Auditoria com leitor de tela real (NVDA/Orca): não feita.
