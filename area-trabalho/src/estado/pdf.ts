/**
 * Modo "Selecionar para PDF" dos documentos do processo (Entrega 3 · A).
 *
 * - Abrir o modo, marcar e desmarcar não fazem requisição nenhuma: tudo vem da árvore já em memória.
 * - Gerar só por chamada explícita (`gerar`, ligada ao clique no botão). Uma geração por vez; cancelável
 *   (AbortController). Cancelar depois que o SEI recebeu o pedido só descarta a resposta: gerar não altera o processo.
 * - O resultado (link e nome) fica só neste estado em memória, e some ao fechar o modo, mudar a seleção ou fechar a aba
 *   do processo. Nada vai para armazenamento, log ou diagnóstico (que conta só o resultado ou o código do erro).
 */
import type { FonteDados } from '../adaptadores/fonte';
import type { DetalheProcesso } from '../dominio/detalhe';
import type { Processo } from '../dominio/processos';
import { linkSeguroDoPdf } from '../dominio/pdf';
import { contarPdf } from '../diagnostico/contadores';
import { codigoDoErro } from '../seguranca/registro';
import { criarStore, type Store } from './store';

export interface ResultadoPdf {
  link: string;
  nome: string;
  /** Ids que ficaram fora do PDF (a interface mostra os títulos que já tem em memória). */
  foraDoPdf: string[];
  /** Quantos documentos entraram. */
  incluidos: number;
}

export interface EstadoPdf {
  /** Processo com o modo de seleção aberto (um por vez nesta aba); `null` = modo fechado. */
  idProcesso: string | null;
  marcados: ReadonlySet<string>;
  fase: 'escolher' | 'gerando' | 'pronto' | 'erro';
  resultado?: ResultadoPdf;
  erro?: string;
  /** Informação curta (ex.: geração cancelada). */
  aviso?: string;
  /** Muda a cada abertura do modo: a interface leva o foco à barra de seleção. */
  pedidoFoco: number;
}

export interface ControlePdf {
  store: Store<EstadoPdf>;
  /** A fonte sabe gerar PDF, o processo não é sigiloso e a árvore (se já lida) oferece o PDF do processo. */
  disponivel(p: Processo | undefined, detalhe?: DetalheProcesso): boolean;
  abrir(idProcesso: string): void;
  fechar(): void;
  alternar(idDocumento: string): void;
  /** Marca exatamente estes ids ("Todos"). */
  marcar(ids: readonly string[]): void;
  /** Desmarca tudo ("Nenhum"). */
  limpar(): void;
  /** Gera o PDF com `ids` (na ordem da árvore). Só por clique explícito. */
  gerar(p: Processo, ids: readonly string[]): Promise<void>;
  cancelar(): void;
  /** Fecha o modo se o processo saiu de todas as abas. */
  podar(abas: readonly string[]): void;
}

/** `falhou`: registra a falha (só o código) e devolve a mensagem para o usuário (a do workspace). */
export function criarControlePdf(fonte: FonteDados, falhou: (onde: string, e: unknown) => { erro: string; codigo: string }): ControlePdf {
  const vazio = (): Omit<EstadoPdf, 'pedidoFoco'> => ({ idProcesso: null, marcados: new Set(), fase: 'escolher' });
  const store = criarStore<EstadoPdf>({ ...vazio(), pedidoFoco: 0 });
  let atual: AbortController | null = null;

  function interromper() {
    atual?.abort();
    atual = null;
  }

  /** Nova seleção: o resultado anterior (se houver) perde o sentido. */
  function mudarSelecao(marcados: ReadonlySet<string>) {
    const s = store.get();
    if (!s.idProcesso || s.fase === 'gerando') return;
    store.set({ marcados, fase: 'escolher', resultado: undefined, erro: undefined, aviso: undefined });
  }

  return {
    store,
    disponivel: (p, detalhe) => !!p && !p.sigiloso && typeof fonte.gerarPdf === 'function' && detalhe?.pdf !== false,

    abrir(idProcesso) {
      const s = store.get();
      if (s.idProcesso === idProcesso) {
        store.set({ pedidoFoco: s.pedidoFoco + 1 });
        return;
      }
      interromper();
      store.set({ ...vazio(), idProcesso, resultado: undefined, erro: undefined, aviso: undefined, pedidoFoco: s.pedidoFoco + 1 });
    },

    fechar() {
      interromper();
      store.set({ ...vazio(), resultado: undefined, erro: undefined, aviso: undefined });
    },

    alternar(id) {
      const m = new Set(store.get().marcados);
      if (m.has(id)) m.delete(id);
      else m.add(id);
      mudarSelecao(m);
    },

    marcar(ids) {
      mudarSelecao(new Set(ids));
    },

    limpar() {
      mudarSelecao(new Set());
    },

    async gerar(p, ids) {
      const s = store.get();
      if (s.idProcesso !== p.id || s.fase === 'gerando' || !ids.length || !fonte.gerarPdf || p.sigiloso) return;
      interromper();
      const controle = new AbortController();
      atual = controle;
      store.set({ fase: 'gerando', resultado: undefined, erro: undefined, aviso: undefined });
      try {
        const r = await fonte.gerarPdf(p, [...ids], controle.signal);
        if (controle.signal.aborted) throw new DOMException('Cancelado', 'AbortError');
        const link = linkSeguroDoPdf(r.link);
        if (!link) throw new DOMException('Link de arquivo recusado', 'SecurityError');
        contarPdf('pronto');
        if (store.get().idProcesso !== p.id || atual !== controle) return;
        const pedidos = new Set(ids);
        const fora = r.foraDoPdf.filter((id) => pedidos.has(id));
        store.set({ fase: 'pronto', resultado: { link, nome: r.nome, foraDoPdf: fora, incluidos: ids.length - fora.length } });
      } catch (e) {
        const codigo = codigoDoErro(e);
        if (codigo === 'CANCELADO') {
          if (store.get().idProcesso === p.id && atual === controle) store.set({ fase: 'escolher', aviso: 'Geração do PDF cancelada. Nada foi alterado no processo.' });
          return;
        }
        contarPdf(codigo);
        const { erro } = falhou('pdf', e);
        if (store.get().idProcesso === p.id && atual === controle) store.set({ fase: 'erro', erro });
      } finally {
        if (atual === controle) atual = null;
      }
    },

    cancelar() {
      const s = store.get();
      if (s.fase !== 'gerando' || !atual) return;
      const c = atual;
      // O estado muda já: o `finally` da geração vê `atual` diferente e não sobrescreve.
      atual = null;
      c.abort();
      store.set({ fase: 'escolher', aviso: 'Geração do PDF cancelada. Nada foi alterado no processo.' });
    },

    podar(abas) {
      const id = store.get().idProcesso;
      if (id && !abas.includes(id)) this.fechar();
    },
  };
}
