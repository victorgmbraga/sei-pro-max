/**
 * Histórico dos processos abertos: gravado pelo SEI Pro Max com o código do módulo Histórico do SEI Pro
 * (`RepositorioHistorico`) e lido de volta pelo leitor que já existia (`lerHistorico`). Dados fictícios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { RepositorioHistorico } from '../../../historico/src/repositorio';
import { lerHistorico } from '../../src/adaptadores/sei/externos';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemHistorico, LIMITE_HISTORICO, type ProcessoAberto } from '../../src/persistencia/historico';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';

const HOST = 'sei.exemplo.gov.br';
const UNIDADE = { id: '110000123', sigla: 'UNID-TESTE' };
const C = { host: HOST, login: 'Usuario.Ficticio', unidade: UNIDADE };
const chave = (id: string) => `historico/sei.exemplo.gov.br|usuario.ficticio/v/${id}`;
const MINUTO = 60_000;
const T0 = 1_765_000_000_000;

const aberto = (o: Partial<ProcessoAberto> = {}): ProcessoAberto => ({
  id: '900001',
  protocolo: '00001.000901/2026-10',
  tipo: 'Comunicação: Ofício',
  especificacao: 'Assunto fictício A',
  sigiloso: false,
  nivel: 'publico',
  ...o,
});

const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 300) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

afterEach(() => vi.restoreAllMocks());

describe('armazém do histórico', () => {
  it('grava no formato do módulo Histórico e lerHistorico lê de volta, sem requisição', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const area = areaMemoria();
    const h = criarArmazemHistorico(area, HOST, 'Usuario.Ficticio', UNIDADE, () => T0);
    expect(h.disponivel).toBe(true);
    expect(await h.registrar(aberto())).toBe(true);

    expect((await area.obter(chave('900001')))[chave('900001')]).toMatchObject({
      id: '900001',
      protocolo: '00001.000901/2026-10',
      tipo: 'Comunicação: Ofício',
      especificacao: 'Assunto fictício A',
      nivel: 'publico',
      unidades: [UNIDADE],
      primeira: T0,
      ultima: T0,
      vezes: 1,
    });
    expect(await lerHistorico(area, C)).toEqual([{ id: '900001', protocolo: '00001.000901/2026-10', titulo: 'Assunto fictício A', tipo: 'Comunicação: Ofício', quando: T0 }]);
    // O próprio repositório do módulo enxerga a visita.
    expect((await new RepositorioHistorico(area, 'sei.exemplo.gov.br|usuario.ficticio').obter('900001'))?.vezes).toBe(1);
    expect(await h.contar()).toBe(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('abrir de novo atualiza a última vez; conta outra visita só depois de 30 min (regra do módulo)', async () => {
    const area = areaMemoria();
    let t = T0;
    const h = criarArmazemHistorico(area, HOST, 'u', UNIDADE, () => t);
    await h.registrar(aberto());
    t += 10 * MINUTO;
    await h.registrar(aberto());
    t += 31 * MINUTO;
    await h.registrar(aberto({ especificacao: 'Assunto fictício A (alterado)' }));
    const v = (await area.obter(null))['historico/sei.exemplo.gov.br|u/v/900001'];
    expect(v).toMatchObject({ primeira: T0, ultima: t, vezes: 2, especificacao: 'Assunto fictício A (alterado)' });
  });

  it('preserva o que o módulo gravou antes (interessados, assuntos, outras unidades)', async () => {
    const area = areaMemoria({
      [chave('900001')]: {
        id: '900001',
        protocolo: '00001.000901/2026-10',
        tipo: 'Comunicação: Ofício',
        especificacao: 'Especificação antiga',
        interessados: ['Interessado Fictício'],
        assuntos: ['Assunto Fictício 01'],
        nivel: 'publico',
        unidades: [{ id: '110000999', sigla: 'OUTRA' }],
        primeira: T0 - 86_400_000,
        ultima: T0 - 86_400_000,
        vezes: 3,
        completadoEm: T0 - 86_400_000,
      },
    });
    const h = criarArmazemHistorico(area, HOST, 'Usuario.Ficticio', UNIDADE, () => T0);
    await h.registrar(aberto({ especificacao: 'Especificação nova' }));
    expect((await area.obter(chave('900001')))[chave('900001')]).toMatchObject({
      especificacao: 'Especificação nova',
      interessados: ['Interessado Fictício'],
      assuntos: ['Assunto Fictício 01'],
      unidades: [UNIDADE, { id: '110000999', sigla: 'OUTRA' }],
      primeira: T0 - 86_400_000,
      vezes: 4,
    });
  });

  it('sigiloso não entra; especificação vazia não é gravada; id estranho é recusado', async () => {
    const area = areaMemoria();
    const h = criarArmazemHistorico(area, HOST, 'u', UNIDADE, () => T0);
    expect(await h.registrar(aberto({ id: '1', sigiloso: true }))).toBe(false);
    expect(await h.registrar(aberto({ id: '2', nivel: 'sigiloso' }))).toBe(false);
    expect(await h.registrar(aberto({ id: '../x' }))).toBe(false);
    expect(await area.obter(null)).toEqual({});
    await h.registrar(aberto({ id: '3', especificacao: '  ' }));
    expect((await area.obter(null))['historico/sei.exemplo.gov.br|u/v/3']).not.toHaveProperty('especificacao');
  });

  it('sem login identificado: desligado, não lê a chave comum nem grava', async () => {
    const area = areaMemoria({ 'historico/sei.exemplo.gov.br|/v/7': { id: '7', protocolo: 'x', primeira: 1, ultima: 1, vezes: 1, unidades: [] } });
    const h = criarArmazemHistorico(area, HOST, '  ', UNIDADE, () => T0);
    expect(h.disponivel).toBe(false);
    expect(await h.registrar(aberto())).toBe(false);
    expect(await h.contar()).toBe(0);
    expect(await h.apagarTudo()).toBe(0);
    expect(Object.keys(await area.obter(null))).toEqual(['historico/sei.exemplo.gov.br|/v/7']);
  });

  it('isola instâncias e usuários; apagar tudo só apaga o deste SEI e usuário', async () => {
    const area = areaMemoria();
    await criarArmazemHistorico(area, HOST, 'a', UNIDADE, () => T0).registrar(aberto());
    await criarArmazemHistorico(area, HOST, 'b', UNIDADE, () => T0).registrar(aberto());
    await criarArmazemHistorico(area, 'outro.exemplo.gov.br', 'a', UNIDADE, () => T0).registrar(aberto());
    const a = criarArmazemHistorico(area, HOST, 'A', UNIDADE, () => T0);
    expect(await a.contar()).toBe(1);
    expect(await a.apagarTudo()).toBe(1);
    expect(Object.keys(await area.obter(null)).sort()).toEqual(['historico/outro.exemplo.gov.br|a/v/900001', 'historico/sei.exemplo.gov.br|b/v/900001']);
  });

  it(`guarda até ${LIMITE_HISTORICO} processos: os abertos há mais tempo saem`, async () => {
    const antigos = Object.fromEntries(
      Array.from({ length: LIMITE_HISTORICO }, (_, i) => [chave(String(100000 + i)), { id: String(100000 + i), protocolo: `p${i}`, primeira: T0 - 1000 + i, ultima: T0 - 1000 + i, vezes: 1, unidades: [] }]),
    );
    const area = areaMemoria(antigos);
    const h = criarArmazemHistorico(area, HOST, 'Usuario.Ficticio', UNIDADE, () => T0);
    await h.registrar(aberto());
    expect(await h.contar()).toBe(LIMITE_HISTORICO);
    const tudo = await area.obter(null);
    expect(tudo[chave('100000')]).toBeUndefined();
    expect(tudo[chave('100001')]).toBeDefined();
    expect(tudo[chave('900001')]).toBeDefined();
  });
});

describe('histórico no workspace', () => {
  function montar(area = areaMemoria(), login?: string) {
    const fonte = criarFonteDemo({ quantidade: 60, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ctx = fonte.contexto();
    const usuario = login ?? ctx.usuario.login;
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, usuario, 0), {
      sairParaOriginal: () => {},
      hoje: () => '2026-12-07',
      historico: criarArmazemHistorico(area, ctx.host, usuario, ctx.unidade),
    });
    const prefixo = `historico/${ctx.host}|${usuario.trim().toLowerCase()}/v/`;
    const gravados = async () => Object.keys(await area.obter(null)).filter((k) => k.startsWith(prefixo)).map((k) => k.slice(prefixo.length));
    return { ws, fonte, area, gravados };
  }

  it('abrir um processo no painel grava a visita, com a especificação da linha, e conta', async () => {
    const { ws, fonte, area, gravados } = montar();
    await ws.iniciar();
    await ate(() => ws.store.get().historicoLocal.registros === 0);
    const p = fonte.base.processos.find((x) => !x.sigiloso && x.especificacao)!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().historicoLocal.registros === 1);
    expect(await gravados()).toEqual([p.id]);
    const v = Object.values(await area.obter(null)).find((x) => (x as { id?: string }).id === p.id);
    expect(v).toMatchObject({ protocolo: p.protocolo, especificacao: p.especificacao.slice(0, 500), vezes: 1 });
    await ws.encerrar();
  });

  it('com o registro desligado nas preferências, nada é gravado', async () => {
    const { ws, fonte, gravados } = montar();
    await ws.iniciar();
    ws.mudarPrefs({ registrarHistorico: false });
    const p = fonte.base.processos.find((x) => !x.sigiloso)!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
    for (let i = 0; i < 20; i += 1) await espera();
    expect(await gravados()).toEqual([]);
    await ws.encerrar();
  });

  it('processo sigiloso: o painel não o lê e nada é gravado', async () => {
    const { ws, fonte, gravados } = montar();
    await ws.iniciar();
    const sig = fonte.base.processos.find((x) => x.sigiloso)!;
    ws.abrir(sig.id);
    await ate(() => ws.store.get().detalhes[sig.id]?.estado === 'erro');
    expect(await gravados()).toEqual([]);
    await ws.encerrar();
  });

  it('a lista da visão Histórico é relida ao voltar a ela; apagar esvazia e avisa', async () => {
    const { ws, fonte, gravados } = montar();
    const spy = vi.spyOn(fonte, 'externos');
    const externos = { get vezes() { return spy.mock.calls.filter(([q]) => q === 'historico').length; } };
    await ws.iniciar();
    ws.definirVisao('historico');
    await ate(() => ws.store.get().externos.historico?.estado === 'pronto');
    expect(externos.vezes).toBe(1);
    const p = fonte.base.processos.find((x) => !x.sigiloso)!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().historicoLocal.registros === 1);
    // Na própria visão, a lista não se reordena sozinha; ao voltar a ela, é relida.
    expect(externos.vezes).toBe(1);
    ws.definirVisao('recebidos');
    ws.definirVisao('historico');
    expect(externos.vezes).toBe(2);

    await ws.apagarHistorico();
    expect(await gravados()).toEqual([]);
    expect(ws.store.get().externos.historico?.dados).toEqual([]);
    expect(ws.store.get().aviso?.texto).toBe('Histórico apagado: 1 processo.');
    await ate(() => ws.store.get().historicoLocal.registros === 0);
    await ws.encerrar();
  });

  it('sem usuário identificado: indisponível e nada é gravado', async () => {
    const { ws, fonte, area } = montar(areaMemoria(), '');
    await ws.iniciar();
    expect(ws.store.get().historicoLocal).toEqual({ disponivel: false, registros: null });
    const p = fonte.base.processos.find((x) => !x.sigiloso)!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
    for (let i = 0; i < 20; i += 1) await espera();
    expect(Object.keys(await area.obter(null)).some((k) => k.startsWith('historico/'))).toBe(false);
    await ws.encerrar();
  });
});
