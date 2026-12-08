/**
 * Entrega 3 · C: opções de marcador com a cor, a partir da leitura do `sei-nucleo` que mantém o ícone de cada opção
 * (`lerOpcoesMarcador`, `data-imagesrc="svg/marcador_<cor>.svg?…"` na tela "Adicionar Marcador").
 */
import type { OpcaoLista } from '../../../../sei-nucleo/src/dominio/painelProcesso';
import type { OpcaoAcao } from '../../dominio/acoes';
import { corDoIconeMarcador } from '../../dominio/corMarcador';

export function opcoesDeMarcador(itens: readonly OpcaoLista[]): OpcaoAcao[] {
  return itens.map((o) => {
    const cor = corDoIconeMarcador(o.icone);
    return { id: o.valor, nome: o.texto, ...(cor ? { cor } : {}) };
  });
}
