/**
 * Ações do processo no SEI real (Entrega 2), contra telas reais ANONIMIZADAS do upstream
 * (`sei-nucleo/tests/fixtures/sei41`, processo 148265). A rede é um `fetch` falso que devolve as fixtures por `acao`
 * e registra cada requisição (método, `acao`, corpo): nada sai daqui. Os textos gravados são fictícios.
 */
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import type { AcaoProcesso } from '../../src/dominio/acoes';
import type { Processo } from '../../src/dominio/processos';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { acoesDe, detalheDe } from '../../src/adaptadores/sei/mapear';
import { paginaDaFixture, processo } from './apoio';

const SEI41 = 'sei-nucleo/tests/fixtures/sei41/';
const ARVORE = `${SEI41}arvore_completa.html`;
const CAIXA = `${SEI41}caixa.html`;
const BASE = new URL('https://treinamento.sei.sp.gov.br/sei/');

const lerFixture = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');
/** `action` do formulário da fixture, como o SEI o entregou (hash zerado), resolvido contra a raiz. */
const actionDe = (f: string, form: string) => new URL(paginaDaFixture(`${SEI41}${f}`).doc.querySelector(form)!.getAttribute('action')!, BASE).href;

/** Telas de leitura por `acao` (GET). */
const ROTAS: Record<string, string> = {
  procedimento_visualizar: 'arvore_completa.html',
  arvore_visualizar: 'processo_visualizar.html',
  anotacao_registrar: 'p_anotacao_registrar.html',
  procedimento_atualizar_andamento: 'p_procedimento_atualizar_andamento.html',
  procedimento_atribuicao_cadastrar: 'p_procedimento_atribuicao_cadastrar.html',
  acompanhamento_gerenciar: 'p_acompanhamento_gerenciar.html',
  andamento_marcador_gerenciar: 'p_andamento_marcador_gerenciar.html',
  andamento_marcador_cadastrar: 'marcador_cadastrar.html',
};

interface Pedido {
  metodo: string;
  acao: string;
  url: string;
  campos: Array<[string, string]>;
}

/** Corpo x-www-form-urlencoded em Latin-1 (como o núcleo envia) -> pares. */
function campos(corpo: unknown): Array<[string, string]> {
  if (typeof corpo !== 'string' || !corpo) return [];
  const dec = (s: string) => s.replace(/\+/g, ' ').replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return corpo.split('&').map((par) => {
    const i = par.indexOf('=');
    return [dec(par.slice(0, i)), dec(par.slice(i + 1))];
  });
}

const pedidos: Pedido[] = [];
const posts = () => pedidos.filter((p) => p.metodo === 'POST');
/**
 * Abrir a árvore real são dois GETs seguidos de `procedimento_visualizar` (a árvore tem pastas: o núcleo segue o
 * link "abrir todas", `abrir_pastas=1`): contam como uma abertura.
 */
const ABRIR = 'abrir árvore';
const sequencia = () =>
  pedidos
    .map((p) => (p.acao === 'procedimento_visualizar' ? ABRIR : `${p.metodo} ${p.acao}`))
    .filter((x, i, l) => !(x === ABRIR && l[i - 1] === ABRIR));
const aberturas = () => sequencia().filter((x) => x === ABRIR).length;
const valor = (p: Pedido, nome: string) => p.campos.find(([k]) => k === nome)?.[1];

function resposta(html: string, url: string): Response {
  const r = new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
  // `fetch` segue o redirecionamento: a URL final é a da tela do processo, não a do formulário.
  Object.defineProperty(r, 'url', { value: url });
  return r;
}

/**
 * `fetch` falso. GET: fixture por `acao`. POST: a gravação é "aceita" com a tela do processo (o SEI sai do
 * formulário). `ajuste` muda o HTML da árvore (variações de teste).
 */
function seiFalso(ajuste: (html: string) => string = (h) => h, rotas: Record<string, string> = {}): void {
  vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
    const url = new URL(entrada, BASE);
    const acao = url.searchParams.get('acao') ?? '';
    const metodo = (init.method ?? 'GET').toUpperCase();
    pedidos.push({ metodo, acao, url: url.href, campos: campos(init.body) });
    // Uma volta no laço de eventos: deixa as chamadas concorrentes se intercalarem, se a fonte deixar.
    await new Promise((r) => setTimeout(r, 1));
    if (metodo === 'POST') {
      return resposta(lerFixture(`${SEI41}processo_visualizar.html`), new URL(`controlador.php?acao=arvore_visualizar&acao_origem=${acao}&id_procedimento=148265`, BASE).href);
    }
    const f = rotas[acao] ?? ROTAS[acao];
    if (!f) throw new Error(`requisição inesperada: ${acao}`);
    const html = f === 'arvore_completa.html' ? ajuste(lerFixture(`${SEI41}${f}`)) : lerFixture(`${SEI41}${f}`);
    return resposta(html, url.href);
  });
}

const linkArvore = paginaDaFixture(ARVORE).url;
const fonte = () => {
  const pag = paginaDaFixture(CAIXA);
  return criarFonteSei({ doc: pag.doc, url: pag.url });
};
const p148265 = (o: Partial<Processo> = {}) => processo({ id: '148265', protocolo: '99906.713-630.000032/2025-82', link: linkArvore, ...o });

beforeEach(() => {
  pedidos.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ações oferecidas, lidas das árvores reais', () => {
  // Entrega 3 · B: incluirDocumento (botão "Incluir Documento" da barra do processo).
  const TODAS_ABERTO = { anotacao: true, andamento: true, atribuir: true, acompanhamento: true, marcador: true, enviar: true, concluir: true, reabrir: false, incluirDocumento: true };

  it.each(['arvore.html', 'arvore_completa.html', 'arvore_atribuido.html', 'arvore_relacionados.html'])('%s: processo aberto na unidade', (f) => {
    const d = detalheDe(lerArvore(paginaDaFixture(`${SEI41}${f}`)), BASE.href);
    expect(d.acoes).toEqual(TODAS_ABERTO);
  });

  it('árvore sigilosa: nenhuma ação', () => {
    // Variação da árvore real: o nível de acesso passa a "Sigiloso" (o resto igual).
    const pag = paginaDaFixture(ARVORE);
    const html = pag.html.replace(/("NIVEL_ACESSO","NA148265".*?,null,")Acesso Restrito/, '$1Acesso Sigiloso');
    const arv = lerArvore({ ...pag, html, get doc() { return pag.doc; } });
    expect(arv.nivel).toBe('sigiloso');
    expect(acoesDe(arv)).toEqual({});
  });

  it('processo concluído (variação SINTÉTICA): sem "Concluir" e com o botão reabrirProcesso(), oferece só reabrir', () => {
    // Não há captura de árvore de processo concluído: a variação troca o botão "Ciência" (função sem link, como o de
    // reabrir) por reabrirProcesso() e tira o link de concluir. Substituir por captura real quando houver.
    const pag = paginaDaFixture(ARVORE);
    const html = pag.html.replace(/procedimento_concluir/g, 'acao_retirada_no_teste').replace(/cienciaProcesso\(/g, 'reabrirProcesso(');
    const arv = lerArvore({ ...pag, html, get doc() { return pag.doc; } });
    expect(acoesDe(arv)).toMatchObject({ concluir: false, reabrir: true });
  });
});

describe('fonte do SEI real: executarAcao — prévia (aplicar: false)', () => {
  it('anotação: lê o formulário real e devolve o antes -> depois, sem POST', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'anotacao', texto: 'Anotação fictícia de teste', prioridade: true }, { aplicar: false });
    expect(posts()).toEqual([]);
    expect(sequencia()).toEqual([ABRIR, 'GET anotacao_registrar']);
    expect(r).toEqual({
      alvo: '99906.713-630.000032/2025-82',
      mudancas: [
        { campo: 'Anotação', antes: 'teste', depois: 'Anotação fictícia de teste' },
        { campo: 'Prioridade', antes: 'não', depois: 'sim' },
      ],
      aplicado: false,
      resumo: expect.any(String),
    });
  });

  it('andamento: sem POST', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'andamento', texto: 'Andamento fictício' }, { aplicar: false });
    expect(posts()).toEqual([]);
    expect(r.mudancas).toEqual([{ campo: 'Andamento', antes: '', depois: 'Andamento fictício' }]);
    expect(r.aplicado).toBe(false);
    // O núcleo devolve "Andamento registrado em ..." também na prévia: o adaptador não deixa parecer já gravado.
    expect(r.resumo).toBe('Ao confirmar: atualizar andamento em 99906.713-630.000032/2025-82.');
  });

  it('atribuir: casa pelo id da opção, sem POST', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'atribuir', usuario: { id: '100000627', nome: 'usuario02 - Usuario 02' } }, { aplicar: false });
    expect(posts()).toEqual([]);
    expect(r.mudancas).toEqual([{ campo: 'Atribuição', antes: '', depois: 'usuario02 - Usuario 02' }]);
  });

  it('acompanhamento: inclusão com grupo (id da opção) e observação', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'acompanhamento', grupo: { id: '105', nome: 'Auditoria' }, observacao: 'Obs fictícia' }, { aplicar: false });
    expect(posts()).toEqual([]);
    expect(r.mudancas).toEqual([
      { campo: 'Acompanhamento especial', antes: '', depois: 'incluir' },
      { campo: 'Grupo', antes: '', depois: 'Auditoria' },
      { campo: 'Observação', antes: '', depois: 'Obs fictícia' },
    ]);
  });

  it('marcador: novo pelo nome; o que o processo já tem é reconhecido pelo nome', async () => {
    seiFalso();
    const f = fonte();
    const novo = await f.executarAcao(p148265(), { tipo: 'marcador', marcador: { id: '6', nome: 'Marcador Teste 1' }, texto: 'texto fictício' }, { aplicar: false });
    expect(novo.mudancas).toEqual([{ campo: 'Marcador', antes: '', depois: 'Marcador Teste 1: texto fictício' }]);
    const existente = await f.executarAcao(p148265(), { tipo: 'marcador', marcador: { id: '883', nome: 'Para Bruna assinar' }, texto: 'novo texto' }, { aplicar: false });
    expect(existente.mudancas).toEqual([{ campo: 'Texto do marcador Para Bruna assinar', antes: '', depois: 'novo texto' }]);
    const remover = await f.executarAcao(p148265(), { tipo: 'marcador', marcador: { id: '883', nome: 'Para Bruna assinar' }, remover: true }, { aplicar: false });
    expect(remover.mudancas).toEqual([{ campo: 'Marcador', antes: 'Para Bruna assinar', depois: '' }]);
    expect(posts()).toEqual([]);
  });

  it('concluir: a prévia só relê a árvore (fresca), sem formulário nem POST', async () => {
    seiFalso();
    const f = fonte();
    const p = p148265();
    await f.detalhe(p);
    pedidos.length = 0;
    const r = await f.executarAcao(p, { tipo: 'concluir' }, { aplicar: false });
    expect(sequencia()).toEqual([ABRIR]);
    expect(r.mudancas).toEqual([{ campo: 'Situação na unidade', antes: 'aberto', depois: 'concluído' }]);
  });

  it('reabrir processo aberto: nada a fazer, sem requisição além da árvore', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'reabrir' }, { aplicar: false });
    expect(r.mudancas).toEqual([]);
    expect(sequencia()).toEqual([ABRIR]);
  });

  it('o resultado tem só os campos do contrato (sem `dados`)', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'andamento', texto: 'x' }, { aplicar: false });
    expect(Object.keys(r).sort()).toEqual(['alvo', 'aplicado', 'mudancas', 'resumo']);
  });
});

describe('fonte do SEI real: executarAcao — gravação (aplicar: true)', () => {
  it('anotação: exatamente UM POST, para o action do formulário, com os campos esperados', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), { tipo: 'anotacao', texto: 'Anotação fictícia de teste', prioridade: true }, { aplicar: true });
    expect(posts()).toHaveLength(1);
    const post = posts()[0]!;
    expect(post.url).toBe(actionDe('p_anotacao_registrar.html', '#frmAnotacaoCadastro'));
    expect(valor(post, 'txaDescricao')).toBe('Anotação fictícia de teste');
    expect(valor(post, 'chkSinPrioridade')).toBe('on');
    expect(valor(post, 'hdnIdProtocolo')).toBe('148265');
    expect(post.campos.some(([k]) => k === 'sbmRegistrarAnotacao')).toBe(true);
    expect(r.aplicado).toBe(true);
  });

  it('andamento: um POST com o texto e a atividade do formulário', async () => {
    seiFalso();
    await fonte().executarAcao(p148265(), { tipo: 'andamento', texto: 'Andamento fictício' }, { aplicar: true });
    expect(posts()).toHaveLength(1);
    const post = posts()[0]!;
    expect(post.url).toBe(actionDe('p_procedimento_atualizar_andamento.html', '#frmAtividadeListar'));
    expect(valor(post, 'txaDescricao')).toBe('Andamento fictício');
    expect(valor(post, 'hdnIdAtividade')).toBe('868771');
    expect(post.campos.some(([k]) => k === 'sbmSalvar')).toBe(true);
  });

  it('atribuir: um POST com o usuário escolhido; null remove', async () => {
    seiFalso();
    const f = fonte();
    await f.executarAcao(p148265(), { tipo: 'atribuir', usuario: { id: '100000627', nome: 'usuario02 - Usuario 02' } }, { aplicar: true });
    await f.executarAcao(p148265(), { tipo: 'atribuir', usuario: null }, { aplicar: true });
    expect(posts()).toHaveLength(2);
    expect(posts()[0]!.url).toBe(actionDe('p_procedimento_atribuicao_cadastrar.html', '#frmAtividadeAtribuir'));
    expect(valor(posts()[0]!, 'selAtribuicao')).toBe('100000627');
    expect(valor(posts()[1]!, 'selAtribuicao')).toBe('null');
  });

  it('marcador novo: um POST no formulário de cadastro com o id do marcador', async () => {
    seiFalso();
    await fonte().executarAcao(p148265(), { tipo: 'marcador', marcador: { id: '6', nome: 'Marcador Teste 1' }, texto: 'texto fictício' }, { aplicar: true });
    expect(posts()).toHaveLength(1);
    const post = posts()[0]!;
    expect(post.url).toBe(actionDe('marcador_cadastrar.html', '#frmAndamentoMarcadorCadastro'));
    expect(valor(post, 'hdnIdMarcador')).toBe('6');
    expect(valor(post, 'txaTexto')).toBe('texto fictício');
    expect(valor(post, 'hdnIdProtocolo')).toBe('148265');
  });

  it('acompanhamento: um POST no formulário de cadastro; grupo null = nenhum', async () => {
    seiFalso();
    await fonte().executarAcao(p148265(), { tipo: 'acompanhamento', grupo: null, observacao: 'Obs fictícia' }, { aplicar: true });
    expect(posts()).toHaveLength(1);
    const post = posts()[0]!;
    expect(post.url).toBe(actionDe('p_acompanhamento_gerenciar.html', '#frmAcompanhamentoCadastro'));
    expect(valor(post, 'selGrupoAcompanhamento')).toBe('null');
    expect(valor(post, 'txaObservacao')).toBe('Obs fictícia');
  });

  it('nada a alterar: não grava', async () => {
    seiFalso();
    // A anotação atual da fixture é "teste", sem prioridade.
    const r = await fonte().executarAcao(p148265(), { tipo: 'anotacao', texto: 'teste', prioridade: false }, { aplicar: true });
    expect(r.mudancas).toEqual([]);
    expect(r.aplicado).toBe(false);
    expect(posts()).toEqual([]);
  });

  it('depois da gravação, o detalhe não reaproveita a árvore velha do cache (a prévia, sim)', async () => {
    seiFalso();
    const f = fonte();
    const p = p148265();
    const arvores = aberturas;
    await f.detalhe(p);
    expect(arvores()).toBe(1);
    await f.executarAcao(p, { tipo: 'andamento', texto: 'Andamento fictício' }, { aplicar: false });
    await f.detalhe(p);
    expect(arvores()).toBe(1);
    await f.executarAcao(p, { tipo: 'andamento', texto: 'Andamento fictício' }, { aplicar: true });
    expect(arvores()).toBe(1);
    await f.detalhe(p);
    expect(arvores()).toBe(2);
  });

  it('gravação que o SEI não confirma: erro, e a árvore em cache também é descartada', async () => {
    seiFalso();
    // O SEI devolve o próprio formulário (validação não lida): a URL final continua a da ação.
    const base = globalThis.fetch;
    vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
      if ((init.method ?? 'GET').toUpperCase() === 'POST') {
        pedidos.push({ metodo: 'POST', acao: 'anotacao_registrar', url: entrada, campos: campos(init.body) });
        return resposta(lerFixture(`${SEI41}p_anotacao_registrar.html`), new URL(entrada, BASE).href);
      }
      return base(entrada, init);
    });
    const f = fonte();
    const p = p148265();
    await f.detalhe(p);
    await expect(f.executarAcao(p, { tipo: 'anotacao', texto: 'Outra', prioridade: false }, { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_RESPOSTA_INESPERADA' });
    const antes = aberturas();
    await f.detalhe(p);
    expect(aberturas()).toBe(antes + 1);
  });

  it('uma ação por vez: duas pedidas juntas não se intercalam', async () => {
    seiFalso();
    const f = fonte();
    const p = p148265();
    await Promise.all([
      f.executarAcao(p, { tipo: 'anotacao', texto: 'A', prioridade: false }, { aplicar: true }),
      f.executarAcao(p, { tipo: 'andamento', texto: 'B' }, { aplicar: true }),
    ]);
    expect(sequencia()).toEqual([
      ABRIR,
      'GET anotacao_registrar',
      'POST anotacao_registrar',
      // A gravação descartou a árvore: a segunda ação abre de novo.
      ABRIR,
      'GET procedimento_atualizar_andamento',
      'POST procedimento_atualizar_andamento',
    ]);
  });
});

describe('sigilo: nenhuma requisição', () => {
  const acoes: AcaoProcesso[] = [
    { tipo: 'anotacao', texto: 'x', prioridade: false },
    { tipo: 'andamento', texto: 'x' },
    { tipo: 'atribuir', usuario: null },
    { tipo: 'concluir' },
    { tipo: 'reabrir' },
  ];

  it.each([false, true])('executarAcao (aplicar: %s) em processo marcado sigiloso', async (aplicar) => {
    seiFalso();
    for (const a of acoes) {
      await expect(fonte().executarAcao(p148265({ sigiloso: true }), a, { aplicar })).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    }
    expect(pedidos).toEqual([]);
  });

  it('opcoesAcao em processo marcado sigiloso', async () => {
    seiFalso();
    await expect(fonte().opcoesAcao(p148265({ sigiloso: true }), 'usuarios')).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos).toEqual([]);
  });

  it('a lista não marcou o sigilo, mas a árvore sim: rejeita antes de pedir qualquer formulário', async () => {
    seiFalso((h) => h.replace(/("NIVEL_ACESSO","NA148265".*?,null,")Acesso Restrito/, '$1Acesso Sigiloso'));
    await expect(fonte().executarAcao(p148265(), { tipo: 'anotacao', texto: 'x', prioridade: false }, { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    await expect(fonte().opcoesAcao(p148265(), 'usuarios')).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos.every((x) => x.metodo === 'GET' && x.acao === 'procedimento_visualizar')).toBe(true);
  });
});

describe('nada sai para outro servidor', () => {
  it('formulário cujo action aponta para outro servidor: a gravação é recusada antes de sair', async () => {
    // Variação da tela real de anotação: o `action` do formulário passa a apontar para outro servidor. (Links da árvore
    // o núcleo já lê relativos; o `action` do formulário ele segue como vier.)
    seiFalso();
    const rede = globalThis.fetch;
    vi.stubGlobal('fetch', async (e: string, i: RequestInit = {}) => {
      const r = await rede(e, i);
      if (!String(e).includes('acao=anotacao_registrar') || (i.method ?? 'GET') !== 'GET') return r;
      const html = Buffer.from(await r.arrayBuffer()).toString('latin1').replace('action="controlador.php?acao=anotacao_registrar', 'action="https://outro.exemplo.com/sei/controlador.php?acao=anotacao_registrar');
      return resposta(html, r.url);
    });
    await expect(fonte().executarAcao(p148265(), { tipo: 'anotacao', texto: 'Anotação fictícia', prioridade: false }, { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_RESPOSTA_INESPERADA' });
    expect(pedidos.map((x) => new URL(x.url).origin)).toEqual(pedidos.map(() => BASE.origin));
    expect(posts()).toEqual([]);
  });
});

describe('fonte do SEI real: opcoesAcao', () => {
  it('usuários: da tela real de atribuição, sem a opção vazia', async () => {
    seiFalso();
    const us = await fonte().opcoesAcao(p148265(), 'usuarios');
    expect(us.length).toBeGreaterThan(3);
    expect(us).toContainEqual({ id: '100000627', nome: 'usuario02 - Usuario 02' });
    expect(us.every((u) => u.id !== 'null' && u.nome)).toBe(true);
    expect(posts()).toEqual([]);
    expect(sequencia()).toEqual([ABRIR, 'GET procedimento_atribuicao_cadastrar']);
  });

  it('marcadores e grupos: das telas reais', async () => {
    seiFalso();
    const f = fonte();
    expect(await f.opcoesAcao(p148265(), 'marcadores')).toContainEqual({ id: '6', nome: 'Marcador Teste 1', cor: 'amarelo' });
    expect(await f.opcoesAcao(p148265(), 'grupos_acompanhamento')).toContainEqual({ id: '105', nome: 'Auditoria' });
    expect(posts()).toEqual([]);
  });

  /** Processo que JÁ tem acompanhamento: `acompanhamento_gerenciar` devolve a lista (tela real do 4.1; o SEI 5 idem). */
  const COM_ACOMPANHAMENTO = { acompanhamento_gerenciar: 'p_acompanhamento_lista.html', acompanhamento_alterar: 'p_acompanhamento_alterar.html' };

  it('grupos com acompanhamento já existente: segue o "Alterar" da lista, só GETs', async () => {
    seiFalso(undefined, COM_ACOMPANHAMENTO);
    const gs = await fonte().opcoesAcao(p148265(), 'grupos_acompanhamento');
    expect(gs).toContainEqual({ id: '105', nome: 'Auditoria' });
    expect(gs).toContainEqual({ id: '37', nome: 'compras' });
    expect(gs.every((g) => g.id !== 'null')).toBe(true);
    expect(posts()).toEqual([]);
    expect(sequencia()).toEqual([ABRIR, 'GET acompanhamento_gerenciar', 'GET acompanhamento_alterar']);
  });

  it('acompanhamento já existente: a prévia lê o atual e a gravação vai ao formulário de alteração', async () => {
    seiFalso(undefined, COM_ACOMPANHAMENTO);
    const f = fonte();
    const acao: AcaoProcesso = { tipo: 'acompanhamento', grupo: { id: '105', nome: 'Auditoria' } };
    const previa = await f.executarAcao(p148265(), acao, { aplicar: false });
    expect(previa.mudancas).toEqual([{ campo: 'Grupo', antes: 'compras', depois: 'Auditoria' }]);
    expect(posts()).toEqual([]);
    await f.executarAcao(p148265(), acao, { aplicar: true });
    expect(posts()).toHaveLength(1);
    const post = posts()[0]!;
    expect(post.url).toBe(actionDe('p_acompanhamento_alterar.html', '#frmAcompanhamentoCadastro'));
    expect(valor(post, 'selGrupoAcompanhamento')).toBe('105');
    expect(valor(post, 'hdnIdAcompanhamento')).toBe('6507');
  });
});

describe('SEI falso (servidor dos e2e): registro das gravações', () => {
  it('registra o POST de gravação, redireciona para a tela do processo e mantém os POSTs de leitura', async () => {
    // Importação dinâmica: o script é JavaScript puro, sem tipos.
    const caminho = new URL('../../scripts/servidor-sei-falso.mjs', import.meta.url).href;
    const { criarServidorSeiFalso } = (await import(caminho)) as { criarServidorSeiFalso: () => import('node:http').Server };
    const servidor = criarServidorSeiFalso();
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    const raiz = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    try {
      const pag = paginaDaFixture(CAIXA);
      const f = criarFonteSei({ doc: pag.doc, url: `${raiz}/sei/controlador.php?acao=procedimento_controlar` });
      const link = linkArvore.replace(/^https:\/\/treinamento\.sei\.sp\.gov\.br/, raiz);
      const p = p148265({ link });

      const previa = await f.executarAcao(p, { tipo: 'anotacao', texto: 'Anotação fictícia ção', prioridade: true }, { aplicar: false });
      expect(previa.mudancas.length).toBeGreaterThan(0);
      let reg = (await (await fetch(`${raiz}/__sei-falso/escritas`)).json()) as { escritas: Array<{ acao: string; idProcedimento: string; campos: Array<[string, string]> }> };
      expect(reg.escritas).toEqual([]);

      const r = await f.executarAcao(p, { tipo: 'anotacao', texto: 'Anotação fictícia ção', prioridade: true }, { aplicar: true });
      expect(r.aplicado).toBe(true);
      reg = await (await fetch(`${raiz}/__sei-falso/escritas`)).json();
      expect(reg.escritas).toHaveLength(1);
      expect(reg.escritas[0]).toMatchObject({ acao: 'anotacao_registrar', idProcedimento: '148265' });
      expect(reg.escritas[0]!.campos).toContainEqual(['txaDescricao', 'Anotação fictícia ção']);
      expect(reg.escritas[0]!.campos).toContainEqual(['chkSinPrioridade', 'on']);

      // POST de leitura (paginação do Controle): continua respondendo com a fixture e não entra no registro.
      const controle = await fetch(`${raiz}/sei/controlador.php?acao=procedimento_controlar`, { method: 'POST', body: 'hdnRecebidosPaginaAtual=1' });
      expect(controle.status).toBe(200);
      expect(await controle.text()).toContain('frmProcedimentoControlar');
      reg = await (await fetch(`${raiz}/__sei-falso/escritas`)).json();
      expect(reg.escritas).toHaveLength(1);

      expect((await fetch(`${raiz}/__sei-falso/zerar`, { method: 'POST' })).status).toBe(204);
      reg = await (await fetch(`${raiz}/__sei-falso/escritas`)).json();
      expect(reg.escritas).toEqual([]);
    } finally {
      await new Promise((r) => servidor.close(r));
    }
  });
});
