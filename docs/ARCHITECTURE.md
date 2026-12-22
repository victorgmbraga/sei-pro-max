# SEI Pro Max: auditoria e arquitetura

O SEI Pro Max é uma nova experiência de uso do SEI: uma área de trabalho em três colunas (navegação, lista de processos,
detalhe com visualizador) que se sobrepõe à interface original, construída **sobre** o SEI Pro (este fork) e
reaproveitando o que ele já sabe ler do SEI. Este documento registra a auditoria da Fase 0, as decisões de arquitetura
e o mapa do código.

Documentos irmãos: [ROADMAP](ROADMAP.md) · [SECURITY](SECURITY.md) · [COMPATIBILITY](COMPATIBILITY.md) ·
[DESIGN_SYSTEM](DESIGN_SYSTEM.md) · [UPSTREAM](UPSTREAM.md) · [area-trabalho/README](../area-trabalho/README.md).

## 1. Auditoria do repositório (Fase 0, 07/12/2026)

Ponto de partida: `master` em `e4129e83` (release 3.9.7 do SEI Pro Lab). O SEI Pro é uma extensão MV3 cujo pacote
carregável é `dist/` (manifesto "SEI Pro Lab"). Há duas gerações de código:

- **Legado** (`dist/js/sei-pro*.js`, `sei-functions-pro.js` e afins): JavaScript com jQuery, injetado pelos blocos
  `init_*.js` do manifesto, alterando a tela nativa do SEI.
- **Módulos TypeScript** (uma pasta por função na raiz, cada uma com `package.json` e `build.mjs` próprios, gerando
  `dist/js/init_<modulo>.js`). Duas bibliotecas compartilhadas sem UI de produto:
  - `sei-nucleo`: sessão, links assinados, formulários, leitura de árvore, histórico, contexto, pesquisa; sem jQuery,
    testado contra telas reais anonimizadas (SEI 4.1 e 5).
  - `sei-comum`: armazenamento, opções legadas, datas, texto, ponte, decisão do "módulo SEI" do servidor.

### 1.1 Classificação

| Peça | Classificação | Como o SEI Pro Max usa |
|---|---|---|
| `sei-nucleo` (sessão `Sei`, `lerContexto`, `linkDoMenu`, `abrirArvore`, `lerArvore`, `andamentosDaArvore`, `lerRelacionados`, `paginaDe`, `ErroSei`) | **Reutilizar sem alterações** | Toda leitura do SEI real passa por ele (`src/adaptadores/sei/fonteSei.ts`). |
| `grade-controle/src/modelo` (busca com operadores, ordem, grupos, facetas, derivados, linhas) | **Reutilizar sem alterações** | Fachada única em `src/dominio/processos.ts`; filtros e facetas do SEI Pro Max são termos dessa busca. |
| `grade-controle/src/leitura/tabela.ts` (`lerTabelas`) e `paginas/carregar.ts` (`carregarRestante`, paginação com volta à página 0) | **Reutilizar sem alterações** | Leitura da caixa da unidade, inclusive SEI 5. |
| `prazos/src/modelo` (resumo de prazo) | **Reutilizar sem alterações** | Selos e visão "Prazos". |
| `sei-comum` (área de armazenamento, `aguardarDecisaoModulo`, `normalizarTexto`, `hojeISO`) | **Reutilizar sem alterações** | Preferências, cessão ao módulo SEI do servidor. |
| Dados de `favoritos` e `historico` (chaves no `chrome.storage.local`) | **Reutilizar mediante adaptação** | Leitor próprio em `src/adaptadores/sei/externos.ts`, com as funções de chave dos módulos. Histórico (desde 10/12/2026): o SEI Pro Max grava cada processo aberto (no painel e, lido do quadro da árvore, na interface original: `src/conteudo/historicoOriginal.ts`) com o **código do módulo** (`RepositorioHistorico` e `modelo/visita.ts`, restaurados do upstream sem mudança), em `src/persistencia/historico.ts`. Favoritos: favoritar/desfavoritar (Fase 2) grava com o **código do módulo** (`RepositorioFavoritos`, `escoposDoContexto`, `idDispositivo`), em `src/adaptadores/sei/favoritar.ts`, com a regra de `favoritos/src/pagina/servico.ts`. Os módulos não mudam; `fractional-indexing` (CC0, dependência do `sei-comum/src/ordem`) entrou no `package.json` do `area-trabalho`. |
| `grade-controle/src/modelo/idade.ts` e `derivados.ts` ("novo desde a última visita", dias na caixa) | **Reutilizar sem alterações** | Fase 2: `src/persistencia/idade.ts` e `src/estado/novidades.ts` usam `abrirVisita`, `registrarVistos` e `comIdade` com chave própria por instância, usuário e unidade. Diferença deliberada: a primeira carga da sessão registra os vistos com o início da visita (não com o fim da carga), senão a caixa inteira apareceria como nova na visita seguinte. |
| `opcoes-pagina` (schema das opções) | **Não alterado** | O SEI Pro Max é sempre ativo e não tem opção na página de opções (houve uma, `seimodern`, removida em 07/12/2026). |
| `dist/manifest.json` | **Reutilizar mediante adaptação** | Um bloco de `content_scripts` novo, com os mesmos padrões de URL do `init_grade_controle.js`, só no quadro de topo. Nenhuma permissão nova. |
| Ações de escrita da `grade-controle` (`acoes/`) e do legado | **Substituir pelo `sei-nucleo`** | Entrega 2: as ações do processo usam as escritas do `sei-nucleo` (prévia `aplicar: false`, gravação `aplicar: true`), sem alterá-lo. As ações em lote da `grade-controle` não são usadas. |
| Interface da `grade-controle` (DOM próprio da tabela/quadro) e telas jQuery do legado | **Substituir** | O SEI Pro Max tem a sua própria interface (Preact em Shadow DOM). As originais seguem intactas para quem não usa o SEI Pro Max. |
| `estilo-avancado` (tema por tokens da tela nativa) | **Substituir** (no escopo do SEI Pro Max) | O SEI Pro Max tem tokens próprios dentro do Shadow DOM; o tema da tela nativa não o alcança nem é alcançado. |
| Casca de três colunas, estado, virtualização, painel e leitor, paleta, visão geral, sistema de design, dados de demonstração, SEI falso e testes de ponta a ponta | **Do zero** | `area-trabalho/`. |
| `agente-ia`, `ferramentas-pdf`, `editor`, `projetos`, `demandas` e demais funções | Fora do escopo da Fase 1 | Continuam funcionando na interface original; nada foi alterado nelas. A IA permanece fora do SEI Pro Max. |

### 1.2 Linha de base (antes de qualquer mudança)

Comandos rodados em cada módulo (`npm install`, testes, build). Resultado, para não confundir com regressão:

- Os módulos TypeScript instalam e passam nos testes, **exceto**:
  - `demandas`: 1 teste falha em `master` (pré-existente). A falha também impede o `npm run build` dele, que roda os testes antes.
  - `agente-ia`: os testes pedem Node 20 (no Node mais novo, falham por motivo de ambiente).
  - `modulo-sei`: precisa de PHP, ausente no ambiente.
- Rebuild do que já está versionado:
  - `ferramentas-pdf`: o `pdf.worker.js` não sai idêntico byte a byte. Não há lockfile e a versão do esbuild muda a saída.
  - `sei-nucleo`: o build gera `dist/js/sei-nucleo.js`, que não é versionado.
  - Por isso esses arquivos foram devolvidos ao estado do HEAD e não entram nos commits do SEI Pro Max.
- `opcoes-pagina`: 701 verificações passando antes. Hoje está idêntico ao upstream (a opção que chegou a existir saiu).

## 2. Decisões de arquitetura

Decisões tomadas de forma autônoma, todas reversíveis:

| Decisão | Alternativas avaliadas | Motivo |
|---|---|---|
| **Sobreposição, não substituição da página**: o workspace cobre a tela do Controle de Processos, que continua carregada por baixo (`inert`, `overflow:hidden`). Enquanto o cobre, a aba mostra o ícone do SEI Pro Max (`conteudo/favicon.ts`: os `<link rel="icon">` do SEI ficam com o `rel` guardado e voltam iguais ao sair). | Reescrever o DOM do SEI; abrir uma página da extensão. | Alternância instantânea com a interface original sem recarregar nem perder sessão; nenhuma tela do SEI é alterada (fora o ícone da aba, devolvido ao sair); a primeira página da caixa vem da própria tela, sem requisição extra. |
| **Shadow DOM (aberto)** com `:host { all: initial }`. | iframe da extensão; CSS com prefixo. | Isola o CSS nos dois sentidos sem custo de comunicação entre quadros. Aberto para os testes e as tecnologias assistivas. |
| **Preact 10** (JSX automático), ~4 KB. | React 18 (~45 KB), Solid, DOM puro. | O content script já carrega o núcleo do SEI; o tamanho importa. A API é a do React, então a migração seria simples. |
| **Estado próprio** (`src/estado/store.ts`, ~60 linhas, com `useStore` e comparação rasa). | Zustand. | O mesmo papel sem dependência. Uma armadilha de efeito tardio foi corrigida e coberta por teste. |
| **Virtualização própria** de altura fixa (`src/ui/virtual.ts`). | TanStack Virtual. | Linhas de altura fixa bastam; a função pura é testada. |
| **CSS com tokens** (`--sm-*`) em dois arquivos, sem Tailwind/Radix/shadcn. | Tailwind (build extra e classes no JSX), Radix (React). | Os tokens são a fonte única; os componentes acessíveis são poucos e próprios (menu, abas, diálogo, grade). |
| **Ícones Lucide** copiados como traços (`src/ui/icones.tsx`). | Pacote `lucide-preact`. | Só os ~55 ícones usados; licença ISC, com aviso em `dist/js/area-trabalho/LICENCAS-TERCEIROS.txt`. |
| **TanStack Query**: não usado. | | Cache em memória mínimo e explícito no workspace (validade de 2 min e no máximo 8 abas) e no adaptador (20 árvores por 60 s). Há poucas fontes e todas são de leitura. |
| **Vitest + Playwright**; e2e com a extensão real contra um **SEI falso** que serve as telas reais anonimizadas do upstream. | Mocks de `fetch`. | Testa o caminho de verdade: manifesto, content script, `sei-nucleo` e DOM real do SEI. |
| **Sempre ativo**: abre sozinho no Controle de Processos; botão flutuante e Alt+Shift+M alternam com a interface original, e a escolha pela original fica lembrada (localStorage da origem do SEI). | Opção do SEI Pro desligada de fábrica (assim foi a 0.1.0). | Decisão do mantenedor (07/12/2026): o fork existe para usar a área de trabalho. A interface original continua a um clique, porque as escritas são feitas nela; "Abrir automaticamente" (Configurações) desliga a abertura sozinha por SEI e usuário. |

## 3. Camadas e mapa do código (`area-trabalho/src`)

```
conteudo/      Content script: abertura, botão, atalho, sobreposição, ciclo de vida           (Compatibilidade)
ui/            Preact: workspace, componentes, ícones, virtualização, estilos/tokens         (Interface)
estado/        store mínima + workspace (estado, ações, cache em memória, abas)             (Interface/Domínio)
dominio/       visões, consulta, externos, detalhe, ooxml: regras puras sem DOM nem rede           (Domínio)
adaptadores/   fonte.ts (contrato), sei/ (SEI real via sei-nucleo), demo/ (dados fictícios) (Adaptadores)
persistencia/  preferências, filtros por visão, notas locais e registro de "novos" (chrome.storage.local) (Persistência)
seguranca/     links da mesma origem, registro de falhas sem dado processual                (Segurança)
diagnostico/   texto de diagnóstico sem dado processual (Configurações → Copiar diagnóstico)
demo/          página de demonstração (página da extensão)
tests/unit     Vitest: domínio, adaptadores contra telas reais anonimizadas, workspace      (Testes)
tests/e2e      Playwright: a extensão real no Chromium contra o SEI falso e a demonstração   (Testes)
```

A interface só conhece o contrato `FonteDados` (`src/adaptadores/fonte.ts`). Há duas implementações:

- **SEI real** (`criarFonteSei`): a caixa vem da tela viva e das páginas seguintes (`carregarRestante`). O detalhe vem
  da árvore aberta pelo link assinado da própria linha (`abrirArvore`); fora da caixa, pela pesquisa rápida do SEI. As
  tramitações vêm do histórico resumido (até 200). O conteúdo do documento vem do mesmo endereço que o SEI põe no quadro
  da árvore.
- **Demonstração** (`criarFonteDemo`): 1.200 processos fictícios determinísticos, com latência simulada.

### 3.1 Fluxo

1. `init_area_trabalho.js` (quadro de topo, `document_idle`): cede ao módulo SEI do servidor se houver; exige uma tela
   completa do SEI; instala o botão e o atalho. No Controle de Processos, abre o workspace, salvo se a pessoa
   preferiu a interface original (`sei_pro_max_original` no localStorage da origem) ou desligou "Abrir
   automaticamente". Na página inicial do SEI (`…/sei/` ou `acao=principal`, sem item do menu selecionado), com as mesmas
   exceções, vai ao Controle pelo link do menu e abre lá (`conteudo/paginaInicial.ts`; não repete a ida se o SEI
   devolver à página inicial).
2. Ao ativar fora do Controle de Processos, navega para o link do menu do próprio SEI (nunca monta link). No Controle,
   monta o Shadow DOM, cria a fonte e o workspace e carrega a caixa progressivamente.
3. Abrir um processo: aba interna (até 8). Detalhe, tramitações e dados do processo sob demanda, no máximo 2 leituras
   simultâneas no SEI. Os dados (Consultar/Alterar Processo) são um GET do link que a árvore já aberta oferece, só ao
   exibir a aba Detalhes ou a tela cheia; sigiloso é recusado antes de qualquer requisição (pela lista, pela árvore e
   pelo formulário).
   Abrir a árvore registra a visualização no SEI, como na interface original. Por isso só acontece por ação do usuário.
4. "Abrir no SEI" (processo, blocos, acompanhamento, pesquisa avançada): link que abre a interface original em outra aba do navegador
   (`AbrirNoSei`; `TelaDoSei` para as telas do menu); o workspace não muda. "Interface original" e "Voltar e entrar" (sessão encerrada): esconde o workspace e,
   quando há link, navega na mesma aba. Sem link, a escolha fica lembrada até a pessoa reabrir o workspace.

### 3.2 Fase 2 (produtividade)

- **Filtros e ordem por visão** (`dominio/filtrosVisao.ts`, `persistencia/porVisao.ts`, `ui/workspace/FiltrosVisao.tsx`):
  a busca inteira de cada visão vive numa `Map` em memória; as preferências (`lembrarPorVisao`, `porVisao`) guardam
  ordem, agrupamento e só os termos de operador permitidos (ver SECURITY). Preferência antiga sem `porVisao`: os
  `ordem`/`agrupar` globais viram o padrão.
- **Atalhos configuráveis** (`dominio/atalhos.ts`, `ui/workspace/Atalhos.tsx`): registro `COMANDOS` (id, descrição,
  tecla padrão, `daLista`) e despacho em `App.tsx` (`acoesDosAtalhos`, `Record<IdComando, …>`: comando sem tratamento
  não compila). Escolhas em `prefs.atalhos`; Ctrl/⌘+K, Alt+Shift+M e Esc são fixos. Para acrescentar um comando: um
  item em `COMANDOS` e o tratamento em `acoesDosAtalhos`.
- **Notas locais e favoritos** (`persistencia/notas.ts`, `estado/locais.ts`, `adaptadores/sei/favoritar.ts`,
  `ui/workspace/Locais.tsx`): `FonteDados` ganhou `alternarFavorito?` e `aoMudarFavoritos?` (opcionais: sem eles a
  estrela some); `OpcoesWorkspace.notas`.
- **Exportar a lista** (`dominio/exportar.ts`, `dominio/ooxml/gravarXlsx.ts` e `zipar.ts`, `ui/workspace/Exportar.tsx`,
  22/12/2026): as linhas de `consulta.filtrados`, na ordem da tela, num .xlsx escrito sem biblioteca (compressão do
  próprio navegador). As colunas são fixas, não as da tabela; as vazias saem.
- **Backup em arquivo** (`persistencia/backup.ts`, `estado/backup.ts`, `ui/workspace/SecaoBackup.tsx`, 22/12/2026): notas,
  favoritos de todas as unidades e preferências num JSON deste SEI e usuário. Lê e grava as mesmas chaves das notas e do
  módulo Favoritos, numa gravação só; a tela se atualiza pelos avisos de mudança que já existiam. Restaurar soma.
- **Novos desde a última visita e prévia do documento** (`persistencia/idade.ts`, `estado/novidades.ts`,
  `estado/previa.ts`, `dominio/trecho.ts`, `ui/workspace/Novidades.tsx`, `PreviaDocumento.tsx`,
  `SecoesNovidadesPrevia.tsx`): `FonteDados.trecho?` lê só texto pelo link do leitor; `OpcoesWorkspace.idade`;
  `ws.ctx()` passa a ter `visitaAnterior` e os processos, `vistoEm` (o operador `novo:visita` e a ordem `novo` da
  grade passam a funcionar).

### 3.3 Entrega 3 (documentos e quadro)

- **PDF dos documentos escolhidos** (`dominio/pdf.ts`, `estado/pdf.ts` → `ws.pdf`, `adaptadores/sei/pdf.ts`,
  `adaptadores/demo/pdfDemo.ts`, `ui/workspace/Pdf.tsx`): `FonteDados.gerarPdf?(p, idsDocumentos, sinal)` devolve
  `{ link, nome, foraDoPdf }`. No SEI, `gerarPdfDocumentos` do `sei-nucleo` com a árvore da linha (`sei.durante`). Na
  demonstração, um PDF fictício mínimo em `blob:`. O download é um `<a download>` com o link; nada é guardado.
  `DetalheProcesso.pdf` (opcional) diz se a árvore tem o link "Gerar PDF" do processo (`oferecePdf` em `mapear.ts`, a
  mesma regra do `sei-nucleo`); `false` esconde o modo, ausente deixa a fonte decidir.
- **Incluir documento** (`adaptadores/sei/incluirDocumento.ts`, `adaptadores/demo/documentoDemo.ts`,
  `ui/formularioDocumento.ts`, `ui/workspace/IncluirDocumento.tsx`): nova ação `incluirDocumento` em `dominio/acoes.ts`
  (tipo por id, descrição, nome na árvore, número, nível, hipótese, documento modelo; `LIMITE_DOCUMENTO`), listas
  `tipos_documento` e `hipoteses_legais`. No SEI, `criarDocumento` do `sei-nucleo` (com `conferirTipos` e
  `acompanharCadastro`); oferecida quando a árvore tem `documento_escolher_tipo`. `marcarNadaGravado`/`nadaGravado`
  (e `EstadoAcao.nadaGravado`) distinguem "nada foi gravado" de "pode ter gravado".
- **Candidatas do envio** (`dominio/candidatas.ts`, `ui/workspace/CandidatasUnidade.tsx`): o adaptador anexa
  `{ termo, opcoes }` ao próprio `ErroSei` (`comCandidatas`); o estado as expõe em `EstadoAcao.candidatas`.
- **Cor do marcador** (`dominio/corMarcador.ts`, `adaptadores/sei/marcadores.ts`): `OpcaoAcao.cor?`, lida por
  `lerOpcoesMarcador` do `sei-nucleo` (ícone `svg/marcador_<cor>.svg`), com a mesma regra da grade; o marcador
  recém-aplicado aparece na linha com a cor certa.
- **Mover no quadro** (`ui/workspace/arrastarQuadro.ts`, `MoverQuadro.tsx`, `ui/preenchimentoAcao.ts`): arrastar ou
  "Mover para…" (botão, menu de contexto, Shift+F10) chama `ControleAcoes.abrir(tipo, id, origem, inicial)`, cujo 4º
  parâmetro (opcional) preenche o formulário por nome do marcador ou sigla do usuário. Se a árvore ainda não foi lida, o
  processo é aberto e o pedido espera por ela; abrir outro processo (ou fechar o painel) antes disso cancela o pedido.
- **Atalhos** `i` (incluir documento) e `p` (seleção para PDF) entram no registro `COMANDOS`; só abrem o formulário
  ou o modo, como o menu e a paleta.

### 3.4 Antes dos testes no SEI 5 (08/12/2026)

- **Só a origem do SEI** (`seguranca/urls.ts`): `fetchSoDaOrigem(base)` embrulha o `fetch` que o `fonteSei.ts` passa
  ao `SeiDoPainel`; endereço fora da origem (outro host, outro esquema, `//host`, `javascript:`, `data:`) vira
  `ErroSei('SEI_RESPOSTA_INESPERADA')` sem requisição. Teste em `acoes-sei.test.ts` ("nada sai para outro servidor").
- **Notas sem usuário** (`persistencia/notas.ts`): `criarArmazemNotas` com login vazio devolve um armazém
  `disponivel: false` (lê vazio, recusa gravar com `NOTA_USUARIO`); `EstadoWorkspace.notasDisponiveis` leva isso ao
  painel, a Configurações e ao diagnóstico.
- **Roteiro de teste** (`dominio/roteiro.ts`, `ui/workspace/Roteiro.tsx`): `ROTEIRO` (blocos e passos, com os mesmos
  títulos do `docs/ROTEIRO-SEI5.md`; `tests/unit/roteiro.test.ts` falha se os dois divergirem), `prefs.roteiro`
  (número do passo → `certo`/`errado`/`naoFiz`, normalizado na leitura) e `linhaRoteiro` para o diagnóstico (só
  números e marcações, em faixas). Ao mudar o roteiro, mude o documento e o módulo juntos.
- **Listas paginadas do SEI** (`adaptadores/sei/paginas.ts`): `lerPaginas` lê as demais páginas de uma lista infra
  (duas por vez, até `MAX_PAGINAS`, página que volta com outro número conta como falha) e devolve o SEI à página que
  ele lembrava; `paginacaoDe` e `totalDaLegenda` leem a posição e o total. Usada pelo acompanhamento
  (`acompanhamento.ts`) e pelos blocos (`blocos.ts`, um leitor para os três tipos, `TipoBloco`: assinatura, reunião e
  interno; visões `tipo: 'blocos'` com `bloco`, `ui/workspace/Blocos.tsx` com `tipo`, estado `blocos[tipo]` e
  `itensBloco['tipo:id']`, `carregarBlocos(tipo)` e `carregarItensDoBloco` no workspace).
- **Auditoria de acessibilidade** (`tests/e2e/acessibilidade.spec.ts`): `@axe-core/playwright` no host do Shadow DOM,
  telas abertas pelo `__seiProMax.ws` da demonstração; a regra `target-size` fica de fora só com o menu de ações
  aberto (o axe conta os alvos cobertos pelo menu).

### 3.5 Documentos no tema escuro (14/12/2026)

- **O quê**: com o workspace no tema escuro, o documento gerado no SEI (o do editor) também fica escuro no leitor do
  painel e da tela cheia. Externos (PDF, imagem, HTML de terceiros) ficam como vieram. Preferência
  `documentosEscuros` (ligada por padrão) em Configurações → Aparência e no botão de lua do cabeçalho do leitor, que só
  aparece no tema escuro e com documento que acompanha. A interface original do SEI não muda.
- **Como** (`ui/documentoEscuro.ts`): o quadro recebe `filter: invert(0.9) hue-rotate(180deg)` (papel cinza-escuro,
  texto cinza-claro; fundos e cores do documento continuam distinguíveis, com os matizes preservados) e, dentro do
  documento, entra **uma** folha `<style>` de texto fixo que inverte de volta `img, video, canvas, object, embed`
  (brasão, QR code e carimbo nas cores originais, com 80% do contraste). Nenhuma regra do documento é reescrita.
  `ConteudoDocumento` (quadro) ganhou `escurecivel?`, que `conteudoDe` liga só para `!externo`; na demonstração
  (`srcdoc` sem origem), a folha vai no fim do próprio HTML (`comFolhaEscura`).
- **Ciclo**: o filtro vai no quadro desde o início (sem clarão branco); a folha entra a cada `load` (também se um link
  navegar dentro do quadro) e sai/volta ao trocar o tema ou a preferência, sem reler o documento. A folha leva uma
  propriedade de prova (`--sei-pro-max-documento-escuro`): se o estilo calculado não a mostrar (folha bloqueada), o
  quadro tira o filtro e o documento fica claro, nunca com as imagens invertidas. No Chromium, a CSP de estilo da
  página não bloqueia o `<style>` posto pelo content script (e2e com `style-src 'none'`).
- O `usePrefereEscuro` saiu de `App.tsx` para `ui/tema.ts` (com `temaEfetivo`), usado também pelo leitor.

### 3.6 Planilhas (.xlsx, .ods), documentos de texto (.docx, .odt) e apresentações (.pptx, .odp) no leitor (17/12/2026)

- **De onde vem o arquivo** (`adaptadores/sei/anexos.ts`): para anexo que o navegador não mostra, a árvore deixa
  `Nos[n].src` vazio e põe o link em `Nos[n].html`. O `sei-nucleo` não lê esse campo; o adaptador o lê da página já
  carregada (sem mudar o núcleo). `DocumentoProcesso` ganhou `linkAnexo` e `tamanhoAnexo`; `FonteDados`, `baixarAnexo`.
- **Leitura** (`dominio/ooxml/`, sem DOM nem rede): `pacote.ts` (abre o arquivo e decide pelo conteúdo se é planilha,
  texto ou apresentação), `zip.ts` (índice central e `DecompressionStream`), `xml.ts`
  (varredura em sequência), `formato.ts` (códigos de formato em pt-BR), `xlsx.ts` (abas, estilos, células, mesclas),
  `docx.ts` (parágrafos, estilos herdados, listas, tabelas, campos, notas, cabeçalho e rodapé, imagens).
  Para o LibreOffice, `ods.ts` e `odt.ts`, com os estilos em `odf.ts`. Os dois formatos de cada tipo saem no mesmo modelo
  (`grade.ts` para planilha, `texto.ts` para documento), então a tela é uma só. O .ods guarda o texto já formatado de
  cada célula: é ele que aparece, sem passar por `formato.ts`.
  Apresentação: `pptx.ts` (herança slide, leiaute, mestre e tema; cores com brilho e tom; grupos; estilos de tabela) e
  `odp.ts` (estilos e página mestra; o texto passa pelo `odt.ts`), no modelo de `slides.ts`: cada slide é uma lista de
  elementos com posição em px da página, e o contorno das formas é um `d` de SVG feito só de comandos e números. Das
  centenas de formas prontas, `formaPronta` desenha as comuns; as demais viram retângulo. Os dois formatos foram
  comparados, slide a slide, com o desenho do LibreOffice.
  Código próprio em vez de SheetJS, ExcelJS ou Mammoth: centenas de KB a mais num content script que carrega em toda tela do SEI,
  para usar só a leitura.
- **Tela** (`ui/workspace/LeitorAnexo.tsx`, que baixa e escolhe `LeitorPlanilha.tsx`, `LeitorTexto.tsx` ou
  `LeitorSlides.tsx`):
  `ConteudoDocumento` do tipo `anexo`. O documento de texto é uma folha clara com as cores do arquivo; no tema escuro leva o filtro de
  `ui/documentoEscuro.ts`. Cada aba é lida ao ser aberta e
  desenhada em lotes de cerca de 6.000 células. Cada slide é lido do arquivo quando chega perto da tela e desenhado no
  tamanho original, reduzido por `transform` para caber no painel; as cores não mudam no tema escuro, como num PDF. `automatico: false` (formato que o SEI não informa): nada é
  baixado até a pessoa pedir.

### 3.7 PDF no leitor (17/12/2026)

Continua no leitor do Chromium, sem PDF.js (mais de 1 MB e uma biblioteca lendo arquivo de terceiros, para ganhar só
aparência). `ui/leitorPdf.ts` acrescenta `#toolbar=0&navpanes=0&view=FitH` ao link que o SEI entregou: o que vem depois do
`#` não vai ao servidor, então o link assinado não muda. Preferência `ferramentasPdf` (desligada por padrão). O leitor só
lê essas opções ao abrir, por isso trocar a preferência refaz o quadro e pede o PDF ao SEI outra vez. O fundo em volta das páginas é do
navegador e não segue o tema.

### 3.8 Movimento e controles no tema (22/12/2026)

`ui/movimento.ts` trabalha por delegação na raiz (um `MutationObserver` nos atributos `aria-*` e ouvintes passivos): não
muda estado nem foco, e os componentes não precisam conhecê-lo. O que ele cria (balão da dica, cópias de saída) vive em
`.sm-camada`, que o Preact desenha vazia. Com a lista de um `Selecao` aberta, o foco fica numa `<option>`: o componente
segura as teclas, para Esc não fechar o diálogo em volta e as letras não dispararem atalhos. A raiz usa `overflow: clip`
porque, com `hidden`, esse foco rolava o workspace inteiro. Regras em [DESIGN_SYSTEM](DESIGN_SYSTEM.md).

### 3.9 Teclado sem foco no workspace (22/12/2026)

O tratamento das teclas fica na raiz do workspace (`App.tsx`), que só ouve o que nasce dentro dela. Dois casos ficavam de
fora, e o Ctrl+K ia para o navegador: nada focado (a tecla nasce no `<body>`), agora ouvido no `document` enquanto o
workspace está visível; e o foco dentro do documento aberto, em que o quadro repassa só Ctrl+K e Alt+Shift+M. A paleta e
a ajuda devolvem o foco a quem o tinha. Limite: dentro do leitor de PDF do navegador, as teclas não são alcançáveis.

## 4. O que não foi feito de propósito

- **Escrita só com prévia e confirmação** (Entregas 2 e 3): anotação, andamento, atribuir, acompanhamento, marcador,
  enviar, concluir, reabrir e incluir documento, pelas funções do `sei-nucleo` (a mesma função faz a prévia com `aplicar: false` e grava com
  `aplicar: true`). **Assinar e editar documento continuam na interface original.** Incluir documento (Entrega 3) cria o documento pelo
  mesmo fluxo; o texto se escreve no editor do SEI ("Abrir no SEI para editar" abre o processo na interface original).
- **Nenhum link montado**: só links que o SEI entregou (com `infra_hash`), validados como da mesma origem.
- **Processo sigiloso não é lido** pelo painel: vai para a interface original, que aplica a credencial de acesso.
- **Sem IA, sem telemetria, sem servidor externo.**
