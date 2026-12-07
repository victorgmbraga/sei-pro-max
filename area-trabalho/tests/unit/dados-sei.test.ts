/**
 * Dados do processo no SEI real (tela Consultar/Alterar Processo), contra telas reais ANONIMIZADAS do upstream
 * (`sei-nucleo/tests/fixtures/sei41`). A rede é um `fetch` falso que devolve as fixtures por `acao`: nada sai daqui.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import { consultarDaArvore, type MetadadosProcesso } from '../../../sei-nucleo/src/dominio/processo';
import type { Http, Pagina } from '../../../sei-nucleo/src/sessao/http';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { dadosDe } from '../../src/adaptadores/sei/mapear';
import { paginaDaFixture, processo } from './apoio';

const FORMULARIO = 'sei-nucleo/tests/fixtures/sei41/p_procedimento_alterar.html';
const ARVORE = 'sei-nucleo/tests/fixtures/sei41/arvore_completa.html';
const CAIXA = 'sei-nucleo/tests/fixtures/sei41/caixa.html';

/** Http mínimo para `consultarDaArvore`: só o GET do formulário. */
function httpDoFormulario(): Http {
  const base = new URL('https://treinamento.sei.sp.gov.br/sei/');
  return {
    base,
    absoluta: (u: string) => new URL(u, base).href,
    async obter(url: string): Promise<Pagina> {
      if (url.includes('acao=procedimento_alterar')) return paginaDaFixture(FORMULARIO);
      throw new Error('requisição inesperada');
    },
    async enviar() {
      throw new Error('enviar não esperado');
    },
    async baixar() {
      throw new Error('baixar não esperado');
    },
  };
}

describe('formulário do processo -> dados do painel (SEI 4.1)', () => {
  let meta: MetadadosProcesso;
  beforeEach(async () => {
    meta = await consultarDaArvore(httpDoFormulario(), lerArvore(paginaDaFixture(ARVORE)));
  });

  it('traz o que a tela Consultar/Alterar Processo mostra', () => {
    const d = dadosDe(meta);
    expect(d.tipo).toBe('Processo de contratação de serviços de informática e automação');
    expect(d.especificacao).toBe('CAU contrato');
    expect(d.assuntos).toHaveLength(1);
    expect(d.assuntos[0]).toMatch(/^004\.01\.05\.002 - /);
    expect(d.interessados).toEqual(['CGE-CAUD', 'Cliente 1']);
    expect(d.observacoes).toBe(meta.observacoes.trim());
    expect(d.nivel).toBe('restrito');
    expect(d.hipotese).toBeTruthy();
    expect(d.autuacao).toBe('10/07/2025');
    expect(d.editavel).toBe(true);
    for (const o of d.observacoesOutras) expect(o.unidade).toBeTruthy();
  });

  it('só os campos do contrato: sem ids das lupas', () => {
    const d = dadosDe(meta) as unknown as Record<string, unknown>;
    expect(Object.keys(d).sort()).toEqual(
      ['assuntos', 'autuacao', 'editavel', 'especificacao', 'hipotese', 'interessados', 'nivel', 'observacoes', 'observacoesOutras', 'tipo'].sort(),
    );
    expect(JSON.stringify(d)).not.toMatch(/"id(Tipo)?"|Itens/);
  });

  it('apara os textos e descarta itens vazios', () => {
    const d = dadosDe({
      tipo: '  Tipo fictício ',
      especificacao: '\n Especificação fictícia \t',
      assuntos: [' A ', '  ', 'B'],
      interessados: [' Interessado fictício '],
      observacoes: '  obs  ',
      observacoesOutras: [
        { unidade: ' UNID-A ', observacao: ' nota ' },
        { unidade: '  ', observacao: 'sem unidade' },
      ],
      nivel: 'publico',
      hipotese: '  ',
      autuacao: '  ',
      editavel: false,
      idTipo: '123',
      assuntosItens: [{ id: '1', texto: 'A' }],
    });
    expect(d).toEqual({
      tipo: 'Tipo fictício',
      especificacao: 'Especificação fictícia',
      assuntos: ['A', 'B'],
      interessados: ['Interessado fictício'],
      observacoes: 'obs',
      observacoesOutras: [{ unidade: 'UNID-A', observacao: 'nota' }],
      nivel: 'publico',
      editavel: false,
    });
  });
});

describe('fonte do SEI real: dados()', () => {
  const pedidos: string[] = [];
  const BASE = new URL('https://treinamento.sei.sp.gov.br/sei/');
  /** Link da árvore como o SEI o entrega (hash zerado na fixture), nunca montado pelo painel. */
  const linkArvore = paginaDaFixture(ARVORE).url;
  const lerFixture = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');

  /** `fetch` falso: fixture por `acao`, em Latin-1 como o SEI entrega. `ajuste` muda o HTML da árvore (variações de teste). */
  function seiFalso(ajuste: (html: string) => string = (h) => h): void {
    const rotas: Record<string, string> = { procedimento_visualizar: ARVORE, procedimento_alterar: FORMULARIO, procedimento_consultar: FORMULARIO };
    vi.stubGlobal('fetch', async (entrada: string) => {
      const acao = new URL(entrada, BASE).searchParams.get('acao') ?? '';
      pedidos.push(acao);
      const fixture = rotas[acao];
      if (!fixture) throw new Error('requisição inesperada');
      const html = fixture === ARVORE ? ajuste(lerFixture(fixture)) : lerFixture(fixture);
      return new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
    });
  }

  beforeEach(() => {
    pedidos.length = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const fonte = () => {
    const pag = paginaDaFixture(CAIXA);
    return criarFonteSei({ doc: pag.doc, url: pag.url });
  };
  const p = () => processo({ id: '148265', link: linkArvore });

  it('processo sigiloso: rejeita sem nenhuma requisição', async () => {
    seiFalso();
    await expect(fonte().dados(processo({ sigiloso: true, link: linkArvore }))).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos).toEqual([]);
  });

  it('depois do detalhe, reaproveita a árvore em cache: uma requisição só, a do formulário', async () => {
    seiFalso();
    const f = fonte();
    const proc = p();
    await f.detalhe(proc);
    const antes = pedidos.length;
    expect(pedidos).not.toContain('procedimento_alterar');
    const d = await f.dados(proc);
    expect(pedidos.slice(antes)).toEqual(['procedimento_alterar']);
    expect(d.especificacao).toBe('CAU contrato');
    expect(d.interessados).toEqual(['CGE-CAUD', 'Cliente 1']);
    expect(d.editavel).toBe(true);
  });

  it('sem o detalhe antes: abre a árvore e depois o formulário; a segunda leitura só pede o formulário', async () => {
    seiFalso();
    const f = fonte();
    const proc = p();
    await f.dados(proc);
    expect(pedidos.filter((a) => a === 'procedimento_alterar')).toHaveLength(1);
    expect(pedidos.at(-1)).toBe('procedimento_alterar');
    const antes = pedidos.length;
    await f.dados(proc);
    expect(pedidos.slice(antes)).toEqual(['procedimento_alterar']);
  });

  it('árvore sem o link de alterar nem de consultar: erro do sei-nucleo, sem pedir formulário', async () => {
    // Variação da árvore real: o SEI não ofereceu a consulta a este usuário (a ação some da barra).
    seiFalso((h) => h.replace(/procedimento_alterar/g, 'acao_retirada_no_teste'));
    await expect(fonte().dados(p())).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect(pedidos.length).toBeGreaterThan(0);
    expect(pedidos.every((a) => a === 'procedimento_visualizar')).toBe(true);
  });

  it('a lista não marcou o sigilo, mas a árvore sim: rejeita antes de pedir o formulário', async () => {
    // Variação da árvore real: o nível de acesso do processo passa a "Sigiloso" (o resto igual).
    seiFalso((h) => h.replace(/("NIVEL_ACESSO","NA148265".*?,null,")Acesso Restrito/, '$1Acesso Sigiloso'));
    await expect(fonte().dados(p())).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos).not.toContain('procedimento_alterar');
  });
});
