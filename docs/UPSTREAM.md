# SEI Modern: acompanhamento do upstream

Este fork acompanha o SEI Pro original (`github.com/SEI-Pro/sei-pro`). O SEI Modern foi feito para que trazer as
novidades do upstream seja um merge comum, com o mínimo de conflito.

## Remotos

```bash
git remote -v
# origin    <o fork>
# upstream  git@github.com:SEI-Pro/sei-pro.git (fetch)
# upstream  DISABLED (push)      <- push desligado de propósito
```

Para recriar: `git remote add upstream git@github.com:SEI-Pro/sei-pro.git && git remote set-url --push upstream DISABLED`.

## O que o SEI Modern toca fora de `sei-modern/`

São poucos pontos, todos aditivos. Num conflito, basta reaplicá-los:

| Arquivo | Mudança | Como reaplicar |
|---|---|---|
| `dist/manifest.json` | Um bloco em `content_scripts` com `js/init_sei_modern.js` (cópia dos padrões do bloco do `init_grade_controle.js`, `all_frames: false`, `run_at: document_idle`). | Copiar o bloco do `init_grade_controle.js` e trocar esses três campos. |
| `opcoes-pagina/src/schema-dados.ts` | Opção `seimodern` (chave, `padrao: false`, `visivelEm: "lab"`) logo após `gradecontrole`. | Reinserir e rodar `npm run build` em `opcoes-pagina/`. |
| `opcoes-pagina/tests/verificar-{schema,config,render}.ts` | `seimodern` em `ADICIONADAS` e as contagens +1. | Somar 1 às contagens. |
| `dist/html/options.js` | Gerado pelo `opcoes-pagina`. | `npm run build` em `opcoes-pagina/`. |
| `dist/js/init_sei_modern.js`, `dist/js/sei-modern/*`, `dist/html/sei-modern-demo.html` | Gerados pelo `sei-modern`. | `npm run build` em `sei-modern/`. |
| `README.md`, `CREDITOS.md` | Uma seção cada. | Reinserir a seção. |
| `AGENTS.md`, `CHANGELOG.md`, `docs/{ARCHITECTURE,ROADMAP,SECURITY,COMPATIBILITY,DESIGN_SYSTEM,UPSTREAM}.md` | Arquivos novos (sem equivalente no upstream). | — |

O SEI Modern **importa** do upstream, sem alterá-los: `sei-nucleo`, `sei-comum`, `grade-controle/src/{modelo,leitura,paginas}`,
`prazos/src/modelo`, e as funções de chave de `favoritos` e `historico`. Se o upstream mover um desses arquivos, o
ajuste fica concentrado em `sei-modern/src/dominio/processos.ts` (fachada do modelo) e
`sei-modern/src/adaptadores/sei/` (leitura).

## Procedimento de atualização

```bash
git fetch upstream
git switch master                  # o SEI Modern é desenvolvido direto no master deste fork
git merge upstream/master          # merge, não rebase: o master do fork já tem histórico próprio
# conflitos: ver a tabela acima

# conferir que nada do que o SEI Modern usa quebrou
cd sei-modern && npm install && npm run tipos && npm run verificar && npm run e2e
cd ../opcoes-pagina && npm run verificar && npm run build:rapido
```

Sinais de quebra a observar:

- `npm run tipos` falha: alguma assinatura do `sei-nucleo` ou da `grade-controle` mudou.
- Teste de adaptador falha: a leitura de árvore, histórico ou caixa mudou.
- e2e falha: o manifesto ou a ativação mudaram.

## Regras

- Não fazer push para `upstream` (push desligado).
- Não publicar o fork nem distribuir o pacote sem autorização.
- Mudanças que fariam sentido no upstream (correções no `sei-nucleo`, por exemplo) vão em commits separados, prontos
  para virar PR lá. O SEI Modern não altera arquivos do upstream para resolver problemas próprios.
