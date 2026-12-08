/**
 * Fase 2 · C: prévia dos documentos. Com a preferência desligada, nenhuma leitura; o trecho é texto puro e curto;
 * no SEI, só o link que o leitor usa. Documentos FICTÍCIOS; a árvore é a fixture anonimizada do upstream.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import type { DocumentoProcesso } from '../../src/dominio/detalhe';
import { extrairTrecho, MAX_TRECHO, temTrecho } from '../../src/dominio/trecho';
import { criarPrevias } from '../../src/estado/previa';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { paginaDaFixture, processo } from './apoio';

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 200) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

const MALICIOSO = `<!doctype html><html><head><title>Título</title><style>p{color:red}</style><script>window.__x = 1</script></head>
<body><h1>OFÍCIO FICTÍCIO</h1><img src="x" onerror="window.__y = 1"><p>Texto &lt;b&gt;fictício&lt;/b&gt; do documento.</p>
<script>alert('nao')</script><p onclick="alert(1)">Segundo parágrafo.</p></body></html>`;

describe('trecho do documento', () => {
  it('é só texto: script, estilo e atributos não passam, e marcação escapada continua texto', () => {
    const t = extrairTrecho(MALICIOSO);
    expect(t).toBe('OFÍCIO FICTÍCIO Texto <b>fictício</b> do documento. Segundo parágrafo.');
    expect(t).not.toMatch(/alert|__x|__y|onerror|color:red|Título/);
    // O resultado é uma string: o Preact a escapa ao desenhar (nenhum HTML é inserido).
    expect(typeof t).toBe('string');
  });

  it('é truncado em ~500 caracteres, com reticências', () => {
    const longo = `<p>${'palavra '.repeat(400)}</p>`;
    const t = extrairTrecho(longo);
    expect(t.length).toBeLessThanOrEqual(MAX_TRECHO + 1);
    expect(t.endsWith('…')).toBe(true);
    expect(extrairTrecho('<p>curto</p>')).toBe('curto');
  });

  it('PDF, externo, cancelado e sigiloso: sem trecho', () => {
    const base: DocumentoProcesso = { id: '1', numero: '1', titulo: 'Doc', pasta: null, formato: 'interno', externo: false, nivel: 'publico', assinado: false, assinaturas: [], cancelado: false, linkConteudo: 'x' };
    const quadro = { tipo: 'quadro', url: 'x', sandbox: true } as const;
    expect(temTrecho(base, quadro)).toBe(true);
    expect(temTrecho({ ...base, formato: 'pdf' }, { ...quadro, sandbox: false })).toBe(false);
    expect(temTrecho({ ...base, externo: true, formato: 'html' }, quadro)).toBe(false);
    expect(temTrecho({ ...base, cancelado: true }, quadro)).toBe(false);
    expect(temTrecho({ ...base, nivel: 'sigiloso' }, quadro)).toBe(false);
    expect(temTrecho(base, { tipo: 'indisponivel', motivo: '' })).toBe(false);
  });
});

function montar() {
  const fonte = criarFonteDemo({ quantidade: 80, latencia: 0, hoje: HOJE });
  const ws = criarWorkspace(fonte, criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0), { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
  return { ws, fonte };
}

async function abrirComDocumentos(ws: ReturnType<typeof montar>['ws']) {
  await ws.iniciar();
  const p = ws.store.get().processos.find((x) => !x.sigiloso)!;
  ws.abrir(p.id);
  await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
  return { p, docs: ws.store.get().detalhes[p.id]!.dados!.documentos };
}

describe('prévia no workspace', () => {
  it('preferência desligada (padrão): nenhuma leitura', async () => {
    const { ws, fonte } = montar();
    expect(ws.store.get().prefs.previaConteudo).toBe(false);
    const { p, docs } = await abrirComDocumentos(ws);
    const espiao = vi.spyOn(fonte, 'trecho');
    for (const d of docs) expect(await ws.previas.ler(p.id, d)).toBeNull();
    expect(espiao).not.toHaveBeenCalled();
    expect(fonte.leiturasDeTrecho()).toBe(0);
  });

  it('ligada: lê uma vez por documento (depois, da memória) e esquece ao fechar a aba do processo', async () => {
    const { ws, fonte } = montar();
    const { p, docs } = await abrirComDocumentos(ws);
    ws.mudarPrefs({ previaConteudo: true });
    const html = docs.find((d) => ws.previas.suporta(d))!;
    const t = await ws.previas.ler(p.id, html);
    expect(t).toMatch(/Texto fictício gerado para a demonstração/);
    expect(t).not.toMatch(/<|>/);
    expect(t!.length).toBeLessThanOrEqual(MAX_TRECHO + 1);
    expect(await ws.previas.ler(p.id, html)).toBe(t);
    expect(fonte.leiturasDeTrecho()).toBe(1);
    const semTrecho = docs.filter((d) => !ws.previas.suporta(d));
    for (const d of semTrecho) expect(await ws.previas.ler(p.id, d)).toBeNull();
    expect(fonte.leiturasDeTrecho()).toBe(1);
    ws.fecharAba(p.id);
    expect(ws.previas.tamanho()).toBe(0);
  });

  it('cancelada: rejeita e não guarda; uma nova leitura cancela a anterior', async () => {
    let resolver: ((t: string) => void)[] = [];
    const sinais: AbortSignal[] = [];
    const fonte = {
      ...criarFonteDemo({ quantidade: 10, latencia: 0, hoje: HOJE }),
      trecho: (_d: DocumentoProcesso, sinal?: AbortSignal) => {
        sinais.push(sinal!);
        return new Promise<string>((r) => resolver.push(r));
      },
    };
    const previas = criarPrevias(fonte, () => true);
    const doc = (id: string): DocumentoProcesso => ({ id, numero: id, titulo: 'D', pasta: null, formato: 'interno', externo: false, nivel: 'publico', assinado: false, assinaturas: [], cancelado: false });
    const c = new AbortController();
    const primeira = previas.ler('1', doc('a'), c.signal);
    c.abort();
    resolver[0]!('texto');
    await expect(primeira).rejects.toMatchObject({ name: 'AbortError' });
    expect(previas.emMemoria('1', 'a')).toBeUndefined();

    resolver = [];
    const b = previas.ler('1', doc('b'));
    const d2 = previas.ler('1', doc('c'));
    expect(sinais.at(-2)!.aborted).toBe(true);
    resolver[0]!('b');
    resolver[1]!('c');
    await expect(b).rejects.toMatchObject({ name: 'AbortError' });
    expect(await d2).toBe('c');
  });
});

describe('prévia no SEI (fetch falso)', () => {
  const ARVORE = 'sei-nucleo/tests/fixtures/sei41/arvore_completa.html';
  const CAIXA = 'sei-nucleo/tests/fixtures/sei41/caixa.html';
  const lerFixture = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');
  const pedidos: string[] = [];

  afterEach(() => {
    vi.unstubAllGlobals();
    pedidos.length = 0;
  });

  it('lê pelo link do leitor (o que o SEI entregou), uma requisição, e devolve só texto', async () => {
    vi.stubGlobal('fetch', async (entrada: string) => {
      const u = new URL(entrada);
      pedidos.push(u.searchParams.get('acao') ?? '');
      const html = u.searchParams.get('acao') === 'procedimento_visualizar' ? lerFixture(ARVORE) : MALICIOSO;
      return new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
    });
    const pag = paginaDaFixture(CAIXA);
    const f = criarFonteSei({ doc: pag.doc, url: pag.url });
    const det = await f.detalhe(processo({ id: '148265', link: paginaDaFixture(ARVORE).url }));
    const antes = pedidos.length;
    const interno = det.documentos.find((d) => !d.externo && !d.cancelado && d.formato !== 'pdf' && d.linkConteudo)!;
    expect(interno).toBeTruthy();
    const t = await f.trecho!(interno);
    expect(pedidos.slice(antes)).toEqual(['documento_visualizar']);
    expect(t).toBe('OFÍCIO FICTÍCIO Texto <b>fictício</b> do documento. Segundo parágrafo.');

    // Externo/PDF: recusa sem requisição.
    const externo = det.documentos.find((d) => d.externo);
    if (externo) {
      await expect(f.trecho!(externo)).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
      expect(pedidos.slice(antes)).toEqual(['documento_visualizar']);
    }
    // Link de outra origem nunca é seguido.
    await expect(f.trecho!({ ...interno, linkConteudo: 'https://outro.exemplo/x?acao=documento_visualizar' })).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect(pedidos.slice(antes)).toEqual(['documento_visualizar']);
  });
});
