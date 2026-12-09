# SEI Pro Max: segurança e privacidade

Escopo: o SEI Pro Max (`area-trabalho/`, `dist/js/init_area_trabalho.js`, `dist/js/area-trabalho/`). O restante do SEI Pro segue
a [Política de Privacidade](../PRIVACY_POLICY.md) do projeto.

## Princípios e como cada um é cumprido

| Requisito | Como | Onde / teste |
|---|---|---|
| Respeitar as permissões do usuário; não contornar autenticação, autorização ou sigilo | Toda leitura é uma requisição comum do navegador, na sessão do próprio usuário, a telas que ele mesmo abriria. **Processo sigiloso não é lido** pelo painel: o painel encaminha para a interface original. | `fonteSei.ts` (`SEI_SIGILOSO`); e2e "processo sigiloso" confere que nenhuma árvore é pedida |
| Não montar links assinados | Só links entregues pelo SEI, validados por `linkMesmaOrigem`. Recusa `javascript:`, `data:`, `vbscript:`, `blob:` e outra origem. | `seguranca/urls.ts`; `tests/unit/infra.test.ts` |
| Não armazenar senhas, cookies ou credenciais | Nada disso é lido nem gravado. O único dado persistente são as preferências de interface. | `persistencia/preferencias.ts` |
| Não enviar dados a servidores externos; sem telemetria | Não há código de rede além das requisições ao próprio SEI (via `sei-nucleo`). Desde 08/12/2026, toda requisição do adaptador passa por `fetchSoDaOrigem`: um endereço de outro servidor é recusado **antes de sair**, mesmo que venha de um link ou do `action` de um formulário de uma tela do SEI (o núcleo segue o `action` como vier). | `seguranca/urls.ts`; `tests/unit/infra.test.ts`, `acoes-sei.test.ts` ("formulário cujo action aponta para outro servidor"); e2e "sempre ativo: abre sozinho..." confere que nenhuma requisição sai do host do SEI |
| Chave da extensão | O manifesto leva só a chave **pública** (`key`), que fixa o ID `gamaejbebmlndaipifbmgedlmceoalki`. A chave privada (só necessária para assinar um `.crx`) fica fora do repositório e fora do CI, na máquina do mantenedor. | `dist/manifest.json` |
| Menor privilégio | **Nenhuma permissão nova** no manifesto: um bloco de `content_scripts` com os mesmos padrões de URL já usados pelo SEI Pro, só no quadro de topo. | `dist/manifest.json` |
| Respeitar CSP e mecanismos do navegador | Sem `eval`, sem script inline, sem `innerHTML` com dado. O CSS vai em `<style>` dentro do Shadow DOM. | build (esbuild, IIFE) |
| Sanitizar HTML não confiável; prevenir XSS | A interface **nunca injeta HTML do SEI** no seu DOM: todo texto passa pelo Preact (escapado). O único `dangerouslySetInnerHTML` desenha ícones a partir de constantes. Documentos do SEI abrem em `iframe` com `sandbox` **sem `allow-scripts`**. PDF abre sem `sandbox`, porque o leitor do navegador não roda num quadro com `sandbox`; é o mesmo endereço que o SEI põe no quadro da árvore. Documentos da demonstração abrem em `srcdoc` com `sandbox=""` e todo texto escapado. | `ui/workspace/Painel.tsx`, `adaptadores/sei/mapear.ts`; e2e confere que o `<script>` de um documento **não roda**; unit confere o escape da demonstração |
| Isolar por instância e usuário | Preferências em `seipromax/<host>\|<login>/preferencias`; notas locais em `seipromax/<host>\|<login>/notas/<id>`; registro de "novos" em `seipromax/<host>\|<login>\|u:<unidade>/idade` (também por unidade). O cache de leitura do SEI é só em memória e por aba, e se perde ao sair da página. **Sem login identificado** na tela do SEI, as notas locais ficam desligadas (numa chave comum, a nota de uma pessoa apareceria para outra no mesmo navegador) e a tela diz por quê; preferências de interface e o registro de "novos" (ids da caixa da unidade, que todos da unidade já veem) usam `anonimo`; "novos" sem unidade identificada fica desligado. O diagnóstico diz só se usuário e unidade foram identificados (sim/não). | `chavePreferencias`, `persistencia/notas.ts`, `persistencia/idade.ts`; unit "isola por instância do SEI e por usuário", `notas.test.ts` ("sem login identificado"), `novidades.test.ts`, `diagnostico.test.ts` |
| Diagnóstico sem dado processual | "Copiar diagnóstico" só leva versões, presença de estruturas, contagens, estados e códigos de erro (inclusive, desde a Entrega 3, quantas vezes a árvore ofereceu cada ação e o PDF, o tamanho das listas dos formulários com quantos marcadores têm cor, e quantas vezes vieram candidatas do envio; nunca nomes, siglas ou opções). Rótulos internos passam por um filtro de identificador; mensagens de erro, textos do SEI, endereço, unidade e usuário ficam de fora. O texto aparece na tela antes de copiar. | `diagnostico/montar.ts`; `tests/unit/diagnostico.test.ts` (demonstração, Entrega 3 e SEI 5 anonimizado), e2e "diagnóstico" |
| Não registrar informação processual em log | `registrarFalha` escreve só o código do erro (`SEI_EXCECAO`, `CANCELADO`...), nunca a mensagem. | `seguranca/registro.ts`; unit confere que nome e número do processo não aparecem |
| Dados do processo só por ação do usuário | A tela Consultar/Alterar Processo é lida (um GET do link que a árvore entrega) só ao exibir a aba Detalhes ou a tela cheia, nunca ao abrir o painel, por foco ou hover. Sigiloso é recusado pela lista, pela árvore e pelo formulário. Os ids das lupas (úteis só para escrita) não saem do adaptador. | `adaptadores/sei/fonteSei.ts` (`dados`), `mapear.ts` (`dadosDe`); `tests/unit/dados-sei.test.ts`; e2e "dados do processo e tela cheia no SEI falso" confere uma leitura só, com link assinado do SEI |
| Sem automação de assinatura ou ação irreversível | Assinatura não existe no SEI Pro Max. As ações do processo (anotação, andamento, atribuir, acompanhamento, marcador, enviar, concluir, reabrir, incluir documento) passam sempre por **prévia** (o SEI calcula o "antes → depois" sem nenhum POST) e só gravam com um **clique** em "Confirmar e gravar no SEI": o botão não recebe foco automático, não tem atalho, fica desabilitado por 0,45 s depois que a prévia aparece e só existe quando há mudança. Uma ação por vez; gravação começada não se cancela nem se repete. Ações que tiram o processo da unidade ou ficam no histórico (enviar sem manter aberto, concluir, andamento) têm aviso. Erro na gravação manda conferir no SEI antes de tentar de novo. Sigiloso: nenhuma ação (lista e árvore recusam antes de qualquer formulário). | `dominio/acoes.ts`, `estado/workspace.ts` (`preverAcao`/`confirmarAcao`), `ui/workspace/Acoes.tsx`, `adaptadores/sei/fonteSei.ts`; `tests/unit/acoes.test.ts`, `acoes-sei.test.ts`; e2e "ações no SEI falso" confere zero POST na prévia e um na confirmação |
| Preservar confirmações nativas | A gravação usa o próprio formulário do SEI (campos e `action` que a tela entregou), então as validações do servidor valem e uma recusa do SEI vira erro na tela. Os `confirm()` em JavaScript da tela nativa (ex.: concluir) não rodam, porque o formulário é enviado sem a página; a prévia com confirmação explícita os substitui com mais informação. | `sei-nucleo/src/dominio/escrita.ts`; `Formulario.enviar` com prova de sucesso |
| Nada do que se escreve numa ação fica guardado | O texto digitado (anotação, andamento, observação) vive só no diálogo e no estado em memória até a gravação; não vai para preferências, log nem diagnóstico (que conta só tipo, etapa e código). | `diagnostico/contadores.ts` (`contarAcao`); unit "diagnóstico conta as ações sem levar o que foi escrito" |
| Não guardar conteúdo de documento em cache persistente | O conteúdo é exibido direto do SEI no quadro e não é copiado. Árvores e históricos ficam no máximo 2 min em memória e são podados ao fechar a aba interna. Limites: 8 abas; 20 árvores por 60 s no adaptador. | `estado/workspace.ts`, `adaptadores/sei/cache.ts` |
| Preferências locais não alteram dado oficial | As preferências cobrem tema, densidade, colunas, larguras, filtros salvos, filtros e ordem por visão e atalhos. Nada delas é escrito no SEI. | — |
| Filtros por visão sem dado do processo | Por visão, ficam gravados só a ordem, o agrupamento e os **termos de operador** da busca com vocabulário da unidade (`tipo:`, `marcador:`, `resp:`, `prio:`; `anot:`, `prazo:`, `novo:`, `caixa:` etc. só com palavra-chave ou número). Texto livre, `protocolo:`, `interessado:`, `espec:` e `anot:<texto>` **nunca** são gravados: valem só na sessão, em memória. A regra vale também ao ler (termo inválido é descartado). Limites: 20 termos por visão, 200 caracteres cada. | `dominio/filtrosVisao.ts`; `tests/unit/filtros-visao.test.ts`; e2e "filtros por visão" confere o `chrome.storage` |
| Notas locais | Única escrita persistente de texto do usuário, e só por **salvar explícito** (botão ou Ctrl+Enter). Ficam só neste navegador, por instância e usuário, uma chave por processo; nunca vão ao SEI, a log ou ao diagnóstico (que mostra só a contagem). Até 2000 caracteres por nota e 1000 notas. Processo sigiloso não tem nota. "Apagar todas as notas" nas Configurações. O rascunho não salvo fica só em memória. | `persistencia/notas.ts`, `estado/locais.ts`; `tests/unit/notas.test.ts`; e2e "nota local" |
| Favoritar sem requisição ao SEI | A estrela grava no `chrome.storage.local` do módulo Favoritos do SEI Pro, com o **código do próprio módulo** (`RepositorioFavoritos`), só com o que a linha já mostra (id, protocolo, tipo, especificação; sem especificação se sigiloso). Desfavoritar deixa lápide (lixeira do módulo). | `adaptadores/sei/favoritar.ts`; `tests/unit/favoritar.test.ts` (nenhum `fetch`) |
| "Novos desde a última visita" sem dado do processo | O registro guarda só ids internos (`id_procedimento`) e instantes, por instância, usuário e unidade, como a grade do SEI Pro. Poda só depois de carga completa; até 5000 registros. O diagnóstico mostra só a contagem. | `persistencia/idade.ts`, `estado/novidades.ts`; `tests/unit/novidades.test.ts` |
| Prévia do documento sem leitura implícita | Passar o mouse ou focar um documento mostra só o que já está em memória (nenhuma requisição). O **trecho do conteúdo** só é lido com a preferência "Prévia do conteúdo ao passar o mouse" (desligada por padrão): pelo mesmo link do leitor, validado com `linkMesmaOrigem`, uma leitura por vez, cancelada ao sair, só como texto (DOMParser + `textContent`), até 500 caracteres, só em memória (até 12, podados com a aba). PDF, externo, cancelado e sigiloso: sem leitura. Nunca há prévia sobre a linha de processo (abrir a árvore registra visualização). | `estado/previa.ts`, `dominio/trecho.ts`; `tests/unit/previa.test.ts`; e2e no SEI falso confere zero leitura com a preferência desligada |
| PDF do processo só por clique, sem cópia | "Selecionar para PDF" (aba Documentos e tela cheia): abrir o modo e marcar não fazem requisição (tudo vem da árvore em memória). **Gerar** é um clique explícito: pelo `sei-nucleo` (`gerarPdfDocumentos`), a tela "Gerar Arquivo PDF do Processo" do link da árvore, a lupa de documentos e **um POST de geração**, que não altera o processo. Uma geração por vez, cancelável. O SEI Pro Max não copia o arquivo: repassa o link que o SEI pôs no `ifrDownload` (validado com `linkMesmaOrigem`; o `href` final só aceita `http(s)` ou `blob:` da demonstração). O link vive só em memória e some ao fechar o modo, mudar a seleção ou fechar a aba. Sigiloso: recusado antes de qualquer requisição; cancelados e sigilosos ficam de fora (o que o SEI recusou aparece listado). | `dominio/pdf.ts`, `estado/pdf.ts`, `adaptadores/sei/pdf.ts`; `tests/unit/pdf.test.ts`; e2e no SEI falso confere zero POST ao marcar e um ao gerar |
| Incluir documento sem criar nada na prévia | A prévia abre a tela "Escolher Tipo do Documento" (GET e, se ela vier só com os tipos mais usados, o POST de navegação que lista todos) e confere o tipo: **nada é criado**. A gravação, só com o clique em confirmar, faz o POST da escolha do tipo (abre o formulário de cadastro, sem criar) e **um POST de cadastro**. O texto do documento continua no editor do SEI ("Abrir no SEI para editar" abre o processo na interface original, pelo link que o SEI entregou). Tipo por id exato da lista da unidade, conferido de novo pelo nome na tela da criação. Limites: descrição 250, nome na árvore 50, número 50 caracteres; restrito exige hipótese legal. | `adaptadores/sei/incluirDocumento.ts`, `ui/workspace/IncluirDocumento.tsx`; `tests/unit/incluir-documento.test.ts`; e2e no SEI falso confere as navegações e uma escrita só na confirmação |
| Erro de gravação: "nada foi gravado" só quando se sabe | Um erro de gravação é tratado como "o SEI pode ter gravado: confira antes de repetir", salvo quando o adaptador **sabe** que nada foi gravado (`marcarNadaGravado`: falha antes do POST que grava, ou recusa de validação do SEI na resposta dele). Só então a tela diz "Nada foi gravado no SEI" e deixa voltar ao formulário. | `dominio/acoes.ts` (`nadaGravado`), `ui/workspace/Acoes.tsx`; `tests/unit/incluir-documento.test.ts` |
| Quadro: arrastar nunca grava | Soltar um cartão em outra coluna (por marcador ou responsável), ou "Mover para…", só **abre o diálogo da ação já preenchido**; segue o fluxo normal (prévia do SEI e clique em confirmar). Sigiloso não se move; só ações que o SEI oferece no processo; colunas por tipo ou prazo não aceitam. | `ui/workspace/arrastarQuadro.ts`, `ui/preenchimentoAcao.ts`; `tests/unit/mover-quadro.test.ts`; e2e na demonstração |
| Unidades candidatas do envio: quem escolhe é a pessoa | Sigla ambígua ou inexistente continua sendo erro na prévia (nada é enviado). As candidatas viram botões; escolher uma só troca a sigla no formulário, que precisa ser revisado de novo. | `dominio/candidatas.ts`, `ui/workspace/CandidatasUnidade.tsx`; `tests/unit/candidatas.test.ts` |
| Testes só com dado fictício ou anonimizado | **Unidade e ponta a ponta** usam as telas do upstream (`sei-nucleo/tests/fixtures`, SEI SP Treinamento e capturas anonimizadas, com hashes zerados e nomes trocados; ver o LEIAME delas), além de dados fictícios gerados. **Documentos** servidos pelo SEI falso são fictícios. | `tests/`, `scripts/servidor-sei-falso.mjs` |
| IA desligada | O SEI Pro Max não tem IA nem fala com o agente de IA do SEI Pro. | — |

## Superfície de ataque e cuidados

- **Content script em mundo isolado**: o JavaScript da página do SEI não alcança o estado do SEI Pro Max. O Shadow DOM
  é aberto (necessário para testes e tecnologias assistivas), então o script da página consegue **ler** o que o
  workspace mostra. São os mesmos dados que a própria página já tem.
- **Teclado**: os eventos de tecla são contidos na raiz do workspace (`stopPropagation`), para não acionar atalhos do
  SEI ou do SEI Pro por baixo.
- **Página nativa `inert`** enquanto o workspace está aberto: nem foco nem leitor de tela chegam à tela de baixo.
- **Leitura concorrente limitada** (2 por vez) e **sob demanda**: o SEI é um servidor compartilhado. Abrir a árvore
  registra visualização no SEI, como na interface original, e por isso só acontece por clique do usuário.
- **Paginação**: a carga da caixa usa o mecanismo da `grade-controle`, que **devolve a sessão do SEI à página 0** ao
  terminar ou ao fechar a aba (pedido `keepalive`).

## Revisão de 08/12/2026

Releitura do módulo contra cada linha da tabela acima, depois das Entregas 2 e 3 (que trouxeram escrita no SEI):

- **Corrigido**: as requisições aceitavam endereço de outro servidor vindo de uma tela do SEI (sem cookies, mas com o
  que estivesse no endereço ou no corpo). Agora só saem para a origem do SEI (`fetchSoDaOrigem`).
- **Corrigido**: sem login identificado, as notas locais iam para uma chave comum (`anonimo`). Agora ficam desligadas.
- **Conferido, sem mudança**: HTML do SEI nunca entra no DOM do workspace (Preact escapa; o único
  `dangerouslySetInnerHTML` são os ícones constantes); `href` e `src` só de `linkMesmaOrigem` ou `linkSeguroDoPdf`, e
  `target="_blank"` sempre com `noopener noreferrer`; sem `eval`, `new Function` ou rede própria; log só com código;
  sigiloso recusado pela lista antes de qualquer requisição e pela árvore antes de qualquer formulário; a única
  chamada que grava (`confirmarAcao`) exige prévia com mudança e o clique armado; o manifesto não ganhou permissão; a
  demonstração não é `web_accessible`; a cor de marcador vinda do SEI só vira estilo por uma lista fixa.

## Pendências conhecidas

- **Usuário no SEI 5**: o login vem do `title` de `#lnkUsuarioSistema` ("Nome (login/órgão)"), lido em telas
  capturadas do SEI 4.1; não há captura do cabeçalho do SEI 5. Se o diagnóstico disser "Usuário identificado: não",
  as notas locais ficam desligadas até haver uma captura que mostre onde o SEI 5 põe o login.

- O comportamento em SEI com **CSP restritiva de estilos** não foi testado (ver [COMPATIBILITY](COMPATIBILITY.md)).
- A lembrança "abrir o SEI Pro Max de novo" fica no `localStorage` da origem do SEI, compartilhada entre usuários do
  mesmo navegador. Contém só `1`, sem dado do usuário. A preferência "Abrir automaticamente" é por usuário e decide se
  essa lembrança vale.
- Com a prévia do conteúdo ligada, não se sabe se ler o documento (`documento_visualizar`) registra acesso no SEI 5: a
  preferência avisa que lê o documento, e vem desligada.
- Favoritar pelo SEI Pro Max grava nas chaves `favoritos/...` do módulo Favoritos: uma mudança de formato nele afeta o
  SEI Pro Max (os testes de `favoritar.test.ts` leem de volta pelo leitor do SEI Pro Max).
- PDF: o link do `ifrDownload` é aberto ou baixado pelo navegador como o SEI faria; não se sabe ainda se o SEI 5 o
  entrega igual ao SEI 4.1 (ver [COMPATIBILITY](COMPATIBILITY.md)).
- Incluir documento: a tela de cadastro do SEI falso é uma aproximação (não há captura real); campos e validações do
  SEI 5 real podem diferir. Uma diferença vira erro na gravação, que manda conferir no SEI antes de repetir.
- Revisão de segurança por terceiro: não feita.

## Como reportar

Problemas de segurança deste fork: abra uma issue **privada**/contato com o mantenedor do fork. Problemas do SEI Pro
original: ver o repositório upstream.
