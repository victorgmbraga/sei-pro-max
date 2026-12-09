# SEI Pro Max: acompanhamento do upstream

Este fork acompanha o SEI Pro original (`github.com/SEI-Pro/sei-pro`). O SEI Pro Max foi feito para que trazer as
novidades do upstream seja um merge comum, com o mínimo de conflito.

## Remotos

```bash
git remote -v
# origin    <o fork>
# upstream  git@github.com:SEI-Pro/sei-pro.git (fetch)
# upstream  DISABLED (push)      <- push desligado de propósito
```

Para recriar: `git remote add upstream git@github.com:SEI-Pro/sei-pro.git && git remote set-url --push upstream DISABLED`.

## O que o SEI Pro Max toca fora de `area-trabalho/`

São poucos pontos, todos aditivos. Num conflito, basta reaplicá-los:

| Arquivo | Mudança | Como reaplicar |
|---|---|---|
| `dist/manifest.json` | Um bloco em `content_scripts` com `js/init_area_trabalho.js` (cópia dos padrões do bloco do `init_grade_controle.js`, `all_frames: false`, `run_at: document_idle`). | Copiar o bloco do `init_grade_controle.js` e trocar esses três campos. |
| `dist/js/init_area_trabalho.js`, `dist/js/area-trabalho/*`, `dist/html/area-trabalho-demo.html` | Gerados pelo `area-trabalho`. | `npm run build` em `area-trabalho/`. |
| `dist/manifest.json` | Campo `"key"` (chave pública, logo após `manifest_version`): ID fixo `gamaejbebmlndaipifbmgedlmceoalki` para a extensão carregada sem compactação. A chave privada não está no repositório. | Reinserir a linha (`git show HEAD~:dist/manifest.json \| grep '"key"'`). |
| `README.md`, `CREDITOS.md` | Uma seção cada. | Reinserir a seção. |
| `sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html` (e `_p1`, `_p2`, `_p13`), `sei5/bloco_assinatura_listar.html` (e `_p1`, `_p6`), `sei5/rel_bloco_assinatura_protocolo_listar.html`, `sei5/bloco_reuniao_listar.html`, `sei5/rel_bloco_reuniao_protocolo_listar.html`, `sei5/bloco_interno_listar.html`, `sei-nucleo/tests/fixtures/LEIAME.md` | Telas reais anonimizadas novas (as primeiras que o fork acrescenta às fixtures do upstream: quatro páginas da lista do Acompanhamento Especial, três da lista dos Blocos de Assinatura, a de um bloco de assinatura, a lista dos Blocos de Reunião, a de um bloco de reunião e a lista vazia dos Blocos Internos) e uma seção por captura no LEIAME descrevendo a origem e a anonimização. Usadas só pelos testes do `area-trabalho`. | Arquivo novo; no LEIAME, manter as duas versões da tabela do SEI 5 (a do upstream e a linha do fork). |
| `.github/workflows/sei-pro-max.yml` | Arquivo novo: CI e release do pacote a cada push no `main`. O upstream só tem `pages.yml`, que roda no `master` e por isso não dispara aqui. | — |
| `AGENTS.md`, `CHANGELOG.md`, `docs/{ARCHITECTURE,ROADMAP,SECURITY,COMPATIBILITY,DESIGN_SYSTEM,UPSTREAM}.md` | Arquivos novos (sem equivalente no upstream). | — |

O SEI Pro Max **importa** do upstream, sem alterá-los: `sei-nucleo`, `sei-comum`, `grade-controle/src/{modelo,leitura,paginas}`,
`prazos/src/modelo`, as funções de chave de `favoritos` e `historico`, o `RepositorioFavoritos`
(`favoritos/src/repositorio.ts`, para favoritar) e o modelo de idade da grade (`grade-controle/src/modelo/idade.ts`). Se
o upstream mover um desses arquivos, o ajuste fica concentrado em `area-trabalho/src/dominio/processos.ts` (fachada do
modelo), `area-trabalho/src/adaptadores/sei/` (leitura e favoritar) e `area-trabalho/src/persistencia/idade.ts`. Uma
mudança no formato das chaves `favoritos/...` afeta o SEI Pro Max: `tests/unit/favoritar.test.ts` acusa.

## Procedimento de atualização

```bash
git fetch upstream
git switch main                    # o SEI Pro Max é desenvolvido direto no main deste fork
git merge upstream/master          # merge, não rebase: o main do fork já tem histórico próprio
# conflitos: ver a tabela acima

# conferir que nada do que o SEI Pro Max usa quebrou
cd area-trabalho && npm install && npm run tipos && npm run verificar && npm run e2e
```

Sinais de quebra a observar:

- `npm run tipos` falha: alguma assinatura do `sei-nucleo` ou da `grade-controle` mudou.
- Teste de adaptador falha: a leitura de árvore, histórico ou caixa mudou.
- e2e falha: o manifesto ou a ativação mudaram.

## Regras

- Não fazer push para `upstream` (push desligado).
- Não publicar o fork nem distribuir o pacote sem autorização.
- Mudanças que fariam sentido no upstream (correções no `sei-nucleo`, por exemplo) vão em commits separados, prontos
  para virar PR lá. O SEI Pro Max não altera arquivos do upstream para resolver problemas próprios.
