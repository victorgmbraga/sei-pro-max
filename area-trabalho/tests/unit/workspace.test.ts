import { describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { gerarDemo, htmlDoDocumento, protocoloDemo } from '../../src/adaptadores/demo/gerador';
import { consultar } from '../../src/dominio/consulta';
import { criarWorkspace, MAX_ABAS } from '../../src/estado/workspace';
import { chavePreferencias, criarArmazemPreferencias } from '../../src/persistencia/preferencias';

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 200) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

function montar(area = areaMemoria()) {
  const fonte = criarFonteDemo({ quantidade: 300, latencia: 0, hoje: HOJE });
  const saidas: Array<string | undefined> = [];
  const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, 'demonstracao.sei-pro-max', 'usuario.demo', 0), {
    sairParaOriginal: (link) => saidas.push(link),
    hoje: () => '2026-12-07',
  });
  return { ws, fonte, saidas, area };
}

describe('dados de demonstração', () => {
  it('são determinísticos e fictícios', () => {
    const a = gerarDemo(50, HOJE);
    const b = gerarDemo(50, HOJE);
    expect(a.processos).toEqual(b.processos);
    for (const p of a.processos) expect(p.protocolo).toMatch(/^00001\.\d{6}\/2026-\d{2}$/);
    expect(protocoloDemo(1)).toBe('00001.000001/2026-18');
  });
  it('processo sigiloso não expõe especificação', () => {
    const base = gerarDemo(1000, HOJE);
    const sigilosos = base.processos.filter((p) => p.sigiloso);
    expect(sigilosos.length).toBeGreaterThan(0);
    for (const p of sigilosos) expect(p.especificacao).toBe('');
  });
  it('HTML do documento escapa tudo que vem dos dados', () => {
    const base = gerarDemo(1, HOJE);
    const d = { ...base.detalhes.get(base.processos[0]!.id)!.documentos[0]!, titulo: '<img src=x onerror=alert(1)>' };
    const html = htmlDoDocumento({ protocolo: '"><script>alert(1)</script>', tipo: 't', especificacao: '<b>x</b>' }, d);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;img');
  });
  it('a fonte recusa detalhe de processo sigiloso', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const sig = fonte.base.processos.find((p) => p.sigiloso)!;
    await expect(fonte.detalhe(sig)).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
  });
  it('localizar acha processo e documento pelo número; o resto é "não encontrado"', async () => {
    const fonte = criarFonteDemo({ quantidade: 20, latencia: 0, hoje: HOJE });
    const p = fonte.base.processos[3]!;
    expect((await fonte.localizar(p.protocolo)).processo.id).toBe(p.id);
    const doc = fonte.base.detalhes.get(p.id)!.documentos[1]!;
    expect(await fonte.localizar(doc.numero)).toMatchObject({ processo: { id: p.id }, idDocumento: doc.id });
    await expect(fonte.localizar('99999999999')).rejects.toMatchObject({ codigo: 'SEI_NAO_ENCONTRADO' });
  });
});

describe('workspace', () => {
  it('carrega a lista e respeita a visão escolhida', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const s = ws.store.get();
    expect(s.carga.estado).toBe('pronto');
    expect(s.processos.length).toBe(300);
    ws.definirVisao('gerados');
    const r = consultar(ws.store.get().processos, { visao: 'gerados', busca: '', ordem: [], agrupar: 'nenhum' }, ws.ctx());
    expect(r.filtrados.every((p) => p.grupo === 'gerados')).toBe(true);
  });

  it('abrir um processo carrega o detalhe em aba; abas são limitadas', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const ids = ws.store.get().processos.filter((p) => !p.sigiloso).map((p) => p.id);
    ws.abrir(ids[0]!);
    await ate(() => ws.store.get().detalhes[ids[0]!]?.estado === 'pronto');
    expect(ws.store.get().aberto).toBe(ids[0]);
    for (const id of ids.slice(1, MAX_ABAS + 3)) ws.abrir(id);
    expect(ws.store.get().abas.length).toBe(MAX_ABAS);
    // O que saiu das abas sai também do cache em memória.
    expect(ws.store.get().detalhes[ids[0]!]).toBeUndefined();
  });

  it('dados do processo: carregam sob demanda, ficam em cache e saem com a aba', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const [a, b] = ws.store.get().processos.filter((p) => !p.sigiloso);
    ws.abrir(a!.id);
    ws.carregarDados(a!.id);
    expect(ws.store.get().dados[a!.id]?.estado).toBe('carregando');
    await ate(() => ws.store.get().dados[a!.id]?.estado === 'pronto');
    expect(ws.store.get().dados[a!.id]?.dados?.tipo).toBe(a!.tipo);
    const antes = ws.store.get().dados[a!.id];
    ws.carregarDados(a!.id);
    expect(ws.store.get().dados[a!.id]).toBe(antes);
    ws.abrir(b!.id);
    ws.fecharAba(a!.id);
    expect(ws.store.get().dados[a!.id]).toBeUndefined();
  });

  it('dados de processo sigiloso: erro, sem conteúdo', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    const sig = ws.store.get().processos.find((p) => p.sigiloso)!;
    ws.abrir(sig.id);
    ws.carregarDados(sig.id);
    await ate(() => ws.store.get().dados[sig.id]?.estado === 'erro');
    expect(ws.store.get().dados[sig.id]).toMatchObject({ codigo: 'SEI_SIGILOSO' });
  });

  it('sigiloso: o painel mostra o erro e não o conteúdo', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    const sig = ws.store.get().processos.find((p) => p.sigiloso)!;
    ws.abrir(sig.id);
    await ate(() => ws.store.get().detalhes[sig.id]?.estado === 'erro');
    expect(ws.store.get().detalhes[sig.id]).toMatchObject({ estado: 'erro', codigo: 'SEI_SIGILOSO' });
  });

  it('filtros rápidos e filtros salvos viram busca e persistem por usuário', async () => {
    const area = areaMemoria();
    const { ws } = montar(area);
    await ws.iniciar();
    ws.alternarFiltro('novo:sim');
    expect(ws.store.get().busca).toBe('novo:sim');
    ws.salvarFiltro('Novos');
    ws.mudarPrefs({ tema: 'escuro' });
    ws.encerrar();
    await espera();
    const gravado = (await area.obter(chavePreferencias('demonstracao.sei-pro-max', 'usuario.demo'))) as Record<string, { tema: string; filtrosSalvos: Array<{ nome: string; busca: string }> }>;
    const prefs = Object.values(gravado)[0]!;
    expect(prefs.tema).toBe('escuro');
    expect(prefs.filtrosSalvos).toMatchObject([{ nome: 'Novos', busca: 'novo:sim' }]);
  });

  it('visão nativa (Blocos de assinatura) devolve ao SEI pelo link que ele oferece', async () => {
    const { ws, saidas } = montar();
    await ws.iniciar();
    ws.definirVisao('blocos');
    // A demonstração não tem SEI: não há link, então não navega e avisa.
    expect(saidas).toEqual([]);
    expect(ws.store.get().aviso?.tom).toBe('erro');
  });

  it('copiar sem área de transferência (página sem HTTPS) avisa, sem exceção', async () => {
    const fonte = criarFonteDemo({ quantidade: 10, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), {
      sairParaOriginal: () => {},
      copiar: () => {
        throw new TypeError('sem clipboard');
      },
    });
    expect(() => ws.copiar('x', 'Diagnóstico')).not.toThrow();
    await ate(() => ws.store.get().aviso?.tom === 'erro');
  });

  it('seleção por intervalo e limpar', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const r = consultar(ws.store.get().processos, { visao: 'recebidos', busca: '', ordem: [], agrupar: 'nenhum' }, ws.ctx());
    const ids = r.filtrados.map((p) => p.id);
    ws.selecionar(ids[0]!, {}, r.linhas);
    ws.selecionar(ids[4]!, { intervalo: true }, r.linhas);
    expect(ws.store.get().selecao.size).toBe(5);
    ws.limparSelecao();
    expect(ws.store.get().selecao.size).toBe(0);
  });
});
