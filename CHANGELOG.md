# Changelog

Mudanças deste fork. O histórico do SEI Pro original está nas releases do upstream.

## Não publicado

### Alterado
- Corrigido: ao abrir a paleta (Ctrl+K), quem digitasse na mesma hora podia acionar o botão que estava em foco antes; o
  campo agora recebe o foco junto com a abertura (a ajuda também).
- **"Abrir no SEI" abre o processo em outra aba do navegador**, e o workspace continua como está. O botão "Nova aba" saiu:
  os dois viraram um só. Vale para o cabeçalho do painel, os avisos dele e o fim das ações, e também
  para blocos (inclusive o número do bloco e "Assinar no SEI"), acompanhamento especial e pesquisa avançada.
- **Sincronização seletiva com o upstream (`v3.9.8` / `331c16c0`):** atualizados os arquivos mantidos de `sei-nucleo`
  e `grade-controle/src/leitura/linha.ts` (mantendo `sei-nucleo/src/sessao/http.ts` sem o XHR de upload externo, que
  não é usado no SEI Pro Max). Principais efeitos no fork:
  - **Segurança no envio de processo (`resolverUnidade`):** uma sigla sem casamento exato que retorne 1 único resultado
    parecido no autocompletar do SEI não é mais aceita silenciosamente — agora cai na lista de unidades candidatas para
    escolha explícita do usuário.
  - **Pesquisa rápida com "Abrir no SEI" e "Nova aba":** `fonteSei.localizar` agora aproveita `Localizado.linkProcesso`
    (validado com `linkMesmaOrigem`), dando link assinado também a processos encontrados fora da caixa (inclusive
    sigilosos).
  - **Leitura da caixa mais resiliente:** `sei-nucleo/src/dominio/caixa.ts` localiza a coluna de atribuição pelo link
    (ignorando colunas extras como `td.prazoBoxDisplay`) e `grade-controle/src/leitura/linha.ts` lê `data-spro-grupo`.
  - **Fixtures reais do SEI 5:** trazidas `sei5/arvore_processo.html`, `sei5/documento_externo_escolher.html` e
    `sei5/documento_externo_receber.html` do upstream, cobertas por testes de unidade e pelo SEI falso (`/sei5/`) no e2e.
  - Atualizados os dois links de `CREDITOS.md` que apontavam para arquivos legados removidos no upstream.
- O projeto passa a se chamar **SEI Pro Max** (antes "SEI Modern"). O módulo foi de `sei-modern/` para
  `area-trabalho/`; os arquivos gerados agora são `js/init_area_trabalho.js`, `js/area-trabalho/` e
  `html/area-trabalho-demo.html`. As preferências mudaram de chave (`seipromax/...`): as gravadas com o nome antigo
  não são migradas.
- **Sempre ativo**: a opção do SEI Pro que ligava e desligava a área de trabalho saiu. Ela abre sozinha no Controle de
  Processos. O botão "Interface original" (ou Alt+Shift+M) continua levando à tela nativa, e essa escolha fica
  lembrada até a pessoa reabrir a área de trabalho. Em Configurações, "Abrir automaticamente" desliga a abertura
  sozinha.
- `opcoes-pagina` e `dist/html/options.js` voltam a ser idênticos aos do upstream.
- Foco em **SEI 5+ e navegadores Chromium**. Em Configurações, versões anteriores ao SEI 5 aparecem como "não
  suportada"; SEI 4.x e Firefox ficam para depois.
- Copiar sem área de transferência (página sem HTTPS) mostra o aviso de falha em vez de lançar exceção.
- Corrigido: **"Acompanhamento especial" não mostrava nenhum processo no SEI real**. A visão filtrava a caixa por um
  campo que só a demonstração preenchia (a linha do Controle não diz se o processo está em acompanhamento). Agora
  ela lista **todas as páginas da tela de Acompanhamento Especial do SEI** (só ao abrir a visão: um GET do link do
  menu e o POST de "próxima página" para cada uma das outras, duas por vez; a lista aparece na primeira e cresce), com
  uma coluna "Acompanhamento" (grupo e observação, também no painel e na dica do ícone) e o total que o SEI informa na
  navegação. O SEI lembra a última página vista; no fim, o SEI volta à página em que estava. Página que falha deixa a
  lista incompleta, com aviso, "Ler de novo" e "Ver todos no SEI"; sair da visão no meio interrompe. Lido de quatro
  telas reais anonimizadas do SEI 5.0.4 (páginas 1, 2, 3 e 14 de 14).
- **Blocos de assinatura dentro do SEI Pro Max** (antes só abria a tela do SEI): a visão lista todas as páginas da
  tela de Blocos de Assinatura do SEI (só ao abrir a visão, do mesmo jeito que o acompanhamento especial), com
  número, estado, descrição, unidade geradora, unidades a quem foi disponibilizado e grupo, filtro por estado e por
  texto e o total na navegação. A seta de cada bloco mostra os documentos dele (número, tipo, processo, quem já
  assinou, anotações), lidos só ao abrir o bloco; o processo abre no painel, já no documento. Só leitura: o número e
  "Assinar no SEI" abrem o bloco no SEI, onde ficam assinar, disponibilizar e concluir. A tela do bloco foi lida de
  uma captura real anonimizada do SEI 5.0.4. Lido de três telas reais anonimizadas do SEI 5.0.4 (páginas 1, 2 e 7 de 7). A paginação das listas do SEI
  (`adaptadores/sei/paginas.ts`) passou a ser comum ao acompanhamento e aos blocos.
- **Blocos de reunião e blocos internos dentro do SEI Pro Max**, cada um na sua visão, do mesmo jeito que os de
  assinatura (todas as páginas, filtro por estado e por texto, total na navegação, só leitura). A seta mostra os
  processos do bloco; o processo abre no painel. Reunião lido de duas telas reais anonimizadas do SEI 5.0.4 (a lista
  e um bloco); dos internos, só a lista vazia é real (a lista com blocos é a mesma tela dos outros dois tipos).
  Retorno programado, reabertura programada, processos sobrestados e controle de prazos continuam abrindo a tela do
  SEI: as capturas vieram vazias.
- Script de captura (`anonimizar-tela.js`): mantém os rótulos do menu do SEI (antes "Blocos" e "Grupos" viravam
  "Texto NN") e a dica fixa "Assinatura" do ícone de cada assinatura.
- Script de captura: **várias telas de uma vez** (`TELAS`, as ações dos itens do menu). Lê cada tela pelo link do
  próprio menu, só por GET (e as páginas, com `PAGINAS`); nas listas de blocos abre também um bloco com dois itens
  ou mais; um arquivo por tela, todos com os mesmos fictícios; o que faltou sai como aviso no console.
- **Limpeza e enxugamento do SEI Pro Max (sem alterar o upstream):** removidos os resíduos de visões `nativo`
  (`VISOES_NATIVAS`), `visaoDoBloco`, `linkDaExtensao`, `.sm-termos`, `.sm-nav-item .externo`, `--sm-e-1` e o ícone
  `esquerda`; unificados o hook de menu suspenso (`useMenuSuspenso`), os avisos de paginação (`AvisoPaginacao`), a
  leitura de telas paginadas em `fonteSei.ts`/`paginas.ts` e o carregamento/cancelamento em `workspace.ts` (com
  `encerrar()` passando a abortar também leituras paginadas em curso). O build (`build.mjs`) passa a minificar o CSS
  embutido, e o pacote gerado por `empacotar.mjs` deixa de incluir formatos legados de webfonts (`.svg`, `.eot`,
  `.ttf`, `.woff`, mantendo `.woff2` e limpando `web_accessible_resources`), ícones de outros órgãos (`antt`, `antaq`,
  `cfq`, `conab`) e os arquivos da página de demonstração (46,7 MB → 29,4 MB descompactado; ~10,4 MB no `.zip`).
- **Enxugamento do repositório (Nível 3):** removidos do fork o site Jekyll e suas mídias/exemplos (`img/`, `pages/`,
  `_includes/`, `_layouts/`, `_data/`, `_og/`, `assets/`, `skills-exemplo/`, `fluxos-exemplo/`, `bibliotecas/`,
  `index.html`, `_config.yml`, `funcionalidades.json`, `.github/workflows/pages.yml`), planos/specs históricos do
  upstream (`docs/superpowers/`, `docs/base-conhecimento/`), os 24 módulos TS/PHP não importados pelo `area-trabalho/`,
  17 fixtures órfãs em `sei-nucleo/tests/fixtures/sei41/` e a ponte `sei-nucleo/src/privacidade/anonimizar.ts` (que
  dependia de `ferramentas-pdf`). Mantidos `area-trabalho/`, os 7 módulos upstream importados, `dist/` e as licenças/créditos.
  `README.md`, `CREDITOS.md`, `AGENTS.md` e `docs/UPSTREAM.md` atualizados.
- **Extensão MV3 independente (Nível 4):** `dist/` passa a empacotar exclusivamente o SEI Pro Max — `manifest.json`
  mínimo (versão `0.1.0`, mantendo a mesma chave pública `key` e ID fixo `gamaejbebmlndaipifbmgedlmceoalki`, apenas
  `permissions: ["storage"]`, 1 content script `js/init_area_trabalho.js`, sem `background.js`, `sidePanel`, `alarms`,
  `web_accessible_resources` nem os 36 scripts/bibliotecas legadas do SEI Pro Lab). Os 7 diretórios upstream foram
  enxugados para os exatos 64 arquivos TS + 35 fixtures usados pelo `area-trabalho/` (único `package.json` e
  `tsconfig.json` do repositório), removendo também `PRIVACY_POLICY.md`, `docs/mapa-do-legado.md` e
  `docs/bibliotecas-terceiros.md`. Resultado: pacote `.zip` caiu para ~147 KB (~450 KB descompactado) e repositório
  para ~5 MB no working tree.
- Cabeçalho da tabela: títulos de coluna estreita cortam em vez de sobrepor o da coluna ao lado.
- Corrigido (build.15): a marca de seleção da lista compacta usava a mesma classe do logo do cabeçalho, que ficou
  espremido numa caixa de 14 px, sem o nome "SEI Pro Max". O e2e da demonstração passou a conferir o logo.
- Textos revisados: aspas tipográficas, mensagens iguais para o mesmo erro (incluir documento no SEI e na
  demonstração), aviso de Privacidade em Configurações atualizado com o que é guardado e com as ações de escrita.

### Adicionado
- **PDF integrado ao leitor**: abre sem a barra de ferramentas do navegador e na largura do painel. O botão
  "Ferramentas do PDF", no cabeçalho do leitor, mostra a barra (número da página, miniaturas, girar, imprimir, baixar);
  a escolha fica guardada e também está em Configurações → Aparência. Mostrar ou esconder reabre o PDF do começo.
- **Apresentações .pptx e .odp no leitor** (painel e tela cheia): os slides um abaixo do outro, com fundo, formas, texto,
  listas, tabelas e imagens no lugar em que estão no arquivo, herdando o modelo (mestre, leiaute e tema), e as anotações
  do apresentador recolhidas embaixo de cada um. As cores são as do arquivo nos dois temas. Slide oculto não aparece, mas é
  contado. Só leitura, lido no próprio navegador, sem biblioteca externa. Animação, transição, vídeo, som, sombra e
  comentário não aparecem; gráfico e objeto incorporado viram um quadro "só no arquivo original"; forma rara pode
  sair como retângulo. `.ppt`, `.fodp` e arquivo com senha só baixando.
- **Planilhas .ods e documentos .odt no leitor** (LibreOffice), com a mesma apresentação e os mesmos limites do .xlsx e do
  .docx. Na planilha, os valores saem com o formato em que o arquivo foi salvo. Desenho do LibreOffice (.odg),
  `.fods`, `.fodt` e arquivo com senha só baixando.
- **Documentos .docx no leitor** (painel e tela cheia): títulos, listas numeradas, alinhamento, negrito e afins, cores,
  tabelas com mesclas, imagens, notas, cabeçalho e rodapé. O texto corre na largura do painel, sem a paginação do Word;
  acompanha o tema escuro pelo botão da lua. Só leitura, lido no próprio navegador, sem biblioteca externa. Alterações
  controladas aparecem como aceitas; comentários, formas, equações formatadas e imagens EMF/WMF não aparecem; `.doc`
  e arquivo com senha só baixando. O painel descobre pelo conteúdo o que é o anexo: o botão para
  anexo que o SEI não identifica passa a ser "Abrir no painel".
- **Planilhas .xlsx no leitor** (painel e tela cheia): abas, formato de número e data em português, negrito, itálico,
  alinhamento, cor de fundo, mesclas e largura das colunas, nos dois temas. Só leitura, sem recalcular fórmulas (valor
  guardado no arquivo; a fórmula aparece na dica). Lida no próprio navegador, sem biblioteca externa. Limites: 25 MB,
  5.000 linhas e 200 colunas por aba; imagens, gráficos, formatação condicional e cor da letra não aparecem; `.xls`,
  `.xlsb`, `.ods` e arquivo com senha só baixando. Anexo que o SEI não identifica ganha o botão "Abrir no
  painel".
- **Baixar anexos sem visualização**: planilha, vídeo e .zip tinham "o SEI não oferece a visualização", sem link. O
  painel agora usa o link que o SEI põe no texto do documento na árvore.
- **Autoteste de leitura** (Configurações → Roteiro de teste no SEI 5 → "Testar a leitura"): roda no navegador de
  quem testa as conferências do bloco A que não pedem sair da página. Confere usuário, unidade, caixa, links e novos
  (passo 1); árvore, documentos, ações, tramitações e detalhes do processo **que a pessoa abriu no painel** (2); põe e
  tira a estrela e confere o Histórico (parte do 3); grava, relê do armazenamento e apaga uma nota local (4); lê o
  trecho de um documento HTML (5). Nada é gravado no SEI; a estrela e a nota que a pessoa já tinha ficam como estão;
  sem processo aberto, ou com sigiloso, as conferências do processo ficam pendentes (o autoteste não escolhe processo:
  abrir registra a visualização no SEI). Marca os passos 1, 2, 4 e 5 do roteiro e o diagnóstico leva o resultado (só
  ids, resultados e códigos). Os passos 6, 7 e a parte do 3 na interface original continuam à mão.
- Teste de **desempenho com caixa grande** (`tests/e2e/desempenho.spec.ts`, no CI com 5.000 processos): mede cada
  interação e as travas da tela. Com 12.000 processos (o teto da carga do SEI), a maior trava foi de 0,34 s, ao abrir
  a caixa; com a caixa chegando de 100 em 100, como no SEI, 0,1 s. A demonstração aceita `?n=` até 12.000 e
  `&lote=&espera=` para simular as páginas do SEI. O quadro passa a desenhar de início cerca de 600 cartões,
  divididos entre as colunas (com dezenas de colunas, 60 por coluna travava a tela); "Mostrar mais" continua.
- Testes de ponta a ponta da **sessão do SEI encerrada** e da **troca de unidade** no SEI falso, que agora simula as
  duas coisas. Corrigido o que eles acharam: com a sessão encerrada, o leitor mostrava a tela de login do SEI dentro
  do painel e o aviso da sessão não aparecia; agora o painel mostra "Sessão do SEI encerrada" e liga o aviso com
  "Voltar e entrar".
- **Histórico volta a registrar os processos abertos.** Desde que o SEI Pro Max virou extensão independente, o
  módulo Histórico do SEI Pro (que gravava as visitas) não vinha mais no pacote, e a visão Histórico só mostrava o que
  já estava gravado. Agora o próprio SEI Pro Max grava cada processo aberto no painel, no momento em que lê a árvore,
  com o código do módulo e nas mesmas chaves (o histórico antigo continua): número, tipo, especificação da linha,
  nível, unidade e quando. O processo aberto na interface original também entra, lido da árvore que o SEI já carregou
  na tela do processo. Sem requisição a mais; sigiloso não entra; sem usuário identificado, desligado; até 1.000
  processos. Na própria visão, a lista não se reordena ao abrir um processo; é relida ao voltar a ela. Configurações →
  Histórico: "Registrar os processos que abro" e "Apagar o histórico".
- Script de captura (`anonimizar-tela.js`): `QUADRO = true` lê a tela aberta dentro do processo na interface original
  (cadastro do documento depois de escolher o tipo, Concluir Processo, Enviar Processo, Gerar PDF) direto do quadro,
  sem nenhuma requisição, deixando a árvore e a moldura de fora. Com ele, `TERMO_UNIDADE` salva as sugestões do campo
  Unidades do Enviar Processo (`unidade_auto_completar_envio_processo.xml`, um POST de leitura com os campos do
  `sei-nucleo`). Unidades no formato "SIGLA - Nome" viram "SIGLA NN - Unidade NN", com o separador que o `sei-nucleo`
  usa. Meses e dias da semana do calendário do Retorno Programado ficam (antes viravam "Texto NN").
- **Script de captura anonimizada** (`area-trabalho/scripts/anonimizar-tela.js`), para colar no console do SEI:
  relê a tela aberta, troca os dados por fictícios (hashes, números de processo, e-mails, endereço, login, nomes,
  unidade, grupos, observações, dicas, campos), salva `<acao>.html` e lista o que ficou para conferir antes de enviar.
  Em listas com páginas, `PAGINAS = [0, 1, 'ultima']` lê também a 2ª e a última pelo mesmo POST do clique em "próxima
  página" (só leitura; o mesmo dado vira o mesmo fictício em todos os arquivos; se o SEI devolver outra página, nada é
  salvo; no fim, o SEI volta à página em que estava, e o arquivo da tela relida leva o número da página que o SEI
  devolveu). Mantém os valores que o SEI escreve nas células, como o estado do bloco. Testado no Chromium com telas fictícias e com as telas do SEI 4.1 e 5.0.4 (`tests/e2e/anonimizar-tela.spec.ts`). Primeira
  captura feita com ele: `sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html`.
- **Ícone próprio** (duas setas para cima, no índigo do SEI Pro Max) no pacote instalável, na barra do navegador e na
  página de extensões, e no logo do cabeçalho, que deixa de ser um "S". Versões de 16 e 32 px desenhadas para ficarem
  nítidas. O `dist/` mantém o ícone do SEI Pro Lab.
- **Antes dos testes no SEI 5 (08/12/2026)**:
  - **Roteiro de teste dentro da extensão** (Configurações → Roteiro de teste no SEI 5): os 17 passos do
    [ROTEIRO-SEI5](docs/ROTEIRO-SEI5.md), cada um com "Certo", "Errado" ou "Não fiz". As marcações ficam nas
    preferências deste navegador ("Restaurar padrões" não as apaga; "Limpar marcações" sim) e o diagnóstico leva só o
    número de cada passo e a marcação.
  - Diagnóstico diz se o usuário e a unidade foram identificados na tela (só "sim"/"não").
  - **Auditoria de acessibilidade automática** (axe-core, WCAG 2.2 AA e boas práticas) em 27 telas, nos temas claro e
    escuro, a cada push (`tests/e2e/acessibilidade.spec.ts`). Correções: contraste do aviso de erro (2,28:1 → 4,5:1 ou
    mais), região rolável das tramitações alcançável pelo teclado, caixa de seleção da lista compacta que ficava
    dentro de uma opção do `listbox`, cabeçalhos de diálogo e de coluna do quadro que viravam marcos da página, `h1` em
    Pesquisa e Configurações, nomes acessíveis que não diziam o que o botão faz.
- **Revisão de segurança (08/12/2026)**, ver [SECURITY](docs/SECURITY.md):
  - Toda requisição do painel ao SEI passa por `fetchSoDaOrigem`: um formulário ou link que aponte para outro
    servidor é recusado antes de sair (o `sei-nucleo` segue o `action` do formulário como vem).
  - **Notas locais desligadas quando o usuário não é identificado** na tela: antes, iam para uma área comum a quem
    usasse o mesmo navegador naquele SEI. O painel e Configurações explicam o motivo.
- **Entrega 3 (documentos e quadro)**:
  - **Gerar PDF dos documentos escolhidos** ("Selecionar para PDF" na aba Documentos e na tela cheia, e na paleta):
    marcar não faz requisição; "Gerar PDF (N)" pede o arquivo ao SEI só no clique, cancelável; "Baixar PDF" e "Abrir
    em nova aba" usam o link que o SEI entregou; o que ficou de fora é listado.
  - **Incluir documento** no menu "Ações": tipo (com filtro), descrição, nome na árvore, número, nível e hipótese,
    documento modelo. Prévia sem criar nada; grava só no clique em confirmar. O texto continua no editor do SEI.
    Quando se sabe que nada foi gravado, a tela diz isso e volta ao formulário.
  - **Quadro sem ser só leitura**: arrastar um cartão para outra coluna (por marcador ou responsável) ou "Mover
    para…" (botão, menu de contexto, Shift+F10) abre a ação já preenchida. Soltar não grava.
  - **Unidades candidatas do envio** como botões no erro da prévia.
  - **Cor do marcador** nas opções do formulário e no marcador recém-aplicado na linha.
  - O aviso "Para assinar ou incluir documentos…" do painel passa a falar só de assinar.
  - Atalhos `i` (incluir documento) e `p` (selecionar para PDF), configuráveis; só abrem o formulário ou o modo.
  - Diagnóstico: ações que a árvore oferece (por tipo, e o PDF), tamanho das listas dos formulários (marcadores com
    cor) e candidatas do envio, só como contagem.
  - Correções da revisão: "Selecionar para PDF" só aparece quando o SEI oferece o PDF do processo; mover no quadro
    não abre o diálogo depois de a pessoa ter aberto outro processo; mover para "Sem responsável" marca "Remover
    atribuição" sem esperar a lista de pessoas.
- **Fase 2 (produtividade)**:
  - **Filtros e ordem por visão**: cada visão lembra seus filtros, ordem e agrupamento. Só os filtros de operador
    com vocabulário da unidade são gravados; texto livre e dados do processo valem só na sessão.
  - **Atalhos configuráveis** em Configurações → Atalhos de teclado (Ctrl+K, Alt+Shift+M e Esc continuam fixos).
    Letras passam a valer sem caixa (Shift+J = J).
  - **Notas locais por processo**, só neste navegador (aba Detalhes, tecla `n`), com indicador na lista.
  - **Favoritar/desfavoritar** pelo SEI Pro Max (estrela no cabeçalho, tecla `s`, "Favoritar selecionados"), gravando
    nos Favoritos do SEI Pro com o código do próprio módulo.
  - **Novos desde a última visita**: contador na visão geral, selo na navegação, marca na linha, filtro `novo:visita`
    e "Marcar todos como vistos"; coluna opcional "Na caixa".
  - **Prévia do documento** ao passar o mouse ou focar: dados já carregados; o trecho do conteúdo só com a preferência
    ligada (desligada por padrão).
- **Ações do processo** (Entrega 2): anotação, atualizar andamento, atribuir, acompanhamento especial, marcador,
  enviar, concluir e reabrir, pelo botão "Ações" (ou tecla `a`) do processo aberto e pela paleta. Cada ação mostra
  antes a **prévia** calculada pelo SEI ("antes → depois", sem gravar nada) e só grava com um clique em "Confirmar e
  gravar no SEI". O menu só mostra o que o SEI oferece no processo; sigiloso não tem ações. Testado com telas do
  SEI 4.1; no SEI 5 ainda precisa de validação.
- Diagnóstico conta as ações por tipo, etapa e resultado (sem o que foi escrito).
- **Dados do processo** (tela Consultar/Alterar Processo do SEI: tipo, especificação, assuntos, interessados,
  observações desta e de outras unidades, nível, hipótese, autuação) na aba Detalhes, lidos só quando a aba ou a tela
  cheia são exibidas. Sigiloso não é lido.
- **Tela cheia do processo**: árvore e tramitações, leitor grande e dados do processo lado a lado (gaveta abaixo de
  1.100 px). Botão no cabeçalho do painel, tecla `f`, paleta de comandos; Esc sai. Fechar o documento não sai da tela
  cheia, e o foco volta ao documento na lista.
- Diagnóstico com a linha "Dados do processo" (estados e contagens).
- Diagnóstico com um resumo das leituras desde que a página do SEI abriu (detalhe, tramitações, dados do processo e
  campos presentes), que continua depois de fechar o painel. Só contagens e códigos.
- **ID fixo** da extensão (`gamaejbebmlndaipifbmgedlmceoalki`): chave pública no `dist/manifest.json`. Ao atualizar, remova a cópia
  antiga uma vez e carregue de novo (o ID muda: as
  preferências do SEI Pro Max e as opções do SEI Pro, guardadas por extensão, voltam ao padrão).
- **Diagnóstico** em Configurações: "Copiar diagnóstico" e "Ver o texto", com versões, estruturas da tela,
  contagens e códigos das últimas falhas, sem dado processual, nomes, unidade ou endereço do SEI.
- GitHub Actions (`.github/workflows/sei-pro-max.yml`): a cada push no `main`, tipos, testes de unidade, build (falha se
  o `dist/` versionado não for o que o código gera), testes de ponta a ponta em `dist/` e no pacote, e um release
  (pré-lançamento) `v<versão>-build.<n>` com o `.zip`.
- `area-trabalho/package-lock.json` passa a ser versionado (a raiz ignora lockfiles), para o CI usar as mesmas versões.

## SEI Pro Max 0.1.0 — não publicado (07/12/2026)

Primeira versão experimental do SEI Pro Max, sobre o SEI Pro Lab 3.9.7. Só leitura.

### Adicionado
- `area-trabalho/`: área de trabalho em três colunas sobre o SEI (Preact em Shadow DOM), ativada pela opção
  "SEI Modern (experimental)" (desligada de fábrica), pelo botão flutuante ou por Alt+Shift+M.
- Visões: visão geral, recebidos, gerados, atribuídos a mim, pendências, prazos, acompanhamento especial, favoritos,
  histórico (só leitura), pesquisa (localizar pelo número) e atalhos para blocos de assinatura na tela nativa.
- Lista virtualizada (tabela, lista compacta e quadro só leitura), com:
  - busca instantânea com operadores, filtros rápidos, facetas e filtros salvos;
  - agrupamento, ordenação e seleção múltipla.
- Painel com:
  - documentos da árvore e leitor integrado (HTML em quadro sem scripts, PDF no leitor do navegador);
  - tramitações, detalhes, relacionados e abas internas.
- Temas claro, escuro e automático; densidade; larguras redimensionáveis; preferências por instância do SEI e usuário.
- Demonstração com dados fictícios (`html/area-trabalho-demo.html`).
- SEI falso para testes (`npm run sei-falso`) e testes:
  - 55 de unidade;
  - 7 de ponta a ponta com a extensão real no Chromium.
- Empacotamento descompactado (`npm run empacotar`).
- Documentação: `AGENTS.md`, `docs/ARCHITECTURE.md`, `ROADMAP.md`, `SECURITY.md`, `COMPATIBILITY.md`,
  `DESIGN_SYSTEM.md` e `UPSTREAM.md`.

### Alterado (fora de `area-trabalho/`, aditivo)
- `dist/manifest.json`: content script `js/init_area_trabalho.js` (sem permissão nova).
- `opcoes-pagina`: opção `seimodern` (só no Lab) e contagens dos testes de paridade.

### Limitações conhecidas
- Não validado num SEI real; árvore e documentos no SEI 5 sem tela real de teste; Firefox não testado.
- Escritas só pela interface original.
