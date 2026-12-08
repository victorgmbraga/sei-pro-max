import { describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { comFiltrosDaBusca, estadoDaVisao, termoGravavel, termosGravaveis, visaoLembravel } from '../../src/dominio/filtrosVisao';
import { criarWorkspace } from '../../src/estado/workspace';
import { chavePreferencias, criarArmazemPreferencias, normalizar } from '../../src/persistencia/preferencias';

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
const HOST = 'demonstracao.sei-pro-max';
const LOGIN = 'usuario.demo';

function montar(area = areaMemoria()) {
  const fonte = criarFonteDemo({ quantidade: 120, latencia: 0, hoje: HOJE });
  const armazem = criarArmazemPreferencias(area, HOST, LOGIN, 0);
  const ws = criarWorkspace(fonte, armazem, { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
  return { ws, area, armazem };
}
async function gravado(area: ReturnType<typeof areaMemoria>) {
  await espera();
  const chave = chavePreferencias(HOST, LOGIN);
  return (await area.obter(chave))[chave] as Record<string, unknown>;
}

describe('filtros por visão: o que é gravado', () => {
  it('texto livre e dados do processo nunca; filtros de recorte sim', () => {
    expect(termosGravaveis('00001.000123/2026-18 maria novo:sim "frase exata" resp:eu -marcador:sem tipo:"Ofício circular" prazo:<7d')).toEqual([
      'novo:sim',
      'resp:eu',
      '-marcador:sem',
      'tipo:"Ofício circular"',
      'prazo:<7d',
    ]);
    for (const t of ['protocolo:00001.000123/2026-18', 'proc:123', 'interessado:maria', 'interessados:joao', 'espec:reforma', 'anot:"ligar para joão"', 'anot:texto'])
      expect(termoGravavel(t)).toBe(false);
    for (const t of ['anot:com', 'anot:prioridade', 'novo:visita', 'caixa:>30', 'parado:>15d', 'retorno:atrasado', 'grupo:recebidos', 'sigilo:nao', 'resp:usuario.demo', 'marcador:Urgente', 'prio:idoso'])
      expect(termoGravavel(t)).toBe(true);
    // Operador de recorte com valor fora do vocabulário (ex.: um nome) não é gravado.
    expect(termoGravavel('prazo:fulano de tal')).toBe(false);
    expect(termoGravavel('novo:"maria silva"')).toBe(false);
    expect(termoGravavel('novo:')).toBe(false);
    expect(termoGravavel(`tipo:${'x'.repeat(200)}`)).toBe(false);
  });
  it('limita a 20 termos, sem repetir', () => {
    const busca = Array.from({ length: 30 }, (_, i) => `caixa:>${i}`).join(' ') + ' caixa:>0';
    expect(termosGravaveis(busca)).toHaveLength(20);
    expect(termosGravaveis('novo:sim novo:sim')).toEqual(['novo:sim']);
  });
  it('só visões de lista lembram', () => {
    expect(['recebidos', 'gerados', 'meus', 'pendencias', 'prazos', 'monitorados', 'favoritos', 'historico'].every((v) => visaoLembravel(v as never))).toBe(true);
    expect(['painel', 'pesquisa', 'blocos', 'configuracoes'].some((v) => visaoLembravel(v as never))).toBe(false);
  });
  it('não regrava quando os filtros não mudam (digitar texto livre)', () => {
    const pv = comFiltrosDaBusca({}, 'recebidos', 'novo:sim');
    expect(comFiltrosDaBusca(pv, 'recebidos', 'novo:sim maria')).toBe(pv);
    expect(comFiltrosDaBusca(pv, 'recebidos', '')).toEqual({});
  });
  it('estado da visão: sessão > gravado > padrão global', () => {
    const padrao = { ordem: [{ campo: 'tipo' as const, decrescente: false }], agrupar: 'tipo' as const };
    expect(estadoDaVisao({}, 'gerados', padrao)).toEqual({ busca: '', ...padrao });
    const pv = { gerados: { filtros: ['novo:sim', 'resp:eu'], agrupar: 'marcador' as const } };
    expect(estadoDaVisao(pv, 'gerados', padrao)).toEqual({ busca: 'novo:sim resp:eu', ordem: padrao.ordem, agrupar: 'marcador' });
    expect(estadoDaVisao(pv, 'gerados', padrao, 'novo:sim maria').busca).toBe('novo:sim maria');
  });
});

describe('filtros por visão: preferências', () => {
  it('normaliza: visão desconhecida, termo proibido, ordem e agrupamento inválidos', () => {
    const p = normalizar({
      porVisao: {
        recebidos: { filtros: ['novo:sim', 'maria', 'protocolo:123', 42, 'novo:sim'], ordem: [{ campo: 'prazo', decrescente: true }, { campo: 'xyz' }, { campo: 'tipo' }, { campo: 'caixa' }, { campo: 'novo' }], agrupar: 'tipo' },
        painel: { filtros: ['novo:sim'] },
        inventada: { filtros: ['novo:sim'] },
        gerados: { filtros: 'novo:sim', agrupar: 'xyz' },
        prazos: 'lixo',
        meus: { filtros: Array.from({ length: 40 }, (_, i) => `caixa:>${i}`) },
      },
    });
    expect(p.porVisao).toEqual({
      recebidos: {
        filtros: ['novo:sim'],
        ordem: [
          { campo: 'prazo', decrescente: true },
          { campo: 'tipo', decrescente: false },
          { campo: 'caixa', decrescente: false },
        ],
        agrupar: 'tipo',
      },
      meus: { filtros: Array.from({ length: 20 }, (_, i) => `caixa:>${i}`) },
    });
    expect(normalizar({ porVisao: [1, 2] }).porVisao).toEqual({});
  });
  it('preferência antiga (sem porVisao): ordem e agrupamento globais valem para todas as visões', async () => {
    const area = areaMemoria();
    await area.gravar({ [chavePreferencias(HOST, LOGIN)]: { versao: 1, ordem: [{ campo: 'tipo', decrescente: true }], agrupar: 'responsavel', visaoInicial: 'gerados' } });
    const { ws } = montar(area);
    await ws.iniciar();
    const s = ws.store.get();
    expect(s.prefs.lembrarPorVisao).toBe(true);
    expect(s.prefs.porVisao).toEqual({});
    expect(s.visao).toBe('gerados');
    expect(s.ordem).toEqual([{ campo: 'tipo', decrescente: true }]);
    expect(s.agrupar).toBe('responsavel');
    ws.definirVisao('prazos');
    expect(ws.store.get().ordem).toEqual([{ campo: 'tipo', decrescente: true }]);
    expect(ws.store.get().agrupar).toBe('responsavel');
  });
});

describe('filtros por visão: workspace', () => {
  it('cada visão com a sua busca, ordem e agrupamento; voltar restaura', async () => {
    const { ws } = montar();
    await ws.iniciar();
    expect(ws.store.get().visao).toBe('recebidos');
    ws.alternarFiltro('novo:sim');
    ws.definirBusca(`${ws.store.get().busca} fulano`);
    ws.ordenarPor('tipo', false);
    ws.definirAgrupar('marcador');
    ws.definirVisao('gerados');
    expect(ws.store.get()).toMatchObject({ busca: '', ordem: [], agrupar: 'nenhum' });
    ws.alternarFiltro('resp:sem');
    ws.definirVisao('recebidos');
    expect(ws.store.get()).toMatchObject({ busca: 'novo:sim fulano', ordem: [{ campo: 'tipo', decrescente: false }], agrupar: 'marcador' });
    ws.definirVisao('gerados');
    expect(ws.store.get().busca).toBe('resp:sem');
    // Visão sem lista própria: a busca fica como está; voltar à lista restaura a da lista.
    ws.definirVisao('painel');
    expect(ws.store.get().busca).toBe('resp:sem');
    ws.definirVisao('recebidos');
    expect(ws.store.get().busca).toBe('novo:sim fulano');
  });
  it('grava só os filtros (texto livre não) e, ao recarregar, volta com eles', async () => {
    const { ws, area } = montar();
    await ws.iniciar();
    ws.definirBusca('novo:sim 00001.000123/2026-18 maria protocolo:00001 interessado:joao resp:eu');
    ws.ordenarPor('prazo', false);
    await ws.encerrar();
    const g = await gravado(area);
    expect(g.porVisao).toEqual({ recebidos: { filtros: ['novo:sim', 'resp:eu'], ordem: [{ campo: 'prazo', decrescente: false }] } });
    const bruto = JSON.stringify(g);
    for (const proibido of ['00001.000123', 'maria', 'joao', 'protocolo:']) expect(bruto).not.toContain(proibido);
    // Ordem global intacta (só a visão mudou).
    expect(g.ordem).toEqual([]);

    const outro = montar(area);
    await outro.ws.iniciar();
    expect(outro.ws.store.get()).toMatchObject({ visao: 'recebidos', busca: 'novo:sim resp:eu', ordem: [{ campo: 'prazo', decrescente: false }] });
  });
  it('limpar filtros desta visão esquece o que ela lembra; as outras continuam', async () => {
    const { ws, area } = montar();
    await ws.iniciar();
    ws.alternarFiltro('novo:sim');
    ws.definirAgrupar('tipo');
    ws.definirVisao('gerados');
    ws.alternarFiltro('anot:com');
    ws.limparFiltrosDaVisao();
    expect(ws.store.get()).toMatchObject({ busca: '', agrupar: 'nenhum' });
    await ws.encerrar();
    expect((await gravado(area)).porVisao).toEqual({ recebidos: { filtros: ['novo:sim'], agrupar: 'tipo' } });
  });
  it('desligado: busca, ordem e agrupamento compartilhados (como antes)', async () => {
    const { ws, area } = montar();
    await ws.iniciar();
    ws.definirLembrarPorVisao(false);
    ws.alternarFiltro('novo:sim');
    ws.ordenarPor('tipo', false);
    ws.definirVisao('gerados');
    expect(ws.store.get()).toMatchObject({ busca: 'novo:sim', ordem: [{ campo: 'tipo', decrescente: false }] });
    await ws.encerrar();
    const g = await gravado(area);
    expect(g.lembrarPorVisao).toBe(false);
    expect(g.ordem).toEqual([{ campo: 'tipo', decrescente: false }]);
    expect(g.porVisao).toEqual({});
  });
  it('filtro salvo leva à visão dele com a busca dele, e a visão passa a lembrar os filtros', async () => {
    const { ws } = montar();
    await ws.iniciar();
    ws.definirVisao('prazos');
    ws.definirBusca('prazo:atrasado joao');
    ws.salvarFiltro('Atrasados');
    ws.definirVisao('recebidos');
    const id = ws.store.get().prefs.filtrosSalvos[0]!.id;
    ws.aplicarFiltro(id);
    expect(ws.store.get()).toMatchObject({ visao: 'prazos', busca: 'prazo:atrasado joao' });
    expect(ws.store.get().prefs.porVisao.prazos?.filtros).toEqual(['prazo:atrasado']);
  });
  it('busca digitada fora de uma lista (visão geral) vai junto para a lista escolhida', async () => {
    const { ws } = montar();
    await ws.iniciar();
    ws.alternarFiltro('novo:sim');
    ws.definirVisao('painel');
    ws.definirBusca('resp:sem');
    ws.definirVisao('gerados');
    expect(ws.store.get().busca).toBe('resp:sem');
    await espera();
    expect(ws.store.get().prefs.porVisao.gerados?.filtros).toEqual(['resp:sem']);
  });
});
