/** Quadro: o total de cartões desenhados de início fica limitado, dividido entre as colunas. */
import { describe, expect, it } from 'vitest';
import { LIMITE, limiteInicialPorColuna, MAX_CARTOES } from '../../src/ui/workspace/limitesQuadro';

describe('cartões iniciais por coluna do quadro', () => {
  it('até 10 colunas, 60 por coluna (como antes)', () => {
    for (const n of [0, 1, 5, 10]) expect(limiteInicialPorColuna(n)).toBe(LIMITE);
  });
  it('com mais colunas, o total fica perto de 600; nunca menos de 10 por coluna', () => {
    expect(limiteInicialPorColuna(15)).toBe(40);
    expect(limiteInicialPorColuna(60)).toBe(10);
    for (const n of [11, 15, 24, 40, 60]) expect(n * limiteInicialPorColuna(n)).toBeLessThanOrEqual(MAX_CARTOES);
    expect(limiteInicialPorColuna(200)).toBe(10);
  });
});
