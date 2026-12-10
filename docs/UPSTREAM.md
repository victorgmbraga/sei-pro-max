# SEI Pro Max: relação com o upstream

Este projeto deriva do SEI Pro original (`github.com/SEI-Pro/sei-pro`, `master` em `e4129e83`, release 3.9.7 Lab). Em
09/12/2026 foi concluída a transição para **extensão MV3 independente (Nível 4)**: o pacote carrega exclusivamente o
SEI Pro Max (`js/init_area_trabalho.js`, permissão única `storage`, sem `background.js` nem os outros 36 scripts do
SEI Pro Lab), e o repositório mantém apenas o código-fonte e as fixtures efetivamente utilizados.

## Remotos

```bash
git remote -v
# origin    <o fork>
# upstream  git@github.com:SEI-Pro/sei-pro.git (fetch)
# upstream  DISABLED (push)      <- push desligado de propósito
```

Para recriar: `git remote add upstream git@github.com:SEI-Pro/sei-pro.git && git remote set-url --push upstream DISABLED`.

## O que o repositório mantém do upstream

- **68 arquivos TypeScript** (subconjunto mínimo importado por `area-trabalho/`, sem alterações) distribuídos nos 7
  diretórios originais: `sei-nucleo` (25), `grade-controle` (13), `sei-comum` (10), `favoritos` (8), `prazos` (6),
  `anotacoes-controle` (1) e `historico` (5: constantes e, desde 10/12/2026, `repositorio.ts`, `modelo/tipos.ts`,
  `modelo/visita.ts` e `modelo/dias.ts`, para gravar o Histórico com o código do módulo).
- **35 telas anonimizadas de teste** (34 em `sei-nucleo/tests/fixtures/` + `LEIAME.md`, e 1 em
  `grade-controle/tests/fixtures/sei41/caixa_prazos.html`), incluindo as capturas do SEI 5.0.4 adicionadas por este
  projeto.
- `LICENSE.txt` (AGPL-3.0) e `CREDITOS.md` (atribuição completa ao SEI Pro e seus contribuidores).
- `dist/` contém apenas a extensão independente do SEI Pro Max (`manifest.json`, `icons/max/`, `js/init_area_trabalho.js`,
  `js/area-trabalho/LICENCAS-TERCEIROS.txt` e, para desenvolvimento/e2e, `js/area-trabalho/demo.js` +
  `html/area-trabalho-demo.html`, excluídos do `.zip` em `empacotar.mjs`).

## Como trazer atualizações pontuais do upstream

Como o repositório mantém apenas o subconjunto usado pelo SEI Pro Max, atualizações do `sei-nucleo`, `grade-controle`,
`sei-comum` etc. são trazidas por arquivo específico ou cherry-pick:

```bash
git fetch upstream
# Exemplo: atualizar um arquivo específico do núcleo
git checkout upstream/master -- sei-nucleo/src/dominio/arvore.ts

# Conferir tipos, unidade, build e e2e:
cd area-trabalho && npm install && npm run tipos && npm run verificar && npm run e2e
```

## Regras

- Não fazer push para `upstream` (push desligado).
- Não publicar o fork nem distribuir o pacote sem autorização.
- Manter integralmente a licença AGPL-3.0 e os créditos em `CREDITOS.md` e `dist/js/area-trabalho/LICENCAS-TERCEIROS.txt`.
