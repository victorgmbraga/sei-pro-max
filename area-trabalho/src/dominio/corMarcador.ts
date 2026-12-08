/**
 * Entrega 3 · C: cor do marcador a partir do ícone que o SEI mostra (`svg/marcador_azul_marinho.svg?18` →
 * `azul_marinho`).
 *
 * A regra é a da grade (`MarcadorLinha.cor`, lida em `grade-controle/src/leitura/linha.ts`, que não a exporta e não é
 * alterada daqui). O teste `tests/unit/cor-marcador.test.ts` confere que as duas leituras dão a mesma cor numa linha
 * real da caixa; se a grade passar a exportar a regra, troque esta por ela.
 */
export function corDoIconeMarcador(src: string | undefined | null): string {
  return /marcador_([a-z0-9_]+)\.svg/i.exec(src ?? '')?.[1] ?? '';
}
