/**
 * Página de demonstração (página da própria extensão, sem SEI): o workspace completo com dados fictícios.
 * Preferências da demonstração ficam no chrome.storage.local da extensão (chave própria `demonstracao.sei-pro-max`)
 * ou só em memória, quando aberta fora da extensão. As notas locais (Fase 2 · B) usam a mesma área.
 */
import { areaChrome, areaMemoria, type Area } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../adaptadores/demo/fonteDemo';
import { criarWorkspace } from '../estado/workspace';
import { criarArmazemPreferencias } from '../persistencia/preferencias';
import { criarArmazemBackup } from '../persistencia/backup';
import { criarArmazemNotas } from '../persistencia/notas'; // Fase 2 · B
import { criarArmazemIdade } from '../persistencia/idade'; // Fase 2 · C
import { criarArmazemHistorico } from '../persistencia/historico';
import { montarWorkspace } from '../ui/montar';

const parametros = new URLSearchParams(location.search);
// Até 12.000: o teto da carga do SEI real (6.000 por grupo, recebidos e gerados; `MAX_PAGINAS` da grade-controle).
const quantidade = Math.min(12_000, Math.max(10, Number(parametros.get('n')) || 1200));
const latencia = parametros.has('rapido') ? 0 : 1;
const area: Area = typeof chrome !== 'undefined' && chrome.storage?.local ? areaChrome(chrome.storage.local, 'local') : areaMemoria();

// `lote` e `espera` simulam a carga do SEI (100 por página, uma página por vez): teste de desempenho.
const lote = Number(parametros.get('lote')) || undefined;
const esperaLote = parametros.has('espera') ? Math.max(0, Number(parametros.get('espera')) || 0) : undefined;
const fonte = criarFonteDemo({ quantidade, latencia, ...(lote ? { lote } : {}), ...(esperaLote !== undefined ? { esperaLote } : {}) });
const ctx = fonte.contexto();
const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, ctx.usuario.login), {
  sairParaOriginal() {
    ws.avisar('Na demonstração não há interface original do SEI. No SEI real, este botão volta à tela nativa.', 'info');
  },
  trocarUnidade() {
    ws.avisar('Na demonstração há uma única unidade fictícia.', 'info');
  },
  notas: criarArmazemNotas(area, ctx.host, ctx.usuario.login), // Fase 2 · B
  idade: criarArmazemIdade(area, ctx.host, ctx.usuario.login, ctx.unidade.id), // Fase 2 · C
  historico: criarArmazemHistorico(area, ctx.host, ctx.usuario.login, ctx.unidade),
  backup: criarArmazemBackup(area, ctx.host, ctx.usuario.login),
});
montarWorkspace(document, ws, document.body);
void ws.iniciar();
addEventListener('pagehide', () => void ws.encerrar(), { once: true }); // Fase 2 · C: grava a idade pendente ao sair
(globalThis as { __seiProMax?: unknown }).__seiProMax = { ws, fonte };
