/**
 * Entrega 3 · C: o que acontece ao mover um cartão do quadro para outra coluna. Funções puras.
 *
 * Mover NUNCA grava: só diz qual diálogo de ação abrir e com que valores (ver `preenchimentoAcao.ts`). As colunas
 * vêm do `agrupar` da grade (`grade-controle/src/modelo/grupos.ts`): por marcador, `m:<nome>` e `sem`; por
 * responsável, `u:<sigla>` e `sem`. Tipo e prazo não são ações do processo: não aceitam soltar.
 */
import type { ColunasQuadro } from '../../persistencia/preferencias';
import { ROTULO_ACAO } from '../../dominio/acoes';
import { descreverPreenchimento, type PreenchimentoAcao } from '../preenchimentoAcao';

/** As colunas deste agrupamento aceitam soltar (e o menu "Mover para…")? */
export const quadroAceitaMover = (colunas: ColunasQuadro): boolean => colunas === 'marcador' || colunas === 'responsavel';

/** Coluna → ação preenchida. `null`: a coluna não corresponde a uma ação (tipo, prazo, "Sem marcador"). */
export function acaoDaColuna(colunas: ColunasQuadro, chave: string): PreenchimentoAcao | null {
  if (colunas === 'marcador') return chave.startsWith('m:') && chave.length > 2 ? { tipo: 'marcador', marcador: chave.slice(2) } : null;
  if (colunas === 'responsavel') {
    if (chave === 'sem') return { tipo: 'atribuir', sigla: null };
    return chave.startsWith('u:') && chave.length > 2 ? { tipo: 'atribuir', sigla: chave.slice(2) } : null;
  }
  return null;
}

/** Mover da coluna `origem` para `destino`: a ação preenchida, ou `null` (mesma coluna ou coluna sem ação). */
export function acaoAoMover(colunas: ColunasQuadro, origem: string, destino: string): PreenchimentoAcao | null {
  return origem === destino ? null : acaoDaColuna(colunas, destino);
}

/** Por que a coluna não aceita o cartão (dica do cursor e do menu). */
export function motivoSemMover(colunas: ColunasQuadro, chave: string): string {
  if (colunas === 'tipo') return 'O tipo do processo não se muda pelo quadro.';
  if (colunas === 'prazo') return 'O prazo não se muda pelo quadro.';
  if (colunas === 'marcador' && chave === 'sem') return 'Para retirar um marcador, use Ações › Marcador no processo.';
  return 'Esta coluna não corresponde a uma ação do processo.';
}

/** Anúncio do que mover para a coluna faz (item do menu "Mover para…" e leitor de tela). */
export function anuncioDoMover(pre: PreenchimentoAcao): string {
  return `Abre “${ROTULO_ACAO[pre.tipo]}” para ${descreverPreenchimento(pre)}. Nada é gravado antes de você revisar e confirmar.`;
}
