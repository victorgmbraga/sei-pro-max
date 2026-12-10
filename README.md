# SEI Pro Max

Extensão MV3 independente para o [Sistema Eletrônico de Informações (SEI)](https://softwarepublico.gov.br/social/sei), derivada do [SEI Pro](https://github.com/SEI-Pro/sei-pro), que oferece uma área de trabalho em três colunas (navegação, lista de processos e detalhe com visualizador) sobre a interface original do SEI.

**Foco atual:** SEI 5+ em navegadores Chromium (Brave, Chrome, Edge).

## O que o SEI Pro Max oferece

- Abre automaticamente no Controle de Processos sobre a interface original, que volta com um clique ou **Alt+Shift+M** (sem recarregar nem perder a sessão).
- Três colunas redimensionáveis com lista virtualizada, busca instantânea com operadores, filtros rápidos, facetas, agrupamento, quadro Kanban, abas internas e tela cheia do processo.
- Visões de caixa (Recebidos, Gerados, Atribuídos a mim, Pendências, Prazos), Acompanhamento Especial, Favoritos, Histórico, Blocos (assinatura, reunião e internos) e Pesquisa.
- Ações no processo (anotação, andamento, atribuir, acompanhamento, marcador, enviar, concluir, reabrir e incluir documento) sempre com prévia calculada pelo SEI e confirmação explícita. **Assinar e editar documentos continuam na interface original.**
- Geração de PDF dos documentos escolhidos, notas locais (só no navegador), atalhos configuráveis e diagnóstico sem dado processual.
- **Privacidade:** nada sai do navegador; sem telemetria, sem servidor externo e sem IA no SEI Pro Max.

## Instalação e desenvolvimento

Instruções de instalação pelo modo desenvolvedor (Brave, Chrome ou Edge), comandos de build, empacotamento e testes estão em [area-trabalho/README.md](./area-trabalho/README.md).

```bash
cd area-trabalho
npm install
npm run tipos && npm run verificar   # tipos + testes de unidade
npm run e2e                          # build + ponta a ponta (Chromium com a extensão real)
npm run empacotar                    # gera pasta instalável e .zip em area-trabalho/build/
```

## Estrutura do repositório

- `area-trabalho/`: código-fonte, testes, scripts e build do **SEI Pro Max** (único `package.json` do repositório).
- `sei-nucleo/`, `sei-comum/`, `grade-controle/`, `favoritos/`, `prazos/`, `historico/`, `anotacoes-controle/`: subconjunto mínimo (68 arquivos TS + 35 fixtures anonimizadas) reaproveitado do SEI Pro.
- `dist/`: extensão MV3 independente (`manifest.json` com permissão única `storage` e 1 content script `js/init_area_trabalho.js`).
- `docs/`: [arquitetura](./docs/ARCHITECTURE.md), [segurança](./docs/SECURITY.md), [compatibilidade](./docs/COMPATIBILITY.md), [sistema de design](./docs/DESIGN_SYSTEM.md), [roteiro](./docs/ROADMAP.md), [roteiro de validação no SEI 5](./docs/ROTEIRO-SEI5.md) e [acompanhamento do upstream](./docs/UPSTREAM.md).

A documentação completa do SEI Pro original está no repositório upstream ([github.com/SEI-Pro/sei-pro](https://github.com/SEI-Pro/sei-pro)).

## Créditos, licença e privacidade

- **Créditos:** o SEI Pro é criado e mantido por Pedro Soares e colaboradores. Veja [CREDITOS.md](./CREDITOS.md).
- **Licença:** [AGPL-3.0](./LICENSE.txt).
- **Privacidade e segurança:** veja [docs/SECURITY.md](./docs/SECURITY.md).
