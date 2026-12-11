/**
 * Autoteste de leitura (Configurações → Roteiro de teste) com a extensão real contra o SEI falso: as mesmas leituras
 * que roda num SEI real, nenhuma escrita no SEI, e o que fez no navegador (estrela, nota) desfeito.
 */
import { PORTA } from '../../playwright.config';
import { CONTROLE, expect, test, workspace } from './apoio';

const BASE = `http://127.0.0.1:${PORTA}`;
const registro = async () => (await (await fetch(`${BASE}/__sei-falso/escritas`)).json()) as { escritas: unknown[] };
const zerar = () => fetch(`${BASE}/__sei-falso/zerar`, { method: 'POST' });

test.beforeEach(zerar);
test.afterEach(zerar);

test('autoteste de leitura: confere o processo aberto no painel, não grava nada no SEI e marca os passos automáticos', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const navegar = (nome: RegExp) => ws.getByRole('navigation').getByRole('button', { name: nome }).click();

  // Sem processo aberto: o processo fica pendente, com a explicação.
  await navegar(/Configurações/);
  const auto = ws.locator('.sm-autoteste');
  await auto.getByRole('button', { name: 'Testar a leitura' }).click();
  await expect(auto.locator('li[data-conferencia="previa"]')).toHaveAttribute('data-resultado', 'pendente');
  await expect(auto.locator('li[data-conferencia="processo"]')).toContainText('Abra o processo de teste no painel');
  await expect(auto.locator('li[data-conferencia="caixa"]')).toHaveAttribute('data-resultado', 'certo');

  // Com o processo de teste aberto no painel.
  await navegar(/Recebidos/);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await expect(ws.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc').first()).toBeVisible();
  const pedidos: string[] = [];
  p.on('request', (r) => {
    const acao = /[?&]acao=([a-z_]+)/.exec(r.url())?.[1];
    if (acao) pedidos.push(`${r.method()} ${acao}`);
  });
  await navegar(/Configurações/);
  await auto.getByRole('button', { name: 'Testar de novo' }).click();
  await expect(auto.locator('li[data-conferencia="previa"]')).not.toHaveAttribute('data-resultado', 'pendente', { timeout: 30_000 });
  await expect(auto.getByRole('button', { name: 'Testar de novo' })).toBeEnabled();

  const resultados = Object.fromEntries(
    await auto.locator('li[data-conferencia]').evaluateAll((lis) => lis.map((li) => [li.getAttribute('data-conferencia'), li.getAttribute('data-resultado')])),
  ) as Record<string, string>;
  // A primeira visita a este SEI no perfil de teste: "novos" fica pendente; o resto, certo.
  expect(resultados).toEqual({
    usuario: 'certo',
    unidade: 'certo',
    caixa: 'certo',
    links: 'certo',
    novos: 'pendente',
    processo: 'certo',
    documentos: 'certo',
    acoes: 'certo',
    tramitacoes: 'certo',
    detalhes: 'certo',
    favorito: 'certo',
    historico: 'certo',
    nota: 'certo',
    previa: 'certo',
  });

  // Nada gravado no SEI; só leituras (a árvore já estava lida: não é relida).
  expect((await registro()).escritas).toEqual([]);
  expect(pedidos.every((x) => x.startsWith('GET '))).toBe(true);
  expect(pedidos.filter((x) => x === 'GET procedimento_trabalhar')).toHaveLength(0);

  // Roteiro: passos 2, 4 e 5 marcados certo (o 1 espera a segunda visita).
  await expect(ws.locator('[data-passo="2"] input[type="radio"]').first()).toBeChecked();
  await expect(ws.locator('[data-passo="4"] input[type="radio"]').first()).toBeChecked();
  await expect(ws.locator('[data-passo="5"] input[type="radio"]').first()).toBeChecked();
  for (const n of [1, 3, 6, 7]) await expect(ws.locator(`[data-passo="${n}"] input:checked`)).toHaveCount(0);

  // Estrela e nota desfeitas.
  await navegar(/Favoritos/);
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toHaveCount(0);

  // O diagnóstico leva o resultado, sem o número do processo.
  await navegar(/Configurações/);
  await ws.getByRole('button', { name: 'Ver o texto' }).click();
  const pre = ws.getByLabel('Texto do diagnóstico');
  await expect(pre).toContainText('## Autoteste de leitura (nesta aba)');
  await expect(pre).toContainText('passo 2: processo certo, documentos certo, acoes certo, tramitacoes certo, detalhes certo');
  await expect(pre).not.toContainText('012.00000178/2025-23');
});
