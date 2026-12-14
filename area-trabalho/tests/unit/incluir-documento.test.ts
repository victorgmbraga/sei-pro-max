/**
 * Incluir documento (Entrega 3 · B).
 *
 * SEI real: telas reais ANONIMIZADAS do upstream (`sei-nucleo/tests/fixtures/sei41`, processo 148265): árvore e
 * "Escolher Tipo do Documento". A tela de CADASTRO é uma APROXIMAÇÃO (não há captura): a tela real "Alterar Documento"
 * (`despacho_alterar.html`, mesmo `#frmDocumentoCadastro`) apontando para `documento_cadastrar`, como no teste do
 * `sei-nucleo`. A resposta do cadastro (que abre o editor no SEI real) também é aproximada: a tela do processo. A rede
 * é um `fetch` falso que registra cada requisição; nada sai daqui. Textos fictícios.
 *
 * Demonstração, formulário e estado: dados fictícios.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import { hipoteseObrigatoria } from '../../../sei-nucleo/src/dominio/escrita';
import { Formulario } from '../../../sei-nucleo/src/formulario/formulario';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { planejarAcaoDemo } from '../../src/adaptadores/demo/acoesDemo';
import { HIPOTESES_DEMO, TIPOS_DOCUMENTO_DEMO } from '../../src/adaptadores/demo/documentoDemo';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { ACOES_ABERTO, ACOES_FECHADO } from '../../src/adaptadores/demo/gerador';
import type { FonteDados } from '../../src/adaptadores/fonte';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { acoesDe } from '../../src/adaptadores/sei/mapear';
import { contadoresDaSessao, zerarContadores } from '../../src/diagnostico/contadores';
import { acaoDeImpacto, efeitoNaLinha, marcarNadaGravado, nadaGravado, type IncluirDocumento, type ResultadoAcao } from '../../src/dominio/acoes';
import type { Processo } from '../../src/dominio/processos';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { montarAcao, valoresIniciais } from '../../src/ui/formularioAcao';
import { documentoInicial, filtrarTipos, montarIncluirDocumento } from '../../src/ui/formularioDocumento';
import { paginaDaFixture, processo } from './apoio';

const SEI41 = 'sei-nucleo/tests/fixtures/sei41/';
const BASE = new URL('https://treinamento.sei.sp.gov.br/sei/');
const lerFixture = (f: string) => readFileSync(new URL(`../../../${SEI41}${f}`, import.meta.url), 'utf8').replace(/^<!-- url: .*? -->\n/, '');

/** Tela de cadastro APROXIMADA (ver o cabeçalho): o tipo escolhido no `hdnIdSerie`, descrição vazia. */
function telaCadastro(idSerie: string): string {
  return lerFixture('despacho_alterar.html')
    .replace(/acao=documento_alterar&acao_origem=documento_alterar/g, 'acao=documento_cadastrar&acao_origem=documento_escolher_tipo')
    .replace(/(id="txtDescricao"[^>]*value=")[^"]*"/, '$1"')
    .replace(/(id="hdnIdSerie"[^>]*value=")[^"]*"/, `$1${idSerie}"`)
    .replace(/(id="hdnIdDocumento"[^>]*value=")[^"]*"/, '$1"');
}

/** A árvore real com um documento novo (cópia do nó do Despacho 0103947 com id 999001 e número 0109001). */
function arvoreComNovo(html: string): string {
  const no = /^Nos\[(\d+)\] = new infraArvoreNo\("DOCUMENTO","160173".*$/m.exec(html)![0];
  const src = /^Nos\[\d+\]\.src = 'controlador\.php\?acao=documento_visualizar[^\n]*id_documento=160173[^\n]*$/m.exec(html)![0];
  const extra = `\n${no.replace(/^Nos\[\d+\]/, 'Nos[901]').replaceAll('160173', '999001').replaceAll('0103947', '0109001')}\n${src.replace(/^Nos\[\d+\]/, 'Nos[901]').replaceAll('160173', '999001')}`;
  return html.replace(src, `${src}${extra}`);
}

const XML_HIPOTESES = '<?xml version="1.0" encoding="iso-8859-1"?>\n<select>\n<option value="null"> </option><option value="34">Informação Pessoal (Art. 31 da Lei 12.527/2011)</option></select>';

interface Pedido {
  metodo: string;
  acao: string;
  url: string;
  campos: Array<[string, string]>;
}

function campos(corpo: unknown): Array<[string, string]> {
  if (typeof corpo !== 'string' || !corpo) return [];
  const dec = (s: string) => s.replace(/\+/g, ' ').replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return corpo.split('&').map((par) => {
    const i = par.indexOf('=');
    return [dec(par.slice(0, i)), dec(par.slice(i + 1))];
  });
}

const pedidos: Pedido[] = [];
const valor = (p: Pedido | undefined, nome: string) => p?.campos.find(([k]) => k === nome)?.[1];
const cadastros = () => pedidos.filter((p) => p.metodo === 'POST' && p.acao === 'documento_cadastrar');
const escolhasDeTipo = () => pedidos.filter((p) => p.metodo === 'POST' && p.acao === 'documento_escolher_tipo' && valor(p, 'hdnIdSerie'));

function resposta(html: string, url: string): Response {
  const r = new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
  Object.defineProperty(r, 'url', { value: url });
  return r;
}

interface OpcoesSei {
  /** Muda o HTML da árvore (variações de teste). */
  arvore?: (h: string) => string;
  /** O POST do cadastro: recusa de validação do SEI, ou queda de rede (sem resposta). */
  cadastro?: 'validacao' | 'rede';
  /** A releitura da árvore depois do cadastro falha. */
  releituraFalha?: boolean;
}

/** `fetch` falso com o fluxo de incluir documento. Depois do cadastro, a árvore traz o documento novo. */
function seiFalso(o: OpcoesSei = {}): void {
  let criado = false;
  vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
    const url = new URL(entrada, BASE);
    const acao = url.searchParams.get('acao') ?? url.searchParams.get('acao_ajax') ?? '';
    const metodo = (init.method ?? 'GET').toUpperCase();
    const pedido: Pedido = { metodo, acao, url: url.href, campos: campos(init.body) };
    pedidos.push(pedido);
    await new Promise((r) => setTimeout(r, 1));
    if (acao === 'procedimento_visualizar') {
      if (criado && o.releituraFalha) throw new TypeError('Failed to fetch');
      const h = (o.arvore ?? ((x: string) => x))(lerFixture('arvore_completa.html'));
      return resposta(criado ? arvoreComNovo(h) : h, url.href);
    }
    if (acao === 'documento_escolher_tipo') {
      const serie = valor(pedido, 'hdnIdSerie');
      if (metodo === 'POST' && serie) return resposta(telaCadastro(serie), new URL(`controlador.php?acao=documento_cadastrar&acao_origem=documento_escolher_tipo&id_serie=${serie}`, BASE).href);
      return resposta(lerFixture('p_documento_escolher_tipo.html'), url.href);
    }
    if (/hipotese_legal_select/.test(acao)) return resposta(XML_HIPOTESES, url.href);
    if (acao === 'documento_cadastrar' && metodo === 'POST') {
      if (o.cadastro === 'rede') throw new TypeError('Failed to fetch');
      if (o.cadastro === 'validacao') {
        return resposta(`<html><body><textarea id="txaInfraValidacao" name="txaInfraValidacao" style="display:none">Informe o número do documento.</textarea></body></html>`, url.href);
      }
      criado = true;
      return resposta(lerFixture('processo_visualizar.html'), new URL('controlador.php?acao=arvore_visualizar&acao_origem=documento_cadastrar&id_procedimento=148265&id_documento=999001', BASE).href);
    }
    throw new Error(`requisição inesperada: ${metodo} ${acao}`);
  });
}

const linkArvore = paginaDaFixture(`${SEI41}arvore_completa.html`).url;
const fonte = () => {
  const pag = paginaDaFixture(`${SEI41}caixa.html`);
  return criarFonteSei({ doc: pag.doc, url: pag.url });
};
const p148265 = (o: Partial<Processo> = {}) => processo({ id: '148265', protocolo: '99906.713-630.000032/2025-82', link: linkArvore, ...o });
const DESPACHO = { id: '5', nome: 'Despacho' };
const novo = (o: Partial<IncluirDocumento> = {}): IncluirDocumento => ({ tipo: 'incluirDocumento', tipoDocumento: DESPACHO, nivel: 'publico', ...o });

async function erroDe(f: () => Promise<unknown>): Promise<unknown> {
  try {
    await f();
  } catch (e) {
    return e;
  }
  throw new Error('deveria ter falhado');
}

beforeEach(() => {
  pedidos.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('contrato', () => {
  it('não é ação de impacto e não muda a linha da caixa', () => {
    expect(acaoDeImpacto(novo())).toBe(false);
    expect(efeitoNaLinha(processo(), novo(), { login: 'x' })).toEqual({});
  });

  it('nadaGravado: só o erro marcado', () => {
    const e = new ErroSei('SEI_REDE', 'x');
    expect(nadaGravado(e)).toBe(false);
    expect(nadaGravado(marcarNadaGravado(e))).toBe(true);
    expect(nadaGravado(new ErroSei('SEI_REDE', 'x'))).toBe(false);
    expect(nadaGravado('texto')).toBe(false);
  });
});

describe('SEI real: ação oferecida e listas', () => {
  it('oferecida quando a árvore tem "Incluir Documento"; sem o link, não', () => {
    const pag = paginaDaFixture(`${SEI41}arvore_completa.html`);
    expect(acoesDe(lerArvore(pag)).incluirDocumento).toBe(true);
    const html = pag.html.replace(/documento_escolher_tipo/g, 'acao_retirada_no_teste');
    expect(acoesDe(lerArvore({ ...pag, html, get doc() { return pag.doc; } })).incluirDocumento).toBe(false);
  });

  it('tipos de documento: da tela real, sem o "Externo" (-1); nenhuma escolha de tipo nem cadastro', async () => {
    seiFalso();
    const tipos = await fonte().opcoesAcao(p148265(), 'tipos_documento');
    expect(tipos).toContainEqual({ id: '5', nome: 'Despacho' });
    expect(tipos.some((t) => t.id === '-1')).toBe(false);
    expect(escolhasDeTipo()).toEqual([]);
    expect(cadastros()).toEqual([]);
  });

  it('sigiloso: nenhuma lista, sem requisição', async () => {
    seiFalso();
    await expect(fonte().opcoesAcao(p148265({ sigiloso: true }), 'tipos_documento')).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos).toEqual([]);
  });

  it('SEI 5 (telas reais anonimizadas): lê os tipos de documento sem o Externo (-1) e identifica hipótese opcional', async () => {
    const arvore5 = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/arvore_processo.html');
    const escolher5 = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/documento_externo_escolher.html');
    const receber5 = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/documento_externo_receber.html');
    vi.stubGlobal('fetch', async (entrada: string, init: RequestInit = {}) => {
      const url = new URL(entrada, arvore5.url);
      const acao = url.searchParams.get('acao') ?? '';
      const metodo = (init.method ?? 'GET').toUpperCase();
      pedidos.push({ metodo, acao, url: url.href, campos: campos(init.body) });
      if (acao === 'procedimento_visualizar') return resposta(arvore5.html, url.href);
      if (acao === 'documento_escolher_tipo') return resposta(escolher5.html, url.href);
      throw new Error(`requisição inesperada: ${metodo} ${acao}`);
    });
    const controle5 = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/controle_gerados.html');
    const f5 = criarFonteSei({ doc: controle5.doc, url: arvore5.url });
    const p5 = processo({ id: '2', protocolo: '26.0.000000002-6', link: arvore5.url });
    const tipos = await f5.opcoesAcao(p5, 'tipos_documento');
    expect(tipos).toEqual([
      { id: '344', nome: 'Certidão' },
      { id: '290', nome: 'Ofício' },
    ]);
    expect(escolhasDeTipo()).toEqual([]);
    expect(cadastros()).toEqual([]);

    // `hipoteseObrigatoria`: SEI 4.1 exige (`infraLabelObrigatorio`), SEI 5 local vem opcional (`class=""`).
    expect(hipoteseObrigatoria(Formulario.de(paginaDaFixture(`${SEI41}despacho_alterar.html`), '#frmDocumentoCadastro'))).toBe(true);
    expect(hipoteseObrigatoria(Formulario.de(receber5, '#frmDocumentoCadastro'))).toBe(false);
  });
});

describe('SEI real: prévia (aplicar: false)', () => {
  it('abre a tela real de tipos e diz o que vai criar; nenhum cadastro nem escolha de tipo', async () => {
    seiFalso();
    const r = await fonte().executarAcao(p148265(), novo({ descricao: 'Descrição fictícia', nomeArvore: 'Fulano', numero: '12/2026' }), { aplicar: false });
    expect(r.aplicado).toBe(false);
    expect(r.resumo).toBe('Vai criar Despacho no processo 99906.713-630.000032/2025-82.');
    expect(r.mudancas).toEqual([
      { campo: 'Documento', antes: '', depois: 'Despacho 12/2026 Fulano' },
      { campo: 'Descrição', antes: '', depois: 'Descrição fictícia' },
      { campo: 'Nível de acesso', antes: '', depois: 'Público' },
    ]);
    // O único POST é a navegação "listar todos os tipos" da própria tela (hdnFiltroSerie=T): não cria nada.
    expect(pedidos.filter((p) => p.metodo === 'POST').map((p) => [p.acao, valor(p, 'hdnFiltroSerie')])).toEqual([['documento_escolher_tipo', 'T']]);
    expect(escolhasDeTipo()).toEqual([]);
    expect(cadastros()).toEqual([]);
  });

  it('restrito com hipótese e documento modelo aparecem na prévia', async () => {
    seiFalso();
    const r = await fonte().executarAcao(
      p148265(),
      novo({ nivel: 'restrito', hipotese: { id: '34', nome: 'Informação Pessoal (Art. 31 da Lei 12.527/2011)' }, documentoModelo: '0103947' }),
      { aplicar: false },
    );
    expect(r.mudancas).toContainEqual({ campo: 'Nível de acesso', antes: '', depois: 'Restrito' });
    expect(r.mudancas).toContainEqual({ campo: 'Hipótese legal', antes: '', depois: 'Informação Pessoal (Art. 31 da Lei 12.527/2011)' });
    expect(r.mudancas).toContainEqual({ campo: 'Texto inicial', antes: '', depois: 'Cópia do documento 0103947' });
    expect(cadastros()).toEqual([]);
  });

  it('restrito sem hipótese: erro na prévia, sem requisição', async () => {
    seiFalso();
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo({ nivel: 'restrito' }), { aplicar: false }));
    expect(e).toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    expect(pedidos).toEqual([]);
  });

  it('limites de tamanho e documento modelo inválido: erro sem requisição', async () => {
    seiFalso();
    const f = fonte();
    await expect(f.executarAcao(p148265(), novo({ descricao: 'x'.repeat(251) }), { aplicar: false })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p148265(), novo({ nomeArvore: 'x'.repeat(51) }), { aplicar: false })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p148265(), novo({ numero: 'x'.repeat(51) }), { aplicar: false })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p148265(), novo({ documentoModelo: 'abc' }), { aplicar: false })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p148265(), novo({ tipoDocumento: { id: '-1', nome: 'Externo' } }), { aplicar: false })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    expect(pedidos).toEqual([]);
  });

  it('sigiloso (pela lista): recusado sem requisição; (pela árvore): recusado antes da tela de tipos', async () => {
    seiFalso();
    await expect(fonte().executarAcao(p148265({ sigiloso: true }), novo(), { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos).toEqual([]);

    seiFalso({ arvore: (h) => h.replace(/("NIVEL_ACESSO","NA148265".*?,null,")Acesso Restrito/, '$1Acesso Sigiloso') });
    await expect(fonte().executarAcao(p148265(), novo(), { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    expect(pedidos.some((p) => p.acao === 'documento_escolher_tipo')).toBe(false);
    expect(cadastros()).toEqual([]);
  });

  it('tipo fora da lista da unidade: recusado (o nome não salva); nada escolhido', async () => {
    seiFalso();
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo({ tipoDocumento: { id: '99999', nome: 'Despacho' } }), { aplicar: false }));
    expect(e).toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect(escolhasDeTipo()).toEqual([]);
  });

  it('id que mudou de nome na lista do SEI: recusado', async () => {
    seiFalso();
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo({ tipoDocumento: { id: '5', nome: 'Ofício' } }), { aplicar: false }));
    expect(e).toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    expect(escolhasDeTipo()).toEqual([]);
  });
});

describe('SEI real: gravação (aplicar: true)', () => {
  it('escolhe o tipo pelo id e cadastra UMA vez, com os campos do formulário', async () => {
    seiFalso();
    const f = fonte();
    const r = await f.executarAcao(p148265(), novo({ descricao: 'Descrição fictícia', nomeArvore: 'Fulano', numero: '12/2026' }), { aplicar: true });
    expect(escolhasDeTipo().map((p) => valor(p, 'hdnIdSerie'))).toEqual(['5']);
    expect(cadastros()).toHaveLength(1);
    const c = cadastros()[0]!;
    expect(valor(c, 'hdnIdSerie')).toBe('5');
    expect(valor(c, 'txtDescricao')).toBe('Descrição fictícia');
    expect(valor(c, 'txtNomeArvore')).toBe('Fulano');
    expect(valor(c, 'txtNumero')).toBe('12/2026');
    expect(valor(c, 'rdoNivelAcesso')).toBe('0');
    expect(valor(c, 'hdnStaNivelAcessoLocal')).toBe('0');
    expect(valor(c, 'rdoTextoInicial')).toBe('N');
    expect(valor(c, 'hdnFlagDocumentoCadastro')).toBe('2');
    expect(r.aplicado).toBe(true);
    expect(r.resumo).toBe('Despacho 0109001 criado no processo 99906.713-630.000032/2025-82.');
  });

  it('restrito: hipótese pelo nome na lista do formulário do documento; documento modelo como texto inicial', async () => {
    seiFalso();
    await fonte().executarAcao(
      p148265(),
      novo({ nivel: 'restrito', hipotese: { id: '7', nome: 'Informação Pessoal (Art. 31 da Lei 12.527/2011)' }, documentoModelo: '0103947' }),
      { aplicar: true },
    );
    const c = cadastros()[0]!;
    expect(valor(c, 'rdoNivelAcesso')).toBe('1');
    expect(valor(c, 'hdnIdHipoteseLegal')).toBe('34');
    expect(valor(c, 'rdoTextoInicial')).toBe('D');
    expect(valor(c, 'txtProtocoloDocumentoTextoBase')).toBe('0103947');
  });

  it('depois de gravar, o detalhe relido do SEI mostra o documento novo (cache invalidado)', async () => {
    seiFalso();
    const f = fonte();
    const p = p148265();
    const antes = await f.detalhe(p);
    expect(antes.documentos.some((d) => d.numero === '0109001')).toBe(false);
    await f.executarAcao(p, novo(), { aplicar: true });
    const depois = await f.detalhe(p);
    expect(depois.documentos.find((d) => d.numero === '0109001')).toMatchObject({ id: '999001', titulo: 'Despacho 0109001' });
  });

  it('erro antes do cadastro (tipo fora da lista): nada foi gravado (marcado)', async () => {
    seiFalso();
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo({ tipoDocumento: { id: '99999', nome: 'X' } }), { aplicar: true }));
    expect(nadaGravado(e)).toBe(true);
    expect(cadastros()).toEqual([]);
  });

  it('recusa de validação do SEI no cadastro: nada foi gravado (marcado), com a mensagem do SEI', async () => {
    seiFalso({ cadastro: 'validacao' });
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo(), { aplicar: true }));
    expect(e).toMatchObject({ codigo: 'SEI_VALIDACAO', message: 'Informe o número do documento.' });
    expect(nadaGravado(e)).toBe(true);
  });

  it('sem resposta do cadastro: PODE ter sido criado (sem a marca)', async () => {
    seiFalso({ cadastro: 'rede' });
    const e = await erroDe(() => fonte().executarAcao(p148265(), novo(), { aplicar: true }));
    expect(cadastros()).toHaveLength(1);
    expect(nadaGravado(e)).toBe(false);
  });

  it('cadastro confirmado, mas a releitura da árvore falha: é sucesso (o documento existe)', async () => {
    seiFalso({ releituraFalha: true });
    const r = await fonte().executarAcao(p148265(), novo({ descricao: 'Descrição fictícia' }), { aplicar: true });
    expect(r.aplicado).toBe(true);
    expect(r.resumo).toBe('Despacho criado no processo 99906.713-630.000032/2025-82. O número aparece na árvore do processo.');
    expect(r.mudancas[0]).toEqual({ campo: 'Documento', antes: '', depois: 'Despacho' });
  });
});

describe('demonstração', () => {
  const HOJE = new Date(2026, 11, 7);
  const tipo = TIPOS_DOCUMENTO_DEMO.find((t) => t.nome === 'Nota Técnica')!;

  it('listas fictícias; oferecida no processo aberto, não no concluído', async () => {
    const f = criarFonteDemo({ quantidade: 50, latencia: 0, hoje: HOJE });
    const p = f.base.processos.find((x) => !x.sigiloso)!;
    expect((await f.opcoesAcao(p, 'tipos_documento')).map((t) => t.nome)).toContain('Despacho');
    expect((await f.opcoesAcao(p, 'hipoteses_legais')).length).toBeGreaterThan(0);
    expect(ACOES_ABERTO.incluirDocumento).toBe(true);
    expect(ACOES_FECHADO.incluirDocumento).toBeFalsy();
  });

  it('prévia não muda a árvore; gravar acrescenta uma minuta sem assinatura', async () => {
    const f = criarFonteDemo({ quantidade: 50, latencia: 0, hoje: HOJE });
    const p = f.base.processos.find((x) => !x.sigiloso && f.base.detalhes.get(x.id)!.acoes.incluirDocumento)!;
    const n0 = (await f.detalhe(p)).documentos.length;
    const acao = novo({ tipoDocumento: tipo, descricao: 'Descrição fictícia', nomeArvore: 'Anexo' });
    const previa = await f.executarAcao(p, acao, { aplicar: false });
    expect(previa).toMatchObject({ aplicado: false, resumo: `Vai criar Nota Técnica no processo ${p.protocolo}.` });
    expect((await f.detalhe(p)).documentos).toHaveLength(n0);
    const r = await f.executarAcao(p, acao, { aplicar: true });
    const docs = (await f.detalhe(p)).documentos;
    expect(docs).toHaveLength(n0 + 1);
    const doc = docs.at(-1)!;
    expect(doc).toMatchObject({ titulo: 'Nota Técnica Anexo', assinado: false, externo: false, nivel: 'publico', cancelado: false });
    expect(r.resumo).toBe(`Nota Técnica ${doc.numero} criado no processo ${p.protocolo}.`);
    // O conteúdo do documento novo é fictício e escapado (sem o texto-modelo dos outros documentos).
    const c = f.conteudo(doc);
    expect(c.tipo === 'html' && c.html).toContain('ainda sem texto');
  });

  it('restrito sem hipótese, modelo inexistente e tipo fora da lista: erro, nada criado', async () => {
    const f = criarFonteDemo({ quantidade: 50, latencia: 0, hoje: HOJE });
    const p = f.base.processos.find((x) => !x.sigiloso && f.base.detalhes.get(x.id)!.acoes.incluirDocumento)!;
    const n0 = (await f.detalhe(p)).documentos.length;
    await expect(f.executarAcao(p, novo({ tipoDocumento: tipo, nivel: 'restrito' }), { aplicar: true })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p, novo({ tipoDocumento: tipo, documentoModelo: '9999999999' }), { aplicar: true })).rejects.toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    await expect(f.executarAcao(p, novo(), { aplicar: true })).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    expect((await f.detalhe(p)).documentos).toHaveLength(n0);
  });

  it('restrito com hipótese e documento modelo existente', () => {
    const p = processo();
    const plano = planejarAcaoDemo(
      { processo: p, acoes: ACOES_ABERTO },
      novo({ tipoDocumento: tipo, nivel: 'restrito', hipotese: HIPOTESES_DEMO[0]!, documentoModelo: '0000123' }),
      { hoje: HOJE, agora: HOJE, login: 'x', documentoNovo: { numero: '0000999', id: `${p.id}-n1`, existe: (n) => n === '0000123' } },
    );
    expect(plano.mudancas).toContainEqual({ campo: 'Hipótese legal', antes: '', depois: HIPOTESES_DEMO[0]!.nome });
    expect(plano.documento).toMatchObject({ nivel: 'restrito', numero: '0000999' });
  });
});

describe('formulário', () => {
  const tipos = [
    { id: '1', nome: 'Ofício' },
    { id: '2', nome: 'Ofício-Circular' },
    { id: '3', nome: 'Memorando-Circular' },
    { id: '4', nome: 'Despacho' },
  ];

  it('filtro sem acento e caixa; quem começa pelo texto vem primeiro', () => {
    expect(filtrarTipos(tipos, '').map((t) => t.id)).toEqual(['1', '2', '3', '4']);
    expect(filtrarTipos(tipos, 'OFICIO').map((t) => t.id)).toEqual(['1', '2']);
    expect(filtrarTipos(tipos, 'circular').map((t) => t.id)).toEqual(['2', '3']);
    expect(filtrarTipos(tipos, 'circ memo').map((t) => t.id)).toEqual(['3']);
    expect(filtrarTipos(tipos, 'nada')).toEqual([]);
  });

  it('monta a ação; tipo, hipótese e modelo validados', () => {
    const op = { tipos_documento: tipos, hipoteses_legais: [{ id: 'h1', nome: 'Hipótese fictícia' }] };
    const v = documentoInicial();
    expect(montarIncluirDocumento(v, op)).toEqual({ erro: 'Escolha o tipo do documento na lista.', campo: 'tipoDocumento' });
    expect(montarIncluirDocumento({ ...v, tipoId: '4', descricao: '  Descr  ', documentoModelo: '0.123.456' }, op)).toEqual({
      acao: { tipo: 'incluirDocumento', tipoDocumento: tipos[3], descricao: 'Descr', nivel: 'publico', documentoModelo: '0123456' },
    });
    expect(montarIncluirDocumento({ ...v, tipoId: '4', nivel: 'restrito' }, op)).toMatchObject({ campo: 'hipotese' });
    expect(montarIncluirDocumento({ ...v, tipoId: '4', nivel: 'restrito', hipoteseId: 'h1' }, op)).toMatchObject({ acao: { hipotese: { id: 'h1' } } });
    expect(montarIncluirDocumento({ ...v, tipoId: '4', documentoModelo: 'abc' }, op)).toMatchObject({ campo: 'documentoModelo' });
    expect(montarIncluirDocumento({ ...v, tipoId: '4', descricao: 'x'.repeat(251) }, op)).toMatchObject({ campo: 'descricao' });
    // Pelo montador geral das ações.
    expect(montarAcao('incluirDocumento', { ...valoresIniciais(processo()), documento: { ...v, tipoId: '1' } }, op)).toMatchObject({ acao: { tipoDocumento: tipos[0] } });
  });
});

describe('estado: erro de gravação sem nada gravado', () => {
  const espera = () => new Promise((r) => setTimeout(r, 0));
  async function ate(condicao: () => boolean, limite = 300) {
    for (let i = 0; i < limite && !condicao(); i += 1) await espera();
    expect(condicao()).toBe(true);
  }

  it('marca `nadaGravado`; o diagnóstico conta só tipo, etapa e código', async () => {
    zerarContadores();
    const base = criarFonteDemo({ quantidade: 50, latencia: 0, hoje: new Date(2026, 11, 7) });
    let falhar: unknown = null;
    const dubla: FonteDados = {
      ...base,
      executarAcao: async (p, a, o): Promise<ResultadoAcao> => {
        if (o.aplicar && falhar) throw falhar;
        return { alvo: p.protocolo, mudancas: [{ campo: 'Documento', antes: '', depois: 'Despacho' }], aplicado: o.aplicar, resumo: 'ok' };
      },
    };
    const ws = criarWorkspace(dubla, criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0), { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
    await ws.carregar();
    const p = ws.store.get().processos.find((x) => !x.sigiloso)!;
    ws.abrir(p.id);
    const acao = novo({ descricao: 'Texto fictício que não pode ir ao diagnóstico' });

    falhar = marcarNadaGravado(new ErroSei('SEI_VALIDACAO', 'Recusado.'));
    ws.preverAcao(p.id, acao);
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    await ws.confirmarAcao();
    expect(ws.store.get().acao).toMatchObject({ fase: 'erro', etapaErro: 'gravacao', nadaGravado: true });

    falhar = new ErroSei('SEI_REDE', 'Sem resposta.');
    ws.cancelarAcao();
    ws.preverAcao(p.id, acao);
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    await ws.confirmarAcao();
    expect(ws.store.get().acao?.fase).toBe('erro');
    expect(ws.store.get().acao?.nadaGravado).toBeUndefined();

    const chaves = [...contadoresDaSessao().acoes.keys()];
    expect(chaves).toEqual(expect.arrayContaining(['incluirDocumento gravacao SEI_VALIDACAO', 'incluirDocumento gravacao SEI_REDE']));
    expect(JSON.stringify(chaves)).not.toContain('fictício');
  });
});
