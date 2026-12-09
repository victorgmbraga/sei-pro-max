import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarCacheLimitado, criarLimitador } from '../../src/adaptadores/sei/cache';
import { chavePreferencias, criarArmazemPreferencias, LIMITES, normalizar, preferenciasPadrao } from '../../src/persistencia/preferencias';
import { codigoDoErro, mensagemParaUsuario, registrarFalha, sessaoExpirada } from '../../src/seguranca/registro';
import { fetchSoDaOrigem, linkMesmaOrigem } from '../../src/seguranca/urls';
import { colunasQueCabem, FIXAS } from '../../src/ui/colunas';
import { calcularJanela } from '../../src/ui/virtual';

const BASE = 'https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_controlar';

describe('links (segurança)', () => {
  it('aceita só links do próprio SEI, sem reescrever o hash', () => {
    const link = 'controlador.php?acao=procedimento_trabalhar&amp;id_procedimento=1&amp;infra_hash=abc';
    expect(linkMesmaOrigem(link, BASE)).toBe('https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_trabalhar&id_procedimento=1&infra_hash=abc');
  });
  it.each(['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', 'blob:https://sei.exemplo.gov.br/x', 'https://outro.exemplo.com/sei/controlador.php', '//outro.exemplo.com/x', 'ftp://sei.exemplo.gov.br/x', '', undefined, null])(
    'recusa %s',
    (l) => {
      expect(linkMesmaOrigem(l as string, BASE)).toBeUndefined();
    },
  );
  it('fetchSoDaOrigem: só deixa sair requisição para a origem do SEI', async () => {
    const saiu: string[] = [];
    const rede = (async (e: RequestInfo | URL) => {
      saiu.push(String(e));
      return new Response('ok');
    }) as typeof fetch;
    const f = fetchSoDaOrigem(BASE, rede);
    await f('https://sei.exemplo.gov.br/sei/controlador.php?acao=x', { method: 'POST' });
    await f(new URL('https://sei.exemplo.gov.br/sei/y'));
    for (const fora of ['https://outro.exemplo.com/sei/controlador.php?acao=x', '//outro.exemplo.com/x', 'http://sei.exemplo.gov.br/sei/x', 'javascript:alert(1)', 'data:text/html,x'])
      await expect(f(fora)).rejects.toMatchObject({ codigo: 'SEI_RESPOSTA_INESPERADA' });
    expect(saiu).toEqual(['https://sei.exemplo.gov.br/sei/controlador.php?acao=x', 'https://sei.exemplo.gov.br/sei/y']);
  });
});

describe('registro de falhas (sem dado processual em log)', () => {
  afterEach(() => vi.restoreAllMocks());
  it('loga só o código, nunca a mensagem', () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    registrarFalha('detalhe', new ErroSei('SEI_EXCECAO', 'Processo 00001.000001/2026-00 de Fulano de Tal'));
    const escrito = aviso.mock.calls.flat().join(' ');
    expect(escrito).toContain('SEI_EXCECAO');
    expect(escrito).not.toContain('Fulano');
    expect(escrito).not.toContain('00001.000001');
  });
  it('traduz erros em mensagens em pt-BR e reconhece sessão expirada', () => {
    expect(codigoDoErro(new DOMException('x', 'AbortError'))).toBe('CANCELADO');
    expect(sessaoExpirada(new ErroSei('SEI_SESSAO_EXPIRADA', 'x'))).toBe(true);
    expect(sessaoExpirada(new Error('x'))).toBe(false);
    expect(mensagemParaUsuario(new ErroSei('SEI_SESSAO_EXPIRADA', 'x'))).toMatch(/sessão/i);
    expect(mensagemParaUsuario(new Error('detalhe interno'))).not.toContain('detalhe interno');
  });
});

describe('preferências', () => {
  it('normaliza qualquer coisa para preferências válidas', () => {
    expect(normalizar(null)).toEqual(preferenciasPadrao());
    expect(normalizar('lixo')).toEqual(preferenciasPadrao());
    const p = normalizar({ tema: 'neon', densidade: 'compacta', larguraNavegacao: 99999, larguraPainel: -5, colunas: ['tipo', 'inexistente', 'tipo'], visaoInicial: 'hackear' });
    expect(p.tema).toBe('auto');
    expect(p.densidade).toBe('compacta');
    expect(p.larguraNavegacao).toBe(LIMITES.navegacao.max);
    expect(p.larguraPainel).toBe(LIMITES.painel.min);
    expect(p.colunas).toEqual(['tipo']);
    expect(p.visaoInicial).toBe(preferenciasPadrao().visaoInicial);
    // Acompanhamento e blocos são listas lidas do SEI e podem ser a visão inicial.
    expect(normalizar({ visaoInicial: 'monitorados' }).visaoInicial).toBe('monitorados');
    expect(normalizar({ visaoInicial: 'blocos' }).visaoInicial).toBe('blocos');
  });
  it('limita filtros salvos e o tamanho dos nomes', () => {
    const filtros = Array.from({ length: 50 }, (_, i) => ({ id: `f${i}`, nome: 'x'.repeat(200), busca: 'novo:sim', visao: 'recebidos' }));
    const p = normalizar({ filtrosSalvos: filtros });
    expect(p.filtrosSalvos.length).toBe(LIMITES.filtros);
    expect(p.filtrosSalvos[0]!.nome.length).toBeLessThanOrEqual(LIMITES.nomeFiltro);
  });
  it('isola por instância do SEI e por usuário', () => {
    expect(chavePreferencias('sei.a.gov.br', 'Ana')).toBe('seipromax/sei.a.gov.br|ana/preferencias');
    expect(chavePreferencias('sei.a.gov.br', 'ana')).not.toBe(chavePreferencias('sei.b.gov.br', 'ana'));
    expect(chavePreferencias('sei.a.gov.br', 'ana')).not.toBe(chavePreferencias('sei.a.gov.br', 'bruno'));
    expect(chavePreferencias('sei.a.gov.br', '')).toBe('seipromax/sei.a.gov.br|anonimo/preferencias');
  });
  it('grava com atraso e lê de volta, sem tocar em outras chaves', async () => {
    const area = areaMemoria({ outraChave: 1 });
    const a = criarArmazemPreferencias(area, 'sei.a.gov.br', 'ana', 0);
    const p = await a.carregar();
    a.gravar({ ...p, tema: 'escuro' });
    await a.descarregar();
    const b = criarArmazemPreferencias(area, 'sei.a.gov.br', 'ana', 0);
    expect((await b.carregar()).tema).toBe('escuro');
    const c = criarArmazemPreferencias(area, 'sei.a.gov.br', 'bruno', 0);
    expect((await c.carregar()).tema).toBe('auto');
    expect(await area.obter('outraChave')).toEqual({ outraChave: 1 });
  });
  it('sem área de armazenamento, funciona só em memória', async () => {
    const a = criarArmazemPreferencias(null, 'h', 'u', 0);
    expect(await a.carregar()).toEqual(preferenciasPadrao());
  });
});

describe('cache e limitador', () => {
  it('cache: expira e descarta o menos usado', () => {
    let agora = 0;
    const c = criarCacheLimitado<number>(2, 1000, () => agora);
    c.gravar('a', 1);
    c.gravar('b', 2);
    expect(c.obter('a')).toBe(1);
    c.gravar('c', 3);
    expect(c.obter('b')).toBeUndefined();
    expect(c.tamanho).toBe(2);
    agora = 2000;
    expect(c.obter('a')).toBeUndefined();
  });
  it('limitador: no máximo N tarefas ao mesmo tempo, em ordem', async () => {
    const limitar = criarLimitador(2);
    let ativas = 0;
    let pico = 0;
    const ordem: number[] = [];
    const tarefa = (i: number) => () =>
      new Promise<number>((r) => {
        ativas += 1;
        pico = Math.max(pico, ativas);
        setTimeout(() => {
          ativas -= 1;
          ordem.push(i);
          r(i);
        }, 5);
      });
    const r = await Promise.all([1, 2, 3, 4, 5].map((i) => limitar(tarefa(i))));
    expect(r).toEqual([1, 2, 3, 4, 5]);
    expect(pico).toBe(2);
  });
  it('limitador: tarefa que falha libera a vaga', async () => {
    const limitar = criarLimitador(1);
    await expect(limitar(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(limitar(() => Promise.resolve(7))).resolves.toBe(7);
  });
});

describe('interface pura', () => {
  it('virtualização: só a janela visível com folga', () => {
    expect(calcularJanela(10000, 38, 0, 760, 32, 8)).toEqual({ inicio: 0, fim: 28 });
    const j = calcularJanela(10000, 38, 38 * 5000, 760, 32, 8);
    expect(j.inicio).toBeGreaterThan(4980);
    expect(j.fim - j.inicio).toBeLessThan(45);
    expect(calcularJanela(3, 38, 0, 760, 0, 8)).toEqual({ inicio: 0, fim: 3 });
    expect(calcularJanela(0, 38, 0, 760, 0, 8)).toEqual({ inicio: 0, fim: 0 });
  });
  it('colunas: as menos importantes saem quando falta espaço', () => {
    const todas = ['tipo', 'especificacao', 'responsavel', 'marcadores', 'prazo'] as const;
    expect(colunasQueCabem(todas, 2000)).toEqual([...todas]);
    expect(colunasQueCabem(todas, FIXAS + 160 + 120)).toEqual(['especificacao', 'prazo']);
    expect(colunasQueCabem(todas, FIXAS)).toEqual([]);
    expect(colunasQueCabem(todas, 0)).toEqual([...todas]);
    // Acompanhamento especial: grupo e observação são a última coluna a sair.
    expect(colunasQueCabem(['acompanhamento', ...todas] as const, FIXAS + 180 + 160)).toEqual(['acompanhamento', 'especificacao']);
    expect(colunasQueCabem(['acompanhamento', ...todas] as const, FIXAS + 200)).toEqual(['acompanhamento']);
  });
});

describe('empacotar (enxugamento do pacote)', () => {
  it('mantém .woff2 e descarta fontes legadas, ícones de outros órgãos e arquivos da demonstração', async () => {
    const caminho = new URL('../../scripts/empacotar.mjs', import.meta.url).href;
    const { incluirNoPacote, limparRecursosAcessiveis } = (await import(caminho)) as {
      incluirNoPacote: (rel: string) => boolean;
      limparRecursosAcessiveis: (r: string[]) => string[];
    };
    expect(incluirNoPacote('webfonts/pro/fa-solid-900.woff2')).toBe(true);
    expect(incluirNoPacote('webfonts/fa-brands-400.woff2')).toBe(true);
    expect(incluirNoPacote('webfonts/pro')).toBe(true);
    for (const fora of [
      'webfonts/pro/fa-solid-900.svg',
      'webfonts/pro/fa-solid-900.eot',
      'webfonts/pro/fa-solid-900.ttf',
      'webfonts/pro/fa-solid-900.woff',
      'icons/antt',
      'icons/antt/icon-128.png',
      'icons/antaq/icon-48.png',
      'icons/cfq/icon-16.png',
      'icons/conab/icon-32.png',
      'js/area-trabalho/demo.js',
      'html/area-trabalho-demo.html',
      'manifest_firefox.json',
    ]) {
      expect(incluirNoPacote(fora), fora).toBe(false);
    }
    for (const dentro of ['manifest.json', 'js/init_area_trabalho.js', 'js/area-trabalho/LICENCAS-TERCEIROS.txt', 'icons/lab/icon-32.png', 'icons/menu/item.png']) {
      expect(incluirNoPacote(dentro), dentro).toBe(true);
    }
    expect(
      limparRecursosAcessiveis(['webfonts/pro/fa-solid-900.svg', 'webfonts/pro/fa-solid-900.woff2', 'webfonts/fa-brands-400.eot', 'icons/lab/icon-32.png']),
    ).toEqual(['webfonts/pro/fa-solid-900.woff2', 'icons/lab/icon-32.png']);
  });
});
