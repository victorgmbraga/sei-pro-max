/** Página de demonstração (dados fictícios), aberta como página da própria extensão. */
import { readFileSync } from 'node:fs';
import { ID_EXTENSAO, expect, test, workspace } from './apoio';

test('ID fixo: o mesmo em qualquer pasta (chave pública no manifesto)', ({ ext }) => {
  expect(ext.id).toBe(ID_EXTENSAO);
});

test('demonstração: lista, filtros, painel, paleta, tema e teclado', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);

  // Logo do cabeçalho: 24×24 e centrado na barra (uma classe repetida em outro componente já o espremeu).
  const logo = await ws.locator('.sm-topo .sm-logo').boundingBox();
  const topo = await ws.locator('.sm-topo').boundingBox();
  expect(logo && { w: logo.width, h: logo.height }).toEqual({ w: 24, h: 24 });
  expect(Math.abs(logo!.y + logo!.height / 2 - (topo!.y + topo!.height / 2))).toBeLessThan(1.5);

  // Filtro rápido vira termo da busca.
  await ws.getByRole('button', { name: 'Não visualizados' }).click();
  await expect(ws.locator('#sm-busca')).toHaveValue('novo:sim');
  await ws.getByRole('button', { name: 'Não visualizados' }).click();

  // Teclado: foco na lista, desce, abre.
  await ws.locator('#sm-busca').press('ArrowDown');
  await p.keyboard.press('j');
  await p.keyboard.press('Enter');
  await expect(ws.getByRole('list', { name: 'Documentos do processo' })).toBeVisible();

  // Leitor da demonstração: HTML fictício em quadro sandbox sem permissões.
  await ws.locator('.sm-doc:not(.cancelado)').first().click();
  await expect(ws.locator('.sm-leitor iframe')).toHaveAttribute('sandbox', '');
  // Outro clique no mesmo documento o fecha; o duplo clique conta como um só e o reabre.
  await ws.locator('.sm-doc[aria-current="true"]').click();
  await expect(ws.locator('.sm-leitor')).toHaveCount(0);
  await ws.locator('.sm-doc:not(.cancelado)').first().dblclick();
  await expect(ws.locator('.sm-leitor iframe')).toHaveAttribute('sandbox', '');
  // Tema escuro: o documento fictício acompanha (sem a origem do workspace, a folha vai no próprio HTML).
  await ws.getByRole('button', { name: /^Tema .* alternar$/ }).click();
  await expect(ws).toHaveAttribute('data-tema', 'escuro');
  await expect(ws.locator('.sm-leitor iframe')).toHaveAttribute('data-escuro', '');
  await expect(ws.locator('.sm-leitor iframe')).toHaveAttribute('srcdoc', /sei-pro-max-documento-escuro/);
  await expect(ws.locator('.sm-leitor iframe')).toHaveAttribute('sandbox', '');

  // Paleta de comandos.
  await p.keyboard.press('Control+k');
  const paleta = ws.getByRole('dialog');
  await expect(paleta).toBeVisible();
  await p.keyboard.type('prazos');
  await p.keyboard.press('Enter');
  await expect(ws.getByRole('heading', { name: 'Prazos' })).toBeVisible();

  // Tema: alterna e a raiz reflete.
  const antes = await ws.getAttribute('data-tema');
  await ws.getByRole('button', { name: /Tema/ }).click();
  await expect(ws).not.toHaveAttribute('data-tema', antes ?? '');

  // Quadro (Kanban) e visão geral.
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Quadro/ }).click();
  await expect(ws.locator('.sm-quadro')).toBeVisible();
  await ws.getByRole('navigation').getByRole('button', { name: /Visão geral/ }).click();
  await expect(ws.locator('.sm-dash')).toBeVisible();

  expect(erros).toEqual([]);
});

test('demonstração: dados do processo e tela cheia (botão, atalho, paleta, Esc)', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws).toBeVisible();

  // Abre um processo comum (não sigiloso) e vai à aba Detalhes: os dados fictícios aparecem.
  await ws.locator('.sm-linha').filter({ hasNotText: 'Sigiloso' }).first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await painel.getByRole('tab', { name: /Detalhes/ }).click();
  const dados = painel.getByRole('region', { name: 'Dados do processo' });
  await expect(dados.getByRole('list', { name: 'Assuntos' }).getByRole('listitem').first()).toHaveText(/^\d{3}(\.\d+)? - /);
  await expect(dados.getByText('Interessados', { exact: true })).toBeVisible();
  await expect(dados.getByText('Autuação', { exact: true })).toBeVisible();
  await expect(dados.getByText(/\d{2}\/\d{2}\/\d{4}/).first()).toBeVisible();

  // Tela cheia pelo botão: árvore, leitor e dados à vista; a lista sai do alcance (inert).
  await painel.getByRole('button', { name: /Tela cheia do processo/ }).click();
  const cheia = ws.getByRole('complementary', { name: /em tela cheia$/ });
  await expect(cheia).toBeVisible();
  await expect(ws.locator('.sm-corpo-lista')).toHaveAttribute('inert', '');
  const docs = cheia.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs).toBeVisible();
  await expect(cheia.getByRole('complementary', { name: 'Dados do processo' })).toBeVisible();
  await expect(cheia.getByText('Nenhum documento aberto')).toBeVisible();
  await docs.locator('.sm-doc:not(.cancelado)').first().click();
  await expect(cheia.locator('.sm-tc-leitor iframe')).toHaveAttribute('sandbox', '');
  // Na tela cheia, outro clique no mesmo documento também o fecha, sem sair dela.
  await docs.locator('.sm-doc[aria-current="true"]').click();
  await expect(cheia.getByText('Nenhum documento aberto')).toBeVisible();
  await docs.locator('.sm-doc:not(.cancelado)').first().click();
  await expect(cheia.locator('.sm-tc-leitor iframe')).toHaveAttribute('sandbox', '');
  // Tramitações na coluna da árvore.
  await cheia.getByRole('tab', { name: 'Tramitações' }).click();
  await expect(cheia.locator('.sm-linha-tempo li').first()).toBeVisible();
  await cheia.getByRole('tab', { name: /Documentos/ }).click();
  // O botão alterna o painel de dados.
  await cheia.getByRole('button', { name: 'Dados do processo' }).click();
  await expect(cheia.getByRole('complementary', { name: 'Dados do processo' })).toHaveCount(0);

  // Esc sai.
  await p.keyboard.press('Escape');
  await expect(cheia).toHaveCount(0);
  await expect(ws.locator('.sm-corpo-lista')).not.toHaveAttribute('inert', '');
  await expect(painel).toBeVisible();

  // Atalho F (com a lista em foco): entra; Esc sai e o foco volta para a lista.
  await ws.locator('.sm-lista').focus();
  await p.keyboard.press('f');
  await expect(cheia).toBeVisible();
  await expect(cheia.locator('.sm-tc-leitor')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(cheia).toHaveCount(0);
  await expect(ws.locator('.sm-lista')).toBeFocused();

  // Paleta de comandos.
  await p.keyboard.press('Control+k');
  await p.keyboard.type('tela cheia');
  await p.keyboard.press('Enter');
  await expect(cheia).toBeVisible();
  await p.keyboard.press('f');
  await expect(cheia).toHaveCount(0);

  // Ajuda lista o atalho.
  await p.keyboard.press('?');
  await expect(ws.getByRole('dialog', { name: 'Atalhos de teclado' }).getByText('Tela cheia do processo aberto (entrar e sair)')).toBeVisible();
  await p.keyboard.press('Escape');

  expect(erros).toEqual([]);
});

test('demonstração: processo sigiloso não mostra dados nem na tela cheia', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  await ws.locator('.sm-linha').filter({ hasText: 'Sigiloso' }).first().click();
  await ws.getByRole('tab', { name: /Detalhes/ }).click();
  const dados = ws.getByRole('region', { name: 'Dados do processo' });
  await expect(dados.getByText(/não lê os dados de processos sigilosos/)).toBeVisible();
  await expect(dados.getByText('Assuntos', { exact: true })).toHaveCount(0);
  expect(await p.evaluate(() => Object.keys((globalThis as { __seiProMax?: { ws: { store: { get(): { dados: object } } } } }).__seiProMax!.ws.store.get().dados).length)).toBe(0);
  await p.keyboard.press('f');
  await expect(ws.getByRole('complementary', { name: /em tela cheia$/ }).getByText('Processo sigiloso', { exact: true }).first()).toBeVisible();
  await expect(ws.locator('.sm-tc iframe')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Ações do processo (Entrega 2): formulário → prévia "antes → depois" → confirmação explícita.

type Pagina = import('@playwright/test').Page;
interface Chamada {
  tipo: string;
  aplicar: boolean;
}

/** Abre a demonstração e espiona as chamadas de ação da fonte (a interface chama `fonte.executarAcao`). */
async function abrirDemoComEspiao(ext: { contexto: import('@playwright/test').BrowserContext; id: string }) {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: Record<string, unknown> }; __chamadas: unknown[] };
    g.__chamadas = [];
    const fonte = g.__seiProMax.fonte as { executarAcao: (p: unknown, a: { tipo: string }, o: { aplicar: boolean }) => Promise<unknown>; opcoesAcao: (...x: unknown[]) => Promise<unknown> };
    const executar = fonte.executarAcao.bind(fonte);
    const opcoes = fonte.opcoesAcao.bind(fonte);
    fonte.executarAcao = (proc, a, o) => {
      g.__chamadas.push({ tipo: a.tipo, aplicar: o.aplicar });
      return executar(proc, a, o);
    };
    fonte.opcoesAcao = (...x) => {
      g.__chamadas.push({ tipo: 'opcoes', aplicar: false });
      return opcoes(...x);
    };
  });
  return { p, ws, erros };
}

const chamadas = (p: Pagina) => p.evaluate(() => (globalThis as unknown as { __chamadas: Chamada[] }).__chamadas);

/** Um processo da caixa que atende ao critério (estado fictício atual). */
function escolher(p: Pagina, criterio: 'aberto-sem-anotacao' | 'aberto' | 'sigiloso') {
  return p.evaluate((c) => {
    const { ws, fonte } = (globalThis as unknown as { __seiProMax: { ws: { store: { get(): { processos: Array<{ id: string; protocolo: string; sigiloso: boolean; anotacao?: unknown }> } } }; fonte: { base: { detalhes: Map<string, { acoes: Record<string, boolean> }> } } } }).__seiProMax;
    const x = ws.store.get().processos.find((q) => (c === 'sigiloso' ? q.sigiloso : !q.sigiloso && fonte.base.detalhes.get(q.id)!.acoes.concluir && (c === 'aberto' || !q.anotacao)));
    return { id: x!.id, protocolo: x!.protocolo };
  }, criterio);
}

/** Filtra a lista pelo número e abre o processo pela linha (como o usuário faria). */
async function abrirProcesso(ws: ReturnType<typeof workspace>, protocolo: string) {
  await ws.locator('#sm-busca').fill(protocolo);
  const linha = ws.locator('.sm-linha', { hasText: protocolo });
  await expect(linha).toHaveCount(1);
  await linha.click();
  const painel = ws.getByRole('complementary', { name: `Processo ${protocolo}` });
  await expect(painel.getByRole('button', { name: 'Ações' })).toBeVisible();
  return { linha, painel };
}

test('ações: anotação do começo ao fim (revisar → prévia → confirmar), sem foco automático no confirmar', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  await p.evaluate(() => (globalThis as unknown as { __seiProMax: { ws: { alternarColuna(c: string): void } } }).__seiProMax.ws.alternarColuna('anotacao'));
  const alvo = await escolher(p, 'aberto-sem-anotacao');
  const { linha, painel } = await abrirProcesso(ws, alvo.protocolo);

  // Menu "Ações": só as ações oferecidas.
  const botaoAcoes = painel.getByRole('button', { name: 'Ações' });
  await botaoAcoes.click();
  const menu = ws.getByRole('menu', { name: /Ações no processo/ });
  // Entrega 3 · B: "Incluir documento…" primeiro.
  await expect(menu.getByRole('menuitem')).toHaveText(['Incluir documento…', 'Anotação…', 'Atribuir…', 'Marcador…', 'Acompanhamento especial…', 'Atualizar andamento…', 'Enviar processo…', 'Concluir processo…']);
  await menu.getByRole('menuitem', { name: 'Anotação…' }).click();

  // Diálogo modal acessível; o foco começa no formulário.
  const dialogo = ws.getByRole('dialog', { name: 'Anotação' });
  await expect(dialogo).toHaveAttribute('aria-modal', 'true');
  const texto = dialogo.getByRole('textbox', { name: 'Anotação da unidade' });
  await expect(texto).toBeFocused();
  await texto.fill('Conferir a planilha fictícia antes de enviar.');
  await dialogo.getByRole('checkbox', { name: 'Prioridade' }).check();
  await dialogo.getByRole('button', { name: 'Revisar' }).click();

  // Prévia: antes → depois calculado pelo "SEI"; nada foi gravado.
  const tabela = dialogo.getByRole('table', { name: /O que muda/ });
  await expect(tabela.getByRole('row', { name: /Anotação/ })).toContainText('(vazio)');
  await expect(tabela.getByRole('row', { name: /Anotação/ })).toContainText('Conferir a planilha fictícia antes de enviar.');
  await expect(tabela.getByRole('row', { name: /Prioridade/ })).toContainText(/Não\s*Sim/);
  const confirmar = dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' });
  await expect(confirmar).toBeVisible();
  await expect(dialogo.getByRole('heading', { name: 'Confira antes de gravar' })).toBeFocused();
  await expect(confirmar).not.toBeFocused();
  // Teclas não gravam: Enter e Ctrl+Enter no foco inicial da prévia não fazem nada.
  await p.keyboard.press('Enter');
  await p.keyboard.press('Control+Enter');
  await p.waitForTimeout(600);
  expect((await chamadas(p)).filter((c) => c.aplicar)).toEqual([]);
  await expect(confirmar).toBeVisible();

  await confirmar.click();
  await expect(ws.locator('.sm-avisos')).toContainText(`Anotação gravada no processo ${alvo.protocolo}.`);
  await expect(dialogo.getByRole('table', { name: 'O que foi gravado' })).toBeVisible();
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(dialogo).toHaveCount(0);
  // O foco volta ao botão de origem.
  await expect(botaoAcoes).toBeFocused();
  expect(await chamadas(p)).toEqual([
    { tipo: 'anotacao', aplicar: false },
    { tipo: 'anotacao', aplicar: true },
  ]);

  // O detalhe e a linha mostram a nova anotação (a coluna "Anotação" cabe com o painel fechado).
  await painel.getByRole('tab', { name: /Detalhes/ }).click();
  await expect(painel.locator('.sm-anotacao')).toHaveText('Conferir a planilha fictícia antes de enviar.');
  await expect(painel.locator('.sm-anotacao')).toHaveClass(/prioridade/);
  await painel.getByRole('button', { name: /Fechar painel/ }).click();
  await expect(linha).toContainText('Conferir a planilha fictícia antes de enviar.');
  expect(erros).toEqual([]);
});

test('ações: Esc antes de confirmar não grava nada; foco preso no diálogo; paleta e atalho A abrem sem gravar', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  const botaoAcoes = painel.getByRole('button', { name: 'Ações' });

  // Atalho A abre o menu (com o foco fora de campo de texto).
  await ws.locator('.sm-lista').focus();
  await p.keyboard.press('a');
  await expect(ws.getByRole('menu', { name: /Ações no processo/ })).toBeVisible();
  await ws.getByRole('menuitem', { name: 'Atualizar andamento…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Atualizar andamento' });
  // Andamento é de impacto: o aviso já aparece no formulário.
  await expect(dialogo.getByText(/não pode ser apagado depois/)).toBeVisible();
  // Texto obrigatório: sem ele, nada é pedido ao SEI.
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('alert')).toHaveText('Escreva o texto do andamento.');
  expect(await chamadas(p)).toEqual([]);
  await dialogo.getByRole('textbox').fill('Andamento fictício de teste.');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toBeVisible();
  await expect(dialogo.getByText(/Atenção:/)).toBeVisible();

  // Foco preso: Tab e Shift+Tab não saem do diálogo.
  for (let i = 0; i < 6; i += 1) await p.keyboard.press('Tab');
  expect(await dialogo.evaluate((el) => el.contains((el.getRootNode() as ShadowRoot).activeElement))).toBe(true);
  for (let i = 0; i < 6; i += 1) await p.keyboard.press('Shift+Tab');
  expect(await dialogo.evaluate((el) => el.contains((el.getRootNode() as ShadowRoot).activeElement))).toBe(true);

  // Esc fecha sem gravar, e o painel continua aberto (o Esc não vaza para o workspace).
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await expect(painel).toBeVisible();
  await expect(botaoAcoes).toBeFocused();
  expect((await chamadas(p)).filter((c) => c.aplicar)).toEqual([]);
  expect(await p.evaluate(() => (globalThis as unknown as { __seiProMax: { ws: { store: { get(): { acao: unknown } } } } }).__seiProMax.ws.store.get().acao)).toBeNull();

  // Paleta: as ações do processo aberto só abrem o diálogo.
  await ws.locator('#sm-busca').focus();
  await p.keyboard.press('Control+k');
  const paleta = ws.getByRole('dialog', { name: 'Paleta de comandos' });
  await expect(paleta).toBeVisible();
  await p.keyboard.type('atribuir');
  await expect(paleta.getByRole('option', { name: /Atribuir…/ })).toBeVisible();
  await p.keyboard.press('Enter');
  const atribuir = ws.getByRole('dialog', { name: 'Atribuir' });
  await expect(atribuir.getByRole('combobox', { name: 'Atribuir a' })).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(atribuir).toHaveCount(0);
  await expect(botaoAcoes).toBeFocused();
  expect((await chamadas(p)).filter((c) => c.aplicar)).toEqual([]);

  // A ajuda lista o atalho.
  await ws.locator('.sm-lista').focus();
  await p.keyboard.press('?');
  await expect(ws.getByRole('dialog', { name: 'Atalhos de teclado' }).getByText(/Ações do processo aberto/)).toBeVisible();
  await p.keyboard.press('Escape');
  expect(erros).toEqual([]);
});

test('ações: enviar com sigla ambígua mostra o erro (nada enviado) e nada muda', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { linha, painel } = await abrirProcesso(ws, alvo.protocolo);
  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menuitem', { name: 'Enviar processo…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Enviar processo' });
  await expect(dialogo.getByText(/sairá da caixa desta unidade/)).toBeVisible();
  await dialogo.getByRole('textbox', { name: 'Unidades de destino (siglas)' }).fill('DEMO-CG');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  const erro = dialogo.getByRole('alert');
  await expect(erro).toContainText('Nada foi enviado ao SEI.');
  await expect(erro).toContainText(/corresponde a 3 unidades: DEMO-CGL .*DEMO-CGP .*DEMO-CGO/);
  await expect(erro).toContainText('Escreva a sigla completa');
  // O formulário continua para corrigir, sem botão de confirmar.
  await expect(dialogo.getByRole('textbox', { name: 'Unidades de destino (siglas)' })).toHaveValue('DEMO-CG');
  await expect(dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toHaveCount(0);
  expect(await chamadas(p)).toEqual([{ tipo: 'enviar', aplicar: false }]);
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toHaveCount(0);
  await expect(linha).toBeVisible();
  expect(await p.evaluate((id) => (globalThis as unknown as { __seiProMax: { fonte: { base: { processos: Array<{ id: string }> } } } }).__seiProMax.fonte.base.processos.some((x) => x.id === id), alvo.id)).toBe(true);
  expect(erros).toEqual([]);
});

test('ações: concluir tira o processo da lista e a aba do painel continua; reabrir o traz de volta', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { linha, painel } = await abrirProcesso(ws, alvo.protocolo);
  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menuitem', { name: 'Concluir processo…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Concluir processo' });
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByText(/Atenção:.*sairá da caixa desta unidade/)).toBeVisible();
  await expect(dialogo.getByRole('table', { name: /O que muda/ })).toContainText('Concluído: sai da caixa');
  await dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' }).click();
  await expect(dialogo.getByText(/A aba dele no painel continua aberta/)).toBeVisible();
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();

  await expect(linha).toHaveCount(0);
  await expect(painel).toBeVisible();
  await expect(painel.getByText('fora da caixa', { exact: true })).toBeVisible();
  // O SEI fictício agora só oferece reabrir (e acompanhamento).
  await painel.getByRole('button', { name: 'Ações' }).click();
  await expect(ws.getByRole('menu', { name: /Ações no processo/ }).getByRole('menuitem')).toHaveText(['Acompanhamento especial…', 'Reabrir processo…']);
  await ws.getByRole('menuitem', { name: 'Reabrir processo…' }).click();
  const reabrir = ws.getByRole('dialog', { name: 'Reabrir processo' });
  await reabrir.getByRole('button', { name: 'Revisar' }).click();
  await reabrir.getByRole('button', { name: 'Confirmar e gravar no SEI' }).click();
  await reabrir.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(ws.locator('.sm-linha', { hasText: alvo.protocolo })).toHaveCount(1);
  expect((await chamadas(p)).filter((c) => c.aplicar).map((c) => c.tipo)).toEqual(['concluir', 'reabrir']);
  expect(erros).toEqual([]);
});

test('ações: processo sigiloso não tem ações (nem menu, nem atalho, nem paleta)', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  await ws.locator('.sm-linha').filter({ hasText: 'Sigiloso' }).first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await expect(painel.getByRole('heading', { name: 'Processo sigiloso' })).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Ações' })).toHaveCount(0);
  await ws.locator('.sm-lista').focus();
  await p.keyboard.press('a');
  await expect(ws.getByRole('menu')).toHaveCount(0);
  await ws.locator('#sm-busca').focus();
  await p.keyboard.press('Control+k');
  const paleta = ws.getByRole('dialog', { name: 'Paleta de comandos' });
  await expect(paleta).toBeVisible();
  await p.keyboard.type('anotação');
  await expect(paleta.getByRole('option', { name: /Anotação…/ })).toHaveCount(0);
  await p.keyboard.press('Escape');
  expect(await chamadas(p)).toEqual([]);
  expect(erros).toEqual([]);
});

test('ações: durante a gravação nada se cancela; erro na gravação manda conferir no SEI antes de repetir', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  // A gravação fica pendente até o teste mandar falhar (simula o SEI sem responder e depois um erro de rede).
  await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { executarAcao: (...x: unknown[]) => Promise<unknown> } }; __falhar?: () => void };
    const original = g.__seiProMax.fonte.executarAcao;
    g.__seiProMax.fonte.executarAcao = (proc, a, o) => {
      if (!(o as { aplicar: boolean }).aplicar) return original(proc, a, o);
      return new Promise((_, rejeitar) => {
        g.__falhar = () => rejeitar(new TypeError('Failed to fetch'));
      });
    };
  });
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menuitem', { name: 'Anotação…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Anotação' });
  await dialogo.getByRole('textbox').fill('Texto fictício para a falha.');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' }).click();
  await expect(dialogo.getByText('Gravando no SEI…')).toBeVisible();
  await expect(dialogo.getByRole('button')).toHaveCount(0);
  await p.keyboard.press('Escape');
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText('Gravando no SEI…')).toBeVisible();

  await p.evaluate(() => (globalThis as unknown as { __falhar: () => void }).__falhar());
  const alerta = dialogo.getByRole('alert');
  await expect(alerta).toContainText('Não deu para confirmar a gravação.');
  await expect(alerta).toContainText('O SEI pode ter gravado mesmo assim: confira o processo no SEI antes de tentar de novo.');
  await expect(dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toHaveCount(0);
  // "Voltar ao formulário" leva a uma nova prévia, nunca a uma nova gravação direta.
  await dialogo.getByRole('button', { name: 'Voltar ao formulário' }).click();
  await expect(dialogo.getByRole('textbox')).toHaveValue('Texto fictício para a falha.');
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  expect(erros).toEqual([]);
});

// Fase 2 · A: atalhos configuráveis e filtros lembrados por visão.
type GlobalDemo = { __seiProMax: { ws: { store: { get(): { foco: string | null; busca: string } } } } };
const focoAtual = (p: import('@playwright/test').Page) => p.evaluate(() => (globalThis as unknown as GlobalDemo).__seiProMax.ws.store.get().foco);

test('atalhos configuráveis: trocar a tecla de um comando, usar a nova; a antiga deixa de agir', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);

  await ws.getByRole('navigation').getByRole('button', { name: 'Configurações' }).click();
  const secao = ws.getByRole('region', { name: 'Atalhos de teclado' });
  const mensagem = secao.getByRole('status');
  // Conflito: não grava.
  await secao.getByRole('button', { name: 'Alterar a tecla de Próximo processo' }).click();
  await expect(mensagem).toContainText('Pressione a nova tecla');
  await p.keyboard.press('k');
  await expect(mensagem).toContainText('já é de “Processo anterior”');
  // Esc cancela.
  await p.keyboard.press('Escape');
  await expect(mensagem).toContainText('Alteração cancelada');
  // Agora sim: U.
  await secao.getByRole('button', { name: 'Alterar a tecla de Próximo processo' }).click();
  await p.keyboard.press('u');
  await expect(mensagem).toContainText('"Próximo processo" agora é U.');
  await expect(secao.locator('tr[data-comando="proximo"] .sm-kbd')).toHaveText('U');

  // A ajuda mostra a tecla configurada.
  await ws.getByRole('button', { name: 'Atalhos de teclado (?)' }).click();
  const ajuda = ws.getByRole('dialog', { name: 'Atalhos de teclado' });
  await expect(ajuda.getByRole('row', { name: /Próximo processo/ }).locator('.sm-kbd')).toHaveText('U');
  await p.keyboard.press('Escape');

  // Na lista: U move o foco; J não faz mais nada.
  await ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ }).click();
  await ws.locator('#sm-busca').press('ArrowDown');
  const inicio = await focoAtual(p);
  expect(inicio).not.toBeNull();
  await p.keyboard.press('u');
  await expect.poll(() => focoAtual(p)).not.toBe(inicio);
  const depois = await focoAtual(p);
  await p.keyboard.press('j');
  await p.waitForTimeout(150);
  expect(await focoAtual(p)).toBe(depois);
  await p.keyboard.press('k');
  await expect.poll(() => focoAtual(p)).toBe(inicio);

  // Sobrevive a recarregar; "Restaurar padrão" devolve o J.
  await p.waitForTimeout(600);
  await p.reload();
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await ws.getByRole('navigation').getByRole('button', { name: 'Configurações' }).click();
  await expect(secao.locator('tr[data-comando="proximo"] .sm-kbd')).toHaveText('U');
  await secao.getByRole('button', { name: 'Restaurar padrão: Próximo processo' }).click();
  await expect(secao.locator('tr[data-comando="proximo"] .sm-kbd')).toHaveText('J');
  expect(erros).toEqual([]);
});

test('filtros por visão: o filtro fica na visão ao trocar e ao recarregar; o texto livre não volta', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  const nav = ws.getByRole('navigation');
  await expect(nav.getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  const busca = ws.locator('#sm-busca');

  await ws.getByRole('button', { name: 'Não visualizados' }).click();
  await busca.fill('novo:sim fulano');
  await expect(ws.getByText('Lembrado nesta visão: 1 filtro')).toBeVisible();

  // Outra visão: busca dela (vazia); voltar restaura a da sessão, texto livre inclusive.
  await nav.getByRole('button', { name: /Gerados/ }).click();
  await expect(busca).toHaveValue('');
  await expect(ws.getByText(/Lembrado nesta visão/)).toHaveCount(0);
  await nav.getByRole('button', { name: /Recebidos/ }).click();
  await expect(busca).toHaveValue('novo:sim fulano');

  // Recarregar: o filtro volta, o texto livre não.
  await expect
    .poll(() => p.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null))))
    .toContain('"porVisao":{"recebidos":{"filtros":["novo:sim"]}}');
  const gravado = await p.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
  expect(gravado).not.toContain('fulano');
  await p.reload();
  await expect(nav.getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await expect(ws.getByRole('heading', { name: 'Recebidos' })).toBeVisible();
  await expect(busca).toHaveValue('novo:sim');
  await expect(ws.getByRole('button', { name: 'Não visualizados' })).toHaveAttribute('aria-pressed', 'true');
  await nav.getByRole('button', { name: /Gerados/ }).click();
  await expect(busca).toHaveValue('');
  await nav.getByRole('button', { name: /Recebidos/ }).click();
  await expect(busca).toHaveValue('novo:sim');

  // "Limpar filtros desta visão" esquece.
  await ws.getByRole('button', { name: 'Limpar filtros desta visão' }).click();
  await expect(busca).toHaveValue('');
  await expect(ws.getByText(/Lembrado nesta visão/)).toHaveCount(0);

  // Desligado nas Configurações: uma busca só para todas as listas.
  await nav.getByRole('button', { name: 'Configurações' }).click();
  await ws.getByRole('switch', { name: 'Lembrar filtros e ordem por visão' }).uncheck();
  await nav.getByRole('button', { name: /Recebidos/ }).click();
  await ws.getByRole('button', { name: 'Sem responsável' }).click();
  await nav.getByRole('button', { name: /Gerados/ }).click();
  await expect(busca).toHaveValue('resp:sem');
  expect(erros).toEqual([]);
});


// Fase 2 · B: notas locais e favoritos.
async function processoComum(p: import('@playwright/test').Page): Promise<{ id: string; protocolo: string }> {
  return p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { base: { processos: Array<{ id: string; protocolo: string; sigiloso: boolean }> } }; ws: { store: { get(): { favoritos: Set<string> } } } } };
    const favoritos = g.__seiProMax.ws.store.get().favoritos;
    const alvo = g.__seiProMax.fonte.base.processos.find((x) => !x.sigiloso && !favoritos.has(x.id))!;
    return { id: alvo.id, protocolo: alvo.protocolo };
  });
}

async function abrirNaDemo(ext: { contexto: import('@playwright/test').BrowserContext; id: string }) {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  return { p, ws, erros };
}

test('nota local: salvar, indicador na lista, Esc descarta, continua depois de recarregar, paleta e apagar todas', async ({ ext }) => {
  const { p, ws, erros } = await abrirNaDemo(ext);
  await p.evaluate(() => (globalThis as unknown as { __seiProMax: { ws: { alternarColuna(c: string): void } } }).__seiProMax.ws.alternarColuna('sinais'));
  const alvo = await processoComum(p);
  await ws.locator('#sm-busca').fill(alvo.protocolo);
  const linha = ws.locator('.sm-linha', { hasText: alvo.protocolo });
  await linha.click();
  const painel = ws.getByRole('complementary', { name: `Processo ${alvo.protocolo}` });
  await painel.getByRole('tab', { name: 'Detalhes' }).click();
  const nota = painel.getByRole('textbox', { name: /Nota local/ });
  await expect(painel.getByRole('heading', { name: /Nota local/ })).toContainText('só neste navegador');
  const salvar = painel.getByRole('button', { name: 'Salvar nota' });
  await expect(salvar).toBeDisabled();

  await nota.fill('Lembrete fictício: cobrar a resposta do ofício.');
  await expect(painel.locator('.sm-nota-local .sm-contador')).toHaveText('47/2.000');
  await salvar.click();
  await expect(ws.getByRole('status')).toContainText('Nota local salva');
  const indicador = linha.getByRole('img', { name: 'Tem nota local' });
  await expect(indicador).toBeVisible();
  await expect(linha.locator('.sm-nota-linha')).toHaveAttribute('title', 'Nota local: Lembrete fictício: cobrar a resposta do ofício.');

  // Esc descarta a edição (sem fechar o painel); Ctrl+Enter salva.
  await nota.press('End');
  await nota.pressSequentially(' Rascunho');
  await expect(nota).toHaveValue('Lembrete fictício: cobrar a resposta do ofício. Rascunho');
  await nota.press('Escape');
  await expect(nota).toHaveValue('Lembrete fictício: cobrar a resposta do ofício.');
  await expect(painel).toBeVisible();
  await nota.fill('Nota fictícia editada.');
  await nota.press('Control+Enter');
  await expect(linha.locator('.sm-nota-linha')).toHaveAttribute('title', 'Nota local: Nota fictícia editada.');

  // Fica no navegador: recarregar a página mantém a nota.
  await p.reload();
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await ws.locator('#sm-busca').fill(alvo.protocolo);
  await expect(linha.getByRole('img', { name: 'Tem nota local' })).toBeVisible();
  await linha.click();

  // Paleta: "Nota local do processo" abre os Detalhes com o foco na nota.
  await ws.locator('#sm-busca').focus();
  await p.keyboard.press('Control+k');
  await p.keyboard.type('nota local');
  await ws.getByRole('dialog', { name: 'Paleta de comandos' }).getByRole('option', { name: /Nota local do processo/ }).click();
  await expect(nota).toBeFocused();
  await expect(nota).toHaveValue('Nota fictícia editada.');

  // Configurações: contagem e "Apagar todas as notas", com confirmação.
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await expect(ws.getByText('Notas locais: 1')).toBeVisible();
  await ws.getByRole('button', { name: 'Apagar todas as notas' }).click();
  const confirmacao = ws.getByRole('alertdialog');
  await expect(confirmacao).toContainText('Não dá para desfazer');
  await expect(confirmacao.getByRole('button', { name: 'Apagar todas' })).toBeFocused();
  await confirmacao.getByRole('button', { name: 'Apagar todas' }).click();
  await expect(ws.getByText('Notas locais: 0')).toBeVisible();
  expect(erros).toEqual([]);
});

test('nota local: processo sigiloso não oferece nota', async ({ ext }) => {
  const { ws, erros } = await abrirNaDemo(ext);
  await ws.locator('.sm-linha').filter({ hasText: 'Sigiloso' }).first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await painel.getByRole('tab', { name: 'Detalhes' }).click();
  await expect(painel.getByRole('heading', { name: 'Dados do processo' })).toBeVisible();
  await expect(painel.getByRole('textbox', { name: /Nota local/ })).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('favoritos: favoritar pelo painel aparece na visão Favoritos; desfavoritar tira', async ({ ext }) => {
  const { p, ws, erros } = await abrirNaDemo(ext);
  const alvo = await processoComum(p);
  await ws.locator('#sm-busca').fill(alvo.protocolo);
  const linha = ws.locator('.sm-linha', { hasText: alvo.protocolo });
  await linha.click();
  const painel = ws.getByRole('complementary', { name: `Processo ${alvo.protocolo}` });
  const estrela = painel.locator('[data-favorito]');
  await expect(estrela).toHaveAttribute('aria-pressed', 'false');
  await expect(estrela).toHaveAccessibleName('Favoritar');
  await expect(linha.getByRole('img', { name: 'Favorito' })).toHaveCount(0);

  await estrela.click();
  await expect(estrela).toHaveAttribute('aria-pressed', 'true');
  await expect(estrela).toHaveAccessibleName('Remover dos favoritos');
  await expect(linha.getByRole('img', { name: 'Favorito' })).toBeVisible();

  // Visão Favoritos (sem "somente leitura") mostra o processo.
  const favoritos = ws.getByRole('navigation').getByRole('button', { name: /Favoritos/ });
  await expect(favoritos).not.toHaveAttribute('title', /somente leitura/);
  await favoritos.click();
  await ws.locator('#sm-busca').fill('');
  const naVisao = ws.locator('.sm-linha', { hasText: alvo.protocolo });
  await expect(naVisao).toHaveCount(1);

  // Tela cheia também tem a estrela; desfavoritar tira o processo da visão.
  await painel.locator('[data-tela-cheia]').click();
  const cheia = ws.getByRole('complementary', { name: `Processo ${alvo.protocolo} em tela cheia` });
  await cheia.getByRole('button', { name: 'Remover dos favoritos' }).click();
  await expect(cheia.getByRole('button', { name: 'Favoritar' })).toHaveAttribute('aria-pressed', 'false');
  await p.keyboard.press('Escape');
  await expect(naVisao).toHaveCount(0);
  expect(erros).toEqual([]);
});

// Fase 2 · C: novos desde a última visita e prévia dos documentos.
type GlobalDemoC = { __seiProMax: { ws: { store: { get(): { processos: Array<{ id: string; grupo: string }>; carga: { estado: string } } }; encerrar(): Promise<void>; mudarPrefs(p: object): void }; fonte: { leiturasDeTrecho(): number } } };
const CHAVE_IDADE = 'seipromax/demonstracao.sei-pro-max|usuario.demo|u:900001/idade';

test('novos desde a última visita: primeira visita sem novos; na segunda, contador, selo, filtro e "marcar todos como vistos"', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido&n=200`);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Visão geral/ }).click();
  const bloco = ws.getByRole('region', { name: 'Novos desde a última visita' });
  await expect(bloco).toContainText('A contagem de novos começa na sua próxima visita');
  await expect(ws.locator('.sm-novo')).toHaveCount(0);

  // Simula uma visita anterior há 2 h que não viu 3 processos recebidos (estado no formato da grade: só ids e instantes).
  await p.waitForFunction(() => (globalThis as unknown as GlobalDemoC).__seiProMax.ws.store.get().carga.estado === 'pronto');
  const novos = await p.evaluate(async (chave) => {
    const { ws: w } = (globalThis as unknown as GlobalDemoC).__seiProMax;
    await w.encerrar();
    const ps = w.store.get().processos;
    const ausentes = ps.filter((x) => x.grupo === 'recebidos').slice(0, 3).map((x) => x.id);
    const agora = Date.now();
    const vistoEm = Object.fromEntries(ps.filter((x) => !ausentes.includes(x.id)).map((x) => [x.id, agora - 3 * 3_600_000]));
    await chrome.storage.local.set({ [chave]: { vistoEm, visitaAtual: agora - 2 * 3_600_000 } });
    return ausentes;
  }, CHAVE_IDADE);
  expect(novos).toHaveLength(3);

  await p.reload();
  await ws.getByRole('navigation').getByRole('button', { name: /Visão geral/ }).click();
  await expect(bloco).toHaveAttribute('data-novos', '3');
  await expect(bloco).toContainText('3 novos desde a última visita');
  const selo = ws.getByRole('navigation').getByRole('button', { name: '3 novos desde a sua visita anterior em Recebidos' });
  await expect(selo).toBeVisible();

  // O selo leva aos Recebidos com o filtro novo:visita: só os 3, cada um com a marca "novo" e a dica.
  await selo.click();
  await expect(ws.locator('#sm-busca')).toHaveValue('novo:visita');
  await expect(ws.locator('.sm-linha')).toHaveCount(3);
  await expect(ws.locator('.sm-linha .sm-novo')).toHaveCount(3);
  await expect(ws.locator('.sm-linha .sm-novo').first()).toHaveAttribute('title', /visita anterior.*mais de 30 min depois da outra/);
  // Lista compacta e quadro também marcam.
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Lista/ }).click();
  await expect(ws.locator('.sm-item .sm-novo')).toHaveCount(3);
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Quadro/ }).click();
  await expect(ws.locator('.sm-cartao .sm-novo')).toHaveCount(3);
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Tabela/ }).click();

  // Coluna opcional "Na caixa".
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('checkbox', { name: 'Na caixa' }).check();
  await ws.getByRole('navigation').getByRole('button', { name: /^Recebidos/ }).click();
  await expect(ws.getByRole('columnheader', { name: /Na caixa/ })).toBeVisible();

  // Marcar todos como vistos zera, e continua zerado depois de recarregar.
  await ws.getByRole('navigation').getByRole('button', { name: /Visão geral/ }).click();
  await bloco.getByRole('button', { name: 'Marcar todos como vistos' }).click();
  await expect(bloco).toHaveAttribute('data-novos', '0');
  await expect(selo).toHaveCount(0);
  await p.waitForFunction(async (chave) => {
    const r = await chrome.storage.local.get(chave);
    const e = r[chave] as { visitaAnterior?: number } | undefined;
    return !!e?.visitaAnterior && Date.now() - e.visitaAnterior < 60_000;
  }, CHAVE_IDADE);
  await p.reload();
  await ws.getByRole('navigation').getByRole('button', { name: /Visão geral/ }).click();
  await expect(bloco).toHaveAttribute('data-novos', '0');
  await expect(ws.locator('.sm-novo')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('prévia do documento: cartão ao parar o mouse e ao focar pelo teclado; trecho só com a preferência ligada', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  const leituras = () => p.evaluate(() => (globalThis as unknown as GlobalDemoC).__seiProMax.fonte.leiturasDeTrecho());

  // Passar o mouse na LINHA do processo não abre nada (abrir registra a visualização no SEI).
  const linha = ws.locator('.sm-linha').filter({ hasNotText: 'Sigiloso' }).first();
  await linha.hover();
  await p.waitForTimeout(900);
  await expect(ws.getByRole('tooltip')).toHaveCount(0);
  await expect(ws.getByRole('list', { name: 'Documentos do processo' })).toHaveCount(0);

  await linha.click();
  const docs = ws.getByRole('list', { name: 'Documentos do processo' });
  const interno = docs.locator('.sm-doc:not(.cancelado)').first();
  await expect(interno).toBeVisible();

  // Mouse parado: cartão com os metadados; sem preferência, nenhuma leitura.
  await interno.hover();
  const cartao = ws.getByRole('tooltip');
  await expect(cartao).toBeVisible();
  await expect(cartao).toContainText('Número SEI');
  await expect(cartao).toContainText('ligue “Prévia do conteúdo ao passar o mouse” em Configurações');
  await expect(interno).toHaveAttribute('aria-describedby', 'sm-previa-doc');
  await p.waitForTimeout(900);
  expect(await leituras()).toBe(0);
  // Sair do item esconde.
  await ws.locator('.sm-painel-cab').first().hover();
  await expect(cartao).toHaveCount(0);

  // Teclado: Tab até o próximo documento mostra o cartão; Esc esconde.
  await interno.click();
  await p.keyboard.press('Tab');
  await expect(cartao).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(cartao).toHaveCount(0);
  expect(await leituras()).toBe(0);

  // Liga a preferência (Configurações) e volta ao processo: o trecho aparece, como texto, uma leitura só.
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('checkbox', { name: 'Prévia do conteúdo ao passar o mouse' }).check();
  await ws.getByRole('navigation').getByRole('button', { name: /^Recebidos/ }).click();
  const html = docs.locator('.sm-doc:not(.cancelado)').first();
  await html.hover();
  await expect(cartao.locator('[data-trecho]')).toContainText('Texto fictício gerado para a demonstração');
  expect(await leituras()).toBe(1);
  await ws.locator('.sm-painel-cab').first().hover();
  await html.hover();
  await expect(cartao.locator('[data-trecho]')).toBeVisible();
  expect(await leituras()).toBe(1);
  expect(erros).toEqual([]);
});

// Integração da Fase 2: atalhos de favoritar (S) e nota local (N), no processo em foco e no aberto.
test('atalhos S e N: favoritar o processo em foco e abrir a nota local dele', async ({ ext }) => {
  const { p, ws, erros } = await abrirNaDemo(ext);
  type G = { __seiProMax: { ws: { store: { get(): { foco: string | null; aberto: string | null; favoritos: Set<string>; porId: Map<string, { sigiloso: boolean }> } } } } };
  const estado = () =>
    p.evaluate(() => {
      const st = (globalThis as unknown as G).__seiProMax.ws.store.get();
      return { foco: st.foco, aberto: st.aberto, favorito: st.foco ? st.favoritos.has(st.foco) : null, sigiloso: st.foco ? !!st.porId.get(st.foco)?.sigiloso : null };
    });
  await ws.locator('#sm-busca').press('ArrowDown');
  // Primeiro processo não sigiloso em foco.
  for (let i = 0; i < 10 && (await estado()).sigiloso !== false; i++) await p.keyboard.press('j');
  const antes = await estado();
  expect(antes.foco).not.toBeNull();
  expect(antes.sigiloso).toBe(false);
  await p.keyboard.press('s');
  await expect.poll(async () => (await estado()).favorito).toBe(!antes.favorito);
  await p.keyboard.press('s');
  await expect.poll(async () => (await estado()).favorito).toBe(antes.favorito);
  // N abre o processo em foco nos Detalhes, com o cursor na nota (abrir é ação explícita, como O).
  await p.keyboard.press('n');
  await expect.poll(async () => (await estado()).aberto).toBe(antes.foco);
  await expect(ws.getByRole('textbox', { name: /Nota local/ })).toBeFocused();
  // Dentro da nota, as letras são texto, não atalho.
  await p.keyboard.type('sn');
  await expect(ws.getByRole('textbox', { name: /Nota local/ })).toHaveValue('sn');
  expect((await estado()).favorito).toBe(antes.favorito);
  expect(erros).toEqual([]);
});

// Entrega 3: atalhos I e P só abrem o formulário e o modo de seleção; nada é gravado nem gerado por tecla.
test('atalhos I e P: incluir documento abre o formulário; P abre a seleção para PDF; nada grava nem gera', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { gerarPdf: (...x: unknown[]) => Promise<unknown> } }; __pdfs: number };
    g.__pdfs = 0;
    const f = g.__seiProMax.fonte;
    const original = f.gerarPdf.bind(f);
    f.gerarPdf = (...x) => {
      g.__pdfs += 1;
      return original(...x);
    };
  });
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  await painel.getByRole('tab', { name: /Tramitações/ }).click();
  await painel.getByRole('tab', { name: /Tramitações/ }).focus();
  await p.keyboard.press('p');
  // P leva à aba Documentos com a seleção aberta.
  await expect(painel.getByRole('region', { name: 'Gerar PDF do processo' })).toBeVisible();
  await expect(painel.getByRole('tab', { name: /Documentos/ })).toHaveAttribute('aria-selected', 'true');
  await painel.getByRole('button', { name: 'Sair da seleção para PDF' }).click();
  // O foco volta a "Selecionar para PDF" (no quadro seguinte): só então a tecla chega ao workspace.
  await expect(painel.getByRole('button', { name: 'Selecionar para PDF' })).toBeFocused();
  await p.keyboard.press('i');
  const dialogo = ws.getByRole('dialog', { name: 'Incluir documento' });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole('textbox', { name: /filtrar/i }).or(dialogo.getByPlaceholder(/filtrar/i)).first()).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  expect((await chamadas(p)).filter((c) => c.tipo !== 'opcoes')).toEqual([]);
  expect(await p.evaluate(() => (globalThis as unknown as { __pdfs: number }).__pdfs)).toBe(0);
  expect(erros).toEqual([]);
});

// Entrega 3 · B
test('incluir documento: do começo ao fim (filtro do tipo, prévia, confirmar) e o documento aparece na aba Documentos', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  const docs = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs.locator('.sm-doc').first()).toBeVisible();
  const n0 = await docs.locator('.sm-doc').count();

  const botaoAcoes = painel.getByRole('button', { name: 'Ações' });
  await botaoAcoes.click();
  await ws.getByRole('menuitem', { name: 'Incluir documento…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Incluir documento' });
  // Sem tipo, nada é pedido ao SEI.
  const filtro = dialogo.getByRole('searchbox', { name: 'Filtrar tipos de documento' });
  await expect(filtro).toBeFocused();
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('alert')).toHaveText('Escolha o tipo do documento na lista.');
  expect((await chamadas(p)).filter((c) => c.tipo === 'incluirDocumento')).toEqual([]);

  // Filtro por digitação; Enter escolhe o primeiro (sem enviar o formulário).
  await filtro.fill('nota tec');
  await expect(dialogo.getByRole('listbox', { name: 'Tipo do documento' }).getByRole('option')).toHaveText(['Nota Técnica']);
  await filtro.press('Enter');
  await expect(dialogo.getByText('Escolhido: Nota Técnica.')).toBeVisible();
  expect((await chamadas(p)).filter((c) => c.tipo === 'incluirDocumento')).toEqual([]);
  await dialogo.getByRole('textbox', { name: /Descrição/ }).fill('Descrição fictícia do teste');
  await dialogo.getByRole('textbox', { name: /Nome na árvore/ }).fill('Anexo E2E');
  // Restrito pede a hipótese legal.
  await dialogo.getByRole('radio', { name: 'Restrito' }).check();
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('alert')).toContainText('hipótese legal');
  await dialogo.getByRole('combobox', { name: 'Hipótese legal' }).selectOption({ label: 'Informação pessoal (fictícia)' });
  await dialogo.getByRole('button', { name: 'Revisar' }).click();

  const tabela = dialogo.getByRole('table', { name: /O que muda/ });
  await expect(tabela.getByRole('row', { name: /Documento/ })).toContainText('Nota Técnica Anexo E2E');
  await expect(tabela.getByRole('row', { name: /Hipótese legal/ })).toContainText('Informação pessoal (fictícia)');
  const confirmar = dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' });
  await expect(confirmar).not.toBeFocused();
  expect((await chamadas(p)).filter((c) => c.tipo === 'incluirDocumento')).toEqual([{ tipo: 'incluirDocumento', aplicar: false }]);
  await confirmar.click();
  await expect(dialogo.getByRole('table', { name: 'O que foi gravado' })).toBeVisible();
  await expect(dialogo.getByRole('status').filter({ hasText: /Nota Técnica \d{7} criado no processo/ })).toBeVisible();
  await expect(dialogo.getByText(/Demonstração: não há editor/)).toBeVisible();
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(botaoAcoes).toBeFocused();

  // O painel relê a árvore: o documento novo aparece na aba Documentos, sem assinatura.
  await expect(docs.locator('.sm-doc')).toHaveCount(n0 + 1);
  await expect(docs.locator('.sm-doc').last()).toContainText('Nota Técnica Anexo E2E');
  expect((await chamadas(p)).filter((c) => c.tipo === 'incluirDocumento')).toEqual([
    { tipo: 'incluirDocumento', aplicar: false },
    { tipo: 'incluirDocumento', aplicar: true },
  ]);
  expect(erros).toEqual([]);
});

// Entrega 3 · B
test('incluir documento: Esc antes de confirmar não cria nada; a paleta abre o mesmo diálogo', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  const docs = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs.locator('.sm-doc').first()).toBeVisible();
  const n0 = await docs.locator('.sm-doc').count();

  await ws.locator('#sm-busca').focus();
  await p.keyboard.press('Control+k');
  const paleta = ws.getByRole('dialog', { name: 'Paleta de comandos' });
  await p.keyboard.type('incluir documento');
  await expect(paleta.getByRole('option', { name: /Incluir documento…/ })).toBeVisible();
  await p.keyboard.press('Enter');
  const dialogo = ws.getByRole('dialog', { name: 'Incluir documento' });
  await dialogo.getByRole('listbox', { name: 'Tipo do documento' }).selectOption({ label: 'Despacho' });
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await p.waitForTimeout(800);
  expect((await chamadas(p)).filter((c) => c.aplicar)).toEqual([]);
  await expect(docs.locator('.sm-doc')).toHaveCount(n0);
  expect(erros).toEqual([]);
});

// Entrega 3 · C: candidatas do envio como botões; mover cartão no quadro abre a ação preenchida (sem gravar).
test('ações: enviar com sigla ambígua oferece as candidatas; escolher troca a sigla e a prévia sai sem erro', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const alvo = await escolher(p, 'aberto');
  const { painel } = await abrirProcesso(ws, alvo.protocolo);
  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menuitem', { name: 'Enviar processo…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Enviar processo' });
  const unidades = dialogo.getByRole('textbox', { name: 'Unidades de destino (siglas)' });
  await unidades.fill('DEMO-GAB, DEMO-CG');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  // A mensagem continua; as candidatas vêm como botões.
  await expect(dialogo.getByRole('alert')).toContainText(/corresponde a 3 unidades/);
  const grupo = dialogo.getByRole('group', { name: /Unidades que correspondem a “DEMO-CG”/ });
  await expect(grupo.getByRole('button')).toHaveCount(3);
  await grupo.getByRole('button', { name: /Usar DEMO-CGP/ }).click();
  // Só troca a sigla no formulário: nada enviado, o erro some, o foco volta ao campo.
  await expect(unidades).toHaveValue('DEMO-GAB, DEMO-CGP');
  await expect(unidades).toBeFocused();
  await expect(dialogo.getByRole('alert')).toHaveCount(0);
  await expect(dialogo.getByRole('status').filter({ hasText: 'Unidade trocada por DEMO-CGP' })).toBeVisible();
  expect(await chamadas(p)).toEqual([{ tipo: 'enviar', aplicar: false }]);
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('table', { name: /O que muda/ })).toContainText('DEMO-CGP');
  await expect(dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toBeVisible();
  // Sem confirmar: Esc fecha e nada foi gravado.
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  expect((await chamadas(p)).filter((c) => c.aplicar)).toEqual([]);
  expect(erros).toEqual([]);
});

/** Quadro por marcador; um cartão móvel da coluna "Sem marcador" (processo com a ação Marcador) e uma coluna de marcador. */
async function quadroPorMarcador(p: Pagina, ws: ReturnType<typeof workspace>) {
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Quadro/ }).click();
  await ws.getByRole('button', { name: /^Colunas:/ }).click();
  await ws.getByRole('menuitemradio', { name: 'Marcador' }).click();
  await expect(ws.locator('#sm-quadro-dica')).toContainText('Nada é gravado sem a sua confirmação');
  const id = await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { base: { detalhes: Map<string, { acoes: Record<string, boolean> }> } } } };
    const raiz = document.querySelector('#sei-pro-max-host')!.shadowRoot!;
    const sem = [...raiz.querySelectorAll('.sm-coluna')].find((c) => c.getAttribute('aria-label')!.startsWith('Sem marcador'))!;
    const ids = [...sem.querySelectorAll<HTMLElement>('.sm-cartao[draggable="true"]')].map((c) => c.dataset.cartao!);
    return ids.find((i) => g.__seiProMax.fonte.base.detalhes.get(i)?.acoes.marcador)!;
  });
  expect(id).toBeTruthy();
  const destino = ws.locator('.sm-coluna').filter({ hasNot: ws.locator('[data-cartao="' + id + '"]') }).filter({ hasNotText: /^Sem marcador/ }).first();
  const nome = (await destino.locator('.sm-coluna-cab > span').first().textContent())!.trim();
  const cartao = ws.locator(`[data-cartao="${id}"]`);
  const protocolo = (await cartao.locator('.protocolo').textContent())!.trim();
  return { id, cartao, destino, nome, protocolo };
}

/**
 * Arrasta com os eventos de arrasto despachados no cartão e na coluna. O `dragTo` do Playwright rola o quadro entre
 * apertar e mover o mouse, e o Chromium pode começar o arrasto noutro cartão (o que passou a estar sob o ponteiro).
 */
async function arrastar(p: Pagina, cartao: ReturnType<Pagina['locator']>, destino: ReturnType<Pagina['locator']>) {
  const dt = await p.evaluateHandle(() => new DataTransfer());
  await cartao.dispatchEvent('dragstart', { dataTransfer: dt });
  await destino.dispatchEvent('dragenter', { dataTransfer: dt });
  await destino.dispatchEvent('dragover', { dataTransfer: dt });
  await destino.dispatchEvent('drop', { dataTransfer: dt });
  await cartao.dispatchEvent('dragend', { dataTransfer: dt });
}

test('quadro: arrastar um cartão para outra coluna de marcador abre "Marcador" preenchido; Esc não grava nada', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const { cartao, destino, nome, protocolo } = await quadroPorMarcador(p, ws);
  await arrastar(p, cartao, destino);
  const dialogo = ws.getByRole('dialog', { name: 'Marcador' });
  await expect(dialogo).toBeVisible();
  // O diálogo é do processo do cartão arrastado.
  await expect(dialogo.locator('.sm-dialogo-cab')).toContainText(protocolo);
  await expect(dialogo.getByText(`Aberto pelo quadro para adicionar o marcador “${nome}”`)).toBeVisible();
  const seletor = dialogo.getByRole('combobox', { name: 'Marcador' });
  await expect(seletor.locator('option:checked')).toHaveText(nome);
  // A cor do marcador escolhido aparece junto do seletor.
  await expect(dialogo.locator('.sm-marcador-escolhido')).toHaveAttribute('data-cor', /\w+/);
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  // Só a lista de apoio foi lida: nenhuma prévia, nenhuma gravação.
  expect((await chamadas(p)).filter((c) => c.tipo !== 'opcoes')).toEqual([]);
  expect(await p.evaluate(() => (globalThis as unknown as { __seiProMax: { ws: { store: { get(): { acao: unknown } } } } }).__seiProMax.ws.store.get().acao)).toBeNull();
  await expect(cartao).toBeVisible();
  expect(erros).toEqual([]);
});

test('quadro: mover pede a árvore; se outro processo for aberto antes de ela chegar, o pedido cai e nenhum diálogo abre', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const { id, cartao, destino } = await quadroPorMarcador(p, ws);
  // Segura a leitura da árvore deste processo até o teste liberar.
  await p.evaluate((alvo) => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { detalhe: (x: { id: string }, s?: AbortSignal) => Promise<unknown> } }; __liberar?: () => void };
    const f = g.__seiProMax.fonte;
    const original = f.detalhe.bind(f);
    // Segura só a primeira leitura: abrir outro processo tira o do cartão do painel, e a reabertura lê de novo.
    let segurar = true;
    f.detalhe = (x, s) => {
      if (x.id !== alvo || !segurar) return original(x, s);
      segurar = false;
      return new Promise<void>((r) => (g.__liberar = r)).then(() => original(x, s));
    };
  }, id);
  await arrastar(p, cartao, destino);
  await expect(ws.getByText('Abrindo o processo para conferir as ações')).toBeVisible();
  await expect.poll(() => p.evaluate(() => typeof (globalThis as unknown as { __liberar?: unknown }).__liberar)).toBe('function');
  await p.evaluate((alvo) => {
    const g = globalThis as unknown as { __seiProMax: { ws: { abrir(id: string): void; store: { get(): { processos: Array<{ id: string; sigiloso: boolean }> } } } } };
    const outro = g.__seiProMax.ws.store.get().processos.find((x) => x.id !== alvo && !x.sigiloso)!;
    g.__seiProMax.ws.abrir(outro.id);
  }, id);
  await expect(ws.getByText('Mover cancelado: outro processo foi aberto ou o painel foi fechado')).toBeVisible();
  await p.evaluate(() => (globalThis as unknown as { __liberar: () => void }).__liberar());
  // Nem agora, nem ao reabrir o processo do cartão: o pedido caiu.
  await p.evaluate((alvo) => (globalThis as unknown as { __seiProMax: { ws: { abrir(id: string): void } } }).__seiProMax.ws.abrir(alvo), id);
  await expect(ws.locator(`.sm-painel [data-doc]`).first()).toBeVisible();
  await expect(ws.getByRole('dialog')).toHaveCount(0);
  expect((await chamadas(p)).filter((c) => c.tipo !== 'opcoes')).toEqual([]);
  expect(erros).toEqual([]);
});

test('quadro: mover para "Sem responsável" marca "Remover atribuição" sem esperar a lista de pessoas', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  // A lista de pessoas nunca chega: o preenchimento de "remover" não depende dela.
  await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { opcoesAcao: (x: unknown, lista: string, s?: AbortSignal) => Promise<unknown> } } };
    const f = g.__seiProMax.fonte;
    const original = f.opcoesAcao.bind(f);
    f.opcoesAcao = (x, lista, s) => (lista === 'usuarios' ? new Promise(() => {}) : original(x, lista, s));
  });
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Quadro/ }).click();
  await ws.getByRole('button', { name: /^Colunas:/ }).click();
  await ws.getByRole('menuitemradio', { name: 'Responsável' }).click();
  const id = await p.evaluate(() => {
    const g = globalThis as unknown as { __seiProMax: { fonte: { base: { detalhes: Map<string, { acoes: Record<string, boolean> }> } } } };
    const raiz = document.querySelector('#sei-pro-max-host')!.shadowRoot!;
    const colunas = [...raiz.querySelectorAll('.sm-coluna')].filter((c) => !c.getAttribute('aria-label')!.startsWith('Sem responsável'));
    const ids = colunas.flatMap((c) => [...c.querySelectorAll<HTMLElement>('.sm-cartao[draggable="true"]')].map((x) => x.dataset.cartao!));
    return ids.find((i) => g.__seiProMax.fonte.base.detalhes.get(i)?.acoes.atribuir)!;
  });
  expect(id).toBeTruthy();
  const cartao = ws.locator(`[data-cartao="${id}"]`);
  await cartao.focus();
  await p.keyboard.press('Shift+F10');
  const menu = ws.getByRole('menu', { name: /^Mover .* para$/ });
  await menu.getByRole('menuitem', { name: /^Sem responsável\. Abre “Atribuir” para remover a atribuição/ }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Atribuir' });
  await expect(dialogo.getByText('Aberto pelo quadro para remover a atribuição')).toBeVisible();
  await expect(dialogo.getByRole('checkbox', { name: 'Remover atribuição' })).toBeChecked();
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  expect((await chamadas(p)).filter((c) => c.tipo !== 'opcoes')).toEqual([]);
  expect(erros).toEqual([]);
});

test('quadro: "Mover para…" pelo teclado abre a mesma ação preenchida; colunas por tipo não aceitam mover', async ({ ext }) => {
  const { p, ws, erros } = await abrirDemoComEspiao(ext);
  const { cartao, nome } = await quadroPorMarcador(p, ws);
  await cartao.focus();
  await p.keyboard.press('Shift+F10');
  const menu = ws.getByRole('menu', { name: /^Mover .* para$/ });
  await expect(menu).toBeVisible();
  const item = menu.getByRole('menuitem', { name: new RegExp(`^${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\. Abre “Marcador”`) });
  await expect(item).toHaveAttribute('aria-label', /Nada é gravado antes de você revisar e confirmar/);
  // Setas até o item e Enter.
  for (let i = 0; i < 40 && !(await item.evaluate((el) => el === (el.getRootNode() as ShadowRoot).activeElement)); i++) await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  const dialogo = ws.getByRole('dialog', { name: 'Marcador' });
  await expect(dialogo.getByRole('combobox', { name: 'Marcador' }).locator('option:checked')).toHaveText(nome);
  await p.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await expect(cartao).toBeFocused();
  expect((await chamadas(p)).filter((c) => c.tipo !== 'opcoes')).toEqual([]);

  // Colunas por tipo: dica diz que arrastar não muda nada e o cartão não tem "Mover para…".
  await ws.getByRole('button', { name: /^Colunas:/ }).click();
  await ws.getByRole('menuitemradio', { name: 'Tipo' }).click();
  await expect(ws.locator('#sm-quadro-dica')).toContainText('arrastar não muda nada');
  await expect(ws.locator('[data-mover]')).toHaveCount(0);
  expect(erros).toEqual([]);
});


// ---------------------------------------------------------------------------------------------------------------------
// Entrega 3 · A: PDF do processo (documentos escolhidos).
type GlobalDemoPdf = { __seiProMax: { fonte: { pdfsGerados(): number } } };

test('PDF do processo (demonstração): selecionar, gerar só no clique, baixar; tela cheia e paleta abrem o modo', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const erros: string[] = [];
  p.on('pageerror', (e) => erros.push(e.name));
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  const gerados = () => p.evaluate(() => (globalThis as unknown as GlobalDemoPdf).__seiProMax.fonte.pdfsGerados());
  await ws.locator('.sm-linha').filter({ hasNotText: 'Sigiloso' }).first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const lista = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(lista.locator('.sm-doc').first()).toBeVisible();

  await painel.getByRole('button', { name: 'Selecionar para PDF' }).click();
  const barra = painel.getByRole('region', { name: 'Gerar PDF do processo' });
  const gerar = barra.getByRole('button', { name: /^Gerar PDF/ });
  await expect(gerar).toHaveText('Gerar PDF (0)');
  await expect(gerar).toBeDisabled();
  // Todos / Nenhum: só os que podem ir para o PDF (cancelados ficam desabilitados).
  await barra.getByRole('button', { name: 'Todos' }).click();
  const habilitadas = await lista.getByRole('checkbox', { disabled: false }).count();
  expect(habilitadas).toBeGreaterThan(1);
  await expect(gerar).toHaveText(`Gerar PDF (${habilitadas})`);
  await barra.getByRole('button', { name: 'Nenhum' }).click();
  await expect(gerar).toHaveText('Gerar PDF (0)');
  const caixas = lista.getByRole('checkbox', { disabled: false });
  await caixas.nth(0).check();
  await caixas.nth(1).check();
  await expect(gerar).toHaveText('Gerar PDF (2)');
  await p.waitForTimeout(200);
  expect(await gerados(), 'marcar não gera nada').toBe(0);

  await gerar.click();
  const baixar = barra.getByRole('link', { name: 'Baixar PDF' });
  await expect(baixar).toBeVisible();
  await expect(barra).toContainText('PDF pronto: 2 documentos.');
  await expect(baixar).toBeFocused();
  await expect(baixar).toHaveAttribute('href', /^blob:chrome-extension:\/\//);
  await expect(baixar).toHaveAttribute('download', /^SEI-.*\.pdf$/);
  await expect(barra.getByRole('link', { name: 'Abrir em nova aba' })).toHaveAttribute('target', '_blank');
  expect(await gerados()).toBe(1);
  const [download] = await Promise.all([p.waitForEvent('download'), baixar.click()]);
  expect(download.suggestedFilename()).toMatch(/^SEI-.*\.pdf$/);

  // Mudar a seleção descarta o resultado (o link some).
  await caixas.nth(2).check();
  await expect(baixar).toHaveCount(0);
  await expect(gerar).toHaveText('Gerar PDF (3)');

  // Tela cheia: a mesma seleção, na árvore.
  await painel.getByRole('button', { name: /Tela cheia do processo/ }).click();
  const cheia = ws.getByRole('complementary', { name: /em tela cheia$/ });
  await expect(cheia.getByRole('region', { name: 'Gerar PDF do processo' }).getByRole('button', { name: /^Gerar PDF/ })).toHaveText('Gerar PDF (3)');
  await cheia.getByRole('button', { name: 'Sair da seleção para PDF' }).click();
  await expect(cheia.getByRole('region', { name: 'Gerar PDF do processo' })).toHaveCount(0);
  await expect(cheia.getByRole('button', { name: 'Selecionar para PDF' })).toBeFocused();

  // Paleta: só abre o modo (nada é gerado) e leva o foco à barra.
  await p.keyboard.press('Control+k');
  await p.keyboard.type('gerar pdf');
  await p.keyboard.press('Enter');
  const barraCheia = cheia.getByRole('region', { name: 'Gerar PDF do processo' });
  await expect(barraCheia).toBeVisible();
  await expect(barraCheia.getByRole('button', { name: 'Todos' })).toBeFocused();
  await expect(barraCheia.getByRole('button', { name: /^Gerar PDF/ })).toHaveText('Gerar PDF (0)');
  expect(await gerados()).toBe(1);
  expect(erros).toEqual([]);
});

test('PDF do processo (demonstração): cancelar durante a geração; sigiloso não oferece', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  // Sem "?rapido": a geração fictícia leva ~1 s, tempo de cancelar.
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html`);
  const ws = workspace(p);
  const gerados = () => p.evaluate(() => (globalThis as unknown as GlobalDemoPdf).__seiProMax.fonte.pdfsGerados());
  await ws.locator('.sm-linha').filter({ hasNotText: 'Sigiloso' }).first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const lista = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(lista.locator('.sm-doc').first()).toBeVisible();
  await painel.getByRole('button', { name: 'Selecionar para PDF' }).click();
  const barra = painel.getByRole('region', { name: 'Gerar PDF do processo' });
  await lista.getByRole('checkbox', { disabled: false }).first().check();
  await barra.getByRole('button', { name: 'Gerar PDF (1)' }).click();
  await expect(barra.getByText('Gerando o PDF no SEI…')).toBeVisible();
  await expect(barra.getByRole('button', { name: 'Gerar PDF (1)' })).toBeDisabled();
  await expect(lista.getByRole('checkbox').first()).toBeDisabled();
  await barra.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(barra.getByRole('status').filter({ hasText: 'cancelada' })).toBeVisible();
  await expect(barra.getByRole('button', { name: 'Gerar PDF (1)' })).toBeEnabled();
  await p.waitForTimeout(1500);
  await expect(barra.getByRole('link', { name: 'Baixar PDF' })).toHaveCount(0);
  expect(await gerados(), 'cancelado: nenhum PDF').toBe(0);

  // Processo sigiloso: nem botão nem entrada na paleta.
  await ws.locator('.sm-linha').filter({ hasText: 'Sigiloso' }).first().click();
  await expect(ws.getByRole('complementary', { name: /^Processo / }).getByText('Processo sigiloso', { exact: true }).first()).toBeVisible();
  await expect(ws.getByRole('button', { name: 'Selecionar para PDF' })).toHaveCount(0);
  await p.keyboard.press('Control+k');
  await p.keyboard.type('gerar pdf');
  await expect(ws.getByRole('dialog').getByRole('option', { name: /Gerar PDF do processo/ })).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Roteiro de teste no SEI 5 nas Configurações

test('roteiro de teste: marcar passos, o diagnóstico leva só número e marca, continua depois de recarregar, limpar', async ({ ext }) => {
  const { p, ws, erros } = await abrirNaDemo(ext);
  const configuracoes = () => ws.getByRole('navigation').getByRole('button', { name: 'Configurações' }).click();
  await configuracoes();
  const secao = ws.getByRole('region', { name: 'Roteiro de teste no SEI 5' });
  await secao.getByText('Mostrar os 17 passos').click();
  const passo = (n: number) => secao.locator(`fieldset[data-passo="${n}"]`);
  await expect(secao.locator('fieldset')).toHaveCount(17);
  await expect(passo(1).locator('legend')).toHaveText('1. Lista e novos');
  await passo(1).getByRole('radio', { name: 'Certo' }).check();
  await passo(3).getByRole('radio', { name: 'Errado' }).check();
  await passo(8).getByRole('radio', { name: 'Não fiz' }).check();
  await expect(secao.getByText('3 de 17 passos marcados')).toBeVisible();

  await ws.getByRole('button', { name: 'Ver o texto' }).click();
  const texto = ws.getByLabel('Texto do diagnóstico');
  await expect(texto).toContainText('## Roteiro de teste (docs/ROTEIRO-SEI5.md)\ncerto 1; errado 3; não fiz 8; sem marca 2, 4–7, 9–17');

  // Recarregar: as marcações voltam e a lista já vem aberta.
  await p.reload();
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await configuracoes();
  await expect(passo(3).getByRole('radio', { name: 'Errado' })).toBeChecked();
  await expect(passo(1).getByRole('radio', { name: 'Certo' })).toBeChecked();

  await secao.getByRole('button', { name: 'Limpar marcações' }).click();
  await expect(secao.getByText('Mostrar os 17 passos')).toBeVisible();
  await expect(passo(1).getByRole('radio', { name: 'Certo' })).not.toBeChecked();
  expect(erros).toEqual([]);
});

test('paleta e ajuda recebem o foco junto com a abertura: tecla digitada em seguida não aciona o botão de antes', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.locator('.sm-linha').first()).toBeVisible();
  await ws.getByRole('navigation').getByRole('button', { name: /Gerados/ }).focus();
  // Sem esperar quadro de tela: só o tempo de o próximo evento (a tecla seguinte) chegar.
  const papelEmFoco = (abrir: 'abrirPaleta' | 'abrirAjuda') =>
    p.evaluate(async (abrir) => {
      const { ws } = (globalThis as unknown as { __seiProMax: { ws: Record<string, (v: boolean) => void> } }).__seiProMax;
      ws[abrir]!(true);
      await new Promise<void>((r) => {
        const c = new MessageChannel();
        c.port1.onmessage = () => r();
        c.port2.postMessage(0);
      });
      const papel = document.querySelector('#sei-pro-max-host')!.shadowRoot!.activeElement?.getAttribute('role');
      ws[abrir]!(false);
      return papel;
    }, abrir);
  expect(await papelEmFoco('abrirPaleta')).toBe('combobox');
  expect(await papelEmFoco('abrirAjuda')).toBe('dialog');
});

test('modo Lista: especificação em destaque, número e tipo embaixo; no Acompanhamento especial, o grupo e a observação', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await ws.getByRole('group', { name: 'Modo de exibição' }).getByRole('button', { name: /Lista/ }).click();
  const comEspecificacao = await p.evaluate(() => {
    const { processos } = (globalThis as unknown as { __seiProMax: { ws: { store: { get: () => { processos: Array<{ id: string; protocolo: string; tipo: string; especificacao: string; sigiloso: boolean }> } } } } }).__seiProMax.ws.store.get();
    return Object.fromEntries(processos.filter((x) => !x.sigiloso && x.especificacao).map((x) => [`sm-p-${x.id}`, x]));
  });
  const ids = await ws.locator('.sm-item').evaluateAll((els) => els.map((e) => e.id));
  const id = ids.find((x) => comEspecificacao[x])!;
  const item = ws.locator(`.sm-item[id="${id}"]`);
  await expect(item.locator('.l1 .destaque')).toHaveText(comEspecificacao[id]!.especificacao);
  await expect(item.locator('.l2 .protocolo')).toHaveText(comEspecificacao[id]!.protocolo);
  await expect(item.locator('.l2 .tipo')).toHaveText(comEspecificacao[id]!.tipo);
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/lista-recebidos.png` });

  await ws.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ }).click();
  const comGrupo = ws.locator('.sm-item', { has: p.locator('.destaque', { hasText: 'Contratos estratégicos' }) }).first();
  await expect(comGrupo.locator('.l1 .destaque')).toContainText('Contratos estratégicos');
  await expect(comGrupo.locator('.l2 .assunto')).not.toBeEmpty();
  await expect(comGrupo.locator('.l2 .protocolo')).toHaveText(/\d/);
  if (process.env.CAPTURAS) {
    await p.screenshot({ path: `${process.env.CAPTURAS}/lista-acomp.png` });
    await comGrupo.click();
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${process.env.CAPTURAS}/lista-acomp-painel.png` });
  }
});

test('modo Tabela: destaque na especificação, no acompanhamento (na visão dele) ou, sem essas colunas, no número', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  const linha = ws.locator('.sm-linha').first();
  await expect(linha.locator('.destaque')).toHaveCount(1);
  await expect(linha.locator('.protocolo')).not.toHaveClass(/destaque/);
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/tabela-recebidos.png` });

  await ws.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ }).click();
  await expect(linha.locator('.destaque')).toHaveCount(1);
  await expect(linha.locator('.destaque')).toHaveClass(/acompanhamento/);
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/tabela-acomp.png` });

  await ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ }).first().click();
  await p.evaluate(() => {
    const { ws } = (globalThis as unknown as { __seiProMax: { ws: { mudarPrefs: (x: unknown) => void } } }).__seiProMax;
    ws.mudarPrefs({ colunas: ['tipo', 'responsavel'] });
  });
  await expect(linha.locator('.destaque')).toHaveCount(1);
  await expect(linha.locator('.protocolo')).toHaveClass(/destaque/);
});

test('Ctrl+K sempre abre a paleta: várias vezes seguidas, sem nada focado e com a lista de um select aberta; o foco volta a quem o tinha', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.locator('.sm-linha').first()).toBeVisible();
  const paleta = ws.getByRole('dialog', { name: 'Paleta de comandos' });
  const semFoco = () => p.evaluate(() => (document.activeElement as HTMLElement | null)?.shadowRoot?.activeElement ?? null).then((e) => e === null);

  // Página recém-aberta, nada focado: abrir e fechar três vezes, por Esc e pelo próprio Ctrl+K.
  expect(await semFoco()).toBe(true);
  for (const fechar of ['Escape', 'Control+k', 'Escape']) {
    await p.keyboard.press('Control+k');
    await expect(paleta).toBeVisible();
    await expect(paleta.getByRole('combobox')).toBeFocused();
    await p.keyboard.press(fechar);
    await expect(paleta).toHaveCount(0);
  }
  // Os atalhos de letra também valem sem foco.
  await p.keyboard.press('?');
  await expect(ws.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible();
  await p.keyboard.press('Escape');

  // Foco devolvido.
  const gerados = ws.getByRole('navigation').getByRole('button', { name: /^Gerados/ });
  await gerados.focus();
  await p.keyboard.press('Control+k');
  await expect(paleta).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(gerados).toBeFocused();

  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('combobox', { name: 'Visão inicial' }).click();
  await p.keyboard.press('Control+k');
  await expect(paleta).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(paleta).toHaveCount(0);

  // Diálogo de ação aberto e foco perdido (clique no véu): Esc não fecha o painel que está por baixo.
  await ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ }).first().click();
  await ws.locator('.sm-linha').nth(2).click();
  await ws.getByRole('button', { name: 'Ações', exact: true }).click();
  await ws.getByRole('menuitem', { name: 'Anotação…' }).click();
  const acao = ws.getByRole('dialog', { name: 'Anotação' });
  await expect(acao).toBeVisible();
  await p.mouse.click(5, 895);
  await p.keyboard.press('Escape');
  await expect(ws.getByRole('complementary', { name: /^Processo / })).toBeVisible();
});

test('topo: a caixa que filtra a lista mostra a própria tecla; o Ctrl+K fica no botão da busca global', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.locator('.sm-linha').first()).toBeVisible();
  await expect(ws.locator('.sm-busca kbd')).toHaveText(['/']);
  const global = ws.getByRole('button', { name: 'Busca global' });
  await expect(global.locator('kbd')).toHaveText(['Ctrl', 'K']);
  await p.keyboard.press('/');
  await expect(ws.locator('#sm-busca')).toBeFocused();
  await global.click();
  await expect(ws.getByRole('dialog', { name: 'Paleta de comandos' })).toBeVisible();
  await p.keyboard.press('Escape');

  // Estreitando a janela, o botão encolhe e nada sai da barra.
  for (const width of [1440, 1100, 760, 600]) {
    await p.setViewportSize({ width, height: 900 });
    await expect(global).toBeVisible();
    expect(await ws.locator('.sm-topo').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('exportar a lista: a planilha traz o que está filtrado, na ordem da tela; também pela paleta; some fora das listas', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  const botao = ws.getByRole('button', { name: /^Exportar a lista para planilha/ });
  await expect(botao).toBeEnabled();
  await ws.locator('#sm-busca').fill('contrato');
  await expect(ws.locator('.sm-cabecalho-lista .resumo')).toContainText(' de ');
  const quantos = await ws.locator('.sm-cabecalho-lista .resumo').innerText();
  const primeiro = await ws.locator('.sm-linha .protocolo').first().innerText();
  const [arquivo] = await Promise.all([p.waitForEvent('download'), botao.click()]);
  expect(arquivo.suggestedFilename()).toMatch(/^sei-recebidos-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const aviso = ws.locator('.sm-aviso[role="status"]');
  await expect(aviso).toContainText('Planilha salva:');
  // Exportados + sigilosos = o que a tela diz que está filtrado.
  const n = (t: string | undefined) => Number((t ?? '0').replace(/\D/g, ''));
  const texto = await aviso.innerText();
  expect(n(/salva: ([\d.]+)/.exec(texto)?.[1]) + n(/sigilo: ([\d]+)/.exec(texto)?.[1])).toBe(n(/^[\d.]+/.exec(quantos)?.[0]));
  const { abrirPacote } = await import('../../src/dominio/ooxml/pacote');
  const { lerPlanilha } = await import('../../src/dominio/ooxml/xlsx');
  const bytes = new Uint8Array(readFileSync((await arquivo.path())!));
  const aba = await (await lerPlanilha(await abrirPacote(bytes))).lerAba(0);
  expect(aba.linhas[0]!.celulas[0]!.texto).toBe('Processo');
  expect(aba.linhas[1]!.celulas[0]!.texto).toBe(primeiro);
  if (process.env.CAPTURAS) {
    await arquivo.saveAs(`${process.env.CAPTURAS}/exportada.xlsx`);
    await p.screenshot({ path: `${process.env.CAPTURAS}/exportar.png` });
  }

  await p.keyboard.press('Control+k');
  await p.keyboard.type('planilha');
  const [outro] = await Promise.all([p.waitForEvent('download'), ws.getByRole('option', { name: /Exportar a lista para planilha/ }).click()]);
  expect(outro.suggestedFilename()).toBe(arquivo.suggestedFilename());

  await ws.locator('#sm-busca').fill('nada-com-este-texto');
  await expect(botao).toBeDisabled();
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await expect(botao).toHaveCount(0);
});
