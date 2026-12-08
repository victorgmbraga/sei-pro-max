/**
 * Trechos do conteúdo para o cartão de prévia dos documentos (Fase 2 · C).
 *
 * - Só com a preferência "Prévia do conteúdo ao passar o mouse" LIGADA: desligada, `ler` devolve `null` sem tocar
 *   na fonte (nenhuma requisição).
 * - Uma leitura por vez: começar outra cancela a anterior (e o adaptador ainda passa pelo limitador dele).
 * - Só em memória, poucos itens, e some com a aba do processo (`podar`). Nada vai para armazenamento, log ou
 *   diagnóstico.
 */
import type { FonteDados } from '../adaptadores/fonte';
import type { DocumentoProcesso } from '../dominio/detalhe';
import { temTrecho } from '../dominio/trecho';

export const MAX_TRECHOS = 12;

export interface ControlePrevias {
  /** A fonte sabe ler trecho deste documento (sem olhar a preferência). */
  suporta(d: DocumentoProcesso): boolean;
  /** Já lido nesta aba. */
  emMemoria(idProcesso: string, idDocumento: string): string | undefined;
  /**
   * Lê o trecho. `null` quando não se aplica: preferência desligada, fonte sem trecho, PDF/externo/cancelado.
   * Rejeita com `AbortError` se cancelado.
   */
  ler(idProcesso: string, d: DocumentoProcesso, sinal?: AbortSignal): Promise<string | null>;
  /** Esquece os trechos de processos que não estão mais em aba nenhuma. */
  podar(abas: readonly string[]): void;
  /** Quantos trechos estão em memória (só para testes). */
  tamanho(): number;
}

export function criarPrevias(fonte: FonteDados, ligada: () => boolean, maximo = MAX_TRECHOS): ControlePrevias {
  // Map mantém a ordem de inserção: o primeiro é o mais antigo.
  const cache = new Map<string, string>();
  let atual: AbortController | null = null;
  const chave = (idProcesso: string, idDocumento: string) => `${idProcesso}\u0000${idDocumento}`;

  const suporta = (d: DocumentoProcesso) => !!fonte.trecho && temTrecho(d, fonte.conteudo(d));

  return {
    suporta,
    emMemoria: (idProcesso, idDocumento) => cache.get(chave(idProcesso, idDocumento)),

    async ler(idProcesso, d, sinal) {
      if (!ligada() || !suporta(d)) return null;
      const k = chave(idProcesso, d.id);
      const pronto = cache.get(k);
      if (pronto !== undefined) return pronto;
      atual?.abort();
      const controle = new AbortController();
      atual = controle;
      const cancelar = () => controle.abort();
      sinal?.addEventListener('abort', cancelar, { once: true });
      if (sinal?.aborted) controle.abort();
      try {
        const texto = await fonte.trecho!(d, controle.signal);
        if (controle.signal.aborted) throw new DOMException('Cancelado', 'AbortError');
        cache.set(k, texto);
        while (cache.size > maximo) cache.delete(cache.keys().next().value!);
        return texto;
      } finally {
        sinal?.removeEventListener('abort', cancelar);
        if (atual === controle) atual = null;
      }
    },

    podar(abas) {
      const manter = new Set(abas);
      for (const k of [...cache.keys()]) if (!manter.has(k.split('\u0000')[0]!)) cache.delete(k);
      if (!abas.length) atual?.abort();
    },

    tamanho: () => cache.size,
  };
}
