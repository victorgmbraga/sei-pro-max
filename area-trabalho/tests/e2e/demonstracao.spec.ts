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
