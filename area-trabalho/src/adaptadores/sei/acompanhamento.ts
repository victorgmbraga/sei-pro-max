/**
 * Leitor da tela "Acompanhamento Especial" do SEI (`acompanhamento_listar`, item do menu), conferido com as capturas
 * anonimizadas do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/acompanhamento_listar*.html`: páginas 1, 2, 3 e 14 de 14).
 *
 * Lê só o que a tabela `#tblAcompanhamentos` mostra: o processo (número e o link assinado que o SEI entregou), o usuário,
 * a data, o grupo e a observação. As colunas são achadas pelo texto do cabeçalho, não pela posição. A tela traz uma
 * página da lista (50 linhas no SEI 5.0.4); o total de todas as páginas vem da legenda ("Lista de Acompanhamentos
 * (678 registros - 1 a 50):").
 *
 * Páginas: o SEI LEMBRA a última página vista (o GET do menu devolveu a 3ª na captura). A página atual vem de
 * `hdnInfraPaginaAtual` (base 0), a última da lista "Escolher Página". As demais são o POST do formulário da tela com
 * só `hdnInfraPaginaAtual` trocado (o mesmo do clique em "próxima página"; capturas p1, p2 e p13). No fim, um POST da
 * página em que a pessoa estava devolve o SEI a ela.
 */
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { ItemExterno, ListaExterna } from '../../dominio/externos';
import { linkMesmaOrigem } from '../../seguranca/urls';

export interface LinhaAcompanhamento {
  /** Id do acompanhamento (valor da caixa de seleção da linha). */
  idAcompanhamento: string;
  /** Id do processo, do link da linha; vazio quando a linha não traz link. */
  idProcedimento: string;
  protocolo: string;
  /** Link `procedimento_trabalhar` assinado pelo SEI, validado (mesma origem). */
  link?: string;
  /** Dica do link do processo. Na captura ela se repete entre processos diferentes, como o tipo do processo. */
  tipo: string;
  usuario: { sigla: string; nome: string };
  /** Como o SEI mostra: "dd/mm/aaaa hh:mm:ss". */
  data: string;
  grupo: string;
  observacao: string;
}

export interface LeituraAcompanhamento {
  linhas: LinhaAcompanhamento[];
  /** Total que a legenda informa (todas as páginas); o número de linhas quando a legenda não diz. */
  total: number;
  /** Página desta tela, base 0 (`hdnInfraPaginaAtual`). */
  pagina: number;
  /** Última página da lista, base 0 (lista "Escolher Página" e saltos `infraAcaoPaginar('=', n)`). */
  ultimaPagina: number;
}

/** Acima disso a lista não é lida inteira (2.000 acompanhamentos com 50 por página): o aviso manda à tela do SEI. */
export const MAX_PAGINAS = 40;

const texto = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Colunas que o leitor usa, pelo texto normalizado do cabeçalho. */
const COLUNAS = { processo: 'processo', usuario: 'usuario', data: 'data', grupo: 'grupo', observacao: 'observacao' } as const;

export function lerAcompanhamentos(doc: Document, urlTela: string): LeituraAcompanhamento {
  const tabela = doc.querySelector('#tblAcompanhamentos');
  if (!tabela) {
    // O formulário da tela sem a tabela: lista vazia. Nem um nem outro: não é a tela esperada (ou mudou).
    if (doc.querySelector('#frmAcompanhamentoLista')) return { linhas: [], total: 0, pagina: 0, ultimaPagina: 0 };
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do Acompanhamento Especial não veio no formato esperado.');
  }
  const linhasTabela = [...tabela.querySelectorAll('tr')];
  const cabecalho = linhasTabela.find((tr) => tr.querySelector('th'));
  const indice: Partial<Record<keyof typeof COLUNAS, number>> = {};
  [...(cabecalho?.children ?? [])].forEach((th, i) => {
    const nome = normalizarTexto(texto(th));
    for (const [chave, rotulo] of Object.entries(COLUNAS) as Array<[keyof typeof COLUNAS, string]>) if (nome === rotulo) indice[chave] = i;
  });
  if (indice.processo === undefined) throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do Acompanhamento Especial não trouxe a coluna Processo.');

  const linhas: LinhaAcompanhamento[] = [];
  for (const tr of linhasTabela) {
    const celulas = [...tr.children].filter((c) => c.tagName === 'TD');
    if (!celulas.length) continue;
    const celula = (k: keyof typeof COLUNAS) => (indice[k] === undefined ? undefined : celulas[indice[k]]);
    const cProcesso = celula('processo');
    const protocolo = texto(cProcesso);
    if (!protocolo) continue;
    const ancora = cProcesso?.querySelector('a[href*="acao=procedimento_trabalhar"]');
    const link = linkMesmaOrigem(ancora?.getAttribute('href'), urlTela);
    const idProcedimento = link ? (new URL(link).searchParams.get('id_procedimento') ?? '') : '';
    const sigla = celula('usuario')?.querySelector('a');
    linhas.push({
      idAcompanhamento: tr.querySelector('input[type="checkbox"]')?.getAttribute('value') ?? '',
      idProcedimento,
      protocolo,
      ...(link ? { link } : {}),
      tipo: (ancora?.getAttribute('title') ?? '').trim(),
      usuario: { sigla: texto(celula('usuario')), nome: (sigla?.getAttribute('title') ?? '').trim() },
      data: texto(celula('data')),
      grupo: texto(celula('grupo')),
      observacao: texto(celula('observacao')),
    });
  }
  const total = Number(/\((\d+)\s+registros?\b/i.exec(texto(tabela.querySelector('caption')))?.[1] ?? Number.NaN);
  const inteiro = (v: string | null | undefined) => (v && /^\d+$/.test(v.trim()) ? Number(v) : undefined);
  const pagina = inteiro(doc.querySelector('[name="hdnInfraPaginaAtual"]')?.getAttribute('value')) ?? 0;
  const escolher = [...doc.querySelectorAll('select[id^="selInfraPaginacao"] option')].map((o) => inteiro(o.getAttribute('value')));
  const saltos = [...doc.querySelectorAll('[onclick*="infraAcaoPaginar"]')].map((el) => inteiro(/infraAcaoPaginar\(\s*['"]=['"]\s*,\s*(\d+)/.exec(el.getAttribute('onclick') ?? '')?.[1]));
  const ultimaPagina = Math.max(pagina, ...[...escolher, ...saltos].filter((n): n is number => n !== undefined));
  return { linhas, total: Number.isFinite(total) ? Math.max(total, linhas.length) : linhas.length, pagina, ultimaPagina };
}

/**
 * Os itens da lista externa do acompanhamento: um por processo, na ordem do SEI. O mesmo processo pode estar em mais de
 * um acompanhamento (grupos diferentes); os grupos e as observações se juntam, sem repetir. Um acompanhamento repetido
 * (a lista andou entre uma página e outra) conta uma vez só em `lidos`.
 */
export function itensDoAcompanhamento(l: Pick<LeituraAcompanhamento, 'linhas' | 'total'>): ListaExterna {
  const porChave = new Map<string, ItemExterno & { acompanhamento: { grupos: string[]; observacoes: string[] } }>();
  const vistos = new Set<string>();
  let lidos = 0;
  for (const a of l.linhas) {
    if (a.idAcompanhamento && vistos.has(a.idAcompanhamento)) continue;
    if (a.idAcompanhamento) vistos.add(a.idAcompanhamento);
    lidos += 1;
    const chave = a.idProcedimento || `protocolo:${a.protocolo}`;
    let item = porChave.get(chave);
    if (!item) {
      item = {
        id: chave,
        protocolo: a.protocolo,
        ...(a.tipo ? { tipo: a.tipo } : {}),
        ...(a.link ? { link: a.link } : {}),
        acompanhamento: { grupos: [], observacoes: [] },
      };
      porChave.set(chave, item);
    }
    if (a.grupo && !item.acompanhamento.grupos.includes(a.grupo)) item.acompanhamento.grupos.push(a.grupo);
    if (a.observacao && !item.acompanhamento.observacoes.includes(a.observacao)) item.acompanhamento.observacoes.push(a.observacao);
  }
  return { itens: [...porChave.values()], total: l.total, lidos };
}

export interface PaginasDoAcompanhamento {
  /** A tela que o link do menu devolveu (a página que o SEI lembrava). */
  primeira: LeituraAcompanhamento;
  /** Lê a página `n` (base 0) pelo POST do formulário da tela. */
  pedir(n: number): Promise<LeituraAcompanhamento>;
  /** Devolve o SEI à página `n` (o mesmo POST; a resposta não é usada). */
  restaurar(n: number): Promise<unknown>;
  /** A lista a cada página lida, na ordem das páginas. */
  aoParcial?(l: ListaExterna): void;
  sinal?: AbortSignal;
}

/**
 * A lista inteira: as páginas que faltam, duas por vez, em ordem. Página que falha ou que volta com outro número
 * interrompe a leitura e o resultado sai incompleto (`motivo: 'falha'`); acima de `MAX_PAGINAS`, `motivo: 'limite'`.
 * Se algum POST foi feito, o último é o da página em que a pessoa estava, mesmo cancelando.
 */
export async function lerTodasAsPaginas(o: PaginasDoAcompanhamento): Promise<ListaExterna> {
  const { primeira, sinal } = o;
  const lidas = new Map<number, LinhaAcompanhamento[]>([[primeira.pagina, primeira.linhas]]);
  const juntar = (): ListaExterna =>
    itensDoAcompanhamento({ linhas: [...lidas.entries()].sort(([a], [b]) => a - b).flatMap(([, l]) => l), total: primeira.total });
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
        if (l.pagina !== n) throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'O SEI devolveu outra página do Acompanhamento Especial.');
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
  const lista = juntar();
  if (falhou) return { ...lista, motivo: 'falha' };
  return primeira.ultimaPagina > ultima ? { ...lista, motivo: 'limite' } : lista;
}
