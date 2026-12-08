/**
 * Entrega 3 · C: mover um cartão do quadro (arrastar ou menu "Mover para…") abre o diálogo de ação JÁ PREENCHIDO.
 *
 * Mover NUNCA grava. Só abre o diálogo da ação (Marcador ou Atribuir), que segue o fluxo normal: Revisar → prévia do
 * SEI → "Confirmar e gravar no SEI". Regras:
 * - processo sigiloso não se move (nem arrasta, nem tem menu);
 * - só ações que o SEI oferece no processo, como no menu "Ações" (`acoesDoProcesso`, lidas da árvore). Se a árvore
 *   ainda não foi lida, o processo é ABERTO (o mesmo que clicar no cartão: ação explícita do usuário, nunca por passar
 *   o mouse ou arrastar por cima) e o diálogo abre quando as ações chegam.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ROTULO_ACAO } from '../../dominio/acoes';
import type { Processo } from '../../dominio/processos';
import { useStore } from '../../estado/store';
import { useWorkspace } from '../contexto';
import { acoesDoProcesso } from '../formularioAcao';
import { I } from '../icones';
import type { PreenchimentoAcao } from '../preenchimentoAcao';
import { useAcoes } from './Acoes';
import { anuncioDoMover } from './arrastarQuadro';

interface Pedido {
  id: string;
  pre: PreenchimentoAcao;
  origem: HTMLElement | null;
}

/** `pedir(p, pre, origem)`: abre o diálogo preenchido, lendo antes as ações do processo se preciso. */
export function useMoverNoQuadro(): (p: Processo, pre: PreenchimentoAcao, origem: HTMLElement | null) => void {
  const ws = useWorkspace();
  const acoes = useAcoes();
  const [pendente, setPendente] = useState<Pedido | null>(null);
  const detalhe = useStore(ws.store, (e) => (pendente ? e.detalhes[pendente.id] : undefined));
  const aberto = useStore(ws.store, (e) => e.aberto);

  const seguir = (pedido: Pedido) => {
    const s = ws.store.get();
    const p = s.porId.get(pedido.id);
    const r = s.detalhes[pedido.id];
    if (!p || p.sigiloso || r?.estado !== 'pronto' || !r.dados) return;
    if (!acoesDoProcesso(p, r.dados).includes(pedido.pre.tipo)) {
      ws.avisar(`O SEI não oferece “${ROTULO_ACAO[pedido.pre.tipo]}” no processo ${p.protocolo}. Nada foi alterado.`, 'info');
      return;
    }
    acoes.abrir(pedido.pre.tipo, pedido.id, pedido.origem, pedido.pre);
  };

  useEffect(() => {
    if (!pendente) return;
    // A pessoa abriu outro processo (ou fechou o painel) antes de a árvore chegar: o pedido cai. Sem isso, o diálogo
    // abriria sobre outro processo, ou mais tarde, ao reabrir este.
    if (aberto !== pendente.id) {
      setPendente(null);
      ws.avisar('Mover cancelado: outro processo foi aberto ou o painel foi fechado. Nada foi alterado.', 'info');
      return;
    }
    if (!detalhe) return;
    if (detalhe.estado === 'pronto' && detalhe.dados) {
      setPendente(null);
      seguir(pendente);
    } else if (detalhe.estado === 'erro') {
      setPendente(null);
      ws.avisar('Não foi possível ler as ações do processo. Nada foi alterado.', 'erro');
    }
  }, [detalhe, pendente, aberto]);

  return (p, pre, origem) => {
    if (p.sigiloso) {
      ws.avisar('Processo sigiloso: use a interface original do SEI.', 'info');
      return;
    }
    const pedido: Pedido = { id: p.id, pre, origem };
    const r = ws.store.get().detalhes[p.id];
    if (r?.estado === 'pronto' && r.dados) return seguir(pedido);
    // Como o menu "Ações": as ações vêm da árvore, lida ao abrir o processo (o mesmo que clicar no cartão).
    ws.avisar('Abrindo o processo para conferir as ações que o SEI oferece…', 'info');
    setPendente(pedido);
    ws.abrir(p.id);
  };
}

export interface ColunaDestino {
  chave: string;
  rotulo: string;
  pre: PreenchimentoAcao;
}

/**
 * Botão e menu "Mover para…" do cartão (alternativa de teclado ao arrastar). Também abre pelo cartão focado com a
 * tecla de menu de contexto ou Shift+F10. O menu fica em `position: fixed` para não ser cortado pela coluna.
 */
export function MenuMover({
  p,
  destinos,
  aberto,
  aoAbrir,
  aoEscolher,
}: {
  p: Processo;
  destinos: readonly ColunaDestino[];
  aberto: boolean;
  aoAbrir: (abrir: boolean) => void;
  aoEscolher: (d: ColunaDestino, botao: HTMLElement | null) => void;
}) {
  const ancora = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!aberto || !botao.current) return;
    const r = botao.current.getBoundingClientRect();
    const largura = 260;
    const left = Math.max(8, Math.min(r.right - largura, window.innerWidth - largura - 8));
    setPos(r.bottom + 300 > window.innerHeight ? { bottom: window.innerHeight - r.top + 4, left } : { top: r.bottom + 4, left });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => {
      if (!e.composedPath().includes(ancora.current!)) aoAbrir(false);
    };
    const raiz = ancora.current?.getRootNode() as Document | ShadowRoot;
    raiz.addEventListener('mousedown', fora as EventListener, true);
    return () => raiz.removeEventListener('mousedown', fora as EventListener, true);
  }, [aberto]);

  useEffect(() => {
    if (aberto && pos) lista.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [aberto, pos]);

  const fechar = () => {
    aoAbrir(false);
    botao.current?.focus();
  };
  const teclas = (e: KeyboardEvent) => {
    const itens = [...(lista.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = itens.indexOf(e.target as HTMLElement);
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowDown') itens[(i + 1) % itens.length]?.focus();
    else if (e.key === 'ArrowUp') itens[(i - 1 + itens.length) % itens.length]?.focus();
    else if (e.key === 'Home') itens[0]?.focus();
    else if (e.key === 'End') itens[itens.length - 1]?.focus();
    else if (e.key === 'Tab') return aoAbrir(false);
    else return;
    // As teclas do menu não acionam os atalhos do workspace.
    e.preventDefault();
    e.stopPropagation();
  };

  let corpo: ComponentChildren;
  if (!destinos.length) corpo = <p class="sm-menu-vazio sm-suave">Nenhuma outra coluna corresponde a uma ação.</p>;
  else
    corpo = destinos.map((d) => {
      const anuncio = anuncioDoMover(d.pre);
      return (
        <button
          type="button"
          key={d.chave}
          role="menuitem"
          aria-label={`${d.rotulo}. ${anuncio}`}
          title={anuncio}
          onClick={() => {
            aoAbrir(false);
            aoEscolher(d, botao.current);
          }}
        >
          <span class="marca">
            <I n={d.pre.tipo === 'marcador' ? 'etiqueta' : 'usuario'} t={14} />
          </span>
          <span class="sm-trunca">{d.rotulo}</span>
        </button>
      );
    });

  return (
    <div class="sm-menu-ancora sm-mover" ref={ancora}>
      <button
        type="button"
        ref={botao}
        class="sm-botao-icone pequeno"
        data-mover=""
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Mover ${p.protocolo} para… (abre a ação preenchida, sem gravar)`}
        title="Mover para… (abre a ação já preenchida; nada é gravado sem a sua confirmação)"
        onClick={() => aoAbrir(!aberto)}
      >
        <I n="direita" t={14} />
      </button>
      {aberto && pos && (
        <div
          class="sm-menu sm-menu-mover"
          role="menu"
          aria-label={`Mover ${p.protocolo} para`}
          ref={lista}
          onKeyDown={teclas}
          style={{ position: 'fixed', left: `${pos.left}px`, right: 'auto', ...(pos.top !== undefined ? { top: `${pos.top}px` } : { top: 'auto', bottom: `${pos.bottom}px` }) }}
        >
          <div class="titulo" aria-hidden="true">
            Mover para…
          </div>
          {corpo}
        </div>
      )}
    </div>
  );
}
