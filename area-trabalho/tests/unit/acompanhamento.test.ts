/**
 * Acompanhamento Especial contra a tela REAL anonimizada do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/
 * acompanhamento_listar.html`, primeira página de 678 acompanhamentos). A rede, quando há, é um `fetch` falso.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { itensDoAcompanhamento, lerAcompanhamentos } from '../../src/adaptadores/sei/acompanhamento';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { combinarComCaixa, dicaDoAcompanhamento, processoExterno } from '../../src/dominio/externos';
import { documentoDeHtml, paginaDaFixture, processo } from './apoio';

const TELA = 'sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html';
const pagina = () => paginaDaFixture(TELA);
/** A mesma tela com o HTML trocado (variações SINTÉTICAS da captura real). */
const variacao = (troca: (html: string) => string) => {
  const p = pagina();
  const html = troca(p.html);
  expect(html).not.toBe(p.html);
  return { url: p.url, doc: documentoDeHtml(html) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('leitura da tela do acompanhamento (SEI 5.0.4)', () => {
  it('lê as 50 linhas da primeira página e o total da legenda', () => {
    const p = pagina();
    const l = lerAcompanhamentos(p.doc, p.url);
    expect(l.total).toBe(678);
    expect(l.linhas).toHaveLength(50);
    expect(l.linhas[0]).toEqual({
      idAcompanhamento: '1370131',
      idProcedimento: '72809435',
      protocolo: '00000.000001/0000-00',
      link: expect.stringMatching(/^https:\/\/sei\.exemplo\.gov\.br\/sei\/controlador\.php\?acao=procedimento_trabalhar&/),
      tipo: 'Processo 01',
      usuario: { sigla: 'Texto 10', nome: 'Usuário 01' },
      data: '02/12/2026 09:16:26',
      grupo: 'Grupo 01',
      observacao: 'Observação 01',
    });
    // Toda linha da captura tem processo, link, data e usuário.
    expect(l.linhas.every((x) => x.idProcedimento && x.link && /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/.test(x.data) && x.usuario.sigla)).toBe(true);
  });

  it('o link é o que o SEI entregou (assinado), só resolvido contra a tela: nada é montado', () => {
    const p = pagina();
    const l = lerAcompanhamentos(p.doc, p.url);
    const hrefs = [...p.doc.querySelectorAll('#tblAcompanhamentos a[href*="acao=procedimento_trabalhar"]')].map((a) => new URL(a.getAttribute('href')!, p.url).href);
    expect(l.linhas.map((x) => x.link)).toEqual(hrefs);
    expect(l.linhas.every((x) => x.link!.includes('infra_hash='))).toBe(true);
  });

  it('um item por processo: o processo em dois grupos junta os grupos, sem repetir a observação', () => {
    const p = pagina();
    const lista = itensDoAcompanhamento(lerAcompanhamentos(p.doc, p.url));
    expect(lista.total).toBe(678);
    expect(lista.lidos).toBe(50);
    expect(lista.itens).toHaveLength(49);
    expect(lista.itens[0]).toMatchObject({
      id: '72809435',
      protocolo: '00000.000001/0000-00',
      tipo: 'Processo 01',
      acompanhamento: { grupos: ['Grupo 01', 'Grupo 02'], observacoes: ['Observação 01'] },
    });
  });

  it('link de outra origem é descartado; o processo fica, identificado pelo número', () => {
    const v = variacao((h) => h.replace('href="controlador.php?acao=procedimento_trabalhar', 'href="https://outro.exemplo.com/sei/controlador.php?acao=procedimento_trabalhar'));
    const l = lerAcompanhamentos(v.doc, v.url);
    expect(l.linhas[0]).toMatchObject({ protocolo: '00000.000001/0000-00', idProcedimento: '' });
    expect(l.linhas[0]!.link).toBeUndefined();
    expect(itensDoAcompanhamento(l).itens[0]).toMatchObject({ id: 'protocolo:00000.000001/0000-00' });
  });

  it('legenda sem total: vale o número de linhas', () => {
    const v = variacao((h) => h.replace(/\(678 registros - 1 a 50\)/, ''));
    expect(lerAcompanhamentos(v.doc, v.url).total).toBe(50);
  });

  it('formulário sem tabela é lista vazia; outra tela é recusada', () => {
    const vazia = variacao((h) => h.replace(/<table id="tblAcompanhamentos"[\s\S]*?<\/table>/, ''));
    expect(lerAcompanhamentos(vazia.doc, vazia.url)).toEqual({ linhas: [], total: 0 });
    const outra = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
    expect(() => lerAcompanhamentos(outra.doc, outra.url)).toThrow(expect.objectContaining({ codigo: 'SEI_VERSAO_NAO_SUPORTADA' }));
  });
});

describe('processos da lista do acompanhamento', () => {
  it('fora da caixa: abre pelo link da tela do SEI e leva grupo e observação', () => {
    const p = processoExterno({ id: '1', protocolo: '00000.000001/0000-00', link: 'https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_trabalhar&id_procedimento=1', acompanhamento: { grupos: ['Grupo 01', 'Grupo 02'], observacoes: ['Ligar'] } });
    expect(p).toMatchObject({ link: expect.stringContaining('id_procedimento=1'), acompanhamentoEspecial: true, acompanhamentoGrupo: 'Grupo 01, Grupo 02', acompanhamentoObservacao: 'Ligar' });
    expect(dicaDoAcompanhamento(p)).toBe('Acompanhamento especial: Grupo 01, Grupo 02\nObservação: Ligar');
  });

  it('na caixa: a linha da caixa, marcada como acompanhada (sem mudar o processo guardado)', () => {
    const daCaixa = processo({ id: '72809435' });
    const { processos, foraDaCaixa } = combinarComCaixa([{ id: '72809435', protocolo: 'x', acompanhamento: { grupos: ['Grupo 05'], observacoes: [] } }], [daCaixa]);
    expect(foraDaCaixa.size).toBe(0);
    expect(processos[0]).toMatchObject({ id: '72809435', protocolo: daCaixa.protocolo, acompanhamentoEspecial: true, acompanhamentoGrupo: 'Grupo 05' });
    expect(daCaixa.acompanhamentoEspecial).toBe(false);
  });
});

describe('fonte do SEI real: acompanhamentos()', () => {
  const lerFixture = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');

  it('um GET no link do menu do SEI (o da tela aberta), e mais nada', async () => {
    const pedidos: Array<{ metodo: string; url: string }> = [];
    vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
      pedidos.push({ metodo: (init.method ?? 'GET').toUpperCase(), url: entrada });
      const r = new Response(Buffer.from(lerFixture(TELA), 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
      Object.defineProperty(r, 'url', { value: new URL(entrada, 'https://treinamento.sei.sp.gov.br/sei/').href });
      return r;
    });
    const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
    const menu = new URL(caixa.doc.querySelector('a[link="acompanhamento_listar"]')!.getAttribute('href')!, caixa.url).href;
    const lista = await criarFonteSei({ doc: caixa.doc, url: caixa.url }).acompanhamentos();
    expect(pedidos).toEqual([{ metodo: 'GET', url: menu }]);
    expect(lista).toMatchObject({ total: 678, lidos: 50 });
    expect(lista.itens).toHaveLength(49);
    // Links resolvidos contra a tela que respondeu (a origem do SEI aberto).
    expect(lista.itens.every((i) => i.link?.startsWith('https://treinamento.sei.sp.gov.br/sei/controlador.php?acao=procedimento_trabalhar&'))).toBe(true);
  });

  it('tela sem o link no menu: recusa sem requisição', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    // Controle do SEI 5 (sintético) cujo menu só tem "Controle de Processos" e "Internos".
    const p = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/controle_gerados.html');
    await expect(criarFonteSei({ doc: p.doc, url: p.url }).acompanhamentos()).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect(fetch).not.toHaveBeenCalled();
  });
});
