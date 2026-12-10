/**
 * Sessão do SEI encerrada no meio do uso e troca de unidade, contra o SEI falso (ver o cabeçalho de
 * `scripts/servidor-sei-falso.mjs`: o redirecionamento para o login e a outra unidade são variações sintéticas).
 */
import { PORTA } from '../../playwright.config';
import { CONTROLE, expect, test, workspace } from './apoio';

const BASE = `http://127.0.0.1:${PORTA}`;
interface Registro {
  escritas: Array<{ acao: string }>;
  negadas: Array<{ metodo: string; acao: string }>;
}
const registro = async () => (await (await fetch(`${BASE}/__sei-falso/escritas`)).json()) as Registro;
const sessao = (encerrada: boolean) => fetch(`${BASE}/__sei-falso/sessao?encerrada=${encerrada ? 1 : 0}`, { method: 'POST' });
const zerar = () => fetch(`${BASE}/__sei-falso/zerar`, { method: 'POST' });

test.beforeEach(zerar);
test.afterEach(zerar);

test('sessão encerrada antes de confirmar uma ação: nada é gravado, o diálogo diz o que houve e manda conferir; o aviso da sessão aparece', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await expect(painel.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc').first()).toBeVisible();

  // Prévia feita com a sessão viva...
  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menu', { name: /Ações no processo/ }).getByRole('menuitem', { name: 'Anotação…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Anotação' });
  await dialogo.getByRole('textbox', { name: 'Anotação da unidade' }).fill('Anotação fictícia');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  const confirmar = dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' });
  await expect(confirmar).toBeEnabled();

  // ...e a sessão cai antes da confirmação: o SEI recusa tudo, nada é gravado.
  await sessao(true);
  await confirmar.click();
  await expect(dialogo).toContainText('Sua sessão do SEI terminou');
  // Um redirecionamento para o login não prova que o POST não gravou (o SEI pode ter gravado e só a página seguinte
  // ter caído no login): a mensagem continua a de conferir no SEI.
  await expect(dialogo).toContainText('confira o processo no SEI antes de tentar de novo');
  const r = await registro();
  expect(r.escritas).toEqual([]);
  expect(r.negadas.length).toBeGreaterThan(0);
  await expect(ws.getByRole('alert').filter({ hasText: 'Sua sessão do SEI terminou. Nada foi perdido' })).toBeVisible();
});

test('sessão encerrada: documento, outro processo e lista do SEI avisam, sem repetir pedidos; "Voltar e entrar" leva ao login e o workspace volta depois', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const docs = painel.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc');
  await expect(docs.first()).toBeVisible();
  await sessao(true);

  // Documento: o SEI responde com a tela de login; ela não aparece dentro do painel, e o aviso da sessão sim.
  const alerta = ws.getByRole('alert').filter({ hasText: 'Sua sessão do SEI terminou. Nada foi perdido' });
  await expect(alerta).toHaveCount(0);
  await docs.first().click();
  await expect(painel.getByText('Sessão do SEI encerrada')).toBeVisible();
  await expect(painel.locator('iframe')).toHaveCount(0);
  await expect(alerta).toBeVisible();

  // Outro processo e uma lista do SEI: o aviso da sessão, um pedido cada (nada repetido, nada paginado).
  const antes = (await registro()).negadas.length;
  await ws.getByRole('row').filter({ hasText: '99906.713-630.000032/2025-82' }).click();
  await expect(painel.getByText('Sua sessão do SEI terminou. Volte à interface original e entre de novo.')).toBeVisible();
  await ws.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ }).click();
  await expect(ws.getByText('Não foi possível ler a lista')).toBeVisible();
  await p.waitForTimeout(500);
  expect((await registro()).negadas.slice(antes)).toEqual([
    { metodo: 'GET', acao: 'procedimento_trabalhar' },
    { metodo: 'GET', acao: 'acompanhamento_listar' },
  ]);
  expect((await registro()).escritas).toEqual([]);

  await alerta.getByRole('button', { name: 'Voltar e entrar' }).click();
  await p.waitForURL(/\/sip\/login\.php/);
  await expect(p.locator('#login-sei-falso')).toBeVisible();

  // Entrou de novo: o workspace volta no Controle, sem o aviso.
  await sessao(false);
  await p.goto(CONTROLE);
  await expect(workspace(p).getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toBeVisible();
  await expect(workspace(p).getByText('Sua sessão do SEI terminou')).toHaveCount(0);
});

test('troca de unidade: o botão leva à tela nativa sem lembrar a interface original; na outra unidade, a lista e os "novos" são os dela', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  let ws = workspace(p);
  const cartao = () => workspace(p).locator('.sm-unidade');
  await expect(cartao()).toContainText('TESTE');
  await expect(cartao()).toContainText('Unidade de Teste 1');
  await expect(ws.getByRole('row').filter({ hasText: '001.00000003/2026-62' })).toBeVisible();

  // O botão sai do workspace e usa o link nativo do SEI (a tela de troca não tem captura: o SEI falso não a tem).
  const troca = p.waitForRequest(/acao=infra_trocar_unidade/);
  await ws.getByRole('button', { name: 'Trocar de unidade (interface original do SEI)' }).click();
  await troca;
  await p.waitForLoadState();
  expect(await p.evaluate(() => localStorage.getItem('sei_pro_max_original'))).toBeNull();

  // Escolhida a outra unidade, o SEI volta ao Controle dela: o workspace abre sozinho, com a unidade e a lista dela.
  await p.goto(CONTROLE.replace('infra_unidade_atual=110000001', 'infra_unidade_atual=110000002'));
  ws = workspace(p);
  await expect(cartao()).toContainText('TESTE2');
  await expect(cartao()).toContainText('Unidade de Teste 2');
  await expect(ws.getByRole('row').filter({ hasText: '99992.000099/2026-01' })).toBeVisible();
  await expect(ws.getByRole('row').filter({ hasText: '001.00000003/2026-62' })).toHaveCount(0);
  await expect(ws.getByRole('row').filter({ hasText: '99991.000052/2023-22' })).toHaveCount(0);

  // "Novos desde a última visita": um registro por unidade, cada um com os processos dela.
  await p.waitForTimeout(2_000); // o registro é gravado com atraso (agrupa as mudanças)
  const demo = await ext.contexto.newPage();
  await demo.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
  const idade = (await demo.evaluate(async () => {
    const tudo = await chrome.storage.local.get(null);
    return Object.fromEntries(Object.entries(tudo).filter(([k]) => k.endsWith('/idade') && k.includes('sei.exemplo.gov.br')));
  })) as Record<string, { vistoEm: Record<string, number> }>;
  const chaves = Object.keys(idade).sort();
  expect(chaves.map((k) => /\|u:(\d+)\/idade$/.exec(k)?.[1])).toEqual(['110000001', '110000002']);
  const [u1, u2] = chaves.map((k) => Object.keys(idade[k]!.vistoEm));
  expect(u1).toContain('154676');
  expect(u1).not.toContain('912825');
  expect(u2).toContain('912825');
  expect(u2).not.toContain('154676');
  await demo.close();

  // De volta à primeira unidade.
  await p.goto(CONTROLE);
  await expect(cartao()).toContainText('Unidade de Teste 1');
  await expect(workspace(p).getByRole('row').filter({ hasText: '001.00000003/2026-62' })).toBeVisible();
});
