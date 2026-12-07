/**
 * A extensão de verdade (dist/) no Chromium contra o SEI falso (telas reais anonimizadas do SEI 4.1).
 * O que isto NÃO prova: comportamento de um SEI real (paginação, sessões, permissões, SEI 5). Ver docs/COMPATIBILITY.md.
 */
import { CONTROLE, CONTROLE_SEI5, HOST, botaoAlternar, definirOpcao, expect, test, workspace } from './apoio';

test('desligada por padrão: nada muda na tela do SEI', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  await expect(p.locator('#tblProcessosRecebidos')).toBeVisible();
  await p.waitForTimeout(1500);
  await expect(botaoAlternar(p)).toHaveCount(0);
  await expect(p.locator('#sei-modern-host')).toHaveCount(0);
  await p.keyboard.press('Alt+Shift+M');
  await expect(p.locator('#sei-modern-host')).toHaveCount(0);
});

test('liga, lista a caixa real, alterna com a interface original', async ({ ext }) => {
  await definirOpcao(ext.sw, true);
  const p = await ext.contexto.newPage();
  const externos: string[] = [];
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (!['chrome-extension:', 'data:', 'blob:'].includes(u.protocol) && u.hostname !== HOST) externos.push(u.hostname);
  });
  await p.goto(CONTROLE);
  await expect(botaoAlternar(p)).toBeVisible();

  await botaoAlternar(p).click();
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  await expect(p.locator('body')).toHaveJSProperty('inert', true);
  // Linhas vindas da tabela nativa (fixture): o número do processo aparece como o SEI o mostra.
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toBeVisible();
  await expect(ws.getByRole('navigation').getByText('TESTE', { exact: true })).toBeVisible();

  // Busca instantânea com operadores.
  await ws.locator('#sm-busca').fill('dilação');
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toBeVisible();
  await expect(ws.getByRole('row').filter({ hasText: '99991.000052/2023-22' })).toHaveCount(0);
  await ws.locator('#sm-busca').fill('');

  // Volta para a interface original pelo atalho e de novo para o workspace, sem recarregar.
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeHidden();
  await expect(p.locator('body')).toHaveJSProperty('inert', false);
  await expect(p.locator('#tblProcessosRecebidos')).toBeVisible();
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeVisible();

  // Botão "Interface original".
  await ws.getByRole('button', { name: /Interface original/ }).click();
  await expect(ws).toBeHidden();

  expect(externos, 'nenhuma requisição para fora do SEI').toEqual([]);
});

test('abre processo: documentos da árvore, leitor isolado, tramitações', async ({ ext }) => {
  await definirOpcao(ext.sw, true);
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  await botaoAlternar(p).click();
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();

  const docs = ws.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs.locator('.sm-doc').first()).toBeVisible();
  const n = await docs.locator('.sm-doc').count();
  expect(n).toBeGreaterThan(1);

  // Primeiro documento não cancelado com visualização: quadro do SEI com sandbox (sem scripts).
  await docs.locator('.sm-doc:not(.cancelado)').first().click();
  const quadro = ws.locator('.sm-leitor iframe');
  await expect(quadro).toBeVisible();
  const sandbox = await quadro.getAttribute('sandbox');
  expect(sandbox, 'documento gerado no SEI vai em quadro com sandbox').not.toBeNull();
  expect(sandbox).not.toContain('allow-scripts');
  const corpo = p.frameLocator('#sei-modern-host .sm-leitor iframe');
  await expect(corpo.locator('#titulo-documento-ficticio')).toBeVisible();
  // O script do documento NÃO rodou (o SEI falso põe um <script> que trocaria o título).
  expect(await quadro.evaluate((f: HTMLIFrameElement) => f.contentDocument?.title)).toMatch(/^Documento /);

  // Tramitações (histórico resumido do SEI).
  await ws.getByRole('tab', { name: /Tramitações/ }).click();
  await expect(ws.locator('.sm-linha-tempo li').first()).toBeVisible();

  // Detalhes: ações de escrita ficam na interface original.
  await ws.getByRole('tab', { name: /Detalhes/ }).click();
  await expect(ws.getByText(/ações de escrita são feitas na interface original/)).toBeVisible();
});

test('processo sigiloso: o painel não lê a árvore e manda para o SEI', async ({ ext }) => {
  await definirOpcao(ext.sw, true);
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  await botaoAlternar(p).click();
  const ws = workspace(p);
  const leituras: string[] = [];
  p.on('request', (r) => {
    if (/acao=procedimento_(trabalhar|visualizar)/.test(r.url())) leituras.push(r.url());
  });
  await ws.getByRole('row').filter({ hasText: '034.00000265/2026-31' }).click();
  await expect(ws.getByText(/sigiloso/i).first()).toBeVisible();
  await expect(ws.getByRole('button', { name: /Abrir no SEI/ }).first()).toBeVisible();
  await p.waitForTimeout(500);
  expect(leituras).toEqual([]);
});

test('desligar a opção com o workspace aberto devolve a tela original', async ({ ext }) => {
  await definirOpcao(ext.sw, true);
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  await botaoAlternar(p).click();
  await expect(workspace(p)).toBeVisible();
  await definirOpcao(ext.sw, false);
  await expect(p.locator('#sei-modern-host')).toHaveCount(0);
  await expect(botaoAlternar(p)).toHaveCount(0);
  await expect(p.locator('body')).toHaveJSProperty('inert', false);
});

test('SEI 5 (tela real anonimizada do Controle): lista e alterna', async ({ ext }) => {
  await definirOpcao(ext.sw, true);
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE_SEI5);
  await expect(botaoAlternar(p)).toBeVisible();
  await botaoAlternar(p).click();
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  const linhas = ws.getByRole('row').filter({ has: p.locator('.protocolo') });
  await expect(linhas.first()).toBeVisible();
  // Mesmos processos que a tabela nativa do SEI 5 mostra.
  const nativos = await p.locator('#tblProcessosRecebidos tr[id^="P"], #tblProcessosGerados tr[id^="P"]').count();
  expect(nativos).toBeGreaterThan(0);
  await ws.getByRole('navigation').getByRole('button', { name: /Gerados/ }).click();
  await expect(linhas.first()).toBeVisible();
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeHidden();
});
