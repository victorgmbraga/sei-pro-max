# SEI Pro Max: sistema de design

Referências de linguagem: Linear (densidade e teclado), Outlook (três colunas e leitor), Notion (tipografia calma) e
GitHub (selos e listas). O mockup fornecido com a especificação do projeto orientou a composição em três colunas.

## Tokens (fonte única)

Arquivo: `area-trabalho/src/ui/estilos/tokens.css`. Todos com prefixo `--sm-`, definidos em `.sm-raiz` e sobrescritos em
`.sm-raiz[data-tema="escuro"]` e `[data-densidade="compacta"]`.

| Grupo | Tokens |
|---|---|
| Tipografia | `--sm-fonte` (fontes do sistema), `--sm-fonte-mono`, `--sm-texto-xs`…`--sm-texto-2xl` (11–24 px), `--sm-peso-*` |
| Espaçamento | `--sm-e-1`…`--sm-e-9` (escala de 2 a 32 px) |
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
  compacta é um `listbox`.
- **Abas**: `tablist`/`tab`/`tabpanel`, navegação por setas.
- **Paleta**: diálogo com `combobox` e `listbox`.
- **Avisos**: `role="status"`/`alert`.
- **Esqueletos** durante a carga; estados vazios e de erro com ação de saída ("Abrir no SEI", "Tentar de novo").

## Movimento, temas e acessibilidade

- Temas claro, escuro e automático (`prefers-color-scheme`). O botão de tema muda a aparência já no primeiro clique.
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

## Pendências

- Contraste das células "depois" tingidas da prévia e do texto branco no botão de confirmar vermelho.
- Diálogo de ação abaixo de 760 px e com `forced-colors`: não conferidos.
- Fase 2: captura de tecla com leitor de tela real e teclados com tecla morta; contraste do selo "novo" (`-suave`).

- Auditoria com leitor de tela real (NVDA/Orca): não feita.
- Medir o contraste dos selos e marcadores tingidos.
- Ícone próprio do SEI Pro Max. O pacote usa os ícones do SEI Pro Lab.
