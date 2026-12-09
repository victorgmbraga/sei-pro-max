# SEI Pro Max

Fork enxuto do [SEI Pro](https://github.com/SEI-Pro/sei-pro) (extensão MV3 para o [Sistema Eletrônico de Informações — SEI](https://softwarepublico.gov.br/social/sei)) com o **SEI Pro Max** (`area-trabalho/`): uma área de trabalho em três colunas (navegação, lista de processos e detalhe com visualizador) sobre a interface original.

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

- `area-trabalho/`: código-fonte, testes e scripts do **SEI Pro Max**.
- `sei-nucleo/`, `sei-comum/`, `grade-controle/`, `favoritos/`, `prazos/`, `historico/`, `anotacoes-controle/`: bibliotecas do SEI Pro importadas diretamente pelo SEI Pro Max.
- `dist/`: extensão MV3 carregável (SEI Pro Lab + SEI Pro Max).
- `docs/`: [arquitetura](./docs/ARCHITECTURE.md), [segurança](./docs/SECURITY.md), [compatibilidade](./docs/COMPATIBILITY.md), [sistema de design](./docs/DESIGN_SYSTEM.md), [roteiro](./docs/ROADMAP.md), [roteiro de validação no SEI 5](./docs/ROTEIRO-SEI5.md) e [acompanhamento do upstream](./docs/UPSTREAM.md).

A documentação completa das funcionalidades originais do SEI Pro está no repositório upstream ([github.com/SEI-Pro/sei-pro](https://github.com/SEI-Pro/sei-pro)).

## Créditos, licença e privacidade

- **Créditos:** o SEI Pro é criado e mantido por Pedro Soares e colaboradores. Veja [CREDITOS.md](./CREDITOS.md).
- **Licença:** [AGPL-3.0](./LICENSE.txt).
- **Privacidade:** veja [docs/SECURITY.md](./docs/SECURITY.md) (SEI Pro Max) e [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) (SEI Pro).
