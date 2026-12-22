/** Movimento, dicas e controles no tema (`src/ui/movimento.ts`, `src/ui/estilos/movimento.css`), na demonstração. */
import { expect, semAnimacao, test, workspace } from './apoio';

type Pagina = import('@playwright/test').Page;

async function abrir(p: Pagina, id: string) {
  await p.goto(`chrome-extension://${id}/html/area-trabalho-demo.html?rapido`);
  const ws = workspace(p);
  await expect(ws.getByRole('row').nth(3)).toBeVisible();
  return ws;
}
const filhosDaCamada = (p: Pagina) => p.evaluate(() => document.getElementById('sei-pro-max-host')!.shadowRoot!.querySelector('.sm-camada')!.childElementCount);

test('select no tema: Esc fecha só a lista, letras não disparam atalhos, a escolha vale e a tela não rola', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const ws = await abrir(p, ext.id);
  await ws.getByRole('row').nth(3).click();
  await ws.getByRole('button', { name: 'Ações', exact: true }).click();
  await ws.getByRole('menuitem', { name: 'Marcador…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Marcador' });
  const marcador = dialogo.getByRole('combobox', { name: 'Marcador' });
  const aberta = () => marcador.evaluate((e) => e.matches(':open'));

  await marcador.click();
  expect(await aberta()).toBe(true);
  expect(await marcador.evaluate((e) => getComputedStyle(e).appearance)).toBe('base-select');
  await p.keyboard.press('Escape');
  await expect.poll(aberta).toBe(false);
  await expect(dialogo).toBeVisible();

  await marcador.click();
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await expect(marcador).not.toHaveValue('');
  await expect(dialogo.locator('.sm-marcador-escolhido')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(ws.getByRole('dialog')).toHaveCount(0);

  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  const visao = ws.getByRole('combobox', { name: 'Visão inicial' });
  await visao.click();
  await p.keyboard.press('g'); // "g": primeira letra de Gerados; "2" é o atalho da lista compacta
  await p.keyboard.press('2');
  await p.keyboard.press('?'); // atalho da ajuda
  await expect(ws.getByRole('dialog')).toHaveCount(0);
  await expect(ws.getByRole('radiogroup', { name: /Modo/ }).getByRole('radio', { name: 'Tabela' })).toHaveAttribute('aria-checked', 'true');
  expect(await ws.evaluate((e) => e.scrollTop)).toBe(0);
  expect((await ws.locator('.sm-topo').boundingBox())!.y).toBe(0);
});

test('dica no tema: aparece no lugar da do navegador e devolve o `title`; menus e diálogos saem sem deixar cópia', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const ws = await abrir(p, ext.id);
  const paleta = ws.getByRole('button', { name: /Paleta de comandos/ });
  const titulo = await paleta.getAttribute('title');
  await paleta.hover();
  await expect(ws.locator('.sm-dica')).toHaveAttribute('data-texto', titulo!);
  await expect(paleta).not.toHaveAttribute('title');
  await ws.locator('.sm-topo .sm-logo').hover();
  await expect(ws.locator('.sm-dica')).toHaveCount(0);
  await expect(paleta).toHaveAttribute('title', titulo!);

  await paleta.click();
  await expect(ws.getByRole('dialog')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(ws.getByRole('dialog')).toHaveCount(0);
  await ws.getByRole('button', { name: 'Agrupar' }).click();
  await expect(ws.getByRole('menu')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(ws.getByRole('menu')).toHaveCount(0);
  await expect.poll(() => filhosDaCamada(p)).toBe(0);
});

test('movimento reduzido: nada se anima e tudo continua funcionando', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const ws = await abrir(p, ext.id);
  await p.evaluate(() => {
    const w = globalThis as unknown as { animacoes: number };
    w.animacoes = 0;
    const original = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      w.animacoes += 1;
      return original.apply(this, a);
    };
    document.getElementById('sei-pro-max-host')!.shadowRoot!.addEventListener('animationstart', () => (w.animacoes += 1), true);
    document.getElementById('sei-pro-max-host')!.shadowRoot!.addEventListener('transitionstart', () => (w.animacoes += 1), true);
  });
  await ws.getByRole('row').nth(3).click();
  await ws.getByRole('tab', { name: /Tramitações/ }).click();
  await ws.getByRole('button', { name: 'Agrupar' }).click();
  await p.keyboard.press('Escape');
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('checkbox', { name: 'Tipo' }).click();
  await p.waitForTimeout(300);
  expect(await p.evaluate(() => (globalThis as unknown as { animacoes: number }).animacoes)).toBe(0);
  await semAnimacao(p);
});

test('indicador da aba desliza e o painel entra; a rolagem segue o tema', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const ws = await abrir(p, ext.id);
  await ws.getByRole('row').nth(3).click();
  await expect(ws.getByRole('tab', { name: /Tramitações/ })).toBeVisible();
  await semAnimacao(p);
  await p.evaluate(() => {
    const w = globalThis as unknown as { pseudos: string[] };
    w.pseudos = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function (q, o) {
      w.pseudos.push(`${this.className}${typeof o === 'object' ? (o.pseudoElement ?? '') : ''}`);
      return original.call(this, q, o);
    };
  });
  await ws.getByRole('tab', { name: /Tramitações/ }).click();
  await expect.poll(() => p.evaluate(() => (globalThis as unknown as { pseudos: string[] }).pseudos)).toEqual(expect.arrayContaining(['sm-aba::after', 'sm-painel-corpo']));
  const cor = await ws.locator('.sm-lista').evaluate((e) => getComputedStyle(e, '::-webkit-scrollbar-thumb').backgroundColor);
  expect(cor).toBe('rgb(180, 185, 197)');
});
