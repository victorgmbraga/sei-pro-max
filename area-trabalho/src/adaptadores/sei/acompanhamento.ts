/**
 * Leitor da tela "Acompanhamento Especial" do SEI (`acompanhamento_listar`, item do menu), conferido com a captura
 * anonimizada do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html`).
 *
 * Lê só o que a tabela `#tblAcompanhamentos` mostra: o processo (número e o link assinado que o SEI entregou), o usuário,
 * a data, o grupo e a observação. As colunas são achadas pelo texto do cabeçalho, não pela posição. A tela traz uma
 * página da lista (50 linhas no SEI 5.0.4); o total de todas as páginas vem da legenda ("Lista de Acompanhamentos
 * (678 registros - 1 a 50):"). As demais páginas são POSTs do formulário da tela, que não têm captura: não são lidas.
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
}

const texto = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Colunas que o leitor usa, pelo texto normalizado do cabeçalho. */
const COLUNAS = { processo: 'processo', usuario: 'usuario', data: 'data', grupo: 'grupo', observacao: 'observacao' } as const;

export function lerAcompanhamentos(doc: Document, urlTela: string): LeituraAcompanhamento {
  const tabela = doc.querySelector('#tblAcompanhamentos');
  if (!tabela) {
    // O formulário da tela sem a tabela: lista vazia. Nem um nem outro: não é a tela esperada (ou mudou).
    if (doc.querySelector('#frmAcompanhamentoLista')) return { linhas: [], total: 0 };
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
  return { linhas, total: Number.isFinite(total) ? Math.max(total, linhas.length) : linhas.length };
}

/**
 * Os itens da lista externa do acompanhamento: um por processo, na ordem do SEI. O mesmo processo pode estar em mais de
 * um acompanhamento (grupos diferentes); os grupos e as observações se juntam, sem repetir.
 */
export function itensDoAcompanhamento(l: LeituraAcompanhamento): ListaExterna {
  const porChave = new Map<string, ItemExterno & { acompanhamento: { grupos: string[]; observacoes: string[] } }>();
  for (const a of l.linhas) {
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
  return { itens: [...porChave.values()], total: l.total, lidos: l.linhas.length };
}
