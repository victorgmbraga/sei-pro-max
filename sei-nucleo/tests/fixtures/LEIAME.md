# Fixtures do sei-nucleo

`sei41/` traz telas reais do SEI SP Treinamento (4.1.5) e `sei5/` telas reais
do SEI 5, todas com hashes de sessão zerados. A primeira linha de cada arquivo
é `<!-- url: ... -->`, a URL de onde a tela veio.

## Captura do SEI MJ (5.0.4)

| Arquivo | Origem | Anonimização |
|---|---|---|
| `sei5/documento_alterar.html` | Tela `documento_alterar` de um Termo de Compromisso de Manutenção de Sigilo, capturada no SEI MJ de homologação (hmlsei.mj.gov.br, CK5), em 16/10/2026. Mantida em Latin-1, como o servidor entrega. | Todo hash de sessão de 64 hexadecimais virou 64 zeros; o login do usuário (`usuario.teste`, inclusive no prefixo do cookie `MJ_SEI_usuario_teste`) e o nome de pessoa no conteúdo (`Fulano de Tal`) foram trocados. Ids de unidade e de processo ficaram. |
| `sei5/editor_pmm505.html` | Tela `editor_montar` (CK5) de uma Minuta de Projeto de Lei Complementar recém-gerada (documento 10000001), salva no navegador em 17/11/2026 num SEI 5.0.5 municipal. É a primeira captura com a lista de estilos em `infra.estilo` (e não na raiz do `INFRA_EDITOR_CONFIG`). Convertida para UTF-8. | Hashes de 64 hexadecimais zerados; nome do autor dos comentários trocado por `Usuario Teste`; id da extensão no caminho `chrome-extension://` trocado por `x`; URL trocada por `sei.exemplo.gov.br`; número do processo zerado (`00.00.00000000/0000.00`); ids trocados (documento 10000001 e 10000002, processo 7000001, unidade 110000000); token do agente do SEI Pro zerado. |

## Captura do SEI 5.0.4 para o Acompanhamento Especial, 09/12/2026

| Arquivo | Origem | Anonimização |
|---|---|---|
| `sei5/acompanhamento_listar.html` | Tela `acompanhamento_listar` (menu "Acompanhamento Especial") de um SEI 5.0.4 em produção, salva pelo usuário com o script de console `area-trabalho/scripts/anonimizar-tela.js`. Primeira página da lista: "678 registros - 1 a 50", 14 grupos no filtro, ordem padrão do SEI (Processo, descendente). O script relê a tela por GET (como um F5), por isso não traz nada que as extensões acrescentam. | Feita pelo script, no navegador do usuário, e conferida de novo aqui: hashes de 64 hexadecimais zerados; endereço trocado por `sei.exemplo.gov.br`; números de processo trocados por `00000.0000NN/0000-00` (o mesmo número sempre vira o mesmo fictício); nomes, logins, unidade, grupos, observações, dicas dos processos e dos marcadores trocados por rótulos como `Grupo 01`, `Observação 01`, `Usuário 01` e `Texto 01`; prefixo do cookie trocado por `ORGAO_SEI_usuario_teste`. Ids internos (procedimento, acompanhamento, grupo, unidade) e datas ficaram. Os logins desse SEI parecem endereços de e-mail: a versão do script usada troca todo e-mail pelo mesmo endereço (a do repositório já dá um fictício por endereço), e por isso a coluna Usuário tem o mesmo login fictício (`Texto 10`) em todas as linhas (as dicas com o nome continuam distintas). A opção sem grupo do filtro (`value="null"`) virou `Grupo 12`; o mesmo texto original estava num alerta do script da tela, que ficou "Grupo 12 Acompanhamento selecionado.". O script grava em UTF-8 com a meta trocada para `utf-8`; aqui a meta voltou a `iso-8859-1`, como nas demais telas (o SEI falso serve em Latin-1). |
| `sei5/acompanhamento_listar_p1.html`, `acompanhamento_listar_p2.html`, `acompanhamento_listar_p13.html` | A mesma tela, salva pelo usuário em 09/12/2026 com o script no modo de páginas (`PAGINAS = [0, 1, 'ultima']`). **O GET do link do menu devolveu a 3ª página** (`hdnInfraPaginaAtual=2`, "101 a 150"): o SEI lembra a última página vista; é o `_p2`, com a URL do GET na primeira linha. O `_p1` e o `_p13` são as respostas ao POST do formulário `#frmAcompanhamentoLista` daquela tela com só `hdnInfraPaginaAtual` trocado (1 e 13; segunda linha `<!-- post: ... -->`), o mesmo POST do clique em "próxima página": 2ª página ("51 a 100") e última ("651 a 678", 28 linhas). Todas trazem a lista "Escolher Página" com as 14 páginas (0 a 13). Nenhum acompanhamento se repete entre a 1ª página (arquivo acima) e a 2ª e 3ª. | Mesma do arquivo acima, num só passe para os três arquivos: um dado vira o mesmo fictício nos três. Os fictícios recomeçam do 1, por isso coincidem com os do arquivo acima para processos diferentes (os ids internos não coincidem); o SEI falso dos e2e põe o prefixo `00099.` nos números destes três. Conferida aqui de novo: nenhum hash, endereço, e-mail ou número de processo real; textos novos em relação à 1ª página só a legenda, "Nenhum", "Primeira Página" e "Página Anterior". A meta voltou a `iso-8859-1`. |

## Captura do SEI 5.0.4 para os Blocos de Assinatura, 09/12/2026

| Arquivo | Origem | Anonimização |
|---|---|---|
| `sei5/bloco_assinatura_listar.html`, `bloco_assinatura_listar_p1.html`, `bloco_assinatura_listar_p6.html` | Tela `bloco_assinatura_listar` (menu "Blocos" → "Blocos de Assinatura") do mesmo SEI 5.0.4, salva pelo usuário com o script de console no modo de páginas (`PAGINAS = [0, 1, 'ultima']`), com o filtro de estado da tela como estava (Gerado, Disponibilizado, Recebido e Retornado marcados; Concluído não). O GET do link do menu devolveu a 1ª página ("311 registros - 1 a 50"); o `_p1` e o `_p6` são as respostas ao POST do formulário `#frmBlocoLista` com só `hdnInfraPaginaAtual` trocado: 2ª página ("51 a 100") e última ("301 a 311", 11 linhas). Tabela `#tblBlocos` com as colunas Número (link `rel_bloco_protocolo_listar` com `id_bloco`), Sinalizações, Atribuição, Estado, Geradora, Disponibilização (um `div.unidadeDisp` por unidade), Grupo, Descrição e Ações. As sinalizações só aparecem com o ícone desligado (`bloco_prioridade1`, `revisao1`, `comentario1`); a coluna Atribuição e o Grupo vieram vazios. | Feita pelo script, num só passe para os três arquivos, e conferida de novo aqui: hashes de 64 hexadecimais zerados; endereço trocado por `sei.exemplo.gov.br`; siglas e nomes de unidades, descrições, dicas e nomes trocados por rótulos como `Texto 04`, `Dica 01`, `Disponibilização 03` e `Descrição 71`; prefixo do cookie trocado por `ORGAO_SEI_usuario_teste`. Ficaram os ids e números dos blocos (o número do bloco é o id interno, sem dado processual), os estados (palavras do SEI) e as datas. A versão do script usada trocou também dois rótulos do menu, "Blocos" e "Grupos" (viraram `Texto 14` e `Texto 16`); aqui eles voltaram ao original, que se deduz dos ícones `menu/blocos.svg` e `menu/grupos.svg` e do botão `btnGrupoBlocoListar`, e o script do repositório passou a manter os rótulos do menu. A meta voltou a `iso-8859-1`. |

| `sei5/rel_bloco_assinatura_protocolo_listar.html` | Tela `rel_bloco_protocolo_listar` de um bloco de assinatura (o link do número na lista acima, bloco 910688), salva pelo usuário em 09/12/2026 com o script de console (modo de uma tela). Título "Documentos do Bloco de Assinatura 910688"; tabela `#tblProtocolosBlocos` com Seq., Processo (link `procedimento_trabalhar` com `id_procedimento` e `id_documento`), Documento (número SEI; abre o `bloco_navegar` numa janela por script), Tipo, Assinaturas (um `div.divItemCelula` por assinatura, com o ícone `tabela_item_celula.svg`), Anotações (separadas por `<br>`) e Ações; 5 documentos de um mesmo processo, todos com 2 a 5 assinaturas (não há documento sem assinatura na captura); sem páginas (`hdnInfraNroItens=5`). O nome difere do `rel_bloco_protocolo_listar.html` acima, que é de um bloco interno (sem a coluna Documento). | Feita pelo script e conferida de novo aqui: hashes de 64 hexadecimais zerados (o de 32, `hdnInfraHashCriterios`, é o hash dos critérios da tela, como nas outras capturas); endereço trocado; número do processo trocado por `00000.000001/0000-00`; quem assinou, tipos, anotações e dicas trocados por `Assinaturas NN`, `Tipo NN`, `Anotações NN` e `Dica NN`. Ficaram os ids (bloco, documento, processo) e os números SEI dos documentos. A versão do script usada trocou também a dica fixa do ícone de cada assinatura e, com ela, a palavra do título ("Documentos do Bloco de `Assinaturas 08` 910688"); aqui voltou a "Assinatura" (18 ocorrências): o título segue o padrão "Processos do Bloco Interno 41" da outra captura, e o script troca cada original sempre pelo mesmo fictício, por isso a dica é a mesma palavra. O script do repositório passou a manter essa dica. A meta voltou a `iso-8859-1`. |

## Captura do SEI 5.0.4 para os Blocos de Reunião e Internos, 09/12/2026

Salvas pelo usuário com o script de console no modo de várias telas (`TELAS`), cada uma pelo link do próprio menu e
só por GET. O mesmo lote trouxe Retorno Programado, Reabertura Programada, Processos Sobrestados e Controle de Prazos,
que não entraram aqui: na unidade, vieram todas vazias (ou só com o formulário de filtro), sem nada para ler.

| Arquivo | Origem | Anonimização |
|---|---|---|
| `sei5/bloco_reuniao_listar.html` | Tela `bloco_reuniao_listar` (menu "Blocos" → "Blocos de Reunião"): o mesmo `#frmBlocoLista` e a mesma `#tblBlocos` dos Blocos de Assinatura (Número com link `rel_bloco_protocolo_listar` e `acao_origem=bloco_reuniao_listar`, Sinalizações, Atribuição, Estado, Geradora, Disponibilização, Grupo, Descrição, Ações). 26 blocos numa página só ("26 registros"): 16 Recebido, 7 Disponibilizado, 2 Gerado e 1 Retornado. | Feita pelo script e conferida de novo aqui: hashes de 64 hexadecimais zerados; endereço trocado por `sei.exemplo.gov.br`; siglas e nomes de unidades, descrições e dicas trocados por rótulos como `Texto 04`, `Geradora 06`, `Disponibilização 01` e `Descrição 26` (as dicas das sinalizações viraram `Sinalizações 01` a `03`). Ficaram os ids e números dos blocos, os estados (palavras do SEI) e as datas. A meta voltou a `iso-8859-1`. |
| `sei5/rel_bloco_reuniao_protocolo_listar.html` | Tela `rel_bloco_protocolo_listar` do primeiro bloco acima (1045879), aberta pelo script pelo link do número. Título "Processos do Bloco de Reunião 1045879"; `#tblProtocolosBlocos` com Seq., Processo (link `procedimento_trabalhar` com `id_procedimento` e `id_bloco`, sem `id_documento`), Tipo, Anotações e Ações; 1 processo, sem anotação. Nenhum bloco da lista tinha dois processos ou mais entre os 5 que o script abre. | Como a lista: número do processo trocado por `00000-00000002/0000-00` (o formato do órgão, com o hífen, foi mantido) e o tipo por `Tipo 01`. Ficaram os ids do bloco e do processo. |
| `sei5/bloco_interno_listar.html` | Tela `bloco_interno_listar` (menu "Blocos" → "Blocos Internos"): o mesmo `#frmBlocoLista`, **sem a tabela**, com "Nenhum registro encontrado." (a unidade não tinha bloco interno). É a única tela real dos blocos internos com a lista; a de um bloco interno é a `rel_bloco_protocolo_listar.html` acima, do upstream. | Como a lista dos blocos de reunião. |

## Capturas do SEI SP Treinamento (4.1.5) para o módulo Processo, 24/10/2026

Somente leitura (GET), na unidade TESTE. Hashes de sessão zerados; o login `28352243861` virou `usuario.teste` e os nomes de pessoa de terceiros (`Fernando Silva Oliveira`, `Romualdo Lima Pereira`) foram trocados por `Fulano de Tal` e `Beltrano de Tal`.

| Arquivo | Origem |
|---|---|
| `sei41/arvore_relacionados.html` | Árvore (`procedimento_visualizar`) do processo 142145, que tem dois processos relacionados (`#divRelacionadosParciais`). |
| `sei41/arvore_atribuido.html` | Árvore do processo 148265 já atribuído: `Nos[0].html` com "Processo aberto nas unidades", uma delas "atribuído para" o usuário. |
| `sei41/p_acompanhamento_lista.html` | `acompanhamento_gerenciar` do processo 142145 (que já tem acompanhamento): a lista de acompanhamentos da unidade no processo. |
| `sei41/p_acompanhamento_alterar.html` | `acompanhamento_alterar` do mesmo acompanhamento: formulário com `hdnIdAcompanhamento`, grupo e observação preenchidos. |
| `sei41/p_anotacao_prioridade.html` | `anotacao_registrar` do processo 148265: anotação com texto em checklist e prioridade marcada. |

## Capturas do SEI SP Treinamento (4.1.5) para o menu da árvore, 24/10/2026

| Arquivo | Origem |
|---|---|
| `sei41/pasta_paginar.html` | O que o SEI deixa no `#ifrPasta` depois de abrir a Pasta I do processo 148265 (resposta de `procedimento_paginar`): os `Nos[n]` e `Nos[n].acoes` de 20 documentos da pasta (inclusive um processo anexado e um documento movido), sem o nó do processo. A resposta é JavaScript que o navegador guarda como comentário; o arquivo é o `outerHTML` do documento do iframe, com o `<html>` sem os atributos da extensão e os hashes de sessão zerados. |

Não há captura real de árvore do SEI 5 nas fixtures: os testes do menu usam a mesma árvore do 4.1 com a âncora do 5 montada a partir do fonte do 5.0.0 (`arvore_montar.js`: `data-serialtip` no `anchorImg`), marcada como sintética nos próprios testes.

## Capturas do SEI SP Treinamento (4.1.5) para o leitor de andamentos, 24/10/2026

Histórico completo (`hdnTipoHistorico=P`), capturado pelo POST do formulário do histórico (somente leitura de dados; muda o estado do histórico na sessão, que a coleta devolveu ao que era). Hashes de sessão zerados (`hdnInfraHashCriterios`, que é um MD5 da consulta e não da sessão, ficou); os logins e nomes de pessoas (`afarias`, CPFs, `pedro.soares`, nomes completos) viraram `usuarioNN`/`Usuário NN`; os e-mails e o nome do destinatário do acesso externo viraram `fulano@exemplo.com`/`beltrano@exemplo.com`/`FULANO APOSENTADO`.

| Arquivo | Origem |
|---|---|
| `sei41/historico_completo_p0.html`, `historico_completo_p1.html` | Páginas 0 e 1 do histórico completo de um processo com 150 andamentos (100 + 50, sem `select` de páginas: só o link de próxima), remessa para várias unidades, reabertura, conclusão, unidades que nunca abriram o processo e linhas `andamentoAberto`. Aqui "Chefia de Gabinete" é o nome de cinco unidades de órgãos diferentes e a sigla SSP-CG aparece com dois nomes. |
| `sei41/historico_completo_siglas.html` | Histórico completo de um processo com 60 andamentos (uma página): a sigla CGE-CG com dois nomes. |

## Capturas do SEI SP Treinamento (4.1.5) para assuntos, interessados e a pesquisa do interessado, 24/10/2026

Somente leitura: a pesquisa (`protocolo_pesquisar`) e o autocompletar (`controlador_ajax.php`) são consultas do próprio SEI, feitas com a sessão do usuário. Hashes de sessão zerados; o login `pedro.soares` virou `usuario.teste` (inclusive no prefixo do cookie `GESP-TREINAMENTO_SEI_usuario_teste`), o nome do usuário virou `Fulano de Tal` e um login de terceiros (`fendi`) virou `usuario03`. Nomes de unidade, de tipo de processo e de contato são os genéricos do ambiente de treinamento (órgãos e empresas, nenhuma pessoa física).

| Arquivo | Origem |
|---|---|
| `sei41/p_pesquisa_interessado_p0.html`, `p_pesquisa_interessado_p1.html` | Pesquisa de PROCESSOS com `hdnIdContato` de um contato órgão (Secretaria da Segurança Pública) que tem 13 processos: página 1 ("Exibindo 1 - 10 de 13") e página 2 (`hdnInicio=10`, a barra diz só "13 resultados"). Cada resultado: número, tipo, unidade (sigla e nome), usuário (login e nome) e data de inclusão. |
| `sei41/p_pesquisa_interessado_unico.html` | O que o SEI devolve quando a pesquisa por um interessado acha UM só processo: pula direto para `procedimento_trabalhar` (o título da tela traz o número do processo, a URL o `id_procedimento`). |
| `sei41/ajax_assunto_autocompletar.xml` | Resposta de `assunto_auto_completar_RI1223` para "contratação" (itens `<item id descricao>`, descrição com acentos). |
| `sei41/ajax_contato_autocompletar.xml` | Resposta de `contato_auto_completar_contexto_RI1225` para "segurança" (a tela envia o termo codificado duas vezes). |

Ainda sem captura do SEI 5.0.4 para estas telas: os ids dos campos e do autocompletar foram conferidos no fonte do 5.0.0 (`procedimento_cadastro.php`: `hdnIdAssunto`, `hdnIdInteressadoProcedimento`, `arrAssuntosNegados`, `arrInteressadosNegados`).

## Fixtures sintéticas (não são captura)

| Arquivo | Origem | Substituir |
|---|---|---|
| `sei41/documento_mover.html` | Montada à mão a partir do HTML de `sei/web/documento_mover.php` do SEI 5.0.0 (formulário `#frmDocumentoMover`, campos, botão `sbmMover` e o `infraAjaxComplementar` de `protocolo_RI1023` no script da tela), com os ids do processo 148265 e do documento 160172 de `sei41/arvore_completa.html`. | Tarefa 13 (Ações em Lote): capturar a tela real no SEI SP (4.1.5) e no SEI MJ (5.0.4). |

Respostas montadas dentro das provas (não há arquivo): o XML do
`protocolo_RI1023` (`InfraAjax::gerarXMLComplementosArray` do SEI 5) e a tela
`documento_selecionar` da lupa do PDF (`documento_selecao.php` do SEI 5, linhas
com `chkInfraItemN`). Também a confirmar com captura real na Tarefa 13.

## Capturas do upstream para o envio de documentos externos (plano 5), 09/12/2026

Telas do fluxo "Incluir Documento > Externo" do SEI 5.0 local trazidas do upstream (`v3.9.8`), capturadas só com GET e com o POST de escolha do tipo (nada foi gravado): `sei5/documento_externo_escolher.html` (tela `documento_escolher_tipo`, `hdnFiltroSerie=U`), `sei5/documento_externo_receber.html` (o formulário `#frmDocumentoCadastro` de documento externo, com `new infraUpload`, `arrExt` e `objTabelaAnexos.adicionar`) e `sei5/arvore_processo.html` (a primeira árvore real do SEI 5 nas fixtures). Hashes de sessão zerados; dados de pessoa fictícios.
