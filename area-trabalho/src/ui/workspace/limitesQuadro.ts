/**
 * Quantos cartões o quadro desenha de início. Cada coluna mostra até `LIMITE` e cresce de `LIMITE` em `LIMITE` em
 * "Mostrar mais". Com muitas colunas (uma unidade com dezenas de tipos de processo, colunas por tipo), 60 por coluna
 * viram milhares de cartões, e desenhá-los trava a tela (medido em `tests/e2e/desempenho.spec.ts`: 900 cartões, perto
 * de 0,2 s). Por isso o total inicial fica em torno de `MAX_CARTOES`, dividido entre as colunas, com um mínimo por
 * coluna.
 */
export const LIMITE = 60;
export const MAX_CARTOES = 600;
const MINIMO = 10;

/** Cartões que cada coluna mostra antes de "Mostrar mais", para `colunas` colunas. */
export function limiteInicialPorColuna(colunas: number): number {
  return Math.max(MINIMO, Math.min(LIMITE, Math.floor(MAX_CARTOES / Math.max(1, colunas))));
}
