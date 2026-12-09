/**
 * Acompanhamento Especial contra as telas REAIS anonimizadas do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/
 * acompanhamento_listar*.html`: páginas 1, 2, 3 e 14 de 678 acompanhamentos). A rede, quando há, é um `fetch` falso
 * ou o SEI falso dos e2e (que deriva as páginas 4 a 13 da 3ª e lembra a última página pedida, como o SEI).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { itensDoAcompanhamento, lerAcompanhamentos, lerTodasAsPaginas, MAX_PAGINAS, type LeituraAcompanhamento } from '../../src/adaptadores/sei/acompanhamento';
import type { ListaExterna } from '../../src/dominio/externos';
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
    expect(lerAcompanhamentos(vazia.doc, vazia.url)).toEqual({ linhas: [], total: 0, pagina: 0, ultimaPagina: 0 });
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
  it('tela sem o link no menu: recusa sem requisição', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    // Controle do SEI 5 (sintético) cujo menu só tem "Controle de Processos" e "Internos".
    const p = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/controle_gerados.html');
    await expect(criarFonteSei({ doc: p.doc, url: p.url }).acompanhamentos()).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

// ---- Páginas ----------------------------------------------------------------------------------------------------

const PAGINAS = { 0: TELA, 1: 'sei-nucleo/tests/fixtures/sei5/acompanhamento_listar_p1.html', 2: 'sei-nucleo/tests/fixtures/sei5/acompanhamento_listar_p2.html', 13: 'sei-nucleo/tests/fixtures/sei5/acompanhamento_listar_p13.html' } as const;
const lerPagina = (n: keyof typeof PAGINAS) => {
  const p = paginaDaFixture(PAGINAS[n]);
  return lerAcompanhamentos(p.doc, p.url);
};

describe('páginas da tela do acompanhamento (capturas do SEI 5.0.4)', () => {
  it('cada captura diz a página dela e a última (14 páginas de 50; a 14ª com 28)', () => {
    expect(([0, 1, 2, 13] as const).map((n) => { const l = lerPagina(n); return [l.pagina, l.ultimaPagina, l.linhas.length, l.total]; })).toEqual([
      [0, 13, 50, 678],
      [1, 13, 50, 678],
      [2, 13, 50, 678],
      [13, 13, 28, 678],
    ]);
  });

  it('as páginas não se repetem: 150 acompanhamentos distintos nas três primeiras', () => {
    const ids = ([0, 1, 2] as const).flatMap((n) => lerPagina(n).linhas.map((l) => l.idAcompanhamento));
    expect(new Set(ids).size).toBe(150);
  });

  it('acompanhamento repetido (a lista andou entre páginas) conta uma vez', () => {
    const p0 = lerPagina(0);
    const repetida = { ...p0, linhas: [...p0.linhas, p0.linhas[49]!] };
    expect(itensDoAcompanhamento(repetida).lidos).toBe(50);
  });
});

/** Página `n` sintética: a 2ª captura com ids trocados (para as páginas sem captura). */
const sintetica = (n: number, ultimaPagina = 13): LeituraAcompanhamento => {
  const base = lerPagina(1);
  return { ...base, pagina: n, ultimaPagina, linhas: base.linhas.map((l) => ({ ...l, idAcompanhamento: `${n}-${l.idAcompanhamento}`, idProcedimento: `${n}-${l.idProcedimento}` })) };
};

describe('lerTodasAsPaginas', () => {
  it('o SEI lembrava a 3ª página: lê as outras, em ordem, mostra a cada uma e volta à 3ª no fim', async () => {
    const pedidos: number[] = [];
    const restauradas: number[] = [];
    const parciais: number[] = [];
    const lista = await lerTodasAsPaginas({
      primeira: lerPagina(2),
      pedir: async (n) => {
        pedidos.push(n);
        return n in PAGINAS ? lerPagina(n as keyof typeof PAGINAS) : sintetica(n);
      },
      restaurar: async (n) => restauradas.push(n),
      aoParcial: (l) => parciais.push(l.lidos),
    });
    expect(pedidos).toEqual([0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(restauradas).toEqual([2]);
    expect(parciais[0]).toBe(50);
    expect(parciais).toHaveLength(14);
    expect(parciais.every((n, i) => i === 0 || n > parciais[i - 1]!)).toBe(true);
    expect(lista).toMatchObject({ total: 678, lidos: 50 * 13 + 28 });
    expect(lista.motivo).toBeUndefined();
    // Na ordem das páginas: o primeiro item é o da 1ª página, não o da tela que o SEI devolveu.
    expect(lista.itens[0]).toMatchObject({ id: '72809435' });
  });

  it('uma página só: nenhum POST, nem para voltar', async () => {
    const pedir = vi.fn();
    const restaurar = vi.fn();
    const aoParcial = vi.fn();
    const p0 = lerPagina(0);
    const lista = await lerTodasAsPaginas({ primeira: { ...p0, ultimaPagina: 0 }, pedir, restaurar, aoParcial });
    expect(lista).toMatchObject({ lidos: 50, total: 678 });
    expect([pedir, restaurar, aoParcial].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  });

  it('página que falha ou volta com outro número: para, devolve o que leu (motivo "falha") e volta à página da pessoa', async () => {
    for (const estragar of [() => Promise.reject(new Error('rede')), () => Promise.resolve(sintetica(1))]) {
      const pedidos: number[] = [];
      const restaurar = vi.fn(async () => undefined);
      const lista = await lerTodasAsPaginas({
        primeira: lerPagina(0),
        pedir: async (n) => {
          pedidos.push(n);
          return n === 4 ? estragar() : sintetica(n);
        },
        restaurar,
      });
      expect(lista.motivo).toBe('falha');
      expect(lista.lidos).toBeLessThan(678);
      expect(pedidos.length).toBeLessThan(13); // parou antes do fim (a outra leitura em curso ainda termina)
      expect(restaurar.mock.calls).toEqual([[0]]);
    }
  });

  it(`lista com mais de ${MAX_PAGINAS} páginas: lê as ${MAX_PAGINAS} primeiras (motivo "limite")`, async () => {
    const pedidos: number[] = [];
    const lista = await lerTodasAsPaginas({
      primeira: { ...lerPagina(0), ultimaPagina: 99, total: 5000 },
      pedir: async (n) => (pedidos.push(n), sintetica(n, 99)),
      restaurar: async () => undefined,
    });
    expect(Math.max(...pedidos)).toBe(MAX_PAGINAS - 1);
    expect(pedidos).toHaveLength(MAX_PAGINAS - 1);
    expect(lista).toMatchObject({ motivo: 'limite', lidos: 50 * MAX_PAGINAS, total: 5000 });
  });

  it('cancelada: rejeita, não começa outra página e ainda volta o SEI à página da pessoa', async () => {
    const controle = new AbortController();
    const pedidos: number[] = [];
    const restaurar = vi.fn(async () => undefined);
    const parciais: ListaExterna[] = [];
    const leitura = lerTodasAsPaginas({
      primeira: lerPagina(0),
      pedir: async (n) => {
        pedidos.push(n);
        if (n === 3) controle.abort();
        return sintetica(n);
      },
      restaurar,
      aoParcial: (l) => parciais.push(l),
      sinal: controle.signal,
    });
    await expect(leitura).rejects.toMatchObject({ name: 'AbortError' });
    expect(Math.max(...pedidos)).toBeLessThanOrEqual(4);
    expect(restaurar.mock.calls).toEqual([[0]]);
    expect(parciais.length).toBeLessThanOrEqual(3);
  });
});

describe('fonte do SEI real contra o SEI falso (HTTP de verdade)', () => {
  const subir = async () => {
    const caminho = new URL('../../scripts/servidor-sei-falso.mjs', import.meta.url).href;
    const { criarServidorSeiFalso } = (await import(caminho)) as { criarServidorSeiFalso: () => import('node:http').Server };
    const servidor = criarServidorSeiFalso();
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    return { servidor, raiz: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}` };
  };
  const registro = async (raiz: string) =>
    (await (await fetch(`${raiz}/__sei-falso/escritas`)).json()) as { paginacoes: Array<{ pagina: number; campos: string[] }>; paginaLembrada: number; escritas: unknown[] };

  it.each([0, 2])('o SEI lembrava a página %i: GET do menu, um POST por página que falta, o último devolve à mesma', async (lembrada) => {
    const { servidor, raiz } = await subir();
    try {
      const tela = `${raiz}/sei/controlador.php?acao=acompanhamento_listar&infra_hash=${'0'.repeat(64)}`;
      if (lembrada) await fetch(tela, { method: 'POST', body: `hdnInfraPaginaAtual=${lembrada}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const antes = (await registro(raiz)).paginacoes.length;
      const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
      const parciais: number[] = [];
      const lista = await criarFonteSei({ doc: caixa.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` }).acompanhamentos(undefined, (l) => parciais.push(l.lidos));
      const r = await registro(raiz);
      const paginas = r.paginacoes.slice(antes).map((p) => p.pagina);
      const outras = Array.from({ length: 14 }, (_, i) => i).filter((n) => n !== lembrada);
      // Duas por vez: a ordem de chegada entre as duas pode trocar. Cada página uma vez; a da pessoa por último.
      expect([...paginas.slice(0, -1)].sort((a, b) => a - b)).toEqual(outras);
      expect(paginas.at(-1)).toBe(lembrada);
      expect(r.paginaLembrada).toBe(lembrada);
      expect(r.escritas).toEqual([]);
      // Os campos do formulário que a tela entregou, os mesmos em todo POST.
      const form = paginaDaFixture(TELA).doc.querySelector('#frmAcompanhamentoLista')!;
      const nomes = [...form.querySelectorAll('input[name], select[name]')].filter((e) => !/^(checkbox|submit|button)$/i.test(e.getAttribute('type') ?? '')).map((e) => e.getAttribute('name'));
      for (const p of r.paginacoes.slice(antes)) expect(new Set(p.campos)).toEqual(new Set(nomes));
      expect(lista).toMatchObject({ total: 678, lidos: 678 });
      expect(lista.motivo).toBeUndefined();
      expect(parciais).toHaveLength(14);
      expect(lista.itens.every((i) => i.link?.startsWith(`${raiz}/sei/controlador.php?acao=procedimento_trabalhar&`))).toBe(true);
    } finally {
      servidor.close();
    }
  });
});
