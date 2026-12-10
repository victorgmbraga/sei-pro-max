/**
 * Desempenho com uma caixa grande: a demonstração com 5.000 processos fictícios (`?n=5000`). Mede, para cada
 * interação, o tempo até a tela ficar pronta e as tarefas longas do navegador (> 50 ms, `PerformanceObserver`
 * 'longtask'), que são o que trava a tela. Os limites são folgados (o CI é mais lento e varia): servem para pegar uma
 * piora grande, não para medir com precisão. Os números de cada execução saem no relatório (`console.log`).
 */
import type { Page } from '@playwright/test';
import { MAX_CARTOES } from '../../src/ui/workspace/limitesQuadro';
import { expect, test, workspace } from './apoio';

const N = Number(process.env.SEI_PRO_MAX_N ?? 5000);
/** Nenhuma interação pode travar a tela por mais que isto de uma vez. */
const MAIOR_TAREFA_MS = Number(process.env.SEI_PRO_MAX_MAIOR_TAREFA ?? 1500);

interface Medida {
  nome: string;
  ms: number;
  maiorTarefa: number;
  tarefas: number;
}

async function instalarObservador(p: Page) {
  await p.addInitScript(() => {
    const w = window as unknown as { __longas: Array<{ t: number; d: number }> };
    w.__longas = [];
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) w.__longas.push({ t: e.startTime, d: e.duration });
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* sem suporte: só o tempo */
    }
  });
}

const agora = (p: Page) => p.evaluate(() => performance.now());
const doisQuadros = (p: Page) => p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

test(`desempenho com ${N} processos (demonstração): nenhuma interação trava a tela`, async ({ ext }) => {
  test.setTimeout(240_000);
  const p = await ext.contexto.newPage();
  await instalarObservador(p);
  const medidas: Medida[] = [];
  const ws = workspace(p);
  const relatar = () => {
    console.log(`\nDesempenho com ${N} processos (ms; maior tarefa = maior trava da tela):`);
    for (const m of medidas) console.log(`  ${m.nome.padEnd(36)} ${String(m.ms).padStart(6)} ms   maior tarefa ${String(m.maiorTarefa).padStart(5)} ms   (${m.tarefas} tarefas longas)`);
  };

  async function medir(nome: string, fazer: () => Promise<unknown>, pronto: () => Promise<unknown>) {
    const t0 = await agora(p);
    await fazer();
    await pronto();
    await doisQuadros(p);
    const t1 = await agora(p);
    const longas = await p.evaluate(
      ([a, b]) => (window as unknown as { __longas: Array<{ t: number; d: number }> }).__longas.filter((x) => x.t + x.d >= a && x.t <= b),
      [t0, t1] as const,
    );
    medidas.push({ nome, ms: Math.round(t1 - t0), maiorTarefa: Math.round(Math.max(0, ...longas.map((x) => x.d))), tarefas: longas.length });
  }

  const carregado = () => p.waitForFunction(() => {
    const g = globalThis as unknown as { __seiProMax?: { ws: { store: { get(): { carga: { estado: string } } } } } };
    return g.__seiProMax?.ws.store.get().carga.estado === 'pronto';
  });
  const lista = ws.locator('.sm-lista[aria-label="Processos"]');
  /** Uma linha de processo (tabela) ou item (lista compacta); o cabeçalho da tabela fica de fora. */
  const linha = () => lista.locator('[role="row"]:not(.cab), [role="option"]').first();

  try {
    await percorrer();
  } finally {
    relatar(); // também quando um passo falha: os números até ali
  }
  for (const m of medidas) expect(m.maiorTarefa, `${m.nome}: a tela travou por ${m.maiorTarefa} ms`).toBeLessThan(MAIOR_TAREFA_MS);

  async function percorrer() {
    await medir(
      'abrir e carregar a caixa',
      () => p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido&n=${N}`),
      () => carregado(),
    );
    const total = await p.evaluate(() => (globalThis as unknown as { __seiProMax: { fonte: { base: { processos: unknown[] } } } }).__seiProMax.fonte.base.processos.length);
    expect(total).toBe(N);

    const nav = (nome: RegExp) => ws.getByRole('navigation').getByRole('button', { name: nome });
    const titulo = (t: string) => expect(ws.getByRole('main', { name: t })).toBeVisible();
    await medir('visão Recebidos', () => nav(/^Recebidos/).click(), async () => {
      await titulo('Recebidos');
      await expect(linha()).toBeVisible();
    });
    await medir('visão Gerados', () => nav(/^Gerados/).click(), () => titulo('Gerados'));
    await medir('visão geral', () => nav(/^Visão geral/).click(), () => titulo('Visão geral'));
    await medir('visão Prazos', () => nav(/^Prazos/).click(), () => titulo('Prazos'));
    await medir('voltar a Recebidos', () => nav(/^Recebidos/).click(), () => titulo('Recebidos'));

    const busca = ws.locator('#sm-busca');
    await medir('busca: digitar "ofício" (6 teclas)', () => busca.pressSequentially('ofício', { delay: 30 }), () => expect(busca).toHaveValue('ofício'));
    await medir('busca: limpar', () => busca.fill(''), () => expect(busca).toHaveValue(''));

    const cabecalho = lista.locator('[role="columnheader"]').filter({ hasText: /^Processo/ }).first();
    if (await cabecalho.count()) await medir('ordenar por processo', () => cabecalho.click(), () => doisQuadros(p));

    const agrupar = async (rotulo: string) => {
      await ws.getByRole('button', { name: /^(Agrupar|Grupo:)/ }).click();
      await ws.getByRole('menuitemradio', { name: rotulo }).or(ws.getByRole('menuitem', { name: rotulo })).first().click();
    };
    await medir('agrupar por tipo', () => agrupar('Tipo de processo'), () => doisQuadros(p));
    await medir('desagrupar', () => agrupar('Sem agrupamento'), () => doisQuadros(p));

    const modo = (nome: string) => ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: nome });
    await medir('modo quadro (Kanban)', () => modo('Quadro').click(), () => expect(modo('Quadro')).toHaveAttribute('aria-pressed', 'true'));
    const cartoes = () => ws.locator('[data-cartao]').count();
    const colunasDoQuadro = async (c: string) => {
      await ws.getByRole('button', { name: /^Colunas:/ }).click();
      await ws.getByRole('menuitemradio', { name: c }).or(ws.getByRole('menuitem', { name: c })).first().click();
    };
    await medir('quadro: colunas por tipo', () => colunasDoQuadro('Tipo'), () => doisQuadros(p));
    const porTipo = await cartoes();
    await medir('quadro: colunas por responsável', () => colunasDoQuadro('Responsável'), () => doisQuadros(p));
    const porResponsavel = await cartoes();
    await medir('quadro: colunas por marcador', () => colunasDoQuadro('Marcador'), () => doisQuadros(p));
    console.log(`(quadro: ${porTipo} cartões por tipo, ${porResponsavel} por responsável)`);
    expect(porTipo, 'o quadro limita os cartões desenhados de início').toBeLessThanOrEqual(MAX_CARTOES);
    await medir('modo lista compacta', () => modo('Lista').click(), () => expect(modo('Lista')).toHaveAttribute('aria-pressed', 'true'));
    await medir('modo tabela', () => modo('Tabela').click(), () => expect(modo('Tabela')).toHaveAttribute('aria-pressed', 'true'));

    await medir('rolar a lista até o fim', () => ws.locator('.sm-lista').first().evaluate((el) => el.scrollTo(0, el.scrollHeight)), () => p.waitForTimeout(200));

    const todos = ws.getByRole('checkbox', { name: 'Selecionar todos os processos filtrados' });
    await medir('selecionar todos', () => todos.click(), () => expect(ws.getByRole('region', { name: 'Seleção' })).toBeVisible());
    await medir('limpar a seleção', () => ws.getByRole('region', { name: 'Seleção' }).getByRole('button', { name: 'Limpar' }).click(), () => expect(ws.getByRole('region', { name: 'Seleção' })).toHaveCount(0));

    await medir('abrir um processo', () => linha().click(), () => expect(ws.getByRole('complementary', { name: /^Processo / })).toBeVisible());
    await medir('paleta: Ctrl+K e digitar', async () => {
      await p.keyboard.press('Control+k');
      await p.keyboard.type('desp', { delay: 30 });
    }, () => expect(ws.getByRole('dialog')).toBeVisible());
    await p.keyboard.press('Escape');
  }
});

test(`desempenho com ${N} processos chegando de 100 em 100, como a carga do SEI: a tela não trava durante a carga`, async ({ ext }) => {
  test.setTimeout(240_000);
  const p = await ext.contexto.newPage();
  await instalarObservador(p);
  const ws = workspace(p);
  const estado = () =>
    p.evaluate(() => {
      const g = globalThis as unknown as { __seiProMax?: { ws: { store: { get(): { carga: { estado: string; carregados: number } } } } } };
      return g.__seiProMax?.ws.store.get().carga ?? null;
    });

  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido&n=${N}&lote=100&espera=100`);
  const inicio = await agora(p);
  // Durante a carga: ir a Recebidos e digitar na busca, como alguém que não espera terminar.
  await ws.getByRole('navigation').getByRole('button', { name: /^Recebidos/ }).click();
  const busca = ws.locator('#sm-busca');
  const tDigitar = await agora(p);
  await busca.pressSequentially('ofício', { delay: 30 });
  await expect(busca).toHaveValue('ofício');
  const digitar = (await agora(p)) - tDigitar;
  const meio = await estado();
  await p.waitForFunction(() => {
    const g = globalThis as unknown as { __seiProMax?: { ws: { store: { get(): { carga: { estado: string } } } } } };
    return g.__seiProMax?.ws.store.get().carga.estado === 'pronto';
  }, undefined, { timeout: 200_000 });
  await doisQuadros(p);
  const fim = await agora(p);
  const longas = await p.evaluate(() => (window as unknown as { __longas: Array<{ t: number; d: number }> }).__longas);
  const durante = longas.filter((x) => x.t >= inicio && x.t <= fim);
  const maior = Math.round(Math.max(0, ...durante.map((x) => x.d)));
  const bloqueio = Math.round(durante.reduce((s, x) => s + Math.max(0, x.d - 50), 0));
  console.log(
    `\nCarga progressiva de ${N} processos (lotes de 100, 100 ms entre eles): ${Math.round(fim - inicio)} ms; ` +
      `${durante.length} tarefas longas, maior ${maior} ms, bloqueio total ${bloqueio} ms; ` +
      `digitar 6 teclas durante a carga (com ${meio?.carregados ?? '?'} carregados): ${Math.round(digitar)} ms`,
  );
  expect(maior, `a tela travou por ${maior} ms durante a carga`).toBeLessThan(MAIOR_TAREFA_MS);
});
