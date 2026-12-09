# Instruções para agentes

Este repositório é um fork do SEI Pro (extensão MV3 para o SEI) com o **SEI Pro Max** (`area-trabalho/`): uma área de
trabalho em três colunas sobre a interface original. Leia antes de mudar algo:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): auditoria, decisões e mapa do código
- [docs/SECURITY.md](docs/SECURITY.md): regras de segurança e privacidade (obrigatórias)
- [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md): o que foi testado e o que precisa de SEI real
- [docs/UPSTREAM.md](docs/UPSTREAM.md): o que o SEI Pro Max toca fora da própria pasta

## Regras inegociáveis

1. **Nunca montar link assinado do SEI** (`infra_hash`): o SEI desloga o usuário. Use só links que o SEI entregou,
   validados com `linkMesmaOrigem`.
2. **Não inventar endpoint, seletor ou comportamento do SEI.** Toda leitura nova precisa de uma tela real anonimizada
   em `sei-nucleo/tests/fixtures` (ver o LEIAME de lá) e de teste.
3. **Não ler processo sigiloso** no painel. Não contornar autenticação, permissão ou sigilo.
4. **Nada sai do navegador**: sem telemetria, sem servidor externo, sem IA. Nada de dado processual em log (use
   `registrarFalha`, que registra só o código).
5. **Sem escrita automática no SEI.** Ação de escrita futura: só com confirmação explícita e preservando as do SEI.
6. **Testes só com dado fictício ou anonimizado.**
7. **Não declarar pronto sem testar**; separar "testado" de "precisa de SEI real".
8. **Não fazer push, publicar ou distribuir** sem autorização. O remoto `upstream` tem push desligado.
9. Mudanças fora de `area-trabalho/` só quando inevitáveis e registradas em `docs/UPSTREAM.md`.

## Fluxo

```bash
cd area-trabalho
npm install
npm run tipos && npm run verificar     # tipos + unidade
npm run e2e                            # build + ponta a ponta (Chromium com a extensão real)
```

O repositório mantém apenas `area-trabalho/`, os 7 módulos upstream importados por ele (`sei-nucleo`, `sei-comum`,
`grade-controle`, `favoritos`, `prazos`, `historico`, `anotacoes-controle`) e `dist/`. Os `dist/js/init_*.js` são
gerados, nunca editados à mão. Código em pt-BR (nomes, comentários, mensagens), como no restante do projeto.
