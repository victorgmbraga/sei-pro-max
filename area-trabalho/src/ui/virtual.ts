/**
 * Virtualização de lista com altura de linha fixa: só as linhas visíveis (mais uma folga) existem no DOM. Com 6 000
 * processos a lista desenha ~40 linhas. A altura vem da densidade escolhida (tokens --sm-linha).
 */
import { useCallback, useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

export interface JanelaVirtual {
  inicio: number;
  fim: number;
  alturaTotal: number;
  /** Rola o mínimo necessário para a linha `i` ficar visível. */
  mostrar(i: number): void;
}

/** Cálculo puro da janela (testado sem DOM). */
export function calcularJanela(total: number, altura: number, rolagem: number, visivel: number, cabecalho: number, folga: number): { inicio: number; fim: number } {
  if (total <= 0 || altura <= 0) return { inicio: 0, fim: 0 };
  const topo = Math.max(0, rolagem - cabecalho);
  const inicio = Math.max(0, Math.floor(topo / altura) - folga);
  const fim = Math.min(total, Math.ceil((topo + visivel) / altura) + folga);
  return { inicio, fim };
}

export function useVirtual(container: RefObject<HTMLElement>, total: number, altura: number, cabecalho = 0, folga = 8): JanelaVirtual {
  const [rolagem, setRolagem] = useState(0);
  const [visivel, setVisivel] = useState(800);

  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    let quadro = 0;
    const aoRolar = () => {
      if (quadro) return;
      quadro = requestAnimationFrame(() => {
        quadro = 0;
        setRolagem(el.scrollTop);
      });
    };
    const medir = () => setVisivel(el.clientHeight || 800);
    medir();
    el.addEventListener('scroll', aoRolar, { passive: true });
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    obs?.observe(el);
    return () => {
      el.removeEventListener('scroll', aoRolar);
      obs?.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [container]);

  // Lista encolheu (filtro): volta a rolagem para dentro do conteúdo.
  useEffect(() => {
    const el = container.current;
    if (el && el.scrollTop > total * altura) {
      el.scrollTop = 0;
      setRolagem(0);
    }
  }, [total, altura, container]);

  const mostrar = useCallback(
    (i: number) => {
      const el = container.current;
      if (!el || i < 0) return;
      const topo = cabecalho + i * altura;
      const base = topo + altura;
      if (topo < el.scrollTop + cabecalho) el.scrollTop = topo - cabecalho;
      else if (base > el.scrollTop + el.clientHeight) el.scrollTop = base - el.clientHeight;
    },
    [container, altura, cabecalho],
  );

  const { inicio, fim } = calcularJanela(total, altura, rolagem, visivel, cabecalho, folga);
  return { inicio, fim, alturaTotal: cabecalho + total * altura, mostrar };
}
