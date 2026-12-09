/**
 * Listas do SEI com páginas (infra: `hdnInfraPaginaAtual`, base 0, e a lista "Escolher Página"), conferidas com as
 * capturas do SEI 5.0.4 do Acompanhamento Especial (páginas 1, 2, 3 e 14 de 14) e dos Blocos de Assinatura (1, 2 e 7
 * de 7).
 *
 * O SEI LEMBRA a última página vista da lista (o GET do menu devolveu a 3ª página do acompanhamento na captura). As
 * demais páginas são o POST do formulário da tela com só `hdnInfraPaginaAtual` trocado, o mesmo do clique em "próxima
 * página": leitura, sem gravar nada. No fim, um POST da página em que a pessoa estava devolve o SEI a ela.
 */
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';

/** Uma página lida de uma lista do SEI. */
export interface PaginaLida<L> {
  linhas: L[];
  /** Total que a legenda informa (todas as páginas); o número de linhas quando a legenda não diz. */
  total: number;
  /** Página desta tela, base 0 (`hdnInfraPaginaAtual`). */
  pagina: number;
  /** Última página da lista, base 0. */
  ultimaPagina: number;
}

/** Acima disso a lista não é lida inteira (2.000 linhas com 50 por página): a tela avisa e manda à do SEI. */
export const MAX_PAGINAS = 40;

export const textoDe = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const inteiro = (v: string | null | undefined): number | undefined => (v && /^\d+$/.test(v.trim()) ? Number(v) : undefined);

/** Índice de cada coluna pelo texto normalizado do cabeçalho da tabela. */
export function colunasPorCabecalho<K extends string>(tabela: Element, rotulos: Readonly<Record<K, string>>): Partial<Record<K, number>> {
  const indice: Partial<Record<K, number>> = {};
  const cabecalho = [...tabela.querySelectorAll('tr')].find((tr) => tr.querySelector('th'));
  [...(cabecalho?.children ?? [])].forEach((th, i) => {
    const nome = normalizarTexto(textoDe(th));
    for (const [chave, rotulo] of Object.entries(rotulos) as Array<[K, string]>) if (nome === rotulo) indice[chave] = i;
  });
  return indice;
}

/** Página atual e última, pelos campos da infra (lista "Escolher Página" e saltos `infraAcaoPaginar('=', n)`). */
export function paginacaoDe(doc: Document): { pagina: number; ultimaPagina: number } {
  const pagina = inteiro(doc.querySelector('[name="hdnInfraPaginaAtual"]')?.getAttribute('value')) ?? 0;
  const escolher = [...doc.querySelectorAll('select[id^="selInfraPaginacao"] option')].map((o) => inteiro(o.getAttribute('value')));
  const saltos = [...doc.querySelectorAll('[onclick*="infraAcaoPaginar"]')].map((el) => inteiro(/infraAcaoPaginar\(\s*['"]=['"]\s*,\s*(\d+)/.exec(el.getAttribute('onclick') ?? '')?.[1]));
  return { pagina, ultimaPagina: Math.max(pagina, ...[...escolher, ...saltos].filter((n): n is number => n !== undefined)) };
}

/** Total da legenda da tabela ("Lista de Blocos (311 registros - 1 a 50):"); sem ele, as linhas da página. */
export function totalDaLegenda(tabela: Element, linhas: number): number {
  const total = Number(/\((\d+)\s+registros?\b/i.exec(textoDe(tabela.querySelector('caption')))?.[1] ?? Number.NaN);
  return Number.isFinite(total) ? Math.max(total, linhas) : linhas;
}

export interface LeituraDePaginas<L> {
  /** A tela que o link do menu devolveu (a página que o SEI lembrava). */
  primeira: PaginaLida<L>;
  /** Lê a página `n` (base 0) pelo POST do formulário da tela. */
  pedir(n: number): Promise<PaginaLida<L>>;
  /** Devolve o SEI à página `n` (o mesmo POST; a resposta não é usada). */
  restaurar(n: number): Promise<unknown>;
  /** As linhas lidas até agora, na ordem das páginas, a cada página que chega. */
  aoParcial?(linhas: L[]): void;
  sinal?: AbortSignal;
}

/**
 * A lista inteira: as páginas que faltam, duas por vez, em ordem. Página que falha ou que volta com outro número
 * interrompe a leitura e o resultado sai incompleto (`motivo: 'falha'`); acima de `MAX_PAGINAS`, `motivo: 'limite'`.
 * Se algum POST foi feito, o último é o da página em que a pessoa estava, mesmo cancelando.
 */
export async function lerPaginas<L>(o: LeituraDePaginas<L>): Promise<{ linhas: L[]; motivo?: 'falha' | 'limite' }> {
  const { primeira, sinal } = o;
  const lidas = new Map<number, L[]>([[primeira.pagina, primeira.linhas]]);
  const juntar = (): L[] => [...lidas.entries()].sort(([a], [b]) => a - b).flatMap(([, l]) => l);
  const ultima = Math.min(primeira.ultimaPagina, MAX_PAGINAS - 1);
  const faltam = Array.from({ length: ultima + 1 }, (_, i) => i).filter((n) => n !== primeira.pagina);
  if (faltam.length) o.aoParcial?.(juntar());

  let proxima = 0;
  let falhou = false;
  let enviados = 0;
  const trabalhar = async () => {
    while (!falhou && proxima < faltam.length) {
      sinal?.throwIfAborted();
      const n = faltam[proxima++]!;
      enviados += 1;
      try {
        const l = await o.pedir(n);
        if (l.pagina !== n) throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'O SEI devolveu outra página da lista.');
        lidas.set(n, l.linhas);
        if (!sinal?.aborted) o.aoParcial?.(juntar());
      } catch (e) {
        if (sinal?.aborted) throw e;
        falhou = true;
      }
    }
  };
  const resultados = await Promise.allSettled([trabalhar(), trabalhar()]);
  if (enviados) await o.restaurar(primeira.pagina).catch(() => undefined);
  sinal?.throwIfAborted();
  const cancelado = resultados.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (cancelado) throw cancelado.reason;
  if (falhou) return { linhas: juntar(), motivo: 'falha' };
  return primeira.ultimaPagina > ultima ? { linhas: juntar(), motivo: 'limite' } : { linhas: juntar() };
}
