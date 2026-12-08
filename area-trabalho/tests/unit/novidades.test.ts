/** Fase 2 · C: "novos desde a última visita" (idade por instância, usuário e unidade). Só dados fictícios. */
import { describe, expect, it } from 'vitest';
import { areaMemoria, type Area } from '../../../sei-comum/src/armazenamento/area';
import { JANELA_VISITA } from '../../../grade-controle/src/modelo/idade';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { consultar } from '../../src/dominio/consulta';
import { novoDesdeUltimaVisita } from '../../src/dominio/processos';
import { montarDiagnostico } from '../../src/diagnostico/montar';
import { criarNovidades } from '../../src/estado/novidades';
import { criarWorkspace } from '../../src/estado/workspace';
import { chaveIdade, criarArmazemIdade, type ArmazemIdade } from '../../src/persistencia/idade';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { processo } from './apoio';

const HOJE = new Date(2026, 11, 7);
const HOST = 'demonstracao.sei-pro-max';
const LOGIN = 'usuario.demo';
const UNIDADE = '900001';
const T0 = Date.parse('2026-12-07T09:00:00');
const HORA = 3_600_000;

/** Uma "entrada" no SEI Pro Max: workspace novo sobre o mesmo armazenamento, no instante `t`. */
async function visita(area: Area, t: number, o: { fonte?: ReturnType<typeof criarFonteDemo>; unidade?: string } = {}) {
  const fonte = o.fonte ?? criarFonteDemo({ quantidade: 120, latencia: 0, hoje: HOJE });
  let agora = t;
  const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, HOST, LOGIN, 0), {
    sairParaOriginal: () => {},
    hoje: () => '2026-12-07',
    agora: () => agora,
    idade: criarArmazemIdade(area, HOST, LOGIN, o.unidade ?? UNIDADE, 0),
  });
  await ws.iniciar();
  const novos = () => ws.store.get().processos.filter((p) => novoDesdeUltimaVisita(p, ws.ctx()));
  return { ws, fonte, novos, avancar: (ms: number) => (agora += ms) };
}

const chaveDemo = chaveIdade(HOST, LOGIN, UNIDADE)!;

describe('chave da idade', () => {
  it('separa instância, usuário (sem caixa) e unidade', () => {
    expect(chaveIdade('sei.a.gov.br', 'Fulano', '10')).toBe('seipromax/sei.a.gov.br|fulano|u:10/idade');
    const chaves = new Set([
      chaveIdade('sei.a.gov.br', 'fulano', '10'),
      chaveIdade('sei.b.gov.br', 'fulano', '10'),
      chaveIdade('sei.a.gov.br', 'beltrano', '10'),
      chaveIdade('sei.a.gov.br', 'fulano', '11'),
    ]);
    expect(chaves.size).toBe(4);
    expect(chaveIdade('sei.a.gov.br', 'FULANO', '10')).toBe(chaveIdade('sei.a.gov.br', 'fulano', '10'));
    // Não é a chave das preferências.
    expect(chaveIdade('h', 'u', '1')).not.toMatch(/preferencias$/);
  });

  it('unidade desconhecida: sem chave e sem armazém; o workspace não registra nada', async () => {
    expect(chaveIdade('h', 'u', '  ')).toBeNull();
    expect(criarArmazemIdade(areaMemoria(), 'h', 'u', '')).toBeNull();
    const area = areaMemoria();
    const { ws } = await visita(area, T0, { unidade: '' });
    expect(ws.store.get().novidades).toMatchObject({ ativo: false, registros: 0 });
    expect(ws.store.get().processos.some((p) => p.vistoEm !== undefined)).toBe(false);
    await ws.encerrar();
    expect(Object.keys(await area.obter(null)).filter((k) => k.endsWith('/idade'))).toEqual([]);
  });
});

describe('controle das novidades (regras da grade)', () => {
  function armazemFalso(): ArmazemIdade & { gravados: number } {
    const a = { gravados: 0, carregar: async () => ({ vistoEm: {} }), gravar: () => void (a.gravados += 1), descarregar: async () => {} };
    return a;
  }

  it('carga parcial não poda; só a completa esquece os ausentes', async () => {
    const n = criarNovidades(armazemFalso(), () => T0);
    await n.iniciar();
    n.comecarCarga();
    n.registrar(['a', 'b'], true);
    n.registrar(['a'], false);
    expect(n.resumo().registros).toBe(2);
    n.registrar(['a'], true);
    expect(n.resumo().registros).toBe(1);
  });

  it('antes de iniciar (estado ainda não lido) não registra nada', () => {
    const arm = armazemFalso();
    const n = criarNovidades(arm, () => T0);
    n.comecarCarga();
    n.registrar(['a'], true);
    expect(n.resumo()).toMatchObject({ ativo: true, pronto: false, registros: 0 });
    expect(arm.gravados).toBe(0);
  });
});

describe('novos desde a última visita no workspace', () => {
  it('primeira visita: registra os vistos, sem referência e sem nenhum novo', async () => {
    const area = areaMemoria();
    const { ws, novos } = await visita(area, T0);
    const s = ws.store.get();
    expect(s.novidades).toMatchObject({ ativo: true, pronto: true, registros: s.processos.length });
    expect(s.novidades.visitaAnterior).toBeUndefined();
    expect(ws.ctx().visitaAnterior).toBeUndefined();
    expect(s.processos.every((p) => p.vistoEm === T0)).toBe(true);
    expect(novos()).toEqual([]);
    await ws.encerrar();
    // Só ids internos e instantes.
    const guardado = (await area.obter(chaveDemo))[chaveDemo] as { vistoEm: Record<string, number> };
    expect(Object.keys(guardado).sort()).toEqual(['visitaAtual', 'vistoEm']);
    for (const [id, t] of Object.entries(guardado.vistoEm)) {
      expect(id).toMatch(/^\d+$/);
      expect(typeof t).toBe('number');
    }
  });

  it('segunda visita: quem já estava não é novo; o que chegou depois é, e o filtro novo:visita o acha', async () => {
    const area = areaMemoria();
    const v1 = await visita(area, T0);
    // A carga da primeira visita termina alguns segundos depois do início: nem assim eles viram "novos" depois.
    v1.avancar(20_000);
    await v1.ws.carregar();
    await v1.ws.encerrar();

    const fonte = criarFonteDemo({ quantidade: 120, latencia: 0, hoje: HOJE });
    const chegou = processo({ id: '990001', protocolo: '00001.990001/2026-00', grupo: 'recebidos' });
    const gerado = processo({ id: '990002', protocolo: '00001.990002/2026-00', grupo: 'gerados' });
    fonte.base.processos.push(chegou, gerado);
    const v2 = await visita(area, T0 + 2 * HORA, { fonte });
    expect(v2.ws.ctx().visitaAnterior).toBe(T0);
    expect(v2.novos().map((p) => p.id).sort()).toEqual(['990001', '990002']);

    const ctx = v2.ws.ctx();
    const r = consultar(v2.ws.store.get().processos, { visao: 'recebidos', busca: 'novo:visita', ordem: [], agrupar: 'nenhum' }, ctx);
    expect(r.filtrados.map((p) => p.id)).toEqual(['990001']);
    const g = consultar(v2.ws.store.get().processos, { visao: 'gerados', busca: 'novo:visita', ordem: [], agrupar: 'nenhum' }, ctx);
    expect(g.filtrados.map((p) => p.id)).toEqual(['990002']);
  });

  it('recarregar dentro de 30 min é a mesma visita (a referência não muda)', async () => {
    const area = areaMemoria();
    const v1 = await visita(area, T0);
    await v1.ws.encerrar();
    const v2 = await visita(area, T0 + 2 * HORA);
    await v2.ws.encerrar();
    const v3 = await visita(area, T0 + 2 * HORA + JANELA_VISITA - 60_000);
    expect(v3.ws.ctx().visitaAnterior).toBe(T0);
  });

  it('"marcar todos como vistos" zera os novos, e isso fica gravado', async () => {
    const area = areaMemoria();
    await (await visita(area, T0)).ws.encerrar();
    const fonte = criarFonteDemo({ quantidade: 120, latencia: 0, hoje: HOJE });
    fonte.base.processos.push(processo({ id: '990003', grupo: 'recebidos' }));
    const v2 = await visita(area, T0 + 2 * HORA, { fonte });
    expect(v2.novos()).toHaveLength(1);
    v2.avancar(60_000);
    v2.ws.marcarTodosVistos();
    expect(v2.novos()).toEqual([]);
    expect(v2.ws.store.get().novidades.visitaAnterior).toBe(T0 + 2 * HORA + 60_000);
    await v2.ws.encerrar();

    // Mesma visita (dentro da janela) e também a seguinte: o que já estava continua visto.
    const v3 = await visita(area, T0 + 2 * HORA + 5 * 60_000, { fonte });
    expect(v3.novos()).toEqual([]);
    await v3.ws.encerrar();
    const v4 = await visita(area, T0 + 5 * HORA, { fonte });
    expect(v4.novos()).toEqual([]);
  });

  it('marcar na primeira visita não faz nada aparecer como novo; o que chega depois, sim', async () => {
    const area = areaMemoria();
    const fonte = criarFonteDemo({ quantidade: 60, latencia: 0, hoje: HOJE });
    const v1 = await visita(area, T0, { fonte });
    v1.avancar(60_000);
    v1.ws.marcarTodosVistos();
    v1.avancar(60_000);
    fonte.base.processos.push(processo({ id: '990004', grupo: 'recebidos' }));
    await v1.ws.carregar();
    expect(v1.novos().map((p) => p.id)).toEqual(['990004']);
  });

  it('diagnóstico: só contagem e presença, sem ids', async () => {
    const area = areaMemoria();
    await (await visita(area, T0)).ws.encerrar();
    const { ws, fonte } = await visita(area, T0 + 2 * HORA);
    const texto = montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(T0) });
    expect(texto).toMatch(/Idade: registros 120, visita anterior sim/);
    for (const id of Object.keys(((await area.obter(chaveDemo))[chaveDemo] as { vistoEm: object }).vistoEm).slice(0, 20)) expect(texto).not.toContain(id);
  });
});
