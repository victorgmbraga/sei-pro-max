# SEI Pro Max: roteiro

Estado em 10/12/2026. "Testado" significa coberto por teste automatizado. Num SEI real, a leitura foi validada num
SEI 5.0.4 (ver [COMPATIBILITY](COMPATIBILITY.md)); as ações de escrita, só a anotação. O que falta conferir lá está, em
ordem de risco, no [roteiro de teste](ROTEIRO-SEI5.md).

## Fase 0 — diagnóstico e base ✅

- [x] Auditoria do repositório e classificação: [ARCHITECTURE](ARCHITECTURE.md) §1
- [x] Ambiente: `npm install` e testes em todos os módulos TS; linha de base registrada (falhas pré-existentes documentadas)
- [x] Build original reproduzido; diferenças de rebuild não reprodutíveis (`pdf.worker.js`, `sei-nucleo.js`) mantidas fora dos commits
- [x] Remoto `upstream` com push desligado; procedimento de atualização: [UPSTREAM](UPSTREAM.md)
- [x] Extensão MV3 independente (09/12/2026): o pacote leva só o SEI Pro Max (permissão `storage`, um content script)
  e o repositório, só o subconjunto do upstream que ele usa

## Fase 1 — MVP (leitura) ✅ com pendências de validação

- [x] Identidade "SEI Pro Max", sempre ativo (abre sozinho no Controle de Processos), botão e Alt+Shift+M
- [x] Ícone da aba do SEI Pro Max enquanto o workspace está aberto; o do SEI volta na interface original (14/12/2026)
- [x] Três colunas redimensionáveis, recolher navegação, tela estreita
- [x] Lista real da caixa (SEI 4.1 e 5, telas anonimizadas), carga progressiva, virtualização
- [x] Busca instantânea com operadores, filtros rápidos, facetas, ordenação, agrupamento, seleção múltipla
- [x] Visões: visão geral, recebidos, gerados, atribuídos a mim, pendências, prazos, favoritos, histórico, pesquisa,
  acompanhamento especial (todas as páginas da tela do SEI, com grupo e observação)
- [x] Painel: documentos da árvore, leitor (HTML com `sandbox`, PDF), tramitações, detalhes, relacionados, abas internas
- [x] Temas claro, escuro e automático, densidade, preferências por instância e usuário
- [x] Documentos gerados no SEI no tema escuro, no leitor (14/12/2026; falta conferir com documentos reais do SEI 5)
- [x] Planilhas (.xlsx, .ods), documentos de texto (.docx, .odt) e apresentações (.pptx, .odp) no leitor (17/12/2026; falta conferir com arquivos num SEI 5 real)
- [x] Volta à interface original (botão, atalho, "Abrir no SEI")
- [x] Demonstração com dados fictícios (`html/area-trabalho-demo.html`)
- [x] Pacote instalável descompactado (`npm run empacotar`)
- [x] Testes no CI a cada push: tipos, unidade e ponta a ponta (extensão real no Chromium, também a do pacote), com
  auditoria de acessibilidade (axe-core) nos dois temas
- [x] Diagnóstico sem dado processual (Configurações → Copiar diagnóstico)
- [x] Desempenho medido até 12.000 processos (o teto da carga), com teste no CI (10/12/2026)
- [x] Autoteste de leitura no roteiro: o bloco A (menos troca de unidade, sessão e interface original) roda sozinho no
  SEI real, sem gravar nada no SEI (11/12/2026)
- [ ] **Validar num SEI 5 real** (lista em [COMPATIBILITY](COMPATIBILITY.md)): lista, paginação, árvore, leitor e tramitações validados num SEI 5.0.4; autoteste do bloco A todo certo na build.37 (11/12/2026); faltam troca de unidade e sessão expirada (simuladas no SEI falso desde 10/12/2026)
- [ ] Depois do SEI 5: Firefox e SEI 4.x (fora do foco atual)

## Entrega 1 (07/12/2026) — processo em detalhes, só leitura ✅

- [x] Dados do processo (Consultar/Alterar Processo) na aba Detalhes e na tela cheia
- [x] Tela cheia do processo: árvore, leitor grande e dados; botão, atalho `f`, paleta, Esc
- [ ] Validar a tela Consultar/Alterar Processo do SEI 5 num SEI real

## Entrega 2 (07/12/2026) — ações do processo (escrita, com confirmação)

- [x] Contrato das ações e diálogo de confirmação "antes → depois" (prévia do `sei-nucleo` com `aplicar: false`)
- [x] Atribuir, marcadores, anotação, acompanhamento especial, andamento, enviar, concluir/reabrir
- [ ] Validar no SEI 5 real (formulários só testados com telas do SEI 4.1; enviar e concluir sem captura completa)
- [x] Incluir documento pelo fluxo nativo do SEI (Entrega 3; o texto continua no editor do SEI)
- [x] Unidades candidatas do envio como botões; cor do marcador recém-aplicado na linha (Entrega 3)

## Fase 2 — produtividade

Feito antecipadamente (leitura): quadro Kanban, abas internas, paleta de comandos, visão geral, filtros
salvos, atalhos.

Concluída em 08/12/2026 (testada na demonstração e no SEI falso; falta conferir num SEI real):

- [x] Favoritar/desfavoritar pelo SEI Pro Max (grava com o código do módulo Favoritos; tecla `s`)
- [x] Notas locais por processo (só no navegador, por instância e usuário, sem conteúdo de documento; tecla `n`)
- [x] Filtros persistentes por visão e ordem salva por visão (texto livre e dados do processo nunca gravados)
- [x] Atalhos configuráveis (Configurações → Atalhos de teclado)
- [x] Prévia rápida do documento ao passar o mouse (dados em memória; trecho do conteúdo só com a preferência ligada)
- [x] Contador de "novos desde a última visita" (visão geral, selo na navegação, marca na linha, "marcar todos como vistos")
- [x] Histórico grava os processos abertos no painel e na interface original (10/12/2026; antes vinha do módulo
  Histórico do SEI Pro, que saiu do pacote), no formato do módulo, com "Apagar o histórico" e liga/desliga nas
  Configurações
- [x] Backup das notas locais, dos favoritos e das preferências num arquivo, com conferência antes de restaurar
  (22/12/2026)
- [x] Exportar a lista filtrada para planilha .xlsx (22/12/2026)
- [ ] Validar no SEI 5 real: id da unidade no contexto (sem ele, "novos" fica desligado), convivência com o módulo
  Favoritos na mesma página, trecho de documentos reais grandes

## Entrega 3 (08/12/2026) — documentos e quadro

Testada na demonstração e no SEI falso; falta conferir num SEI real (ver [COMPATIBILITY](COMPATIBILITY.md)):

- [x] Gerar PDF dos documentos escolhidos ("Selecionar para PDF" na aba Documentos e na tela cheia; só por clique)
- [x] Incluir documento como ação do processo (tipo, descrição, nome na árvore, número, nível, hipótese, modelo), com
  prévia e confirmação; "nada foi gravado" só quando se sabe
- [x] Quadro deixa de ser só leitura: arrastar ou "Mover para…" abre a ação de marcador ou atribuir já preenchida
- [x] Candidatas do envio como botões; cor do marcador nas opções e na linha
- [ ] Capturas que faltam (SEI 5, anonimizadas): tela de cadastro do documento, lupa `documento_selecionar` do PDF,
  sugestões de unidade do envio e tela de Concluir Processo. Desde 10/12/2026 o script de captura lê a tela aberta
  dentro do processo sem requisição (`QUADRO`) e as sugestões de unidade (`TERMO_UNIDADE`). A resposta do cadastro do
  documento não tem como ser capturada pelo script (é a resposta de um POST de gravação): fica para o passo 13 do
  roteiro
- [x] Blocos de assinatura dentro do workspace: a lista (todas as páginas, só leitura), da captura do SEI 5.0.4
- [x] Documentos do bloco dentro do workspace (só leitura), da captura do SEI 5.0.4
- [x] Blocos de reunião e internos dentro do workspace, com os processos do bloco (só leitura). Internos: só a
  lista vazia é real
- [ ] Retorno programado, reabertura programada, processos sobrestados e controle de prazos: as capturas vieram
  vazias; falta captura com dados

## Fase 3 — escrita e telas secundárias

Pré-requisito: cada ação de escrita passa a usar o `sei-nucleo` com **confirmação explícita** e as confirmações
nativas preservadas. Nada de assinatura automatizada. O `sei-nucleo` já tem, com testes, anotação, andamento,
atribuição, acompanhamento especial, marcadores e envio (`dominio/acoesProcesso.ts`, `dominio/tramitacao.ts`).

- [x] Atribuir, marcadores, anotação, enviar, concluir (com confirmação): Entrega 2
- [x] Incluir documento (Entrega 3); editar continua abrindo o editor nativo
- [x] Blocos de assinatura dentro do workspace: lista e documentos do bloco, só leitura. Assinar continua só no SEI
- [ ] Telas administrativas, ferramentas de documento (comparador) integradas; PDF do processo feito na Entrega 3

Fora do escopo: IA e integrações com servidores externos ([AGENTS](../AGENTS.md), regra 4: nada sai do navegador).
Voltar a elas exigiria rever essa regra antes de qualquer código.
