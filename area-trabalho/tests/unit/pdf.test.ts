/**
 * PDF do processo (Entrega 3 · A).
 *
 * SEI real: árvore e tela "Gerar Arquivo PDF do Processo" REAIS ANONIMIZADAS do upstream (`sei-nucleo/tests/fixtures/
 * sei41`, processo 148265); a lupa `documento_selecionar` é SINTÉTICA, igual à de `sei-nucleo/tests/verificar-acoes-
 * lote.ts` (feita a partir do `documento_selecao.php` do SEI 5). A rede é um `fetch` falso que registra cada
 * requisição: nada sai daqui. Demonstração e estado: só dados fictícios.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lerLupa } from '../../../sei-nucleo/src/formulario/formulario';
import { readFileSync } from 'node:fs';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { montarPdfMinimo } from '../../src/adaptadores/demo/pdfDemo';
import type { FonteDados } from '../../src/adaptadores/fonte';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { contadoresDaSessao, zerarContadores } from '../../src/diagnostico/contadores';
import { idsNaOrdem, linkSeguroDoPdf, nomeDoArquivoPdf, podeIrParaPdf, type PdfGerado } from '../../src/dominio/pdf';
import type { DetalheProcesso, DocumentoProcesso } from '../../src/dominio/detalhe';
import type { Processo } from '../../src/dominio/processos';
import { criarControlePdf } from '../../src/estado/pdf';
import { codigoDoErro, mensagemParaUsuario } from '../../src/seguranca/registro';
import { paginaDaFixture, processo } from './apoio';

const SEI41 = 'sei-nucleo/tests/fixtures/sei41/';
const BASE = new URL('https://treinamento.sei.sp.gov.br/sei/');
const H0 = '0'.repeat(64);
const lerFixture = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');

const LINK_PDF = `controlador.php?acao=exibir_arquivo&nome_arquivo=sei_pdf_abc.pdf&nome_download=SEI-99906.713-630.000032_2025-82.pdf&acao_origem=procedimento_gerar_pdf&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=${H0}`;

/** Lupa sintética: um `chkInfraItemN` por documento oferecido para PDF. */
function telaSelecao(docs: Array<[string, string]>): string {
  const linhas = docs.map(([id, t], i) => `<tr><td><input class="infraCheckbox" id="chkInfraItem${i}" name="chkInfraItem${i}" title="${t}" type="checkbox" value="${id}"/></td><td>${t}</td></tr>`).join('\n');
  return `<html><body><form id="frmDocumentoSelecao" method="post" action="controlador.php?acao=documento_selecionar&infra_hash=${H0}"><input type="hidden" id="hdnInfraPaginaAtual" name="hdnInfraPaginaAtual" value="0"/><table>${linhas}</table></form></body></html>`;
}

interface Pedido {
  metodo: string;
  acao: string;
  campos: Array<[string, string]>;
}
const pedidos: Pedido[] = [];
const posts = () => pedidos.filter((p) => p.metodo === 'POST');

function campos(corpo: unknown): Array<[string, string]> {
  if (typeof corpo !== 'string' || !corpo) return [];
  const dec = (s: string) => s.replace(/\+/g, ' ').replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return corpo.split('&').map((par) => {
    const i = par.indexOf('=');
    return [dec(par.slice(0, i)), dec(par.slice(i + 1))];
  });
}

function resposta(html: string, url: string): Response {
  const r = new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
  Object.defineProperty(r, 'url', { value: url });
  return r;
}

/** `fetch` falso. `linkPdf`: o que a resposta da geração põe no `ifrDownload`. `arvore`: ajuste no HTML da árvore. */
function seiFalso(o: { linkPdf?: string; arvore?: (h: string) => string; demora?: number } = {}): void {
  vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
    const url = new URL(entrada, BASE);
    const acao = url.searchParams.get('acao') ?? '';
    const metodo = (init.method ?? 'GET').toUpperCase();
    pedidos.push({ metodo, acao, campos: campos(init.body) });
    await new Promise((r) => setTimeout(r, o.demora ?? 1));
    init.signal?.throwIfAborted();
    if (acao === 'procedimento_visualizar') return resposta((o.arvore ?? ((h) => h))(lerFixture(`${SEI41}arvore_completa.html`)), url.href);
    if (acao === 'documento_selecionar') {
      return resposta(telaSelecao([['160173', 'Despacho 0103947'], ['148268', 'Despacho teste 0094793']]), url.href);
    }
    if (acao === 'procedimento_gerar_pdf' && metodo === 'GET') return resposta(lerFixture(`${SEI41}p_procedimento_gerar_pdf.html`), url.href);
    if (acao === 'procedimento_gerar_pdf' && metodo === 'POST') {
      const script = `document.getElementById('ifrDownload').src = '${o.linkPdf ?? LINK_PDF}';`;
      return resposta(lerFixture(`${SEI41}p_procedimento_gerar_pdf.html`).replace(/<\/body>/i, `<script>function inicializar(){ ${script} }</script></body>`), url.href);
    }
    throw new Error(`requisição inesperada: ${metodo} ${acao}`);
  });
}

const fonteSei = () => {
  const pag = paginaDaFixture(`${SEI41}caixa.html`);
  return criarFonteSei({ doc: pag.doc, url: pag.url });
};
const linkArvore = paginaDaFixture(`${SEI41}arvore_completa.html`).url;
const p148265 = (o: Partial<Processo> = {}) => processo({ id: '148265', protocolo: '99906.713-630.000032/2025-82', link: linkArvore, ...o });

beforeEach(() => {
  pedidos.length = 0;
  zerarContadores();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PDF no SEI real (tela real do SEI 4.1, lupa sintética do SEI 5)', () => {
  it('gera com os documentos oferecidos, um único POST, e devolve o link do SEI validado', async () => {
    seiFalso();
    const r = await fonteSei().gerarPdf!(p148265(), ['148268', '160177', '160173'], undefined);
    expect(r.link).toBe(new URL(LINK_PDF, BASE).href);
    expect(new URL(r.link).origin).toBe(BASE.origin);
    expect(r.nome).toBe('SEI-99906.713-630.000032_2025-82.pdf');
    // O vídeo (160177) não está na lupa: o SEI o descartaria em silêncio; aqui ele aparece como fora do PDF.
    expect(r.foraDoPdf).toEqual(['160177']);
    expect(posts().map((p) => p.acao)).toEqual(['procedimento_gerar_pdf']);
    const post = posts()[0]!;
    const v = (n: string) => post.campos.find(([k]) => k === n)?.[1];
    expect(v('rdoTipo')).toBe('A');
    expect(v('hdnFlagGerar')).toBe('1');
    expect(lerLupa(v('hdnDocumentosApenas') ?? '').map((i) => i.id)).toEqual(['148268', '160173']);
    // Só leituras antes do POST: a árvore (pelo link da linha), a tela do PDF e a lupa.
    expect(pedidos.filter((p) => p.metodo === 'GET').map((p) => p.acao)).toEqual(expect.arrayContaining(['procedimento_visualizar', 'procedimento_gerar_pdf', 'documento_selecionar']));
    expect(pedidos.some((p) => p.acao === 'protocolo_pesquisa_rapida')).toBe(false);
  });

  it('a árvore diz se o SEI oferece o PDF do processo; sem o link, o modo não é oferecido', async () => {
    seiFalso();
    expect((await fonteSei().detalhe(p148265())).pdf).toBe(true);
    seiFalso({ arvore: (h) => h.replace(/procedimento_gerar_pdf/g, 'acao_retirada_no_teste') });
    const sem = await fonteSei().detalhe(p148265());
    expect(sem.pdf).toBe(false);
    const ctl = criarControlePdf(fonteSei(), () => ({ erro: '', codigo: '' }));
    expect(ctl.disponivel(p148265(), sem)).toBe(false);
    expect(posts()).toEqual([]);
  });

  it('processo sigiloso (pela lista): recusa sem nenhuma requisição', async () => {
    seiFalso();
    const e = await fonteSei().gerarPdf!(p148265({ sigiloso: true }), ['160173']).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('SEI_SIGILOSO');
    expect(pedidos).toEqual([]);
  });

  it('árvore sigilosa (a lista não marcou): recusa antes da tela do PDF', async () => {
    seiFalso({ arvore: (h) => h.replace(/Restrito/g, 'Sigiloso').replace(/restrito/g, 'sigiloso') });
    const e = await fonteSei().gerarPdf!(p148265(), ['160173']).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('SEI_SIGILOSO');
    expect(pedidos.map((p) => p.acao).filter((a) => a !== 'procedimento_visualizar')).toEqual([]);
  });

  it('link de outra origem no ifrDownload: recusado', async () => {
    seiFalso({ linkPdf: 'https://outro.exemplo.com/arquivo.pdf' });
    const e = await fonteSei().gerarPdf!(p148265(), ['160173']).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('SEI_RESPOSTA_INESPERADA');
    expect(mensagemParaUsuario(e)).toMatch(/endereço de arquivo/);
  });

  it('link javascript: no ifrDownload: recusado', async () => {
    seiFalso({ linkPdf: 'javascript:alert(1)' });
    const e = await fonteSei().gerarPdf!(p148265(), ['160173']).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('SEI_RESPOSTA_INESPERADA');
  });

  it('nenhum documento oferecido: erro do SEI e nenhum POST', async () => {
    seiFalso();
    const e = await fonteSei().gerarPdf!(p148265(), ['160177']).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('SEI_ACAO_INDISPONIVEL');
    expect(posts()).toEqual([]);
  });

  it('lista vazia: nada é pedido', async () => {
    seiFalso();
    const e = await fonteSei().gerarPdf!(p148265(), []).catch((x: unknown) => x);
    expect(codigoDoErro(e)).toBe('ARGUMENTO_INVALIDO');
    expect(pedidos).toEqual([]);
  });

  it('cancelar no meio: rejeita como cancelado e não chega ao POST', async () => {
    seiFalso({ demora: 30 });
    const c = new AbortController();
    const prom = fonteSei().gerarPdf!(p148265(), ['160173'], c.signal).catch((x: unknown) => x);
    setTimeout(() => c.abort(), 10);
    expect(codigoDoErro(await prom)).toBe('CANCELADO');
    expect(posts()).toEqual([]);
  });
});

describe('PDF na demonstração (fictício, em memória)', () => {
  it('blob: com PDF válido; cancelados e sigilosos ficam de fora', async () => {
    const fonte = criarFonteDemo({ quantidade: 80, latencia: 0 });
    const p = fonte.base.processos.find((x) => !x.sigiloso && (fonte.base.detalhes.get(x.id)?.documentos.some((d) => d.cancelado) ?? false))!;
    const docs = fonte.base.detalhes.get(p.id)!.documentos;
    const cancelado = docs.find((d) => d.cancelado)!;
    const bons = docs.filter(podeIrParaPdf).slice(0, 2).map((d) => d.id);
    const r = await fonte.gerarPdf!(p, [...bons, cancelado.id, 'inexistente']);
    expect(r.link).toMatch(/^blob:/);
    expect(r.foraDoPdf).toEqual([cancelado.id, 'inexistente']);
    expect(r.nome).toMatch(/^SEI-.*\.pdf$/);
    const bytes = new Uint8Array(await (await fetch(r.link)).arrayBuffer());
    const texto = String.fromCharCode(...bytes);
    expect(texto.startsWith('%PDF-1.4')).toBe(true);
    expect((texto.match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
    expect(fonte.pdfsGerados()).toBe(1);
  });

  it('sigiloso: recusa', async () => {
    const fonte = criarFonteDemo({ quantidade: 200, latencia: 0 });
    const p = fonte.base.processos.find((x) => x.sigiloso)!;
    expect(codigoDoErro(await fonte.gerarPdf!(p, ['1']).catch((x: unknown) => x))).toBe('SEI_SIGILOSO');
  });

  it('PDF mínimo: tabela xref aponta para cada objeto', () => {
    const t = String.fromCharCode(...montarPdfMinimo('Título (teste)', [{ linhas: ['Linha à', 'Outra (linha)'] }, { linhas: ['B'] }]));
    const xref = Number(/startxref\n(\d+)/.exec(t)![1]);
    expect(t.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...t.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(t.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(t).toContain('(Linha a) Tj');
    expect(t).toContain('(Outra \\(linha\\)) Tj');
  });
});

describe('domínio do PDF', () => {
  const doc = (o: Partial<DocumentoProcesso>): DocumentoProcesso => ({ id: '1', numero: '0000001', titulo: 'Doc', pasta: null, formato: 'interno', externo: false, nivel: 'publico', assinado: false, assinaturas: [], cancelado: false, ...o });

  it('link: só http(s) e blob:', () => {
    expect(linkSeguroDoPdf('https://sei.exemplo.gov.br/sei/controlador.php?acao=exibir_arquivo')).toBeTruthy();
    expect(linkSeguroDoPdf('blob:chrome-extension://abc/123')).toBeTruthy();
    expect(linkSeguroDoPdf('javascript:alert(1)')).toBeUndefined();
    expect(linkSeguroDoPdf('data:application/pdf;base64,AAAA')).toBeUndefined();
    expect(linkSeguroDoPdf('blob:null/123')).toBeUndefined();
  });

  it('ordem da árvore; cancelado e sigiloso não entram', () => {
    const docs = [doc({ id: 'a' }), doc({ id: 'b', cancelado: true }), doc({ id: 'c', nivel: 'sigiloso' }), doc({ id: 'd' })];
    expect(idsNaOrdem(docs, new Set(['d', 'b', 'c', 'a']))).toEqual(['a', 'd']);
  });

  it('nome do arquivo', () => {
    expect(nomeDoArquivoPdf('SEI-1.pdf', 'x')).toBe('SEI-1.pdf');
    expect(nomeDoArquivoPdf('', '00001.000001/2026-00')).toBe('SEI-00001.000001_2026-00.pdf');
    expect(nomeDoArquivoPdf('a/b\\c', 'x')).toBe('a_b_c.pdf');
  });
});

describe('estado do modo "Selecionar para PDF"', () => {
  /** Fonte só com o que o controle usa; conta as chamadas. */
  function fonteFalsa(gerar: (ids: string[], sinal?: AbortSignal) => Promise<PdfGerado>) {
    const chamadas: string[][] = [];
    const fonte = {
      gerarPdf: (_p: Processo, ids: string[], sinal?: AbortSignal) => {
        chamadas.push(ids);
        return gerar(ids, sinal);
      },
    } as unknown as FonteDados;
    const falhas: string[] = [];
    const ctl = criarControlePdf(fonte, (onde, e) => {
      falhas.push(`${onde}:${codigoDoErro(e)}`);
      return { erro: mensagemParaUsuario(e), codigo: codigoDoErro(e) };
    });
    return { ctl, chamadas, falhas };
  }
  const p = processo({ id: '42' });

  it('abrir e marcar não chamam a fonte; gerar chama uma vez e guarda o resultado só em memória', async () => {
    const { ctl, chamadas } = fonteFalsa(async (ids) => ({ link: 'https://sei.exemplo.gov.br/sei/x.pdf', nome: 'n.pdf', foraDoPdf: ids.slice(1) }));
    ctl.abrir('42');
    ctl.marcar(['a', 'b']);
    ctl.alternar('c');
    ctl.alternar('a');
    expect(chamadas).toEqual([]);
    expect([...ctl.store.get().marcados]).toEqual(['b', 'c']);
    await ctl.gerar(p, ['b', 'c']);
    expect(chamadas).toEqual([['b', 'c']]);
    expect(ctl.store.get()).toMatchObject({ fase: 'pronto', resultado: { link: 'https://sei.exemplo.gov.br/sei/x.pdf', foraDoPdf: ['c'], incluidos: 1 } });
    expect([...contadoresDaSessao().pdfs]).toEqual([['pronto', 1]]);
    // Mudar a seleção descarta o resultado.
    ctl.limpar();
    expect(ctl.store.get().resultado).toBeUndefined();
    expect(ctl.store.get().fase).toBe('escolher');
  });

  it('sem o modo aberto, sigiloso ou sem documentos: não gera', async () => {
    const { ctl, chamadas } = fonteFalsa(async () => ({ link: 'https://x/y', nome: '', foraDoPdf: [] }));
    await ctl.gerar(p, ['a']);
    ctl.abrir('42');
    await ctl.gerar(p, []);
    await ctl.gerar({ ...p, sigiloso: true }, ['a']);
    expect(chamadas).toEqual([]);
    expect(ctl.disponivel({ ...p, sigiloso: true })).toBe(false);
    // A árvore lida diz se o SEI oferece o PDF; sem árvore (ou sem a informação), vale a fonte.
    expect(ctl.disponivel(p)).toBe(true);
    expect(ctl.disponivel(p, { pdf: false } as DetalheProcesso)).toBe(false);
    expect(ctl.disponivel(p, { pdf: true } as DetalheProcesso)).toBe(true);
  });

  it('cancelar: volta a escolher, sem erro e sem contar falha', async () => {
    const { ctl, falhas } = fonteFalsa(
      (_ids, sinal) => new Promise((_, rej) => sinal?.addEventListener('abort', () => rej(new DOMException('Cancelado', 'AbortError')))),
    );
    ctl.abrir('42');
    ctl.marcar(['a']);
    const g = ctl.gerar(p, ['a']);
    expect(ctl.store.get().fase).toBe('gerando');
    ctl.cancelar();
    await g;
    expect(ctl.store.get()).toMatchObject({ fase: 'escolher', erro: undefined });
    expect(ctl.store.get().aviso).toMatch(/cancelada/);
    expect(falhas).toEqual([]);
    expect([...contadoresDaSessao().pdfs]).toEqual([]);
  });

  it('erro: mensagem do SEI na tela, só o código no diagnóstico', async () => {
    const { ErroSei } = await import('../../../sei-nucleo/src/sessao/erros');
    const { ctl, falhas } = fonteFalsa(async () => {
      throw new ErroSei('SEI_VALIDACAO', 'Mensagem fictícia do SEI sobre o processo 00001.000042/2026-00.');
    });
    ctl.abrir('42');
    await ctl.gerar(p, ['a']);
    expect(ctl.store.get()).toMatchObject({ fase: 'erro', erro: 'Mensagem fictícia do SEI sobre o processo 00001.000042/2026-00.' });
    expect(falhas).toEqual(['pdf:SEI_VALIDACAO']);
    expect([...contadoresDaSessao().pdfs]).toEqual([['SEI_VALIDACAO', 1]]);
  });

  it('link que não é http(s)/blob: recusado mesmo se a fonte devolver', async () => {
    const { ctl } = fonteFalsa(async () => ({ link: 'javascript:alert(1)', nome: '', foraDoPdf: [] }));
    ctl.abrir('42');
    await ctl.gerar(p, ['a']);
    expect(ctl.store.get().fase).toBe('erro');
    expect(ctl.store.get().resultado).toBeUndefined();
  });

  it('fechar a aba do processo fecha o modo', () => {
    const { ctl } = fonteFalsa(async () => ({ link: 'https://x/y', nome: '', foraDoPdf: [] }));
    ctl.abrir('42');
    ctl.podar(['42', '7']);
    expect(ctl.store.get().idProcesso).toBe('42');
    ctl.podar(['7']);
    expect(ctl.store.get().idProcesso).toBeNull();
  });
});
