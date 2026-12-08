# SEI Pro Max: segurança e privacidade

Escopo: o SEI Pro Max (`area-trabalho/`, `dist/js/init_area_trabalho.js`, `dist/js/area-trabalho/`). O restante do SEI Pro segue
a [Política de Privacidade](../PRIVACY_POLICY.md) do projeto.

## Princípios e como cada um é cumprido

| Requisito | Como | Onde / teste |
|---|---|---|
| Respeitar as permissões do usuário; não contornar autenticação, autorização ou sigilo | Toda leitura é uma requisição comum do navegador, na sessão do próprio usuário, a telas que ele mesmo abriria. **Processo sigiloso não é lido** pelo painel: o painel encaminha para a interface original. | `fonteSei.ts` (`SEI_SIGILOSO`); e2e "processo sigiloso" confere que nenhuma árvore é pedida |
| Não montar links assinados | Só links entregues pelo SEI, validados por `linkMesmaOrigem`. Recusa `javascript:`, `data:`, `vbscript:`, `blob:` e outra origem. | `seguranca/urls.ts`; `tests/unit/infra.test.ts` |
| Não armazenar senhas, cookies ou credenciais | Nada disso é lido nem gravado. O único dado persistente são as preferências de interface. | `persistencia/preferencias.ts` |
| Não enviar dados a servidores externos; sem telemetria | Não há código de rede além das requisições ao próprio SEI (via `sei-nucleo`). | e2e "sempre ativo: abre sozinho..." confere que nenhuma requisição sai do host do SEI |
| Chave da extensão | O manifesto leva só a chave **pública** (`key`), que fixa o ID `gamaejbebmlndaipifbmgedlmceoalki`. A chave privada (só necessária para assinar um `.crx`) fica fora do repositório e fora do CI, na máquina do mantenedor. | `dist/manifest.json` |
| Menor privilégio | **Nenhuma permissão nova** no manifesto: um bloco de `content_scripts` com os mesmos padrões de URL já usados pelo SEI Pro, só no quadro de topo. | `dist/manifest.json` |
| Respeitar CSP e mecanismos do navegador | Sem `eval`, sem script inline, sem `innerHTML` com dado. O CSS vai em `<style>` dentro do Shadow DOM. | build (esbuild, IIFE) |
| Sanitizar HTML não confiável; prevenir XSS | A interface **nunca injeta HTML do SEI** no seu DOM: todo texto passa pelo Preact (escapado). O único `dangerouslySetInnerHTML` desenha ícones a partir de constantes. Documentos do SEI abrem em `iframe` com `sandbox` **sem `allow-scripts`**. PDF abre sem `sandbox`, porque o leitor do navegador não roda num quadro com `sandbox`; é o mesmo endereço que o SEI põe no quadro da árvore. Documentos da demonstração abrem em `srcdoc` com `sandbox=""` e todo texto escapado. | `ui/workspace/Painel.tsx`, `adaptadores/sei/mapear.ts`; e2e confere que o `<script>` de um documento **não roda**; unit confere o escape da demonstração |
| Isolar por instância e usuário | Preferências em `seipromax/<host>\|<login>/preferencias`. O cache é só em memória e por aba, e se perde ao sair da página. | `chavePreferencias`; unit "isola por instância do SEI e por usuário" |
| Diagnóstico sem dado processual | "Copiar diagnóstico" só leva versões, presença de estruturas, contagens, estados e códigos de erro. Rótulos internos passam por um filtro de identificador; mensagens de erro, textos do SEI, endereço, unidade e usuário ficam de fora. O texto aparece na tela antes de copiar. | `diagnostico/montar.ts`; `tests/unit/diagnostico.test.ts` (demonstração e SEI 5 anonimizado), e2e "diagnóstico" |
| Não registrar informação processual em log | `registrarFalha` escreve só o código do erro (`SEI_EXCECAO`, `CANCELADO`...), nunca a mensagem. | `seguranca/registro.ts`; unit confere que nome e número do processo não aparecem |
| Dados do processo só por ação do usuário | A tela Consultar/Alterar Processo é lida (um GET do link que a árvore entrega) só ao exibir a aba Detalhes ou a tela cheia, nunca ao abrir o painel, por foco ou hover. Sigiloso é recusado pela lista, pela árvore e pelo formulário. Os ids das lupas (úteis só para escrita) não saem do adaptador. | `adaptadores/sei/fonteSei.ts` (`dados`), `mapear.ts` (`dadosDe`); `tests/unit/dados-sei.test.ts`; e2e "dados do processo e tela cheia no SEI falso" confere uma leitura só, com link assinado do SEI |
| Sem automação de assinatura ou ação irreversível | Assinatura não existe no SEI Pro Max. As ações do processo (anotação, andamento, atribuir, acompanhamento, marcador, enviar, concluir, reabrir) passam sempre por **prévia** (o SEI calcula o "antes → depois" sem nenhum POST) e só gravam com um **clique** em "Confirmar e gravar no SEI": o botão não recebe foco automático, não tem atalho, fica desabilitado por 0,45 s depois que a prévia aparece e só existe quando há mudança. Uma ação por vez; gravação começada não se cancela nem se repete. Ações que tiram o processo da unidade ou ficam no histórico (enviar sem manter aberto, concluir, andamento) têm aviso. Erro na gravação manda conferir no SEI antes de tentar de novo. Sigiloso: nenhuma ação (lista e árvore recusam antes de qualquer formulário). | `dominio/acoes.ts`, `estado/workspace.ts` (`preverAcao`/`confirmarAcao`), `ui/workspace/Acoes.tsx`, `adaptadores/sei/fonteSei.ts`; `tests/unit/acoes.test.ts`, `acoes-sei.test.ts`; e2e "ações no SEI falso" confere zero POST na prévia e um na confirmação |
| Preservar confirmações nativas | A gravação usa o próprio formulário do SEI (campos e `action` que a tela entregou), então as validações do servidor valem e uma recusa do SEI vira erro na tela. Os `confirm()` em JavaScript da tela nativa (ex.: concluir) não rodam, porque o formulário é enviado sem a página; a prévia com confirmação explícita os substitui com mais informação. | `sei-nucleo/src/dominio/escrita.ts`; `Formulario.enviar` com prova de sucesso |
| Nada do que se escreve numa ação fica guardado | O texto digitado (anotação, andamento, observação) vive só no diálogo e no estado em memória até a gravação; não vai para preferências, log nem diagnóstico (que conta só tipo, etapa e código). | `diagnostico/contadores.ts` (`contarAcao`); unit "diagnóstico conta as ações sem levar o que foi escrito" |
| Não guardar conteúdo de documento em cache persistente | O conteúdo é exibido direto do SEI no quadro e não é copiado. Árvores e históricos ficam no máximo 2 min em memória e são podados ao fechar a aba interna. Limites: 8 abas; 20 árvores por 60 s no adaptador. | `estado/workspace.ts`, `adaptadores/sei/cache.ts` |
| Preferências locais não alteram dado oficial | As preferências cobrem tema, densidade, colunas, larguras e filtros salvos. Nada delas é escrito no SEI. | — |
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

## Pendências conhecidas

- O comportamento em SEI com **CSP restritiva de estilos** não foi testado (ver [COMPATIBILITY](COMPATIBILITY.md)).
- A lembrança "abrir o SEI Pro Max de novo" fica no `localStorage` da origem do SEI, compartilhada entre usuários do
  mesmo navegador. Contém só `1`, sem dado do usuário. A preferência "Abrir automaticamente" é por usuário e decide se
  essa lembrança vale.
- Revisão de segurança por terceiro: não feita.

## Como reportar

Problemas de segurança deste fork: abra uma issue **privada**/contato com o mantenedor do fork. Problemas do SEI Pro
original: ver o repositório upstream.
