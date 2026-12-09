/**
 * Blocos contra as telas REAIS anonimizadas do SEI 5.0.4 (`sei-nucleo/tests/fixtures/sei5/`): de assinatura
 * (`bloco_assinatura_listar*.html`, páginas 1, 2 e 7 de 311 blocos, 50 por página), de reunião (26 blocos) e internos
 * (só a lista vazia é real).
 */
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { lerItensDoBloco, lerListaDeBlocos, lerTodosOsBlocos } from '../../src/adaptadores/sei/blocos';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { filtrarBlocos, type Bloco } from '../../src/dominio/blocos';
import { documentoDeHtml, paginaDaFixture } from './apoio';

const tela = (sufixo = '') => paginaDaFixture(`sei-nucleo/tests/fixtures/sei5/bloco_assinatura_listar${sufixo}.html`);
const tela0 = () => tela();
const ler = (sufixo = '') => {
  const p = tela(sufixo);
  return lerListaDeBlocos(p.doc, p.url);
};

describe('lerListaDeBlocos (SEI 5.0.4 real)', () => {
  it('lê as três páginas capturadas: posição, total e linhas', () => {
    const [a, b, c] = [ler(), ler('_p1'), ler('_p6')];
    expect([a.pagina, a.ultimaPagina, a.linhas.length, a.total]).toEqual([0, 6, 50, 311]);
    expect([b.pagina, b.ultimaPagina, b.linhas.length, b.total]).toEqual([1, 6, 50, 311]);
    expect([c.pagina, c.ultimaPagina, c.linhas.length, c.total]).toEqual([6, 6, 11, 311]);
    const ids = [...a.linhas, ...b.linhas, ...c.linhas].map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('cada bloco tem número, estado do SEI, geradora com nome e o link assinado da relação de documentos', () => {
    const { linhas } = ler();
    const estados = new Map<string, number>();
    for (const l of linhas) estados.set(l.estado, (estados.get(l.estado) ?? 0) + 1);
    expect(Object.fromEntries(estados)).toEqual({ Gerado: 26, Retornado: 19, Disponibilizado: 3, Recebido: 2 });
    for (const l of linhas) {
      expect(l.numero).toMatch(/^\d+$/);
      expect(l.id).toBe(l.numero);
      expect(l.geradora.sigla).not.toBe('');
      expect(l.geradora.nome).not.toBe('');
      expect(l.link).toMatch(/^https:\/\/sei\.exemplo\.gov\.br\/sei\/controlador\.php\?acao=rel_bloco_protocolo_listar&/);
      expect(l.link).toContain(`id_bloco=${l.id}`);
      expect(l.link).toContain('infra_hash=');
    }
  });

  it('lê todas as unidades de disponibilização, com o nome na dica', () => {
    const todos = [...ler().linhas, ...ler('_p1').linhas, ...ler('_p6').linhas];
    const varias = todos.filter((l) => l.disponibilizado.length > 1);
    expect(varias.length).toBeGreaterThan(0);
    for (const l of todos) for (const u of l.disponibilizado) expect([u.sigla, u.nome].every(Boolean)).toBe(true);
    // Disponibilizado e Recebido sempre mostram a quem (a captura também tem bloco Gerado com unidade).
    for (const l of todos.filter((x) => x.estado === 'Disponibilizado' || x.estado === 'Recebido')) expect(l.disponibilizado.length).toBeGreaterThan(0);
  });

  it('descrição vem como texto (sem marcação)', () => {
    for (const l of ler().linhas) expect(l.descricao).not.toMatch(/[<>]/);
  });

  it('formulário da lista sem a tabela: nenhum bloco', () => {
    const doc = documentoDeHtml('<form id="frmBlocoLista"><input id="hdnInfraPaginaAtual" value="0"></form>');
    expect(lerListaDeBlocos(doc, 'https://sei.exemplo.gov.br/sei/controlador.php')).toMatchObject({ linhas: [], total: 0 });
  });

  it('outra tela: erro de versão, sem inventar', () => {
    expect(() => lerListaDeBlocos(documentoDeHtml('<p>outra</p>'), 'https://sei.exemplo.gov.br/sei/')).toThrow(/formato esperado/);
    const p = tela();
    const semNumero = documentoDeHtml(p.html.replace(/>N[úu]mero</g, '>Nº<').replace(/>N&uacute;mero</g, '>Nº<'));
    expect(() => lerListaDeBlocos(semNumero, p.url)).toThrow(/Número e Estado/);
  });

  it('link de outra origem é descartado', () => {
    const p = tela();
    const doc = documentoDeHtml(p.html.replace(/href="controlador\.php\?acao=rel_bloco_protocolo_listar/, 'href="https://outro.exemplo/controlador.php?acao=rel_bloco_protocolo_listar'));
    const linhas = lerListaDeBlocos(doc, p.url).linhas;
    expect(linhas.filter((l) => !l.link)).toHaveLength(1);
  });
});

describe('filtrarBlocos', () => {
  const b = (numero: string, estado: string, descricao: string, extra: Partial<Bloco> = {}): Bloco => ({
    id: numero, numero, estado, descricao, geradora: { sigla: 'SEAD', nome: 'Secretaria de Administração' }, disponibilizado: [], grupo: '', atribuido: '', ...extra,
  });
  const lista = [b('10', 'Gerado', 'Ofícios de março'), b('11', 'Recebido', 'Portarias', { disponibilizado: [{ sigla: 'GAB', nome: 'Gabinete' }] }), b('12', 'Retornado', 'Contratação')];

  it('sem filtro devolve tudo', () => expect(filtrarBlocos(lista, '', new Set())).toHaveLength(3));
  it('por estado', () => expect(filtrarBlocos(lista, '', new Set(['Gerado', 'Retornado'])).map((x) => x.numero)).toEqual(['10', '12']));
  it('por texto, sem acento e por partes', () => {
    expect(filtrarBlocos(lista, 'oficios', new Set()).map((x) => x.numero)).toEqual(['10']);
    expect(filtrarBlocos(lista, 'gabinete', new Set()).map((x) => x.numero)).toEqual(['11']);
    expect(filtrarBlocos(lista, '12 contrat', new Set()).map((x) => x.numero)).toEqual(['12']);
    expect(filtrarBlocos(lista, 'contrat', new Set(['Gerado']))).toEqual([]);
  });
});

describe('lerTodosOsBlocos', () => {
  it('junta as páginas na ordem, sem repetir um bloco que mudou de página, e devolve o SEI à página dele', async () => {
    const [a, b, c] = [ler(), ler('_p1'), ler('_p6')];
    const restaurar = vi.fn(async () => undefined);
    // Só há três páginas reais: as demais repetem a 2ª (como se a lista tivesse mudado no meio da leitura).
    const lista = await lerTodosOsBlocos({ primeira: a, pedir: async (n) => (n === 6 ? c : { ...b, pagina: n }), restaurar });
    expect(lista.blocos.slice(0, 50).map((x) => x.id)).toEqual(a.linhas.map((x) => x.id));
    expect(lista).toMatchObject({ total: 311, lidos: 111 });
    expect(lista.motivo).toBeUndefined();
    expect(restaurar.mock.calls).toEqual([[0]]);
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
  type Registro = { paginacoesBlocos: Array<{ pagina: number; campos: string[] }>; blocoLembrado: number; paginacoes: unknown[]; escritas: unknown[] };
  const registro = async (raiz: string) => (await (await fetch(`${raiz}/__sei-falso/escritas`)).json()) as Registro;

  it.each([0, 3])('o SEI lembrava a página %i: GET do menu, um POST por página que falta, o último devolve à mesma', async (lembrada) => {
    const { servidor, raiz } = await subir();
    try {
      const tela = `${raiz}/sei/controlador.php?acao=bloco_assinatura_listar&infra_hash=${'0'.repeat(64)}`;
      if (lembrada) await fetch(tela, { method: 'POST', body: `hdnInfraPaginaAtual=${lembrada}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const antes = (await registro(raiz)).paginacoesBlocos.length;
      const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
      const parciais: number[] = [];
      const lista = await criarFonteSei({ doc: caixa.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` }).blocos('assinatura', undefined, (l) => parciais.push(l.lidos));
      const r = await registro(raiz);
      const paginas = r.paginacoesBlocos.slice(antes).map((p) => p.pagina);
      const outras = Array.from({ length: 7 }, (_, i) => i).filter((n) => n !== lembrada);
      expect([...paginas.slice(0, -1)].sort((x, y) => x - y)).toEqual(outras);
      expect(paginas.at(-1)).toBe(lembrada);
      expect(r.blocoLembrado).toBe(lembrada);
      expect(r.escritas).toEqual([]);
      expect(r.paginacoes).toEqual([]); // o acompanhamento não é tocado
      // Os campos do formulário que a tela entregou (com o filtro de estado marcado nela), os mesmos em todo POST;
      // nenhuma linha marcada.
      const form = tela0().doc.querySelector('#frmBlocoLista')!;
      const nomes = [...form.querySelectorAll('input[name], select[name]')]
        .filter((e) => !/^(submit|button)$/i.test(e.getAttribute('type') ?? '') && (!/^(checkbox|radio)$/i.test(e.getAttribute('type') ?? '') || e.hasAttribute('checked')))
        .map((e) => e.getAttribute('name'));
      expect(nomes).toContain('chkSinEstadoGerado');
      expect(nomes).not.toContain('chkSinEstadoConcluido');
      for (const p of r.paginacoesBlocos.slice(antes)) {
        expect(new Set(p.campos)).toEqual(new Set(nomes));
        expect(p.campos.some((c) => c.startsWith('chkInfraItem'))).toBe(false);
      }
      expect(lista).toMatchObject({ total: 311, lidos: 311 });
      expect(lista.motivo).toBeUndefined();
      expect(parciais).toHaveLength(7);
      expect(lista.blocos.every((b) => b.link?.startsWith(`${raiz}/sei/controlador.php?acao=rel_bloco_protocolo_listar&`))).toBe(true);
    } finally {
      servidor.close();
    }
  });

  it('página que falha: para, devolve o SEI à página dele e diz por quê', async () => {
    const { servidor, raiz } = await subir();
    try {
      await fetch(`${raiz}/__sei-falso/blocos?falhar=4`, { method: 'POST' });
      const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
      const lista = await criarFonteSei({ doc: caixa.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` }).blocos('assinatura');
      const r = await registro(raiz);
      expect(lista.motivo).toBe('falha');
      expect(lista.lidos).toBeLessThan(311);
      expect(r.paginacoesBlocos.at(-1)!.pagina).toBe(0);
      expect(r.blocoLembrado).toBe(0);
    } finally {
      servidor.close();
    }
  });

  it('documentos do bloco: um GET do link que a lista entregou, sem escrita', async () => {
    const { servidor, raiz } = await subir();
    try {
      const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
      const fonte = criarFonteSei({ doc: caixa.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` });
      const lista = await fonte.blocos('assinatura');
      const bloco = lista.blocos[0]!;
      const r = await fonte.itensDoBloco('assinatura', bloco);
      expect(r.itens).toHaveLength(5);
      expect(r.itens[0]!.processo.link).toMatch(new RegExp(`^${raiz}/sei/controlador\\.php\\?acao=procedimento_trabalhar&`));
      expect((await registro(raiz)).escritas).toEqual([]);
      // Link que não é o do bloco (ou de outra origem): recusa sem requisição.
      await expect(fonte.itensDoBloco('assinatura', { ...bloco, link: `${raiz}/sei/controlador.php?acao=bloco_excluir&id_bloco=1` })).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
      await expect(fonte.itensDoBloco('assinatura', { ...bloco, link: 'https://outro.exemplo/sei/controlador.php?acao=rel_bloco_protocolo_listar' })).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
      const { link: _, ...semLink } = bloco;
      await expect(fonte.itensDoBloco('assinatura', semLink)).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    } finally {
      servidor.close();
    }
  });

  it('sem o link no menu: rejeita sem requisição', async () => {
    const vazia = { doc: documentoDeHtml('<div id="infraMenu"></div>'), url: 'https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_controlar' };
    await expect(criarFonteSei(vazia).blocos('assinatura')).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
  });
});

describe('lerItensDoBloco, bloco de assinatura (SEI 5.0.4 real)', () => {
  const telaBloco = () => paginaDaFixture('sei-nucleo/tests/fixtures/sei5/rel_bloco_assinatura_protocolo_listar.html');

  it('lê os 5 documentos: sequência, número, tipo, processo com o link do SEI, assinaturas e anotações', () => {
    const p = telaBloco();
    const r = lerItensDoBloco(p.doc, p.url, 'assinatura');
    expect(r.total).toBe(5);
    expect(r.incompleto).toBeUndefined();
    expect(r.itens.map((d) => [d.seq, d.documento!.numero, d.documento!.id, d.tipo, d.documento!.assinaturas.length])).toEqual([
      ['1', '49081154', '54413216', 'Tipo 01', 4],
      ['2', '49081194', '54413259', 'Tipo 02', 2],
      ['3', '49081253', '54413320', 'Tipo 03', 2],
      ['4', '49113727', expect.any(String), 'Tipo 03', 2],
      ['5', '49216540', expect.any(String), 'Tipo 04', 5],
    ]);
    const [d] = r.itens;
    expect(d!.documento!.assinaturas).toEqual(['Assinaturas 01', 'Assinaturas 02', 'Assinaturas 03', 'Assinaturas 04']);
    expect(d!.anotacoes).toEqual(['Anotações 01', 'Anotações 02', 'Anotações 03']);
    expect(d!.processo).toMatchObject({ id: '3290531', protocolo: '00000.000001/0000-00' });
    expect(d!.processo.link).toMatch(/^https:\/\/sei\.exemplo\.gov\.br\/sei\/controlador\.php\?acao=procedimento_trabalhar&.*id_documento=54413216/);
  });

  it('bloco interno lido como de assinatura (sem a coluna Documento) e outra tela: erro de versão', () => {
    const interno = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/rel_bloco_protocolo_listar.html');
    expect(() => lerItensDoBloco(interno.doc, interno.url, 'assinatura')).toThrow(/Processo e Documento/);
    expect(() => lerItensDoBloco(documentoDeHtml('<p>outra</p>'), 'https://sei.exemplo.gov.br/sei/', 'assinatura')).toThrow(/formato esperado/);
  });

  it('bloco vazio: o formulário sem a tabela', () => {
    for (const tipo of ['assinatura', 'reuniao', 'interno'] as const)
      expect(lerItensDoBloco(documentoDeHtml('<form id="frmRelBlocoProtocoloLista"></form>'), 'https://sei.exemplo.gov.br/sei/', tipo)).toEqual({ itens: [], total: 0 });
  });

  it('processo com link de outra origem: o documento fica de fora (sem como abrir)', () => {
    const p = telaBloco();
    const doc = documentoDeHtml(p.html.replace('href="controlador.php?acao=procedimento_trabalhar', 'href="https://outro.exemplo/controlador.php?acao=procedimento_trabalhar'));
    expect(lerItensDoBloco(doc, p.url, 'assinatura').itens).toHaveLength(4);
  });

  it('tela com páginas: diz que ficou incompleta (só a primeira é lida)', () => {
    const p = telaBloco();
    const doc = documentoDeHtml(p.html.replace('</form>', '<select id="selInfraPaginacaoSuperior"><option value="0">1</option><option value="1">2</option></select></form>'));
    expect(lerItensDoBloco(doc, p.url, 'assinatura').incompleto).toBe(true);
  });
});

describe('blocos de reunião e internos (SEI 5.0.4 real)', () => {
  const f = (nome: string) => paginaDaFixture(`sei-nucleo/tests/fixtures/sei5/${nome}.html`);

  it('reunião: a mesma lista dos de assinatura, 26 blocos numa página, com o link do bloco', () => {
    const p = f('bloco_reuniao_listar');
    const r = lerListaDeBlocos(p.doc, p.url);
    expect([r.pagina, r.ultimaPagina, r.total, r.linhas.length]).toEqual([0, 0, 26, 26]);
    const estados = new Map<string, number>();
    for (const l of r.linhas) estados.set(l.estado, (estados.get(l.estado) ?? 0) + 1);
    expect(Object.fromEntries(estados)).toEqual({ Disponibilizado: 7, Recebido: 16, Gerado: 2, Retornado: 1 });
    expect(r.linhas[0]).toMatchObject({ id: '1045879', numero: '1045879', estado: 'Disponibilizado' });
    for (const l of r.linhas) {
      expect(l.link).toMatch(/^https:\/\/sei\.exemplo\.gov\.br\/sei\/controlador\.php\?acao=rel_bloco_protocolo_listar&acao_origem=bloco_reuniao_listar&/);
      expect(l.link).toContain(`id_bloco=${l.id}`);
    }
  });

  it('internos: a lista vazia do SEI ("Nenhum registro encontrado.") é lida como nenhum bloco', () => {
    const p = f('bloco_interno_listar');
    expect(lerListaDeBlocos(p.doc, p.url)).toMatchObject({ linhas: [], total: 0 });
  });

  it('itens do bloco de reunião: os processos, sem documento', () => {
    const p = f('rel_bloco_reuniao_protocolo_listar');
    const r = lerItensDoBloco(p.doc, p.url, 'reuniao');
    expect(r).toMatchObject({ total: 1, itens: [{ seq: '1', processo: { id: '66884012', protocolo: '00000-00000002/0000-00' }, tipo: 'Tipo 01', anotacoes: [] }] });
    expect(r.itens[0]!.documento).toBeUndefined();
    expect(r.itens[0]!.processo.link).toMatch(/acao=procedimento_trabalhar&.*id_procedimento=66884012/);
    // A tela de reunião não tem a coluna Documento: lida como de assinatura, erro de versão.
    expect(() => lerItensDoBloco(p.doc, p.url, 'assinatura')).toThrow(/Processo e Documento/);
  });

  it('itens do bloco interno: os 4 processos', () => {
    const p = f('rel_bloco_protocolo_listar');
    const r = lerItensDoBloco(p.doc, p.url, 'interno');
    expect(r.total).toBe(4);
    expect(r.itens.map((i) => [i.seq, i.processo.id, i.documento])).toEqual([
      ['1', '700003', undefined],
      ['2', '700004', undefined],
      ['3', '700005', undefined],
      ['4', '700001', undefined],
    ]);
  });

  it('tela de bloco sem a coluna Processo: erro de versão', () => {
    const p = f('rel_bloco_protocolo_listar');
    const doc = documentoDeHtml(p.html.replace(/>Processo</g, '>Proc.<'));
    expect(() => lerItensDoBloco(doc, p.url, 'interno')).toThrow(/coluna Processo/);
  });

  it('contra o SEI falso: reunião lida pelo link do menu e o bloco pelo link da lista; internos vazios; nada é gravado', async () => {
    const caminho = new URL('../../scripts/servidor-sei-falso.mjs', import.meta.url).href;
    const { criarServidorSeiFalso } = (await import(caminho)) as { criarServidorSeiFalso: () => import('node:http').Server };
    const servidor = criarServidorSeiFalso();
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    const raiz = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    try {
      const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
      const fonte = criarFonteSei({ doc: caixa.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` });
      const reuniao = await fonte.blocos('reuniao');
      expect(reuniao).toMatchObject({ total: 26, lidos: 26 });
      const itens = await fonte.itensDoBloco('reuniao', reuniao.blocos[0]!);
      expect(itens.itens.map((i) => i.processo.id)).toEqual(['66884012']);
      expect(await fonte.blocos('interno')).toMatchObject({ blocos: [], total: 0 });
      // Um link de bloco de reunião lido como de assinatura: a tela não tem a coluna Documento.
      await expect(fonte.itensDoBloco('assinatura', reuniao.blocos[0]!)).rejects.toThrow(/Processo e Documento/);
      const r = (await (await fetch(`${raiz}/__sei-falso/escritas`)).json()) as { escritas: unknown[] };
      expect(r.escritas).toEqual([]);
    } finally {
      servidor.close();
    }
  });
});
