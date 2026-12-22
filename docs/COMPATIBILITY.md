# SEI Pro Max: compatibilidade

Legenda: **Testado** = coberto por teste automatizado neste repositório · **Parcial** = coberto em parte ·
**Não testado** = só por inspeção do código · **Precisa de SEI real** = só dá para confirmar num SEI de verdade.

**Foco atual (decisão de 07/12/2026): SEI 5 ou mais novo, em navegadores Chromium (Brave, Chrome, Edge).** SEI 4.x
e Firefox ficam para depois: o código não os bloqueia, mas não recebem correção nem validação por ora. A tela de
Configurações marca versões anteriores ao SEI 5 como "não suportada".

## Versões do SEI

| Versão | Situação | Evidência |
|---|---|---|
| SEI 5.0 (**foco**) | **Parcial**, com validação num SEI 5.0.4 real (ver abaixo): o Controle de Processos real anonimizado (`sei5/controle_gerados.html`), a árvore do processo (`sei5/arvore_processo.html`, trazida do upstream `v3.9.8`) e a escolha de tipo de documento (`sei5/documento_externo_escolher.html`) são cobertos por testes automatizados (unidade e e2e no SEI falso). A captura do Controle do upstream é reduzida: as linhas **não trazem o tooltip** com tipo e especificação, então a leitura desses campos no SEI 5 é validada pelo diagnóstico real abaixo. Em uso pelo mantenedor num SEI 5.0.4 desde 07/12/2026. | e2e "SEI 5 (telas reais anonimizadas do Controle e da árvore)" e "diagnóstico (SEI 5)"; `tests/unit/adaptadores.test.ts`, `incluir-documento.test.ts`, `diagnostico.test.ts` |
| SEI 4.1 | Fora do foco atual. **Testado** com telas reais anonimizadas: Controle de Processos, árvore completa, árvore com relacionados, histórico e "trabalhar". | `tests/unit/adaptadores.test.ts`; `tests/e2e/extensao.spec.ts` |
| SEI 4.0 | Fora do foco atual. A leitura da caixa é a da `grade-controle`, que trata o 4.0. | — |
| SEI 3.x | Fora do escopo. | — |

## Navegadores

| Navegador | Situação |
|---|---|
| Chromium (headless, o mesmo motor do Brave, Chrome e Edge) | **Testado**: a extensão (`dist/` e o pacote de `npm run empacotar`) carrega e passa nos testes de ponta a ponta (SEI falso e demonstração, inclusive a auditoria de acessibilidade com axe-core), também no CI a cada push. |
| Brave, Chrome, Edge (interface gráfica) | **Não testado manualmente** neste ambiente. As instruções de instalação estão no [README do módulo](../area-trabalho/README.md). |
| Firefox | **Fora do foco atual**. O build mira `firefox115` e o código não usa API exclusiva do Chrome, mas nada foi testado. |

## Diagnóstico

Em Configurações, **Copiar diagnóstico** gera um texto para relatar problemas, com versões da extensão, do navegador
e do SEI, as estruturas da tela que os leitores procuram (presente ou não), contagens (linhas, totais, campos lidos,
documentos por formato) e os códigos das últimas falhas. Não leva número de processo ou documento, nomes, unidade nem
o endereço do SEI (`tests/unit/diagnostico.test.ts` e o e2e "diagnóstico" conferem). É o primeiro passo para
investigar um problema num SEI real sem expor dado processual.

## Validado num SEI real

**SEI 5.0.4, Brave 158 no Windows (07/12/2026)**, pelo diagnóstico, sem nenhum dado processual:

- Versão e navegador reconhecidos; estruturas da tela do Controle presentes; links do menu (controle, pesquisa, blocos
  de assinatura, acompanhamento) encontrados.
- **Caixa com paginação**: 207 de 207 processos (125 recebidos em duas páginas, 82 gerados), carga completa, sem falha.
- **Campos da linha no SEI 5**: tipo em todos, especificação, marcadores, anotação, prazo, atribuição e "documento
  novo" lidos (o que a captura reduzida do upstream não provava).
- **Árvore no SEI 5**: 2 processos abertos no painel, 277 documentos (interno, PDF, e-mail, planilha), com pastas,
  externos, assinados, cancelado e relacionados; leitor escolheu quadro sem scripts, leitor de PDF ou "indisponível"
  conforme o formato.

Confirmado em seguida pelo mantenedor no mesmo SEI: documentos internos e e-mails aparecem certos no quadro sem
scripts; a aba Tramitações funciona; o Controle nativo continua na página 1 depois da carga.

Build 6, no mesmo SEI: **dados do processo lidos** da tela Consultar/Alterar Processo do SEI 5 (assuntos, autuação,
editável; sem falha); tramitações com 200 andamentos (o limite); processo de 173 documentos em 9 pastas.

Build 7, no mesmo SEI: **interessados** lidos num processo que os tem, iguais aos da tela nativa (o processo anterior
simplesmente não tinha interessado; o campo é opcional).

Build 37, no mesmo SEI (Brave 159, 11/12/2026), pelo **autoteste de leitura** (Configurações → Roteiro): todas as
conferências certas. Passo 1: usuário e unidade identificados (o cabeçalho do SEI 5 tem `#lnkInfraUnidade`), caixa
completa (207 de 207, 126 recebidos em duas páginas), todo processo com link, "novos" com visita anterior. Passo 2:
processo de 771 documentos em 39 pastas, as nove ações do roteiro oferecidas pela árvore, 72 andamentos, dados do
processo. Passo 3, a parte do painel: estrela posta e tirada, processo no Histórico. Passo 4: nota local gravada,
relida do armazenamento e apagada. Passo 5: trecho de documento HTML. Nenhuma falha registrada.

Falta conferir nesse SEI: pastas num processo pequeno (o diagnóstico mostra documentos e pastas por processo
aberto), o processo aberto na interface original entrar no Histórico (fim do passo 3), o cartão da prévia ao passar o
mouse (passo 5; o autoteste lê o trecho direto), troca de unidade e sessão expirada (passos 6 e 7).

## O que precisa de validação num SEI real

Passo a passo para conferir, do que não muda nada ao que tira o processo da unidade: [ROTEIRO-SEI5](ROTEIRO-SEI5.md).

1. **Caixa grande e paginação**: o SEI falso não pagina. Na carga da caixa, ele avisa "Foram lidos N dos M processos".
   É preciso conferir num SEI real com mais de uma página: a carga completa e a volta da sessão à página 0.
2. **Visão detalhada do Controle**: é a única que traz "Última movimentação". A coluna "Última mov." mostra "—" quando
   o SEI não informa.
3. **Árvore e documentos no SEI 5**: pastas, processos anexados, documento cancelado e PDF externo.
4. **Visualizador**:
   - documento HTML do SEI dentro do quadro com `sandbox` (sem scripts): é preciso conferir se algum tipo de documento depende de script para exibir;
   - PDF no leitor do navegador.
5. **Troca de unidade** (usa o link nativo `#lnkInfraUnidade`) e **sessão expirada** (o workspace mostra o aviso e oferece voltar).
   Simuladas no SEI falso desde 10/12/2026 (`tests/e2e/sessao-unidade.spec.ts`). **Sessão:** todo pedido ao SEI passa
   a ser redirecionado ao login, que é o que o `sei-nucleo` trata como sessão encerrada; confirmar uma ação depois da
   prévia não grava nada e o diálogo manda conferir no SEI (um redirecionamento ao login não prova que o POST não
   gravou); abrir outro processo e abrir uma lista do SEI fazem um pedido cada, sem repetir nem paginar; o documento
   que o SEI responde com a tela de login não aparece no leitor (no lugar, "Sessão do SEI encerrada"); "Voltar e
   entrar" leva ao login, e depois de entrar o workspace volta sozinho. **Unidade:** o botão do cartão sai do workspace
   pelo link nativo, sem lembrar a interface original; no Controle da outra unidade (variação sintética da tela real),
   a unidade, a lista e o registro de "novos" são os dela. Falta no SEI real: para onde o SEI 5 manda a sessão
   encerrada (login do SIP na mesma origem ou outro servidor de login; de outra origem, o leitor não consegue
   reconhecer a tela) e se o cabeçalho do SEI 5 tem `#lnkInfraUnidade` (a captura reduzida do Controle do SEI 5 não o
   traz).
6. **Processo sigiloso com credencial**: o painel recusa por regra, e é preciso confirmar que "Abrir no SEI" leva ao fluxo nativo.
7. **CSP do SEI**: o workspace injeta `<style>` no Shadow DOM. Em instalações com `style-src` restritiva, conferir se o
   navegador aplica a CSP da página aos estilos inseridos pelo content script.
8. **Convivência com o SEI Pro de loja**: como extensão independente, o SEI Pro Max não carrega os demais scripts do SEI Pro (ao voltar à interface original, o SEI abre puro). O uso simultâneo com a extensão oficial do SEI Pro da loja não foi testado; mesmo se ambas forem usadas, cada extensão tem `chrome.storage.local` próprio (favoritos e histórico não são compartilhados entre IDs diferentes).
9. **Módulo SEI Pro do servidor** (`modulo-sei`): com ele instalado, a extensão cede, e o SEI Pro Max também. Não há como testar sem PHP e SEI.
10. **Abertura automática**: como o workspace abre sozinho no Controle, a carga da caixa (com a paginação da
    `grade-controle`, que devolve a sessão à página 0) passa a acontecer a cada visita ao Controle. Conferir num SEI
    real que isso não atrapalha a tela nativa nem pesa no servidor.
    Desde 22/12/2026, a página inicial (`…/sei/` ou `acao=principal`) também leva ao Controle, pelo link do menu.
    Testado no SEI falso, com a página inicial **sintética** (não há captura dela). **Conferido pelo usuário no
    SEI real em 22/12/2026**: depois do login, o workspace abre direto. Falta conferir o clique no logotipo.
11. **Desempenho com 5.000+ processos**: a lista é virtualizada e a carga é progressiva, mas o tempo total depende do SEI.
    Medido em 10/12/2026 na demonstração, num Chromium sem interface (`tests/e2e/desempenho.spec.ts`, que roda no CI
    com 5.000 e reprova trava acima de 1,5 s): com **12.000 processos** (o teto da carga, 6.000 por grupo), a maior
    trava da tela foi de 0,34 s, ao abrir a caixa. Trocar de visão, buscar, ordenar, agrupar, selecionar todos, rolar
    até o fim e abrir um processo ficaram abaixo de 0,1 s de trava. A carga chegando de 100 em 100, como as páginas do
    SEI, travou no máximo 0,1 s, e dá para digitar na busca enquanto ela corre. O quadro com muitas colunas era o ponto
    que crescia (900 cartões, 0,19 s); agora desenha de início cerca de 600 cartões, divididos entre as colunas
    (`ui/workspace/limitesQuadro.ts`), e o resto vem em "Mostrar mais". Fica para o SEI real o que a demonstração não
    tem: o tempo de rede e de leitura das páginas do SEI, e um computador mais modesto.

## Funções e limites atuais

| Função | Situação |
|---|---|
| Três colunas com divisórias redimensionáveis (mouse e teclado) | Testado (demonstração e SEI falso) |
| Visões: Recebidos, Gerados, Atribuídos a mim, Pendências, Prazos | Testado (unidade e e2e) |
| Acompanhamento especial | Lista dentro do SEI Pro Max **todas as páginas** da tela `acompanhamento_listar` do SEI, ao abrir a visão: um GET do link do menu e, para cada página que falta, o POST do formulário da tela com só a página trocada (o mesmo do clique em "próxima página"), duas por vez; a lista aparece na primeira e cresce. O SEI lembra a última página vista (a captura mostrou: o GET devolveu a 3ª), por isso o último POST devolve o SEI à página em que estava, também ao sair da visão no meio. Página que falha deixa a lista incompleta, com aviso, "Ler de novo" e "Ver todos no SEI"; acima de 40 páginas (2.000), só as 40 primeiras. Coluna de grupo e observação; contador com o total do SEI. Testado com quatro telas reais anonimizadas do **SEI 5.0.4** (páginas 1, 2, 3 e 14 de 14) e, no SEI falso, com as páginas 4 a 13 derivadas da 3ª (unidade, inclusive a fonte por HTTP; e2e: zero leitura antes do clique, 1 GET + 14 POSTs, nenhum `infra_hash` montado, nenhuma escrita). **Conferido pelo usuário no SEI 5.0.4 real em 09/12/2026** (build.21, passo 11 do roteiro: lista inteira). Até 09/12/2026 era uma lista filtrada por um campo que só a demonstração preenchia: no SEI real ficava vazia. |
| Favoritos e Histórico | **Favoritos:** funciona de forma independente dentro do SEI Pro Max — favoritar/desfavoritar (estrela, `s`) lê e grava no `chrome.storage.local` (chaves compatíveis com o módulo Favoritos; dados antigos do mesmo ID fixo são preservados), testado em unidade e na demonstração. **Histórico:** desde 10/12/2026 o próprio SEI Pro Max grava cada processo aberto no painel (no momento em que lê a árvore, que é quando o SEI registra a visualização), com o código do módulo Histórico do SEI Pro (`RepositorioHistorico`) e nas mesmas chaves (`historico/<host>\|<login>/v/<id>`): o que o módulo gravou até 09/12/2026, com o mesmo ID, continua na lista. Sem requisição a mais; sigiloso não entra; sem usuário identificado, fica desligado; até 1.000 processos. Configurações → Histórico liga/desliga e apaga. Testado em unidade (formato, regra de 30 min por visita, preservação do que o módulo gravou, poda, isolamento, sem login) e e2e no SEI falso (abrir, ver na visão, a chave no `chrome.storage.local`, recarregar). Processo aberto **na interface original** também entra: na tela do processo (`procedimento_trabalhar`), a árvore que o SEI já carregou no quadro `#ifrArvore` é lida com o mesmo leitor do painel, sem requisição (o painel já tira desse quadro o link da árvore no SEI 5.0.4). Sem especificação (a árvore não a traz; a que já estava gravada fica). Testado em unidade (árvore real anonimizada do SEI 4.1, sigiloso, desligado, sem usuário, quadro de outra origem) e e2e no SEI falso (uma só requisição da árvore, a do próprio SEI). **Precisa de SEI real**: depende do usuário identificado no SEI 5 (passo 1 do roteiro); passo 3. |
| Blocos de assinatura | Lista dentro do SEI Pro Max **todas as páginas** da tela `bloco_assinatura_listar` do SEI, ao abrir a visão, do mesmo jeito que o acompanhamento especial (um GET do link do menu, o POST de "próxima página" para as demais, duas por vez, e no fim o SEI volta à página em que estava), com o filtro de estado que a tela do SEI guarda. Número, estado, descrição, unidade geradora e unidades a quem foi disponibilizado (sigla, nome na dica), grupo; filtro por estado (com as contagens) e por texto. **Só leitura**: o número abre o bloco (`rel_bloco_protocolo_listar`) na interface original pelo link que a tela entregou; assinar, disponibilizar e concluir ficam lá. A seta da linha mostra os **documentos do bloco** (um GET do link do número, só ao abrir o bloco): sequência, número SEI, tipo, processo, quem já assinou e anotações; o processo abre no painel, já no documento; "Assinar no SEI" leva à tela do bloco. As sinalizações (prioridade, revisão, comentário) não aparecem: a captura só as mostra desligadas. Testado com três telas reais anonimizadas do **SEI 5.0.4** (páginas 1, 2 e 7 de 7, 311 blocos) e, no SEI falso, com as páginas 3 a 6 derivadas da 2ª (unidade, inclusive a fonte por HTTP; e2e: zero leitura antes do clique, 1 GET + 7 POSTs, volta à página lembrada, nenhum `infra_hash` montado, nenhuma linha marcada, nenhuma escrita). Documentos: testados com a tela real anonimizada de um bloco do **SEI 5.0.4** (5 documentos, 2 a 5 assinaturas cada); documento sem assinatura e bloco com mais de uma página não estão na captura (com páginas, só a primeira é lida e a tela diz isso). **Precisa de SEI real**: conferir a lista, os documentos de um bloco, abrir um processo pelo documento e o link do número. |
| Blocos de reunião e internos | Visões próprias ("Blocos de reunião", "Blocos internos"), com o mesmo leitor, a mesma paginação e as mesmas regras dos blocos de assinatura, cada uma pelo link do seu item do menu (`bloco_reuniao_listar`, `bloco_interno_listar`). A seta mostra os **processos do bloco** (Seq., processo, tipo, anotações; sem documento nem assinaturas); o processo abre no painel. **Reunião**: testado com a lista real anonimizada do **SEI 5.0.4** (26 blocos, uma página) e a tela real de um bloco (1 processo), em unidade, na fonte por HTTP contra o SEI falso e em e2e (1 GET, nenhuma escrita, o processo abre no painel). **Internos**: a única tela real da lista é a vazia ("Nenhum registro encontrado."), lida como nenhum bloco; a lista com blocos é a mesma `#frmBlocoLista` (o SEI usa a mesma tela para os três tipos, e o leitor recusa a tela sem as colunas Número e Estado); a tela de um bloco interno é a do upstream (4 processos). Sem bloco interno real com dados, o leitor da lista dos internos **precisa de SEI real**. **Precisa de SEI real** para os dois: conferir a lista, um bloco com dois processos ou mais e o link do número. |
| Retorno programado, reabertura programada, processos sobrestados, controle de prazos | **Não implementados**: as capturas do SEI 5.0.4 da unidade vieram vazias (retorno programado é um calendário; reabertura, só o formulário de filtro; sobrestados e controle de prazos, "nenhum registro"). Continuam abrindo a tela do SEI. Precisam de captura com dados. |
| Pesquisa | Localiza processo ou documento pelo número (pesquisa rápida do SEI) e mantém o link assinado devolvido pelo SEI (`Localizado.linkProcesso`, validado com `linkMesmaOrigem`) para "Abrir no SEI", em outra aba (unidade e e2e no SEI falso). A pesquisa avançada abre a tela nativa. |
| Busca instantânea com operadores, filtros rápidos, facetas e filtros salvos | Testado |
| Tabela, lista compacta e quadro (Kanban), agrupamento e ordenação | Testado |
| Quadro: arrastar ou "Mover para…" abre a ação preenchida (marcador, atribuir) | Testado em unidade e na demonstração (mouse e teclado; soltar não grava). **Precisa de SEI real**: o fluxo é o das ações de marcador e atribuir, ainda não validadas no SEI 5; arrastar com toque não conferido. |
| Painel: documentos, leitor, tramitações, detalhes, relacionados, abas internas | Testado no SEI 4.1 (SEI falso) e na demonstração; validado num SEI 5.0.4 real |
| Dados do processo (Consultar/Alterar Processo: tipo, especificação, assuntos, interessados, observações, nível, autuação) | Testado com a tela real anonimizada do SEI 4.1 (unidade e SEI falso) e na demonstração; validado num SEI 5.0.4 real (assuntos, interessados, autuação, editável) |
| Tela cheia do processo (árvore, leitor e dados; botão, `F`, paleta, Esc) | Testado (demonstração e SEI falso) |
| Temas claro, escuro e automático; densidade | Testado (demonstração) |
| Ícone da aba (SEI Pro Max com o workspace aberto, o do SEI na interface original) | Testado: unidade (cabeçalho como o das telas do SEI 5: só os `rel` de ícone mudam, e voltam iguais) e SEI falso (abrir, Alt+Shift+M, reabrir). O desenho na aba em si não é conferido pelo teste automático (o Chromium sem janela não mostra abas). **Precisa de SEI real**: conferir na barra de abas do SEI 5. |
| Documentos do SEI no tema escuro (leitor e tela cheia) | Testado no SEI falso (documento fictício com imagem, inclusive com CSP `style-src 'none'`) e na demonstração. **Precisa de SEI real**: conferir a leitura de documentos reais do editor do SEI 5 (tabelas com fundo, texto colorido, brasão, carimbo e QR code da assinatura). |
| PDF no leitor, sem a barra do navegador | Testado em unidade e no SEI falso (extensão real: barra escondida, mostrada pelo botão, escolha guardada, mesmo endereço pedido ao SEI). **Precisa de SEI real**: conferir com PDFs do SEI 5 no Chrome e no Edge (o leitor do Edge é outro e pode ignorar a opção). |
| Planilhas .xlsx no leitor | Testado em unidade (arquivo gravado pelo ExcelJS, variações montadas e arquivos corrompidos), no SEI falso (extensão real) e na demonstração. O link do anexo vem da árvore real anonimizada do SEI 4.1 (um .zip: ícone sem visualização, `src` vazio). **Precisa de SEI real**: não há captura de processo com .xlsx, então o nome do ícone de planilha no SEI 5 é suposto (`planilha`, `excel`, `xls`, `xlsx`, `calc`); com outro nome, a planilha abre pelo botão "Abrir no painel", e o diagnóstico mostra o nome em "Documentos: formato". Conferir também arquivos gravados pelo Excel e pelo LibreOffice. |
| Documentos .docx no leitor | Testado em unidade (arquivo gravado pela biblioteca `docx`, variações montadas e arquivos corrompidos), no SEI falso (extensão real, com imagem e tema escuro) e na demonstração. **Precisa de SEI real**: o nome do ícone no SEI 5 é suposto (`word`, `doc`, `docx`, `writer`; com outro, abre por "Abrir no painel"); conferir documentos gravados pelo Word e pelo LibreOffice (timbre, tabelas de layout, listas) e se as imagens (`blob:`) aparecem na página do SEI. |
| Planilhas .ods e documentos .odt no leitor | Testado em unidade com arquivos gravados pelo LibreOffice 26.8 a partir das fixtures .xlsx e .docx (o painel mostra o mesmo nos dois formatos), variações montadas (listas e recuos conferidos com o desenho do LibreOffice), senha e arquivos corrompidos; e no SEI falso (extensão real). Os .xlsx e .docx gravados pelo LibreOffice também foram abertos, à mão, com o mesmo resultado. **Precisa de SEI real**: o nome do ícone no SEI 5 é suposto (`ods`, `odt`, `calc`, `writer`, `libreoffice`, `openoffice`, `broffice`; com outro, abre por "Abrir no painel"); conferir documentos reais, com modelos do órgão, e arquivos gravados por versões antigas do LibreOffice/BrOffice. |
| Apresentações .pptx e .odp no leitor | Testado em unidade com um arquivo gravado pelo python-pptx e o mesmo convertido pelo LibreOffice 26.8 (o painel mostra o mesmo nos dois), variações montadas e arquivos corrompidos; no SEI falso (extensão real, nada pedido para fora) e, só o .pptx, na auditoria de acessibilidade. O desenho foi comparado, à mão, com o do LibreOffice. Não aparecem: animação, transição, vídeo, som, sombra, comentário, gráfico e objeto incorporado (os dois últimos viram um quadro com aviso). Sem a fonte do arquivo no computador, a quebra das linhas muda. **Precisa de SEI real**: o nome do ícone no SEI 5 é suposto (`powerpoint`, `ppt`, `pptx`, `pps`, `ppsx`, `impress`, `odp`, `apresentacao`; com outro, abre por "Abrir no painel"); conferir arquivos gravados pelo PowerPoint (nenhum foi testado), com o modelo do órgão. |
| Teclado: Ctrl+K, /, j/k, Enter, x, 1/2/3, [ ], f, a, s, n, i, p, ?, Esc, Alt+Shift+M | Testado em parte (e2e cobre Ctrl+K, j, Enter, f, s, n, i, p, Esc, Alt+Shift+M). Atalhos configuráveis: troca de tecla, conflito, Esc e "restaurar padrão" testados (unidade e demonstração); teclados com tecla morta e leitor de tela real não conferidos. |
| Filtros e ordem por visão | Testado (unidade e demonstração, inclusive o que fica no `chrome.storage`) |
| Notas locais | Testado (unidade e demonstração, inclusive recarregar). Limite de 1000 notas só em unidade. Sem usuário identificado, ficam desligadas (unidade). **Precisa de SEI real**: o usuário vem do `title` de `#lnkUsuarioSistema` ("Nome (login/órgão)"), visto só na captura do SEI 4.1; no SEI 5, o diagnóstico diz "Usuário identificado: sim/não" (passo 1 do roteiro). |
| Backup das notas, favoritos e preferências em arquivo | Testado em unidade e no SEI falso (extensão real: baixar, apagar, escolher o arquivo, conferir e restaurar, sem requisição). Na demonstração, os favoritos não entram (vivem em memória). Pastas, etiquetas, prazos e lembretes do módulo Favoritos não entram. **Precisa de SEI real**: conferir o download e a volta em outro navegador (o login tem de ser lido igual nos dois). |
| Exportar a lista para .xlsx | Testado em unidade (lido de volta pelo leitor do painel; 12.000 linhas) e na demonstração; o arquivo foi aberto, à mão, com o openpyxl e o LibreOffice. **Falta conferir**: no Excel, e com a lista de um SEI real. |
| Roteiro de teste em Configurações | Testado (unidade: mesmos passos do documento, marcações e diagnóstico; demonstração: marcar, recarregar, limpar) |
| Acessibilidade automática (axe-core) | Testado: 29 telas, dois temas, zero violações. Leitor de tela real não conferido. |
| Novos desde a última visita | Testado (unidade e demonstração). **Precisa de SEI real**: depende do id da unidade em `lerContexto` (sem ele, fica desligado); várias abas na mesma unidade: a última gravação vence, como na grade. |
| Prévia do documento ao passar o mouse | Cartão com dados em memória testado (demonstração); trecho do conteúdo testado no SEI falso (zero leitura com a preferência desligada, uma com ela ligada). **Precisa de SEI real**: documentos grandes, páginas que não são HTML e se ler o documento registra acesso no SEI 5. |
| Ações: anotação, andamento, atribuir, acompanhamento, marcador | Prévia e gravação testadas com as telas reais anonimizadas do **SEI 4.1** (unidade: campos do POST conferidos; SEI falso: zero POST na prévia, um na confirmação) e na demonstração. **SEI 5.0.4: anotação gravada e validada pelo usuário.** Acompanhamento em processo que já tinha um: a lista de grupos falhava (o SEI mostra a lista, não o formulário); corrigido seguindo o link "Alterar" da própria tela (teste com a tela real da lista, SEI 4.1), falta reconferir no SEI 5. Demais: **precisam de SEI real**. |
| Ações: enviar | Tela real do SEI 4.1 servida, mas **sem captura do autocompletar de unidades** (`unidade_auto_completar_envio_processo`): nem a prévia foi testada fora da demonstração. **Precisa de SEI real.** |
| Ações: concluir e reabrir | Prévia testada (unidade). **Gravação sem captura** (tela de Concluir Processo, `procedimento_reabrir`); "reabrir disponível" testado só com variação sintética da árvore. A prévia de concluir não abre o formulário: ela pode dar certo e a gravação falhar. **Precisa de SEI real.** |
| Ações: candidatas do envio como botões | Testado em unidade (formato do erro de `resolverUnidade` do `sei-nucleo`) e na demonstração. **Precisa de SEI real**: depende do autocompletar de unidades, sem captura (ver "enviar"). |
| Cor do marcador nas opções e na linha | Testado com a tela real anonimizada do **SEI 4.1** (`lerOpcoesMarcador`) e com uma linha real da caixa (mesma cor que a grade lê). **Precisa de SEI real**: os nomes de ícone do SEI 5. |
| Incluir documento (tipo, descrição, nome na árvore, número, nível, hipótese, modelo) | Escolha do tipo testada com a tela real do **SEI 4.1** (unidade e SEI falso: zero POST de cadastro na prévia, um na confirmação). **A tela de cadastro do SEI falso é aproximada** (feita a partir de `despacho_alterar.html`; não há captura real de `documento_cadastrar`). A lista de hipóteses legais vem da tela real de alteração do processo, e a hipótese é casada pelo nome no formulário do documento: se o SEI 5 usar outra lista ali, o cadastro recusa (nada é gravado). **Precisa de SEI real**: campos e validações do cadastro no SEI 5, documento modelo, resposta de sucesso. |
| Gerar PDF dos documentos escolhidos | Tela "Gerar Arquivo PDF do Processo" testada no `sei-nucleo` com a tela real do SEI 4.1 e no SEI falso (zero requisição ao marcar, um POST de geração no clique, download pelo link do SEI). **A lupa `documento_selecionar` do SEI falso é sintética** e o `exibir_arquivo` devolve um PDF fictício. O modo só aparece quando a árvore tem o link "Gerar PDF" do processo (mesma regra do `sei-nucleo`; unidade). **Precisa de SEI real**: lupa e paginação do SEI 5, o que o SEI deixa de fora, nome e tempo de geração de processos grandes. |
| Assinar e editar documento | **Não existem** no SEI Pro Max: "Abrir no SEI" |
| Tela estreita (< 760 px) | Navegação só com ícones; o painel sobrepõe a lista abaixo de 1.100 px |
