# Changelog

Mudanças deste fork. O histórico do SEI Pro original está nas releases do upstream.

## SEI Modern 0.1.0 — não publicado (07/12/2026)

Primeira versão experimental do SEI Modern, sobre o SEI Pro Lab 3.9.7. Só leitura.

### Adicionado
- `sei-modern/`: área de trabalho em três colunas sobre o SEI (Preact em Shadow DOM), ativada pela opção
  "SEI Modern (experimental)" (desligada de fábrica), pelo botão flutuante ou por Alt+Shift+M.
- Visões: visão geral, recebidos, gerados, atribuídos a mim, pendências, prazos, acompanhamento especial, favoritos,
  histórico (só leitura), pesquisa (localizar pelo número) e atalhos para blocos de assinatura na tela nativa.
- Lista virtualizada (tabela, lista compacta e quadro só leitura), com:
  - busca instantânea com operadores, filtros rápidos, facetas e filtros salvos;
  - agrupamento, ordenação e seleção múltipla.
- Painel com:
  - documentos da árvore e leitor integrado (HTML em quadro sem scripts, PDF no leitor do navegador);
  - tramitações, detalhes, relacionados e abas internas.
- Temas claro, escuro e automático; densidade; larguras redimensionáveis; preferências por instância do SEI e usuário.
- Demonstração com dados fictícios (`html/sei-modern-demo.html`).
- SEI falso para testes (`npm run sei-falso`) e testes:
  - 55 de unidade;
  - 7 de ponta a ponta com a extensão real no Chromium.
- Empacotamento descompactado (`npm run empacotar`).
- Documentação: `AGENTS.md`, `docs/ARCHITECTURE.md`, `ROADMAP.md`, `SECURITY.md`, `COMPATIBILITY.md`,
  `DESIGN_SYSTEM.md` e `UPSTREAM.md`.

### Alterado (fora de `sei-modern/`, aditivo)
- `dist/manifest.json`: content script `js/init_sei_modern.js` (sem permissão nova).
- `opcoes-pagina`: opção `seimodern` (só no Lab) e contagens dos testes de paridade.

### Limitações conhecidas
- Não validado num SEI real; árvore e documentos no SEI 5 sem tela real de teste; Firefox não testado.
- Escritas só pela interface original.
