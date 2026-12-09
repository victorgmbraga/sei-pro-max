/** Larguras das colunas da tabela e quais cabem no espaço disponível (puro, testado em tests/unit). */
import type { ColunaTabela } from '../persistencia/preferencias';

/** As colunas da preferência e as que só uma visão mostra (`acompanhamento`: grupo e observação, no Acompanhamento especial). */
export type ColunaLista = ColunaTabela | 'acompanhamento';

export const LARGURAS: Record<ColunaLista, string> = {
  acompanhamento: 'minmax(180px, 1.6fr)',
  tipo: 'minmax(140px, 1.2fr)',
  especificacao: 'minmax(160px, 1.6fr)',
  responsavel: 'minmax(90px, 0.6fr)',
  marcadores: 'minmax(130px, 1fr)',
  prazo: 'minmax(120px, 0.7fr)',
  movimentacao: 'minmax(100px, 0.5fr)',
  anotacao: 'minmax(130px, 1fr)',
  sinais: '84px',
  caixa: 'minmax(80px, 0.4fr)', // Fase 2 · C
};
/** Largura mínima de cada coluna (o primeiro número de LARGURAS). */
export const MINIMO: Record<ColunaLista, number> = { acompanhamento: 180, tipo: 140, especificacao: 160, responsavel: 90, marcadores: 130, prazo: 120, movimentacao: 100, anotacao: 130, sinais: 84, caixa: 80 }; // caixa: Fase 2 · C
/** Quando falta espaço (painel aberto, janela estreita), as colunas saem nesta ordem, da última para a primeira. */
export const PRIORIDADE: ColunaLista[] = ['acompanhamento', 'especificacao', 'prazo', 'marcadores', 'responsavel', 'tipo', 'movimentacao', 'sinais', 'anotacao', 'caixa']; // caixa: Fase 2 · C
// 240: o número do processo com estrela de favorito e marca "novo" (Fase 2) sem cortar.
export const FIXAS = 36 + 240;

/** Colunas escolhidas que cabem na largura disponível, mantendo a ordem de exibição. */
export function colunasQueCabem<C extends ColunaLista>(escolhidas: readonly C[], largura: number): C[] {
  if (largura <= 0) return [...escolhidas];
  let resto = largura - FIXAS;
  const cabem = new Set<ColunaLista>();
  for (const c of PRIORIDADE) {
    if (!(escolhidas as readonly ColunaLista[]).includes(c)) continue;
    if (MINIMO[c] > resto) break;
    resto -= MINIMO[c];
    cabem.add(c);
  }
  return escolhidas.filter((c) => cabem.has(c));
}
