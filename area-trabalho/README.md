# SEI Pro Max

Área de trabalho moderna para o SEI, em três colunas: navegação, lista de processos e detalhe com visualizador de
documentos. Funciona **sobre** a interface original, que continua intacta por baixo: um clique (ou **Alt+Shift+M**)
alterna entre as duas. É parte deste fork do SEI Pro e reaproveita a leitura do SEI que ele já tem (`sei-nucleo`,
`grade-controle`).

> **Experimental.** A leitura foi validada num SEI 5.0.4. As **ações do processo** (anotação, andamento, atribuir,
> acompanhamento, marcador, enviar, concluir, reabrir, incluir documento) mostram antes a prévia calculada pelo SEI e
> só gravam com um clique em "Confirmar e gravar no SEI"; só a anotação foi validada num SEI 5 real. Assinar e editar
> documento continuam na interface original (botão "Abrir no SEI"). Ver [docs/COMPATIBILITY.md](../docs/COMPATIBILITY.md).

## No processo e no quadro

- **Tabela** e **Lista** (teclas `1` e `2`): a especificação tem mais destaque que o número e o tipo. No Acompanhamento
  especial, o destaque maior é o grupo e a observação do acompanhamento.
- **Documentos**: um clique abre o documento no leitor; outro clique no mesmo documento o fecha.
- **Ações** (botão no cabeçalho do processo ou tecla `a`): o menu mostra só o que o SEI oferece no processo. Cada ação
  passa por prévia e confirmação. **Incluir documento** cria o documento (tipo, descrição, nome na árvore, número,
  nível); o texto se escreve no editor do SEI ("Abrir no SEI para editar").
- **Selecionar para PDF** (aba Documentos ou tela cheia): marque os documentos, "Gerar PDF (N)" pede o arquivo ao SEI,
  e "Baixar PDF" ou "Abrir em nova aba" usam o link que o SEI entregou. Marcar não lê nada; só o clique gera.
- **Quadro** (tecla `3`, colunas por marcador ou responsável): arrastar um cartão para outra coluna, ou "Mover para…"
  (botão do cartão, menu de contexto ou Shift+F10), abre a ação de marcador ou de atribuir **já preenchida**. Soltar
  não grava nada.
- **Enviar** para uma sigla ambígua mostra as unidades candidatas como botões; escolher uma só troca a sigla no
  formulário.

## Exportar para planilha

Nas listas, o botão de baixar (ou "Exportar a lista para planilha" na busca global, Ctrl+K) salva um .xlsx com os processos
que estão na tela: a visão, o filtro e a ordem atuais, com todas as informações da lista, mesmo as colunas que a tabela não
mostra. Processos sigilosos ficam de fora. Nada é pedido ao SEI, e o arquivo fica só no seu computador.

## Backup

Em **Configurações → Backup**, "Salvar backup" baixa um arquivo com as notas locais, os favoritos (de todas as unidades)
e as preferências deste SEI e usuário. Em outro navegador, ou depois de reinstalar, "Restaurar de um arquivo…" mostra o
que vai entrar e só grava ao confirmar: soma ao que já existe e nunca apaga; trocar notas diferentes e usar as preferências
do arquivo são escolhas à parte. Processos sigilosos, histórico e "novos" não entram. **O arquivo não tem senha**: guarde-o
num lugar seguro.

## Instalar no Brave (ou Chrome/Edge), modo desenvolvedor

1. Gere o pacote (ou use diretamente a pasta `dist/` da raiz):
   ```bash
   cd area-trabalho
   npm install
   npm run empacotar        # build + build/sei-pro-max-extensao/ (e um .zip, se houver zip/7z)
   ```
2. Abra `brave://extensions` (Chrome: `chrome://extensions`; Edge: `edge://extensions`).
3. Ligue **Modo de desenvolvedor** (canto superior direito).
4. **Carregar sem compactação** → escolha `area-trabalho/build/sei-pro-max-extensao` (ou `dist/`).
5. Esta é uma extensão independente (apenas o SEI Pro Max, com permissão `storage` e um único content script). Ao voltar à interface original, o SEI abre sem as funções extras do SEI Pro.
6. Abra o SEI. Na página inicial e no Controle de Processos, o SEI Pro Max abre sozinho (Configurações → "Abrir automaticamente" desliga).
   **Alt+Shift+M**, ou o botão **Interface original**, volta à tela nativa, e essa escolha fica lembrada até você
   reabrir pelo botão **SEI Pro Max** (canto inferior esquerdo) ou pelo atalho. Em Configurações, "Abrir
   automaticamente" faz o Controle abrir sempre na interface original.

Pacotes prontos: cada push no `main` gera um release (pré-lançamento) no GitHub com
`sei-pro-max-<versão>-build.<n>.zip`, depois de passar nos testes (`.github/workflows/sei-pro-max.yml`). Baixe,
descompacte e siga do passo 2.

A extensão tem **ID fixo**, `gamaejbebmlndaipifbmgedlmceoalki`, o mesmo em qualquer pasta ou computador (vem da chave pública,
`key`, do `dist/manifest.json`). Preferências e endereços da extensão não mudam ao trocar de pasta.

Para ver sem SEI (usando a pasta `dist/` em desenvolvimento; a demonstração não entra no `.zip` de release): abra
`chrome-extension://gamaejbebmlndaipifbmgedlmceoalki/html/area-trabalho-demo.html`. É a demonstração com 1.200 processos
fictícios. Parâmetros: `?n=3000` muda a quantidade (até 12.000, o teto da carga do SEI); `?rapido` tira a latência
simulada; `&lote=100&espera=100` entrega a caixa de 100 em 100, como as páginas do SEI (teste de desempenho).

## Relatar um problema

Em **Configurações → Diagnóstico**, "Copiar diagnóstico" copia um resumo técnico do que o SEI Pro Max encontrou na tela
(versões, estruturas, contagens, códigos de erro), sem número de processo ou documento, nomes, unidade nem endereço do
SEI. "Ver o texto" mostra exatamente o que será copiado. Não mande prints do SEI real com dados de processos. Para
testar as funções novas num SEI 5, siga o [roteiro](../docs/ROTEIRO-SEI5.md): os mesmos passos estão em
**Configurações → Roteiro de teste no SEI 5**, onde cada um pode ser marcado como certo, errado ou não feito, e as
marcações vão no diagnóstico.

Foco atual: **SEI 5 ou mais novo** em **Brave, Chrome ou Edge**. SEI 4.x e Firefox ficam para depois.

## Comandos

Requer Node 20 ou mais novo.

| Comando | O que faz |
|---|---|
| `npm install` | Dependências (Preact; ferramentas de build e teste) |
| `npm run tipos` | `tsc --noEmit` (inclui os testes) |
| `npm run verificar` | Testes de unidade (Vitest) |
| `npm run build` | Testes + build para `../dist` |
| `npm run build:rapido` | Só o build. `SEI_PRO_MAX_DEV=1` gera sem minificar |
| `npm run e2e` | Build + Playwright: a extensão real no Chromium contra o SEI falso e a demonstração. Antes, uma vez: `npx playwright install chromium` |
| `npm run empacotar` | Build + pacote em `build/` |
| `npm run sei-falso` | Sobe o SEI falso em `127.0.0.1:8765` (telas reais anonimizadas do upstream) |

Para testar o pacote em vez de `dist/`: `SEI_PRO_MAX_EXTENSAO=build/sei-pro-max-extensao npx playwright test tests/e2e/extensao.spec.ts`.

### SEI falso no navegador

```bash
npm run sei-falso
brave --host-resolver-rules="MAP sei.exemplo.gov.br 127.0.0.1" --load-extension=$(pwd)/../dist \
  "http://sei.exemplo.gov.br:8765/sei/controlador.php?acao=procedimento_controlar"
```

O nome precisa terminar em `.br` para casar com os padrões do manifesto. Use `/sei5/sei/controlador.php?...` para a
tela do SEI 5.

## Estrutura

```
src/conteudo/      content script (abertura, botão, atalho, sobreposição)
src/ui/            interface Preact em Shadow DOM: workspace/, componentes/, estilos/ (tokens.css, app.css)
src/estado/        store e workspace (estado, ações, cache em memória)
src/dominio/       regras puras: visões, consulta, externos, tipos do painel
src/adaptadores/   contrato FonteDados; sei/ (SEI real via sei-nucleo) e demo/ (dados fictícios)
src/persistencia/  preferências por instância e usuário
src/seguranca/     links da mesma origem, registro de falhas sem dado processual
src/diagnostico/   diagnóstico sem dado processual (Configurações → Copiar diagnóstico)
src/demo/          página de demonstração
tests/unit/        Vitest     tests/e2e/   Playwright     scripts/   SEI falso, empacotamento e ícones
estatico/          HTML da demonstração
icones/            ícone do SEI Pro Max: SVG (16, 32 e mestre) e os PNG gerados (`npm run icones`)
```

Arquitetura e decisões: [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). Segurança: [docs/SECURITY.md](../docs/SECURITY.md).
Tokens e componentes: [docs/DESIGN_SYSTEM.md](../docs/DESIGN_SYSTEM.md). Próximos passos: [docs/ROADMAP.md](../docs/ROADMAP.md).

## Teclado

| Tecla | Ação |
|---|---|
| Alt+Shift+M | Alternar SEI Pro Max / interface original |
| Ctrl+K | Busca global: paleta de comandos (processos, visões, ações; números com 5+ dígitos: localizar no SEI) |
| / | Filtrar a lista (caixa do topo) |
| j / k ou ↓ / ↑ | Próximo / anterior |
| Enter / o | Abrir processo |
| x ou Espaço | Selecionar |
| Shift+↓/↑, Ctrl+A | Seleção em intervalo / tudo |
| 1 / 2 / 3 | Tabela / lista / quadro |
| [ / ] | Documento anterior / seguinte no leitor |
| f | Tela cheia do processo (entra e sai; Esc também sai) |
| a | Menu "Ações" do processo aberto (abre o diálogo; nada grava sem prévia e clique em confirmar) |
| s | Favoritar / remover dos favoritos (processo aberto ou em foco) |
| n | Nota local do processo (abre o processo nos Detalhes com o cursor na nota) |
| i | Incluir documento no processo aberto (abre o formulário; nada grava sem prévia e confirmação) |
| p | Selecionar documentos do processo aberto para PDF (gerar continua sendo um clique) |
| Esc | Fecha paleta, leitor, painel |
| ? | Atalhos |

As teclas de uma letra ou sinal podem ser trocadas em **Configurações → Atalhos de teclado** (Ctrl+K, Alt+Shift+M e Esc
são fixos). Em Configurações também ficam: "Lembrar filtros e ordem por visão" (ligado), "Prévia do conteúdo ao passar
o mouse" (desligado; lê um trecho do documento pelo mesmo caminho do leitor), as notas locais ("Apagar todas as notas")
e "Novos desde a última visita" ("Marcar todos como vistos").

## Licença e créditos

AGPL-3.0, como o SEI Pro (ver `LICENSE.txt` na raiz). Projeto original: SEI Pro, de Pedro Soares e colaboradores. Inclui
Preact (MIT) e traços de ícones do Lucide (ISC); os avisos vão em `dist/js/area-trabalho/LICENCAS-TERCEIROS.txt`. Ver
[CREDITOS.md](../CREDITOS.md).
