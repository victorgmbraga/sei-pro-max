/**
 * Leitores das telas de blocos do SEI, conferidos com as capturas anonimizadas do SEI 5.0.4
 * (`sei-nucleo/tests/fixtures/sei5/`):
 *
 * - Lista (`bloco_assinatura_listar`, `bloco_reuniao_listar`, `bloco_interno_listar`: a mesma tela, formulário
 *   `#frmBlocoLista`): assinatura nas páginas 1, 2 e 7 de 7 (311 blocos, 50 por página), reunião com 26 blocos, internos
 *   vazia ("Nenhum registro encontrado."). Tabela `#tblBlocos`, colunas achadas pelo texto do cabeçalho (Número,
 *   Sinalizações, Atribuição, Estado, Geradora, Disponibilização, Grupo, Descrição, Ações). O número é o link da tela
 *   do bloco (`rel_bloco_protocolo_listar`), assinado pelo SEI. As unidades são `a.ancoraSigla` com o nome na dica. O
 *   `sei-nucleo` tem `lerBlocos`, sem a dica das unidades, sem validar o link e sem as páginas: por isso este leitor.
 *   As sinalizações (prioridade, revisão, comentário) não são lidas: as capturas só mostram o ícone desligado.
 * - Tela do bloco (`rel_bloco_protocolo_listar`, `#tblProtocolosBlocos`): no de assinatura, Seq., Processo,
 *   Documento, Tipo, Assinaturas e Anotações (`rel_bloco_assinatura_protocolo_listar.html`, 5 documentos); no de
 *   reunião, Seq., Processo, Tipo e Anotações (`rel_bloco_reuniao_protocolo_listar.html`, 1 processo; o
 *   `rel_bloco_protocolo_listar.html` do upstream, de um bloco interno, tem as mesmas colunas).
 */
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { Bloco, ItemDoBloco, ItensDoBloco, ListaBlocos, TipoBloco, UnidadeDoBloco } from '../../dominio/blocos';
import { linkMesmaOrigem } from '../../seguranca/urls';
import { lerPaginas, paginacaoDe, totalDaLegenda, type LeituraDePaginas, type PaginaLida } from './paginas';

const texto = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const unidade = (a: Element): UnidadeDoBloco => ({ sigla: texto(a), nome: (a.getAttribute('title') ?? '').trim() });

/** Índice de cada coluna pelo texto normalizado do cabeçalho. */
function colunas<K extends string>(tabela: Element, rotulos: Readonly<Record<K, string>>): Partial<Record<K, number>> {
  const indice: Partial<Record<K, number>> = {};
  const cabecalho = [...tabela.querySelectorAll('tr')].find((tr) => tr.querySelector('th'));
  [...(cabecalho?.children ?? [])].forEach((th, i) => {
    const nome = normalizarTexto(texto(th));
    for (const [chave, rotulo] of Object.entries(rotulos) as Array<[K, string]>) if (nome === rotulo) indice[chave] = i;
  });
  return indice;
}

const COLUNAS = {
  numero: 'numero',
  atribuicao: 'atribuicao',
  estado: 'estado',
  geradora: 'geradora',
  disponibilizacao: 'disponibilizacao',
  grupo: 'grupo',
  descricao: 'descricao',
} as const;

export function lerListaDeBlocos(doc: Document, urlTela: string): PaginaLida<Bloco> {
  const tabela = doc.querySelector('#tblBlocos');
  if (!tabela) {
    // O formulário da lista sem a tabela: nenhum bloco (com o filtro da tela). Nem um nem outro: não é a tela esperada.
    if (doc.querySelector('#frmBlocoLista')) return { linhas: [], total: 0, pagina: 0, ultimaPagina: 0 };
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela dos blocos não veio no formato esperado.');
  }
  const indice = colunas(tabela, COLUNAS);
  if (indice.numero === undefined || indice.estado === undefined) {
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela dos blocos não trouxe as colunas Número e Estado.');
  }

  const linhas: Bloco[] = [];
  for (const tr of tabela.querySelectorAll('tr')) {
    const celulas = [...tr.children].filter((c) => c.tagName === 'TD');
    if (!celulas.length) continue;
    const celula = (k: keyof typeof COLUNAS) => (indice[k] === undefined ? undefined : celulas[indice[k]]);
    const cNumero = celula('numero');
    const numero = texto(cNumero);
    if (!numero) continue;
    const ancora = cNumero?.querySelector('a[href*="acao=rel_bloco_protocolo_listar"]');
    const link = linkMesmaOrigem(ancora?.getAttribute('href'), urlTela);
    const geradora = celula('geradora')?.querySelector('a.ancoraSigla');
    linhas.push({
      id: tr.querySelector('input[type="checkbox"]')?.getAttribute('value') || numero,
      numero,
      estado: texto(celula('estado')),
      descricao: texto(celula('descricao')),
      geradora: geradora ? unidade(geradora) : { sigla: texto(celula('geradora')), nome: '' },
      disponibilizado: [...(celula('disponibilizacao')?.querySelectorAll('a.ancoraSigla') ?? [])].map(unidade),
      grupo: texto(celula('grupo')),
      atribuido: texto(celula('atribuicao')),
      ...(link ? { link } : {}),
    });
  }
  return { linhas, total: totalDaLegenda(tabela, linhas.length), ...paginacaoDe(doc) };
}

export type PaginasDosBlocos = Omit<LeituraDePaginas<Bloco>, 'aoParcial'> & { aoParcial?: (l: ListaBlocos) => void };

/** Junta as páginas (sem repetir um bloco que mudou de página durante a leitura). */
export function listaDeBlocos(linhas: readonly Bloco[], total: number): ListaBlocos {
  const vistos = new Set<string>();
  const blocos = linhas.filter((b) => !vistos.has(b.id) && !!vistos.add(b.id));
  return { blocos, total, lidos: blocos.length };
}

/** Todas as páginas da lista, como em `lerPaginas` (duas por vez, até `MAX_PAGINAS`, e a página do SEI de volta). */
export async function lerTodosOsBlocos(o: PaginasDosBlocos): Promise<ListaBlocos> {
  const total = o.primeira.total;
  const { aoParcial, ...resto } = o;
  const { linhas, motivo } = await lerPaginas({ ...resto, ...(aoParcial ? { aoParcial: (l: Bloco[]) => aoParcial(listaDeBlocos(l, total)) } : {}) });
  const lista = listaDeBlocos(linhas, total);
  return motivo ? { ...lista, motivo } : lista;
}

const COLUNAS_ITENS = { seq: 'seq.', processo: 'processo', documento: 'documento', tipo: 'tipo', assinaturas: 'assinaturas', anotacoes: 'anotacoes' } as const;

/**
 * Tela de um bloco. O processo é o link `procedimento_trabalhar` que o SEI entregou (com `id_procedimento`; no de
 * assinatura, também `id_documento`). Cada assinatura é um `.divRotuloItemCelula`; as anotações vêm separadas por
 * `<br>`. Bloco de assinatura sem a coluna Documento (ou os outros sem a coluna Processo): não é a tela que este leitor
 * conhece. As capturas não têm páginas: se a tela tiver, só a primeira é lida e o resultado diz que ficou incompleto.
 */
export function lerItensDoBloco(doc: Document, urlTela: string, tipo: TipoBloco): ItensDoBloco {
  const tabela = doc.querySelector('#tblProtocolosBlocos');
  if (!tabela) {
    if (doc.querySelector('#frmRelBlocoProtocoloLista')) return { itens: [], total: 0 };
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do bloco não veio no formato esperado.');
  }
  const indice = colunas(tabela, COLUNAS_ITENS);
  if (indice.processo === undefined || (tipo === 'assinatura' && indice.documento === undefined)) {
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', tipo === 'assinatura' ? 'A tela do bloco não trouxe as colunas Processo e Documento.' : 'A tela do bloco não trouxe a coluna Processo.');
  }
  const itens: ItemDoBloco[] = [];
  for (const tr of tabela.querySelectorAll('tr')) {
    const celulas = [...tr.children].filter((c) => c.tagName === 'TD');
    if (!celulas.length) continue;
    const celula = (k: keyof typeof COLUNAS_ITENS) => (indice[k] === undefined ? undefined : celulas[indice[k]]);
    const cProcesso = celula('processo');
    const ancora = cProcesso?.querySelector('a[href*="acao=procedimento_trabalhar"]');
    const link = linkMesmaOrigem(ancora?.getAttribute('href'), urlTela);
    const params = link ? new URL(link).searchParams : undefined;
    const idProcesso = params?.get('id_procedimento') ?? '';
    if (!idProcesso) continue;
    const item: ItemDoBloco = {
      seq: texto(celula('seq')),
      processo: { id: idProcesso, protocolo: texto(cProcesso), ...(link ? { link } : {}) },
      tipo: texto(celula('tipo')),
      anotacoes: linhasDe(celula('anotacoes')),
    };
    if (tipo === 'assinatura') {
      const numero = texto(celula('documento'));
      const id = params?.get('id_documento') || (tr.querySelector('input[type="checkbox"]')?.getAttribute('value') ?? '').split('-')[0] || '';
      if (!numero || !id) continue;
      const cAssinaturas = celula('assinaturas');
      const nomes = [...(cAssinaturas?.querySelectorAll('.divRotuloItemCelula') ?? [])].map(texto).filter(Boolean);
      item.documento = { id, numero, assinaturas: nomes.length || !cAssinaturas ? nomes : texto(cAssinaturas) ? [texto(cAssinaturas)] : [] };
    }
    itens.push(item);
  }
  const { ultimaPagina } = paginacaoDe(doc);
  return { itens, total: totalDaLegenda(tabela, itens.length), ...(ultimaPagina > 0 ? { incompleto: true } : {}) };
}

/** Texto da célula em linhas, como o `<br>` do SEI as separa (linhas vazias saem). */
function linhasDe(el: Element | undefined): string[] {
  if (!el) return [];
  const partes: string[] = [''];
  for (const n of el.childNodes) {
    if (n.nodeName === 'BR') partes.push('');
    else partes[partes.length - 1] += n.textContent ?? '';
  }
  return partes.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
