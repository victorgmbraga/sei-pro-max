# SEI Pro Max: acompanhamento do upstream

Este fork parte do SEI Pro original (`github.com/SEI-Pro/sei-pro`, `master` em `e4129e83`, release 3.9.7 Lab). Em
09/12/2026 o repositório foi enxugado (**Nível 3**) para manter apenas o que o SEI Pro Max usa ou empacota.

## Remotos

```bash
git remote -v
# origin    <o fork>
# upstream  git@github.com:SEI-Pro/sei-pro.git (fetch)
# upstream  DISABLED (push)      <- push desligado de propósito
```

Para recriar: `git remote add upstream git@github.com:SEI-Pro/sei-pro.git && git remote set-url --push upstream DISABLED`.

## O que o fork mantém do upstream (e o que removeu)

**Mantidos na raiz (além de `area-trabalho/`, `docs/` e `dist/`):**
- os 7 módulos TS importados pelo `area-trabalho/`: `sei-nucleo`, `sei-comum`, `grade-controle`, `favoritos`, `prazos`,
  `historico` e `anotacoes-controle`;
- `dist/` (a extensão MV3 carregável completa; o enxugamento do `.zip` acontece na cópia feita por
  `area-trabalho/scripts/empacotar.mjs`);
- `LICENSE.txt`, `CREDITOS.md` e `PRIVACY_POLICY.md`.

**Removidos do working tree do fork (continuam no upstream):**
- site Jekyll, mídias e exemplos (`img/`, `pages/`, `_includes/`, `_layouts/`, `_data/`, `_og/`, `assets/`,
  `skills-exemplo/`, `fluxos-exemplo/`, `bibliotecas/`, `index.html`, `_config.yml`, `funcionalidades.json`,
  `.github/workflows/pages.yml`);
- planos/specs históricos do upstream (`docs/superpowers/`, `docs/base-conhecimento/`);
- 24 módulos TS/PHP não importados pelo `area-trabalho/` (`acoes-lote`, `agente-ia`, `aviso-atribuicao`,
  `base-conhecimento`, `blocos-assinatura`, `comparador-documentos`, `demandas`, `documentos-lote`, `editor`,
  `estilo-avancado`, `exportar-documento`, `ferramentas-pdf`, `link-permanente`, `menu-suspenso`, `modelo-limpo`,
  `modulo-sei`, `opcoes-pagina`, `ordem-paineis`, `pesquisa-rapida`, `processo`, `processos-lote`, `projetos`,
  `tabela-colunas`, `termo-abertura`);
- 17 fixtures órfãs em `sei-nucleo/tests/fixtures/sei41/` (não usadas pelo `area-trabalho` nem pelos testes dos 7
  módulos mantidos) e a ponte `sei-nucleo/src/privacidade/anonimizar.ts` (que importava `@tarjar/*` de
  `ferramentas-pdf`, usada apenas pelo `agente-ia`).

## O que o SEI Pro Max toca fora de `area-trabalho/`

| Arquivo | Mudança | Como reaplicar |
|---|---|---|
| `dist/manifest.json` | Um bloco em `content_scripts` com `js/init_area_trabalho.js` (cópia dos padrões do bloco do `init_grade_controle.js`, `all_frames: false`, `run_at: document_idle`) e campo `"key"` (chave pública, ID fixo `gamaejbebmlndaipifbmgedlmceoalki`). | Reinserir o bloco e o campo `"key"`. |
| `dist/js/init_area_trabalho.js`, `dist/js/area-trabalho/*`, `dist/html/area-trabalho-demo.html` | Gerados pelo `area-trabalho`. | `npm run build` em `area-trabalho/`. |
| `README.md`, `CREDITOS.md` | Adaptados ao fork enxuto mantendo integralmente os créditos do SEI Pro e contribuidores. | — |
| `sei-nucleo/src/index.ts`, `sei-nucleo/tests/verificar.ts`, `{sei-nucleo,favoritos,historico}/tsconfig.json` | Removidos o export/teste de `privacidade/anonimizar.ts` e os aliases `@tarjar/*` / `@/*` que apontavam para `ferramentas-pdf`. | Reaplicar se atualizar `sei-nucleo` do upstream. |
| `sei-nucleo/tests/fixtures/sei5/` (`acompanhamento_listar*.html`, `bloco_assinatura_listar*.html`, `rel_bloco_assinatura_protocolo_listar.html`, `bloco_reuniao_listar.html`, `rel_bloco_reuniao_protocolo_listar.html`, `bloco_interno_listar.html`) e `LEIAME.md` | Telas reais anonimizadas novas do SEI 5.0.4, usadas pelos testes do `area-trabalho`. | Manter os arquivos novos e as linhas do fork no `LEIAME.md`. |
| `.github/workflows/sei-pro-max.yml` | CI e release do pacote a cada push no `main`. | — |
| `AGENTS.md`, `CHANGELOG.md`, `docs/{ARCHITECTURE,ROADMAP,SECURITY,COMPATIBILITY,DESIGN_SYSTEM,ROTEIRO-SEI5,UPSTREAM}.md` | Documentação do fork. | — |

O SEI Pro Max importa do upstream: `sei-nucleo`, `sei-comum`, `grade-controle/src/{modelo,leitura,paginas}`,
`prazos/src/modelo`, as funções de chave de `favoritos` e `historico`, o `RepositorioFavoritos`
(`favoritos/src/repositorio.ts`) e o modelo de idade da grade (`grade-controle/src/modelo/idade.ts`).

## Procedimento de atualização do upstream

Como o fork removeu pastas do upstream, um `git merge upstream/master` geraria conflitos de remoção/modificação. Para
trazer atualizações pontuais das bibliotecas mantidas ou de `dist/`:

```bash
git fetch upstream
# Trazer apenas os módulos mantidos ou commits específicos:
git checkout upstream/master -- sei-nucleo sei-comum grade-controle favoritos prazos historico anotacoes-controle
# (reaplicar a remoção de privacidade/anonimizar + aliases @tarjar/* e manter as fixtures sei5 novas)

# Conferir tipos, unidade e e2e:
cd area-trabalho && npm install && npm run tipos && npm run verificar && npm run e2e
```

## Regras

- Não fazer push para `upstream` (push desligado).
- Não publicar o fork nem distribuir o pacote sem autorização.
- Mudanças que fariam sentido no upstream (correções no `sei-nucleo`, por exemplo) vão em commits separados.
