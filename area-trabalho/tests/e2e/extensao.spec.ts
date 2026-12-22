/**
 * A extensão de verdade (dist/) no Chromium contra o SEI falso (telas reais anonimizadas do SEI 4.1 e 5).
 * O que isto NÃO prova: comportamento de um SEI real (paginação, sessões, permissões). Ver docs/COMPATIBILITY.md.
 */
import { PORTA } from '../../playwright.config';
import { CONTROLE, CONTROLE_SEI5, HOST, botaoAlternar, expect, test, workspace } from './apoio';

test('sempre ativo: abre sozinho no Controle de Processos e lista a caixa real', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const externos: string[] = [];
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (!['chrome-extension:', 'data:', 'blob:'].includes(u.protocol) && u.hostname !== HOST) externos.push(u.hostname);
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  // O botão flutuante existe, mas fica escondido enquanto o workspace cobre a tela.
  await expect(botaoAlternar(p)).toHaveCount(1);
  await expect(botaoAlternar(p)).toBeHidden();
  await expect(p.locator('body')).toHaveJSProperty('inert', true);
  // Linhas vindas da tabela nativa (fixture): o número do processo aparece como o SEI o mostra.
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toBeVisible();
  await expect(ws.getByRole('navigation').getByText('TESTE', { exact: true })).toBeVisible();

  // Busca instantânea com operadores.
  await ws.locator('#sm-busca').fill('dilação');
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toBeVisible();
  await expect(ws.getByRole('row').filter({ hasText: '99991.000052/2023-22' })).toHaveCount(0);
  await ws.locator('#sm-busca').fill('');

  // Ícone da aba: o do SEI Pro Max enquanto o workspace está aberto; o do SEI na interface original.
  const iconesDaAba = () =>
    p.evaluate(() => Array.from(document.querySelectorAll('link[rel]')).filter((l) => l.getAttribute('rel')!.toLowerCase().split(/\s+/).includes('icon')).map((l) => l.id || l.getAttribute('href')));
  expect(await iconesDaAba()).toEqual(['sei-pro-max-favicon']);

  // Volta para a interface original pelo atalho e de novo para o workspace, sem recarregar.
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeHidden();
  expect(await iconesDaAba()).not.toContain('sei-pro-max-favicon');
  expect((await iconesDaAba()).length).toBeGreaterThan(0);
  await expect(p.locator('body')).toHaveJSProperty('inert', false);
  await expect(p.locator('#tblProcessosRecebidos')).toBeVisible();
  await expect(botaoAlternar(p)).toBeVisible();
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeVisible();
  expect(await iconesDaAba()).toEqual(['sei-pro-max-favicon']);

  expect(externos, 'nenhuma requisição para fora do SEI').toEqual([]);
});

type RegistroAcompanhamento = { paginacoes: Array<{ pagina: number }>; paginaLembrada: number; escritas: unknown[] };

test('Acompanhamento especial lista todas as páginas da tela do SEI, só quando pedido, e devolve o SEI à página dele', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as RegistroAcompanhamento;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  const p = await ext.contexto.newPage();
  const leituras: Array<{ metodo: string; url: string }> = [];
  p.on('request', (r) => {
    if (r.url().includes('acao=acompanhamento_listar')) leituras.push({ metodo: r.method(), url: r.url() });
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const item = ws.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ });
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  // A linha da caixa não diz se o processo está em acompanhamento especial: sem número antes de ler a tela do SEI.
  await expect(item).not.toContainText(/\d/);
  expect(leituras, 'nada lido sem o usuário pedir').toEqual([]);

  await item.click();
  // O processo em dois acompanhamentos aparece uma vez, com os dois grupos e a observação (coluna desta visão).
  const linha = ws.getByRole('row').filter({ hasText: '00000.000001/0000-00' });
  await expect(linha).toHaveCount(1);
  await expect(linha).toContainText('Grupo 01, Grupo 02 · Observação 01');
  await expect(ws.getByRole('columnheader', { name: 'Acompanhamento' })).toBeVisible();
  await expect(item).toContainText('678');
  // Terminou: 1 GET do menu + 13 POSTs das outras páginas + o POST que devolve o SEI à página em que estava (a 1ª).
  await expect.poll(async () => (await registro()).paginacoes.length).toBe(14);
  const r = await registro();
  expect(r.paginacoes.slice(0, -1).map((x) => x.pagina).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  expect(r.paginacoes.at(-1)!.pagina).toBe(0);
  expect(r.paginaLembrada).toBe(0);
  expect(r.escritas).toEqual([]);
  expect(leituras.map((l) => l.metodo)).toEqual(['GET', ...Array<string>(14).fill('POST')]);
  for (const l of leituras) {
    const u = new URL(l.url);
    expect(u.host).toBe(`${HOST}:${PORTA}`);
    expect(u.searchParams.get('infra_hash')).toMatch(/^0{64}$/); // links e formulário que o próprio SEI entregou
  }
  await expect(ws.getByText(/O SEI informa/)).toHaveCount(0);
  await expect(ws.getByText(/Lendo as demais páginas/)).toHaveCount(0);
  // Processos da última página (captura real) e de uma página do meio (sintética) estão na lista.
  for (const numero of ['00099.000099/0000-00', '00007.000001/0000-00']) {
    await ws.locator('#sm-busca').fill(numero);
    await expect(ws.getByRole('row').filter({ hasText: numero })).toHaveCount(1);
  }
  await ws.locator('#sm-busca').fill('');
  await expect(ws).toBeVisible(); // continua no workspace
});

test('Acompanhamento especial: página que falha deixa a lista incompleta, com aviso, "Ler de novo" e "Ver todos no SEI"', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as RegistroAcompanhamento;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  await fetch(`${base}/__sei-falso/acompanhamento?falhar=6`, { method: 'POST' });
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ }).click();
  const aviso = ws.getByRole('status').filter({ hasText: 'O SEI informa 678 acompanhamentos; aqui estão' });
  await expect(aviso).toContainText('A leitura de uma das páginas falhou.');
  // Parou na falha e ainda devolveu o SEI à página em que estava.
  const r = await registro();
  expect(r.paginacoes.at(-1)!.pagina).toBe(0);
  expect(r.paginaLembrada).toBe(0);
  expect(r.paginacoes.length).toBeLessThan(14);

  // Ler de novo, já sem a falha: lista completa, sem aviso.
  await fetch(`${base}/__sei-falso/acompanhamento?falhar=-1`, { method: 'POST' });
  await aviso.getByRole('button', { name: 'Ler de novo' }).click();
  await expect(aviso).toHaveCount(0);
  await expect.poll(async () => (await registro()).paginaLembrada).toBe(0);

  // De novo com falha, para conferir o "Ver todos no SEI": a tela do SEI, pelo link do menu, em outra aba.
  // (Lista completa fica guardada nesta página: a nova leitura é numa página nova.)
  await fetch(`${base}/__sei-falso/acompanhamento?falhar=2`, { method: 'POST' });
  const p2 = await ext.contexto.newPage();
  await p2.goto(CONTROLE);
  const ws2 = workspace(p2);
  await ws2.getByRole('navigation').getByRole('button', { name: /Acompanhamento especial/ }).click();
  const aviso2 = ws2.getByRole('status').filter({ hasText: 'A leitura de uma das páginas falhou.' });
  await expect(aviso2).toBeVisible();
  const [aba] = await Promise.all([ext.contexto.waitForEvent('page'), aviso2.getByRole('link', { name: 'Ver todos no SEI' }).click()]);
  await aba.waitForLoadState();
  expect(aba.url()).toContain('acao=acompanhamento_listar');
  expect(new URL(aba.url()).searchParams.get('infra_hash')).toMatch(/^0{64}$/);
  await expect(aviso2, 'o workspace continua na outra aba').toBeVisible();
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
});

type RegistroBlocos = { paginacoesBlocos: Array<{ pagina: number; campos: string[] }>; blocoLembrado: number; escritas: unknown[] };

test('Blocos de assinatura: lista todas as páginas da tela do SEI, filtra, e o número abre o bloco no SEI pelo link dele', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as RegistroBlocos;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  // O SEI estava na 3ª página da lista (a pessoa paginou lá antes): no fim, volta a ela.
  await fetch(`${base}/sei/controlador.php?acao=bloco_assinatura_listar`, { method: 'POST', body: 'hdnInfraPaginaAtual=2', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const p = await ext.contexto.newPage();
  const leituras: Array<{ metodo: string; url: string }> = [];
  p.on('request', (r) => {
    if (r.url().includes('acao=bloco_assinatura_listar')) leituras.push({ metodo: r.method(), url: r.url() });
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const item = ws.getByRole('navigation').getByRole('button', { name: /Blocos de assinatura/ });
  await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
  await expect(item).not.toContainText(/\d/);
  expect(leituras, 'nada lido sem o usuário pedir').toEqual([]);

  await item.click();
  await expect(ws.getByRole('heading', { level: 1, name: 'Blocos de assinatura' })).toBeVisible();
  await expect(item).toContainText('311');
  await expect(ws.getByText('311 blocos', { exact: true })).toBeVisible();
  // 1 GET do menu + 6 POSTs das outras páginas + o POST que devolve o SEI à página em que estava.
  await expect.poll(async () => (await registro()).paginacoesBlocos.length).toBe(1 + 7); // o POST da preparação + os da leitura
  const r = await registro();
  r.paginacoesBlocos.shift();
  expect(r.paginacoesBlocos.slice(0, -1).map((x) => x.pagina).sort((a, b) => a - b)).toEqual([0, 1, 3, 4, 5, 6]);
  expect(r.paginacoesBlocos.at(-1)!.pagina).toBe(2);
  expect(r.blocoLembrado).toBe(2);
  expect(r.escritas).toEqual([]);
  for (const x of r.paginacoesBlocos) expect(x.campos.some((c) => c.startsWith('chkInfraItem'))).toBe(false); // nenhuma linha marcada
  expect(leituras.map((l) => l.metodo)).toEqual(['GET', ...Array<string>(7).fill('POST')]);
  for (const l of leituras) expect(new URL(l.url).searchParams.get('infra_hash')).toMatch(/^0{64}$/);
  await expect(ws.getByText(/Lendo as demais páginas/)).toHaveCount(0);
  await expect(ws.getByText(/O SEI informa/)).toHaveCount(0);

  // Filtro de estado (contagens da lista inteira) e busca de texto.
  const estados = ws.getByRole('group', { name: 'Estado do bloco' });
  await estados.getByRole('button', { name: /^Recebido/ }).click();
  await expect(estados.getByRole('button', { name: /^Recebido/ })).toHaveAttribute('aria-pressed', 'true');
  const linhas = ws.locator('.sm-blocos tbody tr');
  const n = await linhas.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) await expect(linhas.nth(i)).toContainText('Recebido');
  await estados.getByRole('button', { name: /^Recebido/ }).click();
  await ws.locator('#sm-blocos-busca').fill('1115829'); // 1º bloco da 1ª página (captura real)
  await expect(linhas).toHaveCount(1);
  // A última página (captura real) também está na lista.
  await ws.locator('#sm-blocos-busca').fill('815551');
  await expect(linhas).toHaveCount(1);

  // A seta lê os documentos do bloco (um GET do link do número, só agora) e os mostra na linha.
  const docsLidos: string[] = [];
  p.on('request', (q) => {
    if (q.url().includes('acao=rel_bloco_protocolo_listar') && !q.isNavigationRequest()) docsLidos.push(`${q.method()} ${q.url()}`);
  });
  expect(docsLidos).toEqual([]);
  await linhas.first().getByRole('button', { name: 'Documentos do bloco 815551' }).click();
  const docs = ws.getByRole('table', { name: 'Documentos do bloco 815551' });
  await expect(docs.getByRole('row')).toHaveCount(6); // cabeçalho + 5 documentos (captura real)
  await expect(docs.getByRole('row').nth(1)).toContainText('49081154');
  await expect(docs.getByRole('row').nth(1)).toContainText('Assinaturas 04');
  expect(docsLidos).toHaveLength(1);
  expect(docsLidos[0]).toMatch(/^GET .*id_bloco=815551&.*infra_hash=0{64}/);
  // O processo do documento abre no painel (sem sair da área de trabalho).
  await docs.getByRole('row').nth(1).getByRole('button', { name: '00000.000001/0000-00' }).click();
  await expect(ws.getByRole('complementary', { name: 'Processo 00000.000001/0000-00' })).toBeVisible();
  await expect(ws).toBeVisible();
  expect((await registro()).escritas).toEqual([]);

  // O número abre a relação de documentos do bloco no SEI, pelo link que a tela do SEI entregou, em outra aba.
  const emOutraAba = async (link: import('@playwright/test').Locator) => {
    const [aba] = await Promise.all([ext.contexto.waitForEvent('page'), link.click()]);
    await aba.waitForLoadState();
    const url = new URL(aba.url());
    await aba.close();
    return url;
  };
  const u = await emOutraAba(linhas.first().getByRole('link', { name: '815551', exact: true }));
  expect(u.searchParams.get('acao')).toBe('rel_bloco_protocolo_listar');
  expect((await emOutraAba(ws.getByRole('link', { name: 'Assinar no SEI' }))).href).toBe(u.href);
  const menu = await emOutraAba(ws.locator('.sm-blocos > .topo').getByRole('link', { name: 'Abrir no SEI' }));
  expect(menu.searchParams.get('acao')).toBe('bloco_assinatura_listar');
  await expect(ws, 'o workspace continua aberto').toBeVisible();
  expect(u.searchParams.get('id_bloco')).toBe('815551');
  expect(u.searchParams.get('infra_hash')).toMatch(/^0{64}$/);
  expect((await registro()).escritas).toEqual([]);
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
});

test('Blocos de assinatura: página que falha deixa a lista incompleta, com aviso e "Ler de novo"', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as RegistroBlocos;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  await fetch(`${base}/__sei-falso/blocos?falhar=4`, { method: 'POST' });
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Blocos de assinatura/ }).click();
  const aviso = ws.getByRole('status').filter({ hasText: 'O SEI informa 311 blocos; aqui estão' });
  await expect(aviso).toContainText('A leitura de uma das páginas falhou.');
  expect((await registro()).blocoLembrado).toBe(0);
  await fetch(`${base}/__sei-falso/blocos?falhar=-1`, { method: 'POST' });
  await aviso.getByRole('button', { name: 'Ler de novo' }).click();
  await expect(aviso).toHaveCount(0);
  await expect(ws.getByText('311 blocos', { exact: true })).toBeVisible();
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
});

test('Blocos de reunião e internos: cada um lê a sua tela do SEI; a seta mostra os processos do bloco', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as RegistroBlocos;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  const p = await ext.contexto.newPage();
  const lidas: string[] = [];
  p.on('request', (q) => {
    const acao = new URL(q.url()).searchParams.get('acao') ?? '';
    if (/^(bloco_\w+_listar|rel_bloco_protocolo_listar)$/.test(acao) && !q.isNavigationRequest()) lidas.push(`${q.method()} ${acao} ${new URL(q.url()).searchParams.get('acao_origem') ?? ''}`.trim());
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const nav = ws.getByRole('navigation');

  await nav.getByRole('button', { name: /Blocos de reunião/ }).click();
  await expect(ws.getByRole('heading', { level: 1, name: 'Blocos de reunião' })).toBeVisible();
  await expect(ws.getByText('26 blocos', { exact: true })).toBeVisible();
  await expect(nav.getByRole('button', { name: /Blocos de reunião/ })).toContainText('26');
  expect(lidas).toEqual(['GET bloco_reuniao_listar']); // uma página só: nenhum POST
  await ws.locator('#sm-blocos-busca').fill('1045879');
  const linhas = ws.locator('.sm-blocos tbody tr');
  await expect(linhas).toHaveCount(1);
  await linhas.first().getByRole('button', { name: 'Processos do bloco 1045879' }).click();
  const procs = ws.getByRole('table', { name: 'Processos do bloco 1045879' });
  await expect(procs.getByRole('row')).toHaveCount(2); // cabeçalho + 1 processo (captura real)
  await expect(procs.getByRole('columnheader')).toHaveText(['Seq.', 'Processo', 'Tipo', 'Anotações']);
  expect(lidas.at(-1)).toBe('GET rel_bloco_protocolo_listar bloco_reuniao_listar');
  await procs.getByRole('button', { name: '00000-00000002/0000-00' }).click();
  await expect(ws.getByRole('complementary', { name: 'Processo 00000-00000002/0000-00' })).toBeVisible();

  // Internos: a captura real da unidade veio vazia.
  await nav.getByRole('button', { name: /Blocos internos/ }).click();
  await expect(ws.getByRole('heading', { level: 1, name: 'Blocos internos' })).toBeVisible();
  await expect(ws.getByText('Nenhum bloco', { exact: true })).toBeVisible();
  expect(lidas.at(-1)).toBe('GET bloco_interno_listar');
  expect((await registro()).escritas).toEqual([]);
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
});

test('"Interface original" fica lembrada até reabrir o workspace', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('button', { name: /Interface original/ }).click();
  await expect(ws).toBeHidden();
  await expect(p.locator('#tblProcessosRecebidos')).toBeVisible();

  // Recarregar o Controle mantém a interface original; o botão continua lá para voltar.
  await p.reload();
  await expect(botaoAlternar(p)).toBeVisible();
  await p.waitForTimeout(800);
  await expect(workspace(p)).toHaveCount(0);

  // Reabrir pelo botão desfaz a escolha: no próximo Controle o workspace abre sozinho de novo.
  await botaoAlternar(p).click();
  await expect(workspace(p)).toBeVisible();
  await p.reload();
  await expect(workspace(p)).toBeVisible();
});

test('abre processo: documentos da árvore, leitor isolado, tramitações', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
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
  const corpo = p.frameLocator('#sei-pro-max-host .sm-leitor iframe');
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

test('planilha .xlsx: aberta no painel só quando pedida, um GET do link do SEI, sem rede por fora', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const baixados: string[] = [];
  const externos: string[] = [];
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (u.searchParams.get('acao') === 'documento_download_anexo') baixados.push(`${r.method()} ${u.searchParams.get('id_anexo')} ${u.searchParams.get('infra_hash')}`);
    if (!['chrome-extension:', 'data:', 'blob:'].includes(u.protocol) && u.hostname !== HOST) externos.push(u.hostname);
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  // Na captura, um anexo sem visualização no SEI (ícone de .zip): o painel não baixa sozinho.
  await ws.locator('.sm-doc[data-doc="160172"]').click();
  const leitor = ws.locator('.sm-leitor');
  await expect(leitor.getByRole('link', { name: 'Abrir ou baixar pelo SEI' })).toHaveAttribute('href', /id_anexo=26976/);
  expect(baixados).toEqual([]);
  await leitor.getByRole('button', { name: 'Abrir no painel' }).click();
  await expect(leitor.getByRole('cell', { name: 'Orçamento fictício 2026' })).toBeVisible();
  await expect(leitor.getByRole('cell', { name: '-R$ 1.500,00' })).toBeVisible();
  await expect(leitor.getByText('1 linha oculta na planilha.')).toBeVisible();
  await expect(leitor.getByText('1 aba oculta na planilha.')).toBeVisible();
  await leitor.getByRole('tab', { name: 'Orçamento' }).press('ArrowRight');
  await expect(leitor.getByRole('tab', { name: 'Muitas linhas' })).toBeFocused();
  await expect(leitor.getByRole('cell', { name: 'Linha 1', exact: true })).toBeVisible();
  await expect(leitor.getByText(/só o começo da aba \(até a linha 5\.000\)/)).toBeVisible();
  const linhas = leitor.locator('tbody tr');
  const antes = await linhas.count();
  expect(antes).toBeLessThan(5000);
  await leitor.getByRole('button', { name: /^Mostrar mais/ }).click();
  await expect.poll(() => linhas.count()).toBeGreaterThan(antes);
  expect(baixados).toEqual([`GET 26976 ${'0'.repeat(64)}`]);
  expect(externos).toEqual([]);
});

for (const tipo of ['docx', 'odt'])
  test(`documento .${tipo}: texto, lista, tabela, imagem e cabeçalho no painel; tema escuro pelo botão da lua`, async ({ ext }) => {
    const base = `http://127.0.0.1:${PORTA}`;
    const p = await ext.contexto.newPage();
    const externos: string[] = [];
    p.on('request', (r) => {
      const u = new URL(r.url());
      if (!['chrome-extension:', 'data:', 'blob:'].includes(u.protocol) && u.hostname !== HOST) externos.push(u.hostname);
    });
    await p.goto(CONTROLE);
    const ws = workspace(p);
    await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
    try {
      expect((await fetch(`${base}/__sei-falso/anexo?tipo=${tipo}`, { method: 'POST' })).ok).toBe(true);
      await ws.locator('.sm-doc[data-doc="160172"]').click();
      const leitor = ws.locator('.sm-leitor');
      await leitor.getByRole('button', { name: 'Abrir no painel' }).click();
      const folha = leitor.locator('.sm-texto .folha');
      await expect(folha.getByRole('heading', { name: 'Termo fictício' })).toBeVisible();
      await expect(folha).toContainText('<b>literal</b> & nota');
      await expect(folha.locator('.marcador')).toHaveText(['1.', '2.', '2.a)', '3.', /^[•●]$/]);
      await expect(folha.getByRole('cell', { name: 'Cabeçalho largo' })).toHaveAttribute('colspan', '2');
      await expect(folha.getByRole('group', { name: 'Notas do documento' })).toContainText('Nota de rodapé fictícia.');
      const brasao = folha.getByRole('img', { name: 'Brasão fictício' });
      await expect.poll(() => brasao.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(40);
      await expect(folha.locator('a, script, iframe')).toHaveCount(0);
      await expect(folha).not.toContainText('EXCLUIDO');
      await expect(leitor.getByText(/alterações controladas/)).toBeVisible();
      await expect(folha).not.toHaveAttribute('data-escuro');
      await ws.getByRole('button', { name: /^Tema .* alternar$/ }).click();
      await expect(ws).toHaveAttribute('data-tema', 'escuro');
      await expect(folha).toHaveAttribute('data-escuro', '');
      if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${tipo}-sei-falso.png` });
      await leitor.getByRole('button', { name: 'Documento no tema escuro' }).click();
      await expect(folha).not.toHaveAttribute('data-escuro');
      expect(externos).toEqual([]);
    } finally {
      await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
    }
  });

for (const tipo of ['pptx', 'odp'])
  test(`apresentação .${tipo}: formas, texto, tabela e imagem no lugar; slide oculto fica de fora`, async ({ ext }) => {
    const base = `http://127.0.0.1:${PORTA}`;
    const p = await ext.contexto.newPage();
    const externos: string[] = [];
    p.on('request', (r) => {
      const u = new URL(r.url());
      if (!['chrome-extension:', 'data:', 'blob:'].includes(u.protocol) && u.hostname !== HOST) externos.push(u.hostname);
    });
    await p.goto(CONTROLE);
    const ws = workspace(p);
    await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
    try {
      expect((await fetch(`${base}/__sei-falso/anexo?tipo=${tipo}`, { method: 'POST' })).ok).toBe(true);
      await ws.locator('.sm-doc[data-doc="160172"]').click();
      const leitor = ws.locator('.sm-leitor');
      await leitor.getByRole('button', { name: 'Abrir no painel' }).click();
      await expect(leitor.getByText('1 slide oculto na apresentação.')).toBeVisible();
      const capa = leitor.getByRole('region', { name: 'Slide 1: Plano de contratação fictício' });
      await expect(capa.getByRole('heading', { name: 'Plano de contratação fictício' })).toBeVisible();
      await capa.getByText('Anotações do apresentador').click();
      await expect(capa.getByText('Anotação fictícia do apresentador.')).toBeVisible();
      const etapas = leitor.getByRole('region', { name: 'Slide 2: Etapas' });
      await etapas.scrollIntoViewIfNeeded();
      await expect(etapas).toContainText('Levantamento <b>literal</b> & pesquisa');
      const custos = leitor.getByRole('region', { name: 'Slide 3: Custos' });
      await custos.scrollIntoViewIfNeeded();
      await expect(custos.getByRole('cell', { name: 'R$ 18.500,00' })).toBeVisible();
      const brasao = custos.getByRole('img', { name: 'Brasão fictício' });
      await expect.poll(() => brasao.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(40);
      // A imagem está a 19 cm da esquerda numa página de 25,4 cm.
      const [pagina, img] = [(await custos.locator('.moldura').boundingBox())!, (await brasao.boundingBox())!];
      expect((img.x - pagina.x) / pagina.width).toBeCloseTo(19 / 25.4, 2);
      if (process.env.CAPTURAS) for (const n of [1, 2, 3, 4]) {
        const s = leitor.getByRole('region', { name: new RegExp(`^Slide ${n}`) });
        await s.scrollIntoViewIfNeeded();
        await s.locator('.slide').waitFor();
        await s.locator('.moldura').screenshot({ path: `${process.env.CAPTURAS}/${tipo}-${n}.png` });
      }
      await expect(leitor.getByRole('region', { name: 'Slide 4: Gráfico' })).toContainText('só no arquivo original');
      await expect(leitor.locator('.sm-slides')).not.toContainText('Slide oculto fictício');
      await expect(leitor.locator('.sm-slides').locator('a, script, iframe')).toHaveCount(0);
      if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${tipo}-painel.png` });
      expect(externos).toEqual([]);
    } finally {
      await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
    }
  });

test('planilha .ods: abas, valores em português e avisos, como no .xlsx', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  try {
    expect((await fetch(`${base}/__sei-falso/anexo?tipo=ods`, { method: 'POST' })).ok).toBe(true);
    await ws.locator('.sm-doc[data-doc="160172"]').click();
    const leitor = ws.locator('.sm-leitor');
    await leitor.getByRole('button', { name: 'Abrir no painel' }).click();
    await expect(leitor.getByRole('cell', { name: 'Orçamento fictício 2026' })).toHaveAttribute('colspan', '6');
    // O LibreOffice grava o valor lógico como fórmula: garante que o arquivo lido é mesmo o .ods.
    await expect(leitor.getByRole('cell', { name: 'VERDADEIRO' })).toHaveAttribute('title', /TRUE\(\)/);
    await expect(leitor.getByRole('cell', { name: '-R$ 1.500,00' })).toBeVisible();
    await expect(leitor.getByText('1 linha oculta na planilha.')).toBeVisible();
    await expect(leitor.getByText('1 aba oculta na planilha.')).toBeVisible();
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/ods-sei-falso.png` });
    await leitor.getByRole('tab', { name: 'Muitas linhas' }).click();
    await expect(leitor.getByText(/só o começo da aba \(até a linha 5\.000\)/)).toBeVisible();
  } finally {
    await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  }
});

test('planilha: sessão encerrada ao baixar mostra o aviso, não a tela de login', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await ws.locator('.sm-doc[data-doc="160172"]').click();
  try {
    await fetch(`${base}/__sei-falso/sessao?encerrada=1`, { method: 'POST' });
    await ws.getByRole('button', { name: 'Abrir no painel' }).click();
    await expect(ws.locator('.sm-leitor')).toContainText('Sua sessão do SEI terminou');
    await expect(ws.getByRole('button', { name: /Voltar e entrar/ })).toBeVisible();
  } finally {
    await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
  }
});

/** Filtro calculado do quadro do leitor e, dentro do documento, da imagem e da folha do tema escuro. */
async function temaDoDocumento(quadro: import('@playwright/test').Locator) {
  return quadro.evaluate((f: HTMLIFrameElement) => {
    const doc = f.contentDocument!;
    const img = doc.getElementById('imagem-documento-ficticio')!;
    return {
      quadro: getComputedStyle(f).filter,
      imagem: doc.defaultView!.getComputedStyle(img).filter,
      folha: !!doc.getElementById('sei-pro-max-documento-escuro'),
      titulo: doc.title,
    };
  });
}

test('Ctrl+K com o foco dentro do documento abre a paleta; Alt+Shift+M alterna uma vez só, com ou sem foco', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await ws.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc:not(.cancelado)').first().click();
  const documento = p.frameLocator('#sei-pro-max-host .sm-leitor iframe').locator('#imagem-documento-ficticio');
  const paleta = ws.getByRole('dialog', { name: 'Paleta de comandos' });
  for (let i = 0; i < 2; i += 1) {
    await documento.click();
    await p.keyboard.press('Control+k');
    await expect(paleta.getByRole('combobox')).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(paleta).toHaveCount(0);
  }
  await documento.click();
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeHidden();
  // Na interface original, o Ctrl+K não é nosso.
  await p.keyboard.press('Control+k');
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeVisible();
  await expect(paleta).toHaveCount(0);
});

test('tema escuro: o documento gerado no SEI fica escuro, a imagem não; o botão do leitor volta ao claro sem reler', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const leituras: string[] = [];
  p.on('request', (r) => {
    if (r.url().includes('acao=documento_visualizar')) leituras.push(r.url());
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await expect(ws).toHaveAttribute('data-tema', 'claro'); // o Chromium dos testes não prefere escuro
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const docs = ws.getByRole('list', { name: 'Documentos do processo' });
  await docs.locator('.sm-doc:not(.cancelado)').first().click();
  const quadro = ws.locator('.sm-leitor iframe');
  await expect(p.frameLocator('#sei-pro-max-host .sm-leitor iframe').locator('#imagem-documento-ficticio')).toBeVisible();
  const botao = ws.getByRole('button', { name: 'Documento no tema escuro' });

  // Tema claro: o documento como o SEI o entrega, e o botão nem aparece.
  expect(await temaDoDocumento(quadro)).toMatchObject({ quadro: 'none', imagem: 'none', folha: false });
  await expect(botao).toHaveCount(0);

  // Tema escuro, com o documento já aberto: escurece sem recarregar.
  await ws.getByRole('button', { name: /^Tema .* alternar$/ }).click();
  await expect(ws).toHaveAttribute('data-tema', 'escuro');
  await expect(quadro).toHaveAttribute('data-escuro', '');
  await expect.poll(async () => (await temaDoDocumento(quadro)).folha).toBe(true);
  const escuro = await temaDoDocumento(quadro);
  expect(escuro.quadro).toBe('invert(0.9) hue-rotate(180deg)');
  expect(escuro.imagem).toBe('invert(1) hue-rotate(180deg)'); // a imagem volta às cores dela
  expect(escuro.titulo, 'o script do documento continua sem rodar').toMatch(/^Documento /);
  await expect(botao).toHaveAttribute('aria-pressed', 'true');

  // Abrir outro documento no escuro: já carrega escuro.
  await docs.locator('.sm-doc:not(.cancelado)').nth(1).click();
  await expect.poll(async () => (await temaDoDocumento(quadro)).folha).toBe(true);
  expect((await temaDoDocumento(quadro)).quadro).toBe('invert(0.9) hue-rotate(180deg)');

  // O botão do leitor: documento claro dentro do tema escuro, sem reler o documento; e de volta.
  const n = leituras.length;
  await botao.click();
  await expect(botao).toHaveAttribute('aria-pressed', 'false');
  await expect(quadro).not.toHaveAttribute('data-escuro', '');
  expect(await temaDoDocumento(quadro)).toMatchObject({ quadro: 'none', imagem: 'none', folha: false });
  await botao.click();
  await expect.poll(async () => (await temaDoDocumento(quadro)).folha).toBe(true);
  expect(leituras.length, 'alternar não relê o documento').toBe(n);

  // A escolha é uma preferência: aparece nas Configurações.
  await botao.click();
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await expect(ws.getByRole('checkbox', { name: 'Documentos no tema escuro' })).not.toBeChecked();
});

test('tema escuro: documento com CSP de estilo restritiva ainda escurece, e a imagem nunca fica invertida', async ({ ext }) => {
  // O SEI real pode mandar CSP. O Chromium não a aplica ao <style> posto pelo content script (o estilo do próprio
  // documento, sim, fica bloqueado): o documento escurece igual. Onde a folha não pegar, o quadro volta ao claro
  // (`aplicarDocumentoEscuro` devolve false; ver tests/unit/documento-escuro.test.ts).
  const p = await ext.contexto.newPage();
  await p.route(/acao=documento_visualizar/, async (rota) => {
    const r = await rota.fetch({ url: rota.request().url().replace(HOST, '127.0.0.1') }); // o Node não conhece o nome do SEI falso
    await rota.fulfill({ response: r, headers: { ...r.headers(), 'content-security-policy': "style-src 'none'" } });
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('button', { name: /^Tema .* alternar$/ }).click();
  await expect(ws).toHaveAttribute('data-tema', 'escuro');
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await ws.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc:not(.cancelado)').first().click();
  const quadro = ws.locator('.sm-leitor iframe');
  await expect(p.frameLocator('#sei-pro-max-host .sm-leitor iframe').locator('#imagem-documento-ficticio')).toBeVisible();
  await expect.poll(async () => (await temaDoDocumento(quadro)).folha).toBe(true);
  // A CSP valeu: o estilo do próprio documento (fonte Georgia no <body>) foi bloqueado.
  expect(await quadro.evaluate((f: HTMLIFrameElement) => getComputedStyle(f.contentDocument!.body).fontFamily)).not.toContain('Georgia');
  const t = await temaDoDocumento(quadro);
  expect(t).toMatchObject({ quadro: 'invert(0.9) hue-rotate(180deg)', imagem: 'invert(1) hue-rotate(180deg)' });
});

test('Histórico: abrir um processo no painel o grava neste navegador; volta depois de recarregar; "Apagar o histórico" esvazia', async ({ ext }) => {
  // O formato das chaves (o do módulo Histórico do SEI Pro) é conferido em tests/unit/historico.test.ts: aqui, a
  // extensão real com o chrome.storage.local de verdade, também no pacote (que não leva a página de demonstração).
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  let ws = workspace(p);
  const navegar = (nome: RegExp) => ws.getByRole('navigation').getByRole('button', { name: nome }).click();
  await navegar(/Histórico/);
  await expect(ws.getByText('Histórico vazio')).toBeVisible();

  await navegar(/Recebidos/);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await expect(ws.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc').first()).toBeVisible();
  await navegar(/Histórico/);
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toHaveCount(1);

  await p.reload();
  ws = workspace(p);
  await navegar(/Histórico/);
  await expect(ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' })).toHaveCount(1);

  await navegar(/Configurações/);
  const secao = ws.locator('section[aria-labelledby="sm-cfg-historico"]');
  await expect(secao).toContainText('Processos no histórico: 1');
  await secao.getByRole('button', { name: 'Apagar o histórico' }).click();
  await secao.getByRole('alertdialog').getByRole('button', { name: 'Apagar o histórico' }).click();
  await expect(secao).toContainText('Processos no histórico: 0');
  await navegar(/Histórico/);
  await expect(ws.getByText('Histórico vazio')).toBeVisible();
});

test('Histórico: processo aberto na interface original entra, lido da árvore que o SEI já carregou (nenhuma requisição a mais)', async ({ ext }) => {
  const original = await ext.contexto.newPage();
  const arvores: string[] = [];
  original.on('request', (r) => {
    if (/acao=procedimento_visualizar/.test(r.url())) arvores.push(r.url());
  });
  await original.goto(CONTROLE.replace('acao=procedimento_controlar', 'acao=procedimento_trabalhar&id_procedimento=148265'));
  await expect(botaoAlternar(original)).toBeVisible();
  await expect(workspace(original)).toHaveCount(0); // fora do Controle, o workspace não abre sozinho
  // Só a requisição do próprio SEI, ao carregar o quadro da árvore.
  expect(arvores).toHaveLength(1);

  // Outra aba, para não interromper a gravação ao sair da tela.
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Histórico/ }).click();
  await expect(ws.getByRole('row').filter({ hasText: '99906.713-630.000032/2025-82' })).toHaveCount(1);
  expect(arvores).toHaveLength(1);
});

test('processo sigiloso: o painel não lê a árvore e manda para o SEI', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  const leituras: string[] = [];
  p.on('request', (r) => {
    if (/acao=procedimento_(trabalhar|visualizar)/.test(r.url())) leituras.push(r.url());
  });
  await ws.getByRole('row').filter({ hasText: '034.00000265/2026-31' }).click();
  await expect(ws.getByText(/sigiloso/i).first()).toBeVisible();
  await expect(ws.getByRole('link', { name: /Abrir no SEI/ }).first()).toBeVisible();
  await p.waitForTimeout(500);
  expect(leituras).toEqual([]);
});

for (const [nome, inicial, processo] of [
  ['raiz do SEI', `http://${HOST}:${PORTA}/sei/`, '012.00000178/2025-23'],
  ['acao=principal', CONTROLE.replace('procedimento_controlar', 'principal'), '012.00000178/2025-23'],
  ['raiz do SEI 5', `http://${HOST}:${PORTA}/sei5/sei/`, null],
] as const) {
  test(`página inicial (${nome}): vai ao Controle pelo link do SEI e o workspace abre, sem processo aberto`, async ({ ext }) => {
    const p = await ext.contexto.newPage();
    const idas: string[] = [];
    p.on('request', (r) => {
      if (r.isNavigationRequest() && r.url().includes('acao=')) idas.push(r.url());
    });
    await p.goto(inicial);
    await p.waitForURL(/acao=procedimento_controlar/);
    await expect(workspace(p)).toBeVisible();
    if (processo) await expect(workspace(p).getByRole('row').filter({ hasText: processo })).toBeVisible();
    await expect(workspace(p).getByRole('complementary', { name: /^Processo / })).toHaveCount(0);
    expect(new URL(idas.at(-1)!).searchParams.get('infra_hash')).toMatch(processo ? /^0{64}$/ : /^4{64}$/); // o link do menu da captura, sem mudança
    // De novo, logo em seguida: continua indo.
    await p.goto(inicial);
    await p.waitForURL(/acao=procedimento_controlar/);
    await expect(workspace(p)).toBeVisible();
  });
}

test('página inicial: com a interface original escolhida, fica nela; e não insiste se o SEI devolver à página inicial', async ({ ext }) => {
  const inicial = `http://${HOST}:${PORTA}/sei/`;
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  await workspace(p).getByRole('button', { name: /Interface original/ }).click();
  await p.goto(inicial);
  await expect(botaoAlternar(p)).toBeVisible();
  await p.waitForTimeout(800);
  expect(p.url()).toBe(inicial);

  await p.evaluate(() => localStorage.removeItem('sei_pro_max_original'));
  let pedidos = 0;
  await p.route(/acao=procedimento_controlar/, (r) => {
    pedidos += 1;
    return r.fulfill({ status: 302, headers: { Location: inicial } });
  });
  await p.goto(inicial);
  await expect.poll(() => pedidos).toBe(1);
  await expect(botaoAlternar(p)).toBeVisible();
  await p.waitForTimeout(1_500);
  expect(pedidos).toBe(1);
  expect(p.url()).toBe(inicial);
});

test('"Abrir automaticamente" desligado nas Configurações: o Controle abre na interface original', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('checkbox', { name: 'Abrir automaticamente' }).uncheck();
  await p.waitForTimeout(600);
  await p.reload();
  await expect(botaoAlternar(p)).toBeVisible();
  await p.waitForTimeout(800);
  await expect(workspace(p)).toHaveCount(0);
  // O atalho continua abrindo quando a pessoa quiser.
  await p.keyboard.press('Alt+Shift+M');
  await expect(workspace(p)).toBeVisible();
});

test('SEI 5 (telas reais anonimizadas do Controle e da árvore): lista, abre árvore e alterna', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE_SEI5);
  const ws = workspace(p);
  await expect(ws).toBeVisible();
  const linhas = ws.getByRole('row').filter({ has: p.locator('.protocolo') });
  await expect(linhas.first()).toBeVisible();
  // Mesmos processos que a tabela nativa do SEI 5 mostra.
  const nativos = await p.locator('#tblProcessosRecebidos tr[id^="P"], #tblProcessosGerados tr[id^="P"]').count();
  expect(nativos).toBeGreaterThan(0);
  await ws.getByRole('navigation').getByRole('button', { name: /Gerados/ }).click();
  await expect(linhas.first()).toBeVisible();
  // Abre o primeiro processo: o SEI falso serve a árvore real anonimizada do SEI 5 (`sei5/arvore_processo.html`).
  await linhas.first().click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const docs = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs.getByText('Ofício 0000019')).toBeVisible();
  await expect(docs.getByText('Contrato Social consolidado')).toBeVisible();
  await p.keyboard.press('Alt+Shift+M');
  await expect(ws).toBeHidden();
  await expect(botaoAlternar(p)).toBeVisible();
});

test('Pesquisa no SEI falso: processo encontrado fora da caixa traz "Abrir no SEI", que abre em outra aba e mantém o workspace', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('navigation').getByRole('button', { name: /Pesquisa/ }).click();
  await ws.getByLabel('Número do processo ou do documento').fill('99906.713-630.000032/2025-82');
  await ws.getByRole('button', { name: 'Localizar', exact: true }).click();
  const painel = ws.getByRole('complementary', { name: /99906\.713-630\.000032\/2025-82/ });
  await expect(painel.getByText('fora da caixa')).toBeVisible();
  const abrir = painel.getByRole('link', { name: 'Abrir no SEI' });
  await expect(abrir).toHaveCount(1);
  await expect(painel.getByRole('link', { name: 'Nova aba' })).toHaveCount(0);
  const [aba] = await Promise.all([ext.contexto.waitForEvent('page'), abrir.click()]);
  await aba.waitForLoadState();
  expect(aba.url()).toContain('acao=procedimento_trabalhar');
  expect(aba.url()).toContain('id_procedimento=999148');
  await expect(workspace(aba), 'a outra aba mostra a interface original').toHaveCount(0);
  await expect(painel).toBeVisible();
  // A pesquisa avançada do SEI também, pelo link do menu.
  const [busca] = await Promise.all([ext.contexto.waitForEvent('page'), ws.getByRole('link', { name: 'Abrir a pesquisa do SEI' }).click()]);
  await busca.waitForLoadState();
  expect(busca.url()).toContain('acao=protocolo_pesquisar');
  await expect(painel).toBeVisible();
});

test('diagnóstico (SEI 5): copia só estrutura e contagens, sem endereço, unidade ou processo', async ({ ext }) => {
  await ext.contexto.grantPermissions(['clipboard-read', 'clipboard-write']);
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE_SEI5);
  const ws = workspace(p);
  await expect(ws.getByRole('row').filter({ has: p.locator('.protocolo') }).first()).toBeVisible();
  const protocolos = await p.locator('#tblProcessosRecebidos tr[id^="P"] a, #tblProcessosGerados tr[id^="P"] a').allTextContents();
  expect(protocolos.length).toBeGreaterThan(0);

  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('button', { name: 'Ver o texto' }).click();
  const pre = ws.getByLabel('Texto do diagnóstico');
  await expect(pre).toContainText('#tblProcessosGerados sim');
  await expect(pre).toContainText('Extensão: 0.1.0');
  await expect(pre).toContainText(/Navegador: .*Chromium \d+/);

  await ws.getByRole('button', { name: 'Copiar diagnóstico' }).click();
  await expect(ws.getByText('Diagnóstico copiado.')).toBeVisible();
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  expect(copiado).toContain('SEI Pro Max — diagnóstico');
  for (const proibido of [HOST, 'infra_hash', ...protocolos.map((t) => t.trim()).filter(Boolean)]) {
    expect(copiado, `vazou: ${proibido}`).not.toContain(proibido);
  }
});

test('dados do processo e tela cheia no SEI falso: uma leitura do formulário, só por ação do usuário', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const formularios: string[] = [];
  p.on('request', (r) => {
    if (/acao=procedimento_(alterar|consultar)(&|$)/.test(r.url())) formularios.push(r.url());
  });
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await expect(painel.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc').first()).toBeVisible();
  // Abrir o processo não lê o formulário: só a aba Detalhes (ou a tela cheia) o pede.
  await p.waitForTimeout(300);
  expect(formularios).toEqual([]);

  await painel.getByRole('tab', { name: /Detalhes/ }).click();
  const dados = painel.getByRole('region', { name: 'Dados do processo' });
  // Tela real anonimizada (SEI 4.1) de Consultar/Alterar Processo, servida pelo SEI falso.
  await expect(dados.getByText('Cliente 1')).toBeVisible();
  await expect(dados.getByText('10/07/2025')).toBeVisible();
  await expect(dados.getByRole('list', { name: 'Assuntos' }).getByRole('listitem').first()).toHaveText(/^004\.01\.05\.002 - /);
  expect(formularios).toHaveLength(1);
  expect(new URL(formularios[0]!).searchParams.get('infra_hash'), 'link assinado entregue pelo SEI, nunca montado').toBeTruthy();

  // Tela cheia reaproveita o que já foi lido (cache): nenhuma leitura nova do formulário.
  await ws.locator('.sm-lista').focus();
  await p.keyboard.press('f');
  const cheia = ws.getByRole('complementary', { name: /em tela cheia$/ });
  await expect(cheia).toBeVisible();
  await expect(cheia.getByRole('complementary', { name: 'Dados do processo' }).getByText('Cliente 1')).toBeVisible();
  // Fechar o documento não sai da tela cheia.
  await cheia.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc:not(.cancelado)').first().click();
  await cheia.getByRole('button', { name: 'Fechar documento' }).click();
  await expect(cheia.getByText('Nenhum documento aberto')).toBeVisible();
  // Teclas da lista não agem às cegas com a lista escondida.
  await p.keyboard.press('j');
  await p.keyboard.press('Escape');
  await expect(cheia).toHaveCount(0);
  expect(formularios).toHaveLength(1);
});

test('ações no SEI falso: a prévia não envia nada; confirmar envia UM POST ao formulário real', async ({ ext }) => {
  // O teste fala com o SEI falso direto (Node não usa o mapeamento de nome do Chromium).
  const base = `http://127.0.0.1:${PORTA}`;
  const escritas = async () => ((await (await fetch(`${base}/__sei-falso/escritas`)).json()) as { escritas: Array<{ acao: string; campos: Array<[string, string]> }> }).escritas;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });

  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await expect(painel.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc').first()).toBeVisible();

  // O menu mostra o que a árvore real oferece (não há "Reabrir": o processo está aberto na unidade).
  const botaoAcoes = painel.getByRole('button', { name: 'Ações' });
  await botaoAcoes.click();
  const menu = ws.getByRole('menu', { name: /Ações no processo/ });
  await expect(menu.getByRole('menuitem', { name: 'Anotação…' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Reabrir/ })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Anotação…' }).click();

  const dialogo = ws.getByRole('dialog', { name: 'Anotação' });
  await dialogo.getByRole('textbox', { name: 'Anotação da unidade' }).fill('Anotação fictícia do teste de ponta a ponta');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  // "Antes" vem da tela real anonimizada (a anotação atual é "teste").
  const tabela = dialogo.getByRole('table', { name: /O que muda/ });
  await expect(tabela.getByRole('row', { name: /Anotação/ })).toContainText('teste');
  await expect(tabela.getByRole('row', { name: /Anotação/ })).toContainText('Anotação fictícia do teste de ponta a ponta');
  await expect(dialogo).not.toContainText('registrad');
  await p.waitForTimeout(300);
  expect(await escritas(), 'a prévia não grava').toEqual([]);

  await dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' }).click();
  await expect(dialogo.getByRole('table', { name: 'O que foi gravado' })).toBeVisible();
  const gravadas = await escritas();
  expect(gravadas.map((e) => e.acao)).toEqual(['anotacao_registrar']);
  expect(gravadas[0]!.campos).toContainEqual(['txaDescricao', 'Anotação fictícia do teste de ponta a ponta']);
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();

  // Desistir depois da prévia: nada vai ao SEI.
  await botaoAcoes.click();
  await ws.getByRole('menuitem', { name: 'Atualizar andamento…' }).click();
  const andamento = ws.getByRole('dialog', { name: /andamento/i });
  await andamento.getByRole('textbox', { name: /Texto do andamento/ }).fill('Andamento fictício');
  await andamento.getByRole('button', { name: 'Revisar' }).click();
  await expect(andamento.getByRole('button', { name: 'Confirmar e gravar no SEI' })).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(andamento).toHaveCount(0);
  await p.waitForTimeout(300);
  expect((await escritas()).map((e) => e.acao)).toEqual(['anotacao_registrar']);
});

// Fase 2 · C
test('prévia do documento no SEI falso: desligada, passar o mouse não lê nada; ligada, no máximo uma leitura por documento', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const leituras: string[] = [];
  p.on('request', (r) => {
    if (/acao=documento_(visualizar|download_anexo)(&|$)/.test(r.url())) leituras.push(new URL(r.url()).searchParams.get('id_documento') ?? '?');
  });
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const docs = ws.getByRole('list', { name: 'Documentos do processo' }).locator('.sm-doc:not(.cancelado)');
  await expect(docs.first()).toBeVisible();
  const n = Math.min(4, await docs.count());
  const cartao = ws.getByRole('tooltip');
  const passar = async (i: number) => {
    await docs.nth(i).hover();
    await expect(cartao).toBeVisible();
    await p.waitForTimeout(1000);
    await ws.locator('.sm-painel-cab').first().hover();
    await expect(cartao).toHaveCount(0);
  };

  for (let i = 0; i < n; i += 1) await passar(i);
  expect(leituras, 'preferência desligada: nenhuma requisição').toEqual([]);

  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await ws.getByRole('checkbox', { name: 'Prévia do conteúdo ao passar o mouse' }).check();
  await ws.getByRole('navigation').getByRole('button', { name: /^Recebidos/ }).click();
  await expect(docs.first()).toBeVisible();

  // Primeiro documento gerado no SEI: o trecho chega como texto (o <script> do documento fictício não roda nem aparece).
  await docs.first().hover();
  await expect(cartao.locator('[data-trecho]')).toBeVisible();
  await expect(cartao.locator('[data-trecho]')).not.toContainText('<');
  await ws.locator('.sm-painel-cab').first().hover();
  for (let i = 0; i < n; i += 1) await passar(i);
  for (let i = 0; i < n; i += 1) await passar(i);
  const porDocumento = new Map<string, number>();
  for (const id of leituras) porDocumento.set(id, (porDocumento.get(id) ?? 0) + 1);
  expect(leituras.length).toBeGreaterThan(0);
  expect([...porDocumento.values()].every((v) => v === 1), `uma leitura por documento: ${JSON.stringify([...porDocumento])}`).toBe(true);
  expect(leituras.length).toBeLessThanOrEqual(n);
});

// Entrega 3 · B
test('incluir documento no SEI falso: a prévia não grava; confirmar grava UMA vez (documento_cadastrar) e a árvore relida mostra o documento', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  type Registro = { escritas: Array<{ acao: string; campos: Array<[string, string]> }>; navegacoes: Array<{ acao: string; idSerie: string }> };
  const registro = async () => (await (await fetch(`${base}/__sei-falso/escritas`)).json()) as Registro;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });

  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const docs = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(docs.locator('.sm-doc').first()).toBeVisible();
  const n0 = await docs.locator('.sm-doc').count();

  await painel.getByRole('button', { name: 'Ações' }).click();
  await ws.getByRole('menuitem', { name: 'Incluir documento…' }).click();
  const dialogo = ws.getByRole('dialog', { name: 'Incluir documento' });
  // Tipos lidos da tela real "Escolher Tipo do Documento" (sem o "Externo").
  const lista = dialogo.getByRole('listbox', { name: 'Tipo do documento' });
  await expect(lista.getByRole('option', { name: 'Despacho', exact: true })).toHaveCount(1);
  await expect(lista.getByRole('option', { name: /Externo/ })).toHaveCount(0);
  await lista.selectOption({ label: 'Despacho' });
  await dialogo.getByRole('textbox', { name: /Descrição/ }).fill('Descrição fictícia E2E');
  await dialogo.getByRole('textbox', { name: /Nome na árvore/ }).fill('Fulano E2E');
  await dialogo.getByRole('button', { name: 'Revisar' }).click();
  await expect(dialogo.getByRole('table', { name: /O que muda/ }).getByRole('row', { name: /Documento/ })).toContainText('Despacho Fulano E2E');
  await p.waitForTimeout(300);
  let r = await registro();
  expect(r.escritas, 'a prévia não grava').toEqual([]);
  expect(r.navegacoes.filter((n) => n.idSerie), 'a prévia nem escolhe o tipo').toEqual([]);

  await dialogo.getByRole('button', { name: 'Confirmar e gravar no SEI' }).click();
  await expect(dialogo.getByRole('table', { name: 'O que foi gravado' })).toBeVisible();
  r = await registro();
  expect(r.escritas.map((e) => e.acao)).toEqual(['documento_cadastrar']);
  expect(r.navegacoes.filter((n) => n.idSerie).map((n) => n.idSerie)).toEqual(['5']);
  const c = r.escritas[0]!.campos;
  expect(c).toContainEqual(['hdnIdSerie', '5']);
  expect(c).toContainEqual(['txtDescricao', 'Descrição fictícia E2E']);
  expect(c).toContainEqual(['txtNomeArvore', 'Fulano E2E']);
  expect(c).toContainEqual(['rdoNivelAcesso', '0']);
  await expect(dialogo.getByRole('status').filter({ hasText: 'Despacho 0109001 criado no processo' })).toBeVisible();
  // A edição do texto continua no SEI: o link é o do processo que o SEI entregou.
  await expect(dialogo.getByRole('link', { name: 'Abrir no SEI para editar' })).toBeVisible();
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(docs.locator('.sm-doc')).toHaveCount(n0 + 1);
  await expect(docs).toContainText('0109001');
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });
});

// Entrega 3 · A
test('PDF do processo no SEI falso: abrir o modo não pede nada; gerar é UM POST, só no clique; baixar pelo link do SEI', async ({ ext }) => {
  const base = `http://127.0.0.1:${PORTA}`;
  const pdfs = async () => ((await (await fetch(`${base}/__sei-falso/pdfs`)).json()) as { pdfs: Array<{ campos: Array<[string, string]> }> }).pdfs;
  const escritas = async () => ((await (await fetch(`${base}/__sei-falso/escritas`)).json()) as { escritas: unknown[] }).escritas;
  await fetch(`${base}/__sei-falso/zerar`, { method: 'POST' });

  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  const lista = painel.getByRole('list', { name: 'Documentos do processo' });
  await expect(lista.locator('.sm-doc').first()).toBeVisible();

  const pedidos: string[] = [];
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname === HOST) pedidos.push(`${r.method()} ${u.searchParams.get('acao') ?? u.pathname}`);
  });
  await painel.getByRole('button', { name: 'Selecionar para PDF' }).click();
  const barra = painel.getByRole('region', { name: 'Gerar PDF do processo' });
  await lista.locator('label.sm-doc', { hasText: '0094793' }).getByRole('checkbox').check();
  // Vídeo: a lupa do SEI (falso) não o oferece para PDF; vai aparecer como "de fora".
  await lista.locator('label.sm-doc', { hasText: '0103968' }).getByRole('checkbox').check();
  await expect(barra.getByRole('button', { name: /^Gerar PDF/ })).toHaveText('Gerar PDF (2)');
  await p.waitForTimeout(300);
  expect(pedidos, 'abrir o modo e marcar não pedem nada ao SEI').toEqual([]);
  expect(await pdfs()).toEqual([]);

  await barra.getByRole('button', { name: 'Gerar PDF (2)' }).click();
  const baixar = barra.getByRole('link', { name: 'Baixar PDF' });
  await expect(baixar).toBeVisible();
  await expect(barra).toContainText('PDF pronto: 1 documento.');
  await expect(barra).toContainText('1 documento ficou de fora');
  await expect(barra.locator('.sm-pdf-fora li')).toHaveText(['Vídeo (0103968)']);
  const gerados = await pdfs();
  expect(gerados).toHaveLength(1);
  expect(gerados[0]!.campos).toContainEqual(['rdoTipo', 'A']);
  expect(pedidos.filter((x) => x.startsWith('POST'))).toEqual(['POST procedimento_gerar_pdf']);
  expect(await escritas(), 'gerar PDF não é escrita no processo').toEqual([]);

  // O link é o que o SEI entregou (mesma origem), e só é pedido no clique.
  await expect(baixar).toHaveAttribute('href', new RegExp(`^http://${HOST}:${PORTA}/sei/controlador\\.php\\?acao=exibir_arquivo&`));
  expect(pedidos.some((x) => x.includes('exibir_arquivo'))).toBe(false);
  const [download] = await Promise.all([p.waitForEvent('download'), baixar.click()]);
  expect(download.suggestedFilename()).toBe('SEI-99906.713-630.000032_2025-82.pdf');
  expect(await pdfs()).toHaveLength(1);
});

test('PDF no leitor: sem a barra do navegador por padrão; o botão mostra e esconde; o pedido ao SEI não muda', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  const pedidos: string[] = [];
  p.on('request', (r) => {
    if (r.url().includes('acao=documento_download_anexo')) pedidos.push(r.url().split('#')[0]!);
  });
  await p.goto(CONTROLE);
  const ws = workspace(p);
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await ws.locator('.sm-doc[data-doc="160180"]').click();
  const quadro = ws.locator('.sm-leitor iframe');
  const botao = ws.getByRole('button', { name: 'Ferramentas do PDF' });
  // A barra é do leitor do Chromium, fora do alcance do teste: olha o desenho. No alto do quadro, papel branco ou barra escura.
  const tela = await ext.contexto.newPage();
  const alto = async () => {
    const c = (await quadro.boundingBox())!;
    const png = (await p.screenshot({ clip: { x: c.x + c.width * 0.75, y: c.y + 6, width: 4, height: 4 } })).toString('base64');
    const claro = await tela.evaluate(async (b64) => {
      const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))]));
      const ctx = new OffscreenCanvas(1, 1).getContext('2d')!;
      ctx.drawImage(i, 0, 0);
      return ctx.getImageData(0, 0, 1, 1).data[0]!;
    }, png);
    return claro > 240 ? 'papel' : claro < 100 ? 'barra' : claro;
  };
  await expect(botao).toHaveAttribute('aria-pressed', 'false');
  await expect(quadro).toHaveAttribute('src', /^[^#]+#toolbar=0&navpanes=0&view=FitH$/);
  await expect.poll(alto).toBe('papel');
  await botao.click();
  await expect(botao).toHaveAttribute('aria-pressed', 'true');
  await expect(quadro).toHaveAttribute('src', /#toolbar=1&/);
  await expect.poll(alto).toBe('barra');
  expect(new Set(pedidos).size, 'o mesmo endereço nas duas formas').toBe(1);
  // Só o PDF tem o botão; a escolha é uma preferência e vale depois de recarregar.
  await ws.locator('.sm-doc[data-doc="160173"]').click();
  await expect(botao).toHaveCount(0);
  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await expect(ws.getByRole('checkbox', { name: 'Ferramentas do PDF' })).toBeChecked();
  await p.waitForTimeout(600);
  await p.reload();
  await ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' }).click();
  await ws.locator('.sm-doc[data-doc="160180"]').click();
  await expect(quadro).toHaveAttribute('src', /#toolbar=1&/);
});

test('backup no SEI falso: salva notas e favoritos num arquivo e os restaura depois de apagados, sem falar com o SEI', async ({ ext }) => {
  const p = await ext.contexto.newPage();
  await p.goto(CONTROLE);
  const ws = workspace(p);
  const linha = ws.getByRole('row').filter({ hasText: '012.00000178/2025-23' });
  await linha.click();
  const painel = ws.getByRole('complementary', { name: /^Processo / });
  await painel.getByRole('tab', { name: 'Detalhes' }).click();
  await painel.getByRole('textbox', { name: /Nota local/ }).fill('Nota fictícia do backup.');
  await painel.getByRole('button', { name: 'Salvar nota' }).click();
  await expect(ws.locator('.sm-aviso[role="status"]')).toContainText('Nota local salva');
  await painel.getByRole('button', { name: 'Favoritar', exact: true }).click();
  await expect(ws.locator('.sm-aviso[role="status"]')).toContainText('nos favoritos');

  await ws.getByRole('navigation').getByRole('button', { name: /Configurações/ }).click();
  await p.waitForLoadState('networkidle');
  const pedidos: string[] = [];
  p.on('request', (r) => r.url().startsWith('blob:') || pedidos.push(r.url()));
  const [baixado] = await Promise.all([p.waitForEvent('download'), ws.getByRole('button', { name: 'Salvar backup' }).click()]);
  expect(baixado.suggestedFilename()).toMatch(/^sei-pro-max-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(ws.locator('.sm-aviso[role="status"]')).toContainText('Backup salvo: 1 nota e 1 favorito.');
  const caminho = await baixado.path();

  await ws.getByRole('button', { name: 'Apagar todas as notas' }).click();
  await ws.getByRole('alertdialog').getByRole('button', { name: 'Apagar todas' }).click();
  await expect(ws.getByText('Notas locais: 0')).toBeVisible();
  await painel.getByRole('button', { name: /Remover dos favoritos/ }).click();
  await expect(ws.locator('.sm-aviso[role="status"]')).toContainText('removido dos favoritos');

  const [seletor] = await Promise.all([p.waitForEvent('filechooser'), ws.getByRole('button', { name: 'Restaurar de um arquivo…' }).click()]);
  await seletor.setFiles(caminho);
  const conferencia = ws.getByRole('alertdialog', { name: /^Backup de/ });
  await expect(conferencia).toContainText('Entram: 1 nota e 1 favorito.');
  await expect(conferencia.getByRole('button', { name: 'Restaurar' })).toBeFocused();
  await expect(ws.getByText('Notas locais: 0')).toBeVisible(); // conferir não grava
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/backup.png` });
  await conferencia.getByRole('button', { name: 'Restaurar' }).click();
  await expect(ws.locator('.sm-aviso[role="status"]')).toContainText('Backup restaurado: 1 nota, 1 favorito.');
  await expect(ws.getByText('Notas locais: 1')).toBeVisible();
  await expect(painel.getByRole('button', { name: /Remover dos favoritos/ })).toBeVisible();
  await expect(ws.getByRole('button', { name: 'Restaurar de um arquivo…' })).toBeFocused();
  expect(pedidos).toEqual([]);
});
