/** Página de demonstração (dados fictícios), aberta como página da própria extensão. */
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
