/**
 * Cartão de prévia dos documentos da árvore (Fase 2 · C).
 *
 * - Mouse parado 500 ms sobre o documento, ou foco pelo teclado: mostra o que JÁ está em memória (nenhuma leitura).
 * - Trecho do conteúdo: só com a preferência "Prévia do conteúdo ao passar o mouse" ligada, só para documento gerado
 *   no SEI, depois de ~700 ms sobre ele. Sair do item cancela a leitura. O trecho é TEXTO (o Preact o escapa).
 * - Só na lista de DOCUMENTOS de um processo já aberto. Nunca na linha de processo da lista: abrir a árvore registra
 *   a visualização no SEI.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DocumentoProcesso } from '../../dominio/detalhe';
import { useStore } from '../../estado/store';
import { Carregando } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { ROTULO_NIVEL } from '../formato';
import { I } from '../icones';

export const ATRASO_CARTAO = 500;
export const ATRASO_TRECHO = 700;
const LARGURA = 340;
const ID_CARTAO = 'sm-previa-doc';

interface Alvo {
  d: DocumentoProcesso;
  /** Posição (viewport) do item quando o cartão abriu. */
  ret: { top: number; bottom: number; left: number; right: number };
  /** Quanto falta, depois de o cartão aparecer, para pedir o trecho. */
  atrasoTrecho: number;
}

function formatoDe(d: DocumentoProcesso): string {
  if (d.externo) return `Documento externo${d.formato ? ` · ${d.formato.toUpperCase()}` : ''}`;
  if (d.formato === 'pdf') return 'PDF';
  return 'Gerado no SEI';
}

function posicao(ret: Alvo['ret'], janela: Window | null): JSX.CSSProperties {
  const vw = janela?.innerWidth ?? 1280;
  const vh = janela?.innerHeight ?? 800;
  const alturaMax = Math.min(440, vh - 16);
  let left: number;
  let top = ret.top;
  if (ret.right + 8 + LARGURA <= vw - 8) left = ret.right + 8;
  else if (ret.left - 8 - LARGURA >= 8) left = ret.left - 8 - LARGURA;
  else {
    left = Math.min(Math.max(8, ret.left), vw - LARGURA - 8);
    top = ret.bottom + 4;
  }
  top = Math.max(8, Math.min(top, vh - alturaMax - 8));
  return { left: Math.max(8, left), top, width: LARGURA, maxHeight: alturaMax };
}

function Cartao({ idProcesso, alvo }: { idProcesso: string; alvo: Alvo }) {
  const ws = useWorkspace();
  const ligada = useStore(ws.store, (e) => e.prefs.previaConteudo);
  const { d } = alvo;
  const suporta = ws.previas.suporta(d);
  const [trecho, setTrecho] = useState<{ estado: 'esperando' | 'lendo' | 'pronto' | 'erro'; texto?: string }>(() => {
    const t = ws.previas.emMemoria(idProcesso, d.id);
    return t !== undefined ? { estado: 'pronto', texto: t } : { estado: 'esperando' };
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ligada || !suporta || trecho.estado === 'pronto') return;
    const controle = new AbortController();
    const relogio = setTimeout(() => {
      setTrecho({ estado: 'lendo' });
      ws.previas.ler(idProcesso, d, controle.signal).then(
        (texto) => {
          if (!controle.signal.aborted) setTrecho(texto === null ? { estado: 'erro' } : { estado: 'pronto', texto });
        },
        () => {
          if (!controle.signal.aborted) setTrecho({ estado: 'erro' });
        },
      );
    }, alvo.atrasoTrecho);
    return () => {
      clearTimeout(relogio);
      controle.abort();
    };
  }, [ligada, suporta, idProcesso, d.id]);

  const janela = ref.current?.ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : null);
  return (
    <div ref={ref} id={ID_CARTAO} role="tooltip" class="sm-previa-doc" style={posicao(alvo.ret, janela)}>
      <div class="cab">
        <I n={d.externo ? 'arquivo' : 'documento'} t={15} />
        <strong>{d.titulo}</strong>
      </div>
      <dl>
        <dt>Número SEI</dt>
        <dd class="sm-mono">{d.numero || '—'}</dd>
        <dt>Formato</dt>
        <dd>{formatoDe(d)}</dd>
        {d.unidadeGeradora && (
          <>
            <dt>Unidade</dt>
            <dd>{d.unidadeGeradora}</dd>
          </>
        )}
        <dt>Acesso</dt>
        <dd>{ROTULO_NIVEL[d.nivel]}</dd>
        {d.pasta && (
          <>
            <dt>Pasta</dt>
            <dd>{/(\d+)$/.exec(d.pasta)?.[1] ?? 'sim'}</dd>
          </>
        )}
        <dt>Assinaturas</dt>
        <dd>{d.assinaturas.length ? d.assinaturas.join('; ') : d.assinado ? 'Assinado' : 'Sem assinatura'}</dd>
        {d.cancelado && (
          <>
            <dt>Situação</dt>
            <dd>Cancelado</dd>
          </>
        )}
      </dl>
      <div class="trecho">
        {!suporta ? (
          <span class="sm-fraco">{d.externo || d.formato === 'pdf' ? 'PDF e documento externo: a prévia mostra só os dados acima.' : 'Sem trecho para este documento.'}</span>
        ) : !ligada ? (
          <span class="sm-fraco">Trecho do conteúdo: ligue “Prévia do conteúdo ao passar o mouse” em Configurações.</span>
        ) : trecho.estado === 'pronto' ? (
          <p data-trecho="">{trecho.texto || 'Documento sem texto.'}</p>
        ) : trecho.estado === 'lendo' ? (
          <Carregando texto="Lendo trecho…" t={13} />
        ) : trecho.estado === 'erro' ? (
          <span class="sm-fraco">Não foi possível ler o trecho. Abra o documento no leitor.</span>
        ) : (
          <span class="sm-fraco">Pare sobre o documento para ler um trecho…</span>
        )}
      </div>
    </div>
  );
}

/**
 * Liga o cartão aos itens da lista de documentos. Devolve as propriedades de cada item e o cartão a desenhar (fora
 * da `<ul>`, posição fixa).
 */
export function usePreviaDocumentos(idProcesso: string) {
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelar = () => {
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = null;
  };
  const esconder = () => {
    cancelar();
    setAlvo(null);
  };
  useEffect(() => esconder, [idProcesso]);

  const mostrar = (d: DocumentoProcesso, el: HTMLElement, atrasoTrecho: number) => {
    const r = el.getBoundingClientRect();
    setAlvo({ d, ret: { top: r.top, bottom: r.bottom, left: r.left, right: r.right }, atrasoTrecho });
  };

  const propsDoItem = (d: DocumentoProcesso) => ({
    'aria-describedby': alvo?.d.id === d.id ? ID_CARTAO : undefined,
    onMouseEnter: (e: MouseEvent) => {
      const el = e.currentTarget as HTMLElement;
      cancelar();
      relogio.current = setTimeout(() => mostrar(d, el, ATRASO_TRECHO - ATRASO_CARTAO), ATRASO_CARTAO);
    },
    onMouseLeave: esconder,
    onMouseDown: esconder,
    onFocus: (e: FocusEvent) => {
      const el = e.currentTarget as HTMLElement;
      let peloTeclado = true;
      try {
        peloTeclado = el.matches(':focus-visible');
      } catch {
        /* navegador sem :focus-visible: trata como teclado */
      }
      if (!peloTeclado) return;
      cancelar();
      mostrar(d, el, ATRASO_TRECHO);
    },
    onBlur: esconder,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Escape' && alvo) {
        e.preventDefault();
        e.stopPropagation();
        esconder();
      }
    },
  });

  const cartao = alvo ? <Cartao key={`${idProcesso}:${alvo.d.id}`} idProcesso={idProcesso} alvo={alvo} /> : null;
  return { propsDoItem, cartao, esconder };
}
