/**
 * Leitor da tela "Blocos de Assinatura" do SEI (`bloco_assinatura_listar`, item do menu), conferido com as capturas
 * anonimizadas do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/bloco_assinatura_listar*.html`: páginas 1, 2 e 7 de 7,
 * 311 blocos, 50 por página).
 *
 * Tabela `#tblBlocos`, colunas achadas pelo texto do cabeçalho (Número, Sinalizações, Atribuição, Estado, Geradora,
 * Disponibilização, Grupo, Descrição, Ações). O número é o link da relação de documentos do bloco
 * (`rel_bloco_protocolo_listar`), assinado pelo SEI. As unidades são `a.ancoraSigla` com o nome na dica. O
 * `sei-nucleo` tem `lerBlocos`, sem a dica das unidades, sem validar o link e sem as páginas: por isso este leitor.
 * As sinalizações (prioridade, revisão, comentário) não são lidas: a captura só mostra o ícone desligado.
 */
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { BlocoAssinatura, DocumentoDoBloco, DocumentosDoBloco, ListaBlocos, UnidadeDoBloco } from '../../dominio/blocos';
import { linkMesmaOrigem } from '../../seguranca/urls';
import { lerPaginas, paginacaoDe, totalDaLegenda, type LeituraDePaginas, type PaginaLida } from './paginas';

const texto = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const unidade = (a: Element): UnidadeDoBloco => ({ sigla: texto(a), nome: (a.getAttribute('title') ?? '').trim() });

const COLUNAS = {
  numero: 'numero',
  atribuicao: 'atribuicao',
  estado: 'estado',
  geradora: 'geradora',
  disponibilizacao: 'disponibilizacao',
  grupo: 'grupo',
  descricao: 'descricao',
} as const;

export function lerBlocosAssinatura(doc: Document, urlTela: string): PaginaLida<BlocoAssinatura> {
  const tabela = doc.querySelector('#tblBlocos');
  if (!tabela) {
    // O formulário da lista sem a tabela: nenhum bloco (com o filtro da tela). Nem um nem outro: não é a tela esperada.
    if (doc.querySelector('#frmBlocoLista')) return { linhas: [], total: 0, pagina: 0, ultimaPagina: 0 };
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela dos Blocos de Assinatura não veio no formato esperado.');
  }
  const linhasTabela = [...tabela.querySelectorAll('tr')];
  const cabecalho = linhasTabela.find((tr) => tr.querySelector('th'));
  const indice: Partial<Record<keyof typeof COLUNAS, number>> = {};
  [...(cabecalho?.children ?? [])].forEach((th, i) => {
    const nome = normalizarTexto(texto(th));
    for (const [chave, rotulo] of Object.entries(COLUNAS) as Array<[keyof typeof COLUNAS, string]>) if (nome === rotulo) indice[chave] = i;
  });
  if (indice.numero === undefined || indice.estado === undefined) {
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela dos Blocos de Assinatura não trouxe as colunas Número e Estado.');
  }

  const linhas: BlocoAssinatura[] = [];
  for (const tr of linhasTabela) {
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

export type PaginasDosBlocos = Omit<LeituraDePaginas<BlocoAssinatura>, 'aoParcial'> & { aoParcial?: (l: ListaBlocos) => void };

/** Junta as páginas (sem repetir um bloco que mudou de página durante a leitura). */
export function listaDeBlocos(linhas: readonly BlocoAssinatura[], total: number): ListaBlocos {
  const vistos = new Set<string>();
  const blocos = linhas.filter((b) => !vistos.has(b.id) && !!vistos.add(b.id));
  return { blocos, total, lidos: blocos.length };
}

/** Todas as páginas da lista, como em `lerPaginas` (duas por vez, até `MAX_PAGINAS`, e a página do SEI de volta). */
export async function lerTodosOsBlocos(o: PaginasDosBlocos): Promise<ListaBlocos> {
  const total = o.primeira.total;
  const { aoParcial, ...resto } = o;
  const { linhas, motivo } = await lerPaginas({ ...resto, ...(aoParcial ? { aoParcial: (l: BlocoAssinatura[]) => aoParcial(listaDeBlocos(l, total)) } : {}) });
  const lista = listaDeBlocos(linhas, total);
  return motivo ? { ...lista, motivo } : lista;
}

/**
 * Leitor da tela de um bloco de assinatura (`rel_bloco_protocolo_listar`, o link do número na lista), conferido com a
 * captura anonimizada do SEI 5.0.4 (`sei5/rel_bloco_assinatura_protocolo_listar.html`: 5 documentos de um processo,
 * de 2 a 5 assinaturas cada). Tabela `#tblProtocolosBlocos`, colunas pelo cabeçalho (Seq., Processo, Documento, Tipo,
 * Assinaturas, Anotações, Ações). Cada assinatura é um `.divRotuloItemCelula`; as anotações vêm separadas por `<br>`.
 * O processo é o link `procedimento_trabalhar` que o SEI entregou (com `id_procedimento` e `id_documento`). A captura não
 * tem páginas: se a tela tiver, só a primeira é lida e o resultado diz que ficou incompleto.
 */
const COLUNAS_DOCUMENTOS = { seq: 'seq.', processo: 'processo', documento: 'documento', tipo: 'tipo', assinaturas: 'assinaturas', anotacoes: 'anotacoes' } as const;

export function lerDocumentosDoBloco(doc: Document, urlTela: string): DocumentosDoBloco {
  const tabela = doc.querySelector('#tblProtocolosBlocos');
  if (!tabela) {
    if (doc.querySelector('#frmRelBlocoProtocoloLista')) return { documentos: [], total: 0 };
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do bloco de assinatura não veio no formato esperado.');
  }
  const linhasTabela = [...tabela.querySelectorAll('tr')];
  const indice: Partial<Record<keyof typeof COLUNAS_DOCUMENTOS, number>> = {};
  [...(linhasTabela.find((tr) => tr.querySelector('th'))?.children ?? [])].forEach((th, i) => {
    const nome = normalizarTexto(texto(th));
    for (const [chave, rotulo] of Object.entries(COLUNAS_DOCUMENTOS) as Array<[keyof typeof COLUNAS_DOCUMENTOS, string]>) if (nome === rotulo) indice[chave] = i;
  });
  // Bloco interno (sem a coluna Documento) ou outra tela: não é o que este leitor conhece.
  if (indice.processo === undefined || indice.documento === undefined) {
    throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do bloco não trouxe as colunas Processo e Documento.');
  }
  const documentos: DocumentoDoBloco[] = [];
  for (const tr of linhasTabela) {
    const celulas = [...tr.children].filter((c) => c.tagName === 'TD');
    if (!celulas.length) continue;
    const celula = (k: keyof typeof COLUNAS_DOCUMENTOS) => (indice[k] === undefined ? undefined : celulas[indice[k]]);
    const numero = texto(celula('documento'));
    const cProcesso = celula('processo');
    const ancora = cProcesso?.querySelector('a[href*="acao=procedimento_trabalhar"]');
    const link = linkMesmaOrigem(ancora?.getAttribute('href'), urlTela);
    const params = link ? new URL(link).searchParams : undefined;
    const idProcesso = params?.get('id_procedimento') ?? '';
    const idDocumento = params?.get('id_documento') || (tr.querySelector('input[type="checkbox"]')?.getAttribute('value') ?? '').split('-')[0] || '';
    if (!numero || !idProcesso) continue;
    const cAssinaturas = celula('assinaturas');
    const itens = [...(cAssinaturas?.querySelectorAll('.divRotuloItemCelula') ?? [])].map(texto).filter(Boolean);
    documentos.push({
      seq: texto(celula('seq')),
      idDocumento,
      numero,
      tipo: texto(celula('tipo')),
      processo: { id: idProcesso, protocolo: texto(cProcesso), ...(link ? { link } : {}) },
      assinaturas: itens.length || !cAssinaturas ? itens : texto(cAssinaturas) ? [texto(cAssinaturas)] : [],
      anotacoes: linhasDe(celula('anotacoes')),
    });
  }
  const { ultimaPagina } = paginacaoDe(doc);
  return { documentos, total: totalDaLegenda(tabela, documentos.length), ...(ultimaPagina > 0 ? { incompleto: true } : {}) };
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
