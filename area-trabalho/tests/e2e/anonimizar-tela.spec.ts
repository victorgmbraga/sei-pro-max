/**
 * O script de captura anonimizada (`scripts/anonimizar-tela.js`), rodado como a pessoa roda: colado na página do SEI.
 * A "tela do SEI" aqui é servida pelo próprio Playwright (`page.route`), em Latin-1 como o SEI entrega: uma tela
 * FICTÍCIA com dados inventados em todos os lugares onde o SEI põe dado (barra do usuário, menu, filtros, tabela,
 * dicas, scripts, comentários) e a tela real anonimizada do SEI 4.1 (`p_acompanhamento_lista.html`). Sem extensão.
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const SCRIPT = readFileSync(new URL('../../scripts/anonimizar-tela.js', import.meta.url), 'utf8');
const H = (c: string) => c.repeat(64);
const ZEROS = '0'.repeat(64);

/** Serve `html` (Latin-1) em `url` e no mesmo endereço por fetch; roda o script; devolve o arquivo baixado e o retorno. */
async function capturar(page: import('@playwright/test').Page, url: string, html: string) {
  await page.route(`${new URL(url).origin}/**`, (r) => r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(html, 'latin1') }));
  const console_: string[] = [];
  page.on('console', (m) => console_.push(m.text()));
  await page.goto(url);
  const [download, retorno] = await Promise.all([page.waitForEvent('download'), page.evaluate(SCRIPT) as Promise<{ nome: string; linhas: number; sobras: string[] }>]);
  const arquivo = readFileSync((await download.path())!, 'utf8');
  return { arquivo, retorno, nome: download.suggestedFilename(), console: console_.join('\n') };
}

const FICTICIA = `<!DOCTYPE html>
<html lang="pt-br">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">
<title>SEI - Acompanhamento Especial</title>
<script type="text/javascript">
var nomeUsuario = 'Joana D\\'Ávila Lima';
var nomeUnicode = 'Joana D\\'\\u00c1vila Lima';
var siglaUnidade = "SEAD-GAB";
var contato = 'joana.lima@sead.orgao-teste.gov.br';
var portal = 'https://www.orgao-teste.gov.br/';
function acaoExcluir(id,desc){
  if (confirm("Confirma exclusão do acompanhamento do processo 12345.678901/2025-12?")){
    document.getElementById('frm').action='controlador.php?acao=acompanhamento_excluir&infra_hash=${H('a1')}';
  }
}
</script>
</head>
<body>
<div id="divInfraBarraSistemaPadraoD">
  <a id="lnkInfraUnidade" title="SEAD-GAB - Gabinete da Secretaria de Administração">SEAD-GAB</a>
  <a id="lnkUsuarioSistema" title="Joana D'Ávila Lima - joana.lima/SEAD">Joana D'Ávila Lima</a>
  <select id="selInfraUnidades"><option value="1" selected>SEAD-GAB</option><option value="2">SEAD-CPL</option></select>
</div>
<div id="divInfraSidebarMenu"><ul id="infraMenu">
<li><a href="controlador.php?acao=procedimento_controlar&infra_hash=${H('b2')}">Controle de Processos</a></li>
<li><a href="#" title="Menu da Joana">Painel da Joana</a></li>
</ul></div>
<div id="divInfraBarraLocalizacao" class="infraBarraLocalizacao">Acompanhamento Especial</div>
<form id="frm" method="post" action="controlador.php?acao=acompanhamento_listar&infra_hash=${H('d4')}">
<label for="selGrupoAcompanhamento">Grupo:</label>
<select id="selGrupoAcompanhamento"><option value="">Todos</option><option value="null">Nenhum</option><option value="31">Contratos TI</option></select>
<input type="hidden" id="hdnInfraPrefixoCookie" value="SEAD_SEI_joana_lima">
<input type="text" id="txtPalavras" value="parecer jurídico">
<table id="tblAcompanhamentos" class="infraTable">
<caption class="infraCaption">Lista de Acompanhamentos (2 registros):</caption>
<tr><th></th><th>Processo</th><th>Usuário</th><th>Grupo</th><th>Observação</th><th>Ações</th></tr>
<tr class="infraTrClara"><td><input type="checkbox" value="99871" title="12345.678901/2025-12 - Aquisição de notebooks"></td>
<td><a href="controlador.php?acao=procedimento_trabalhar&id_procedimento=5551234&infra_hash=${H('e5')}" onmouseover="return infraTooltipMostrar('Aquisição (urgente)','Obras');">12345.678901/2025-12</a></td>
<td><a title="Joana D'Ávila Lima" class="ancoraSigla">joana.lima@sead.orgao-teste.gov.br</a></td>
<td>Contratos TI</td><td>Ligar para Marcos Antônio; CNPJ 12.345.678/0001-90</td>
<td><a href="controlador.php?acao=acompanhamento_alterar&id_acompanhamento=99871&infra_hash=${H('f6')}"><img src="/infra_css/svg/alterar.svg" title="Alterar Acompanhamento"></a>
<a href="#" onclick="acaoExcluir('99871','12345.678901/2025-12');"><img src="/infra_css/svg/excluir.svg" title="Excluir Acompanhamento"></a></td></tr>
<tr class="infraTrEscura"><td><input type="checkbox" value="99872" title="99906.713-630.000009/2024-15 - Reforma"></td>
<td><a href="controlador.php?acao=procedimento_trabalhar&id_procedimento=5551299&infra_hash=${H('07')}">99906.713-630.000009/2024-15</a></td>
<td><a title="Carlos Mendes" class="ancoraSigla">carlos.mendes@sead.orgao-teste.gov.br</a></td>
<td></td><td>protocolo 00190000123202677</td><td></td></tr>
</table>
</form>
<div id="divInfraRodape">Dúvidas: joana.lima@sead.orgao-teste.gov.br</div>
<!-- gerado para Joana D'Ávila Lima -->
</body>
</html>`;

test('tela fictícia: nada do original sobra; estrutura, rótulos, datas e ids ficam', async ({ page }) => {
  const url = `https://sei.orgao-teste.gov.br/sei/controlador.php?acao=acompanhamento_listar&infra_hash=${H('9c')}`;
  const { arquivo, retorno, nome, console: log } = await capturar(page, url, FICTICIA);
  expect(nome).toBe('acompanhamento_listar.html');
  expect(retorno).toMatchObject({ linhas: 2, sobras: [] });
  for (const original of ['Joana', 'joana', 'Ávila', '\\u00c1vila', 'SEAD', 'Gabinete', 'Contratos TI', 'Marcos', 'notebooks', 'Obras', 'Carlos', 'carlos', 'Reforma', 'parecer jurídico', '12345', '678901', '99906', '00190', '12.345.678', 'orgao-teste', 'CPL', H('a1'), H('b2'), H('d4'), H('e5'), H('f6'), H('07'), H('9c')])
    expect(arquivo, original).not.toContain(original);
  expect(arquivo.startsWith(`<!-- url: https://sei.exemplo.gov.br/sei/controlador.php?acao=acompanhamento_listar&infra_hash=${ZEROS} -->\n<!DOCTYPE html>`)).toBe(true);
  for (const mantido of ['charset=utf-8', '>Acompanhamento Especial</div>', '>Controle de Processos<', '>Grupo:</label>', '<option value="">Todos</option>', '<option value="null">Nenhum</option>', 'title="Alterar Acompanhamento"', 'title="Excluir Acompanhamento"', 'id_procedimento=5551234', 'id_acompanhamento=99871', 'Lista de Acompanhamentos (2 registros):', '<th>Observação</th>', 'value="ORGAO_SEI_usuario_teste"', 'https://www.exemplo.gov.br/', `infra_hash=${ZEROS}`])
    expect(arquivo, mantido).toContain(mantido);
  // Números de processo: o mesmo original vira sempre o mesmo fictício, no mesmo formato.
  expect(arquivo.match(/00000\.000001\/0000-00/g)?.length).toBeGreaterThanOrEqual(3);
  expect(arquivo).toMatch(/>00000\.000-000\.00000\d\/0000-00</);
  // A célula inteira vira o rótulo da coluna (o CNPJ dentro dela some junto).
  expect(arquivo).toContain('<td>Observação 01</td>');
  // Usuários distintos continuam distintos (logins em forma de e-mail).
  const siglas = [...arquivo.matchAll(/class="ancoraSigla">([^<]*)</g)].map((m) => m[1]);
  expect(new Set(siglas).size).toBe(2);
  expect(log).toContain('Textos mantidos como estavam');
});

test('tela real anonimizada do SEI 4.1: os nomes que ainda restavam saem', async ({ page }) => {
  const bruto = readFileSync(new URL('../../../sei-nucleo/tests/fixtures/sei41/p_acompanhamento_lista.html', import.meta.url), 'utf8');
  const url = /^<!-- url: (\S+) -->/.exec(bruto)![1]!;
  const { arquivo, retorno } = await capturar(page, url, bruto.replace(/^<!-- url: .*? -->\n/, ''));
  expect(retorno.sobras).toEqual([]);
  for (const original of ['Fulano de Tal', '>compras<', 'teste acompanhamento especial 2607', 'aquisição de materiais', '99906', 'sei.sp.gov.br'])
    expect(arquivo, original).not.toContain(original);
  // `usuario.teste` já é o login fictício desta fixture: o script o reconhece e não troca de novo.
  for (const mantido of ['class="ancoraSigla">usuario.teste<', 'Lista de Acompanhamentos (1 registro):', 'title="Alterar Acompanhamento"', '26/07/2024 12:52:53', 'id_acompanhamento=6507'])
    expect(arquivo, mantido).toContain(mantido);
});

// ---- Listas com páginas: a 2ª e a última pelo mesmo POST do clique em "próxima página". ----

const URL_LISTA = `https://sei.orgao-teste.gov.br/sei/controlador.php?acao=acompanhamento_listar&infra_hash=${H('9c')}`;
const ACTION = `controlador.php?acao=acompanhamento_listar&acao_origem=acompanhamento_listar&infra_hash=${H('d4')}`;
/** Processos fictícios por página (o 1º da página 1 repete o último da 0, como numa lista que mudou entre leituras). */
const PROCESSOS = [['12345.000101/2025-01', '12345.000102/2025-02'], ['12345.000102/2025-02', '12345.000201/2025-03'], ['12345.000301/2025-04']];

const paginaFicticia = (n: number) => `<!DOCTYPE html>
<html lang="pt-br"><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - Acompanhamento Especial</title></head>
<body>
<a id="lnkUsuarioSistema" title="Joana D'Ávila Lima - joana.lima/SEAD">Joana D'Ávila Lima</a>
<form id="frmAcompanhamentoLista" method="post" action="${ACTION}">
<select id="selGrupoAcompanhamento" name="selGrupoAcompanhamento"><option value="">Todos</option><option value="31" selected>Contratos TI</option></select>
<input type="text" id="txtObservacao" name="txtObservacao" value="ação">
<input type="checkbox" name="chkInfraItem" value="1">
<input type="submit" name="sbmPesquisar" value="Pesquisar">
<div id="divInfraAreaPaginacaoSuperior">${n < 2 ? `<a id="lnkInfraProximaPaginaSuperior" href="javascript:void(0);" onclick="infraAcaoPaginar('+',${n},'Infra', null);">próxima</a> <a id="lnkInfraUltimaPaginaSuperior" href="javascript:void(0);" onclick="infraAcaoPaginar('=',2,'Infra', null);">última</a>` : ''}</div>
<table id="tblAcompanhamentos" class="infraTable">
<caption class="infraCaption">Lista de Acompanhamentos (5 registros - ${n * 2 + 1} a ${Math.min(n * 2 + 2, 5)}):</caption>
<tr><th>Processo</th><th>Usuário</th><th>Grupo</th><th>Observação</th></tr>
${PROCESSOS[n]!.map((p, i) => `<tr><td><a href="controlador.php?acao=procedimento_trabalhar&id_procedimento=${555000 + n * 10 + i}&infra_hash=${H('e5')}">${p}</a></td><td><a title="Carlos Mendes" class="ancoraSigla">carlos.mendes@sead.orgao-teste.gov.br</a></td><td>Contratos TI</td><td>Ligar para Marcos Antônio (página ${n})</td></tr>`).join('\n')}
</table>
<input type="hidden" id="hdnInfraItemId" name="hdnInfraItemId" value="77">
<input type="hidden" id="hdnInfraItensSelecionados" name="hdnInfraItensSelecionados" value="1,2">
<input type="hidden" id="hdnInfraHashCriterios" name="hdnInfraHashCriterios" value="17be025500630169f05b45d60a4c3ad0">
<input type="hidden" id="hdnInfraPaginaAtual" name="hdnInfraPaginaAtual" value="${n}">
<input type="hidden" id="hdnInfraPrefixoCookie" name="hdnInfraPrefixoCookie" value="SEAD_SEI_joana_lima">
</form>
</body></html>`;

/** Serve a lista: GET devolve a página 0; POST devolve a página pedida em `hdnInfraPaginaAtual` (ou `responder`). */
async function capturarPaginas(page: import('@playwright/test').Page, paginas: string, responder?: (n: number) => number, lembrada = 0) {
  const posts: { url: string; corpo: Buffer; tipo: string }[] = [];
  await page.route('https://sei.orgao-teste.gov.br/**', async (r) => {
    const req = r.request();
    let n = lembrada;
    if (req.method() === 'POST') {
      const corpo = req.postDataBuffer()!;
      posts.push({ url: req.url(), corpo, tipo: (await req.allHeaders())['content-type'] ?? '' });
      n = Number(/(?:^|&)hdnInfraPaginaAtual=(\d+)/.exec(corpo.toString('latin1'))?.[1] ?? 0);
      if (responder) n = responder(n);
    }
    await r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(paginaFicticia(n), 'latin1') });
  });
  const downloads: import('@playwright/test').Download[] = [];
  page.on('download', (d) => downloads.push(d));
  const console_: string[] = [];
  page.on('console', (m) => console_.push(m.text()));
  await page.goto(URL_LISTA);
  const script = SCRIPT.replace('const PAGINAS = [0];', `const PAGINAS = ${paginas};`);
  expect(script).not.toBe(SCRIPT);
  const retorno = (await page.evaluate(script)) as { arquivos?: { nome: string; linhas: number }[]; sobras?: string[] } | undefined;
  return { posts, downloads, retorno, console: () => console_.join('\n') };
}

test('lista com páginas: 2ª e última pelo POST do formulário, mesmos fictícios em todos os arquivos', async ({ page }) => {
  const { posts, downloads, retorno } = await capturarPaginas(page, "[0, 1, 'ultima']");
  expect(retorno?.sobras).toEqual([]);
  expect(retorno?.arquivos).toEqual([
    { nome: 'acompanhamento_listar.html', linhas: 2 },
    { nome: 'acompanhamento_listar_p1.html', linhas: 2 },
    { nome: 'acompanhamento_listar_p2.html', linhas: 1 },
  ]);
  // O POST: o action do formulário (que o SEI entregou), em Latin-1, os campos que o navegador mandaria; o último
  // devolve o SEI à página relida (a 1ª).
  expect(posts.map((p) => p.url)).toEqual([0, 1, 2].map(() => new URL(ACTION, URL_LISTA).href));
  for (const p of posts) expect(p.tipo).toBe('application/x-www-form-urlencoded; charset=ISO-8859-1');
  expect(posts.map((p) => p.corpo.toString('latin1'))).toEqual([1, 2, 0].map((n) =>
    `selGrupoAcompanhamento=31&txtObservacao=a%E7%E3o&hdnInfraItemId=&hdnInfraItensSelecionados=&hdnInfraHashCriterios=17be025500630169f05b45d60a4c3ad0&hdnInfraPaginaAtual=${n}&hdnInfraPrefixoCookie=SEAD_SEI_joana_lima`));

  await expect.poll(() => downloads.length).toBe(3);
  const arquivos = await Promise.all(downloads.map(async (d) => ({ nome: d.suggestedFilename(), texto: readFileSync((await d.path())!, 'utf8') })));
  const [p0, p1, p2] = arquivos.map((a) => a.texto);
  for (const { nome, texto } of arquivos)
    for (const original of ['Joana', 'joana', 'SEAD', 'Carlos', 'carlos', 'Contratos TI', 'Marcos', '12345', 'orgao-teste', H('9c'), H('d4'), H('e5')])
      expect(texto, `${nome}: ${original}`).not.toContain(original);
  expect(p0!.startsWith(`<!-- url: https://sei.exemplo.gov.br/sei/controlador.php?acao=acompanhamento_listar&infra_hash=${ZEROS} -->\n<!DOCTYPE html>`)).toBe(true);
  expect(p1!.startsWith(`<!-- url: https://sei.exemplo.gov.br/sei/controlador.php?acao=acompanhamento_listar&acao_origem=acompanhamento_listar&infra_hash=${ZEROS} -->\n<!-- post: hdnInfraPaginaAtual=1 (os demais campos: os do formulário da página relida, a 0) -->\n<!DOCTYPE html>`)).toBe(true);
  expect(p2).toContain('<!-- post: hdnInfraPaginaAtual=2 ');
  // O mesmo processo, grupo e usuário viram o mesmo fictício nas três páginas.
  const numeros = (t: string) => [...t.matchAll(/>(\d{5}\.\d{6}\/\d{4}-\d{2})</g)].map((m) => m[1]);
  expect([numeros(p0!), numeros(p1!), numeros(p2!)]).toEqual([
    ['00000.000001/0000-00', '00000.000002/0000-00'], ['00000.000002/0000-00', '00000.000003/0000-00'], ['00000.000004/0000-00']]);
  for (const t of [p0!, p1!, p2!]) {
    expect(t).toContain('<td>Grupo 01</td>');
    expect(t).toContain('<a title="Usuário 02" class="ancoraSigla">Usuário 01</a>');
  }
  expect(p1).toContain('Lista de Acompanhamentos (5 registros - 3 a 4):');
  expect(p1).toContain('id="hdnInfraPaginaAtual" name="hdnInfraPaginaAtual" value="1"');
  expect(p2).toContain('id_procedimento=555020');
});

test('lista com páginas: se o SEI devolve outra página, nada é salvo', async ({ page }) => {
  const { posts, downloads, retorno, console: log } = await capturarPaginas(page, '[0, 1]', () => 0);
  expect(posts).toHaveLength(2); // a página pedida e a volta à 1ª
  expect(retorno).toBeUndefined();
  expect(log()).toContain('a página 2 não veio (o SEI devolveu a página 1). Nada foi salvo.');
  await page.waitForTimeout(300);
  expect(downloads).toHaveLength(0);
});

test('sem pedir outras páginas, nenhum POST', async ({ page }) => {
  const { posts, downloads, retorno } = await capturarPaginas(page, '[0] /* padrão */');
  expect(posts).toHaveLength(0);
  expect(retorno?.arquivos).toEqual([{ nome: 'acompanhamento_listar.html', linhas: 2 }]);
  await expect.poll(() => downloads.length).toBe(1);
});

test('tela real do SEI 5.0.4: acha o formulário, a última página (14ª) e manda os campos dele', async ({ page }) => {
  const bruto = readFileSync(new URL('../../../sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html', import.meta.url), 'utf8');
  const url = /^<!-- url: (\S+) -->/.exec(bruto)![1]!;
  const html = bruto.replace(/^<!-- url: .*? -->\n/, '');
  const posts: string[] = [];
  await page.route(`${new URL(url).origin}/**`, async (r) => {
    const req = r.request();
    let corpo = html;
    if (req.method() === 'POST') {
      const pedido = req.postDataBuffer()!.toString('latin1');
      posts.push(`${req.url()} ${pedido}`);
      const n = /(?:^|&)hdnInfraPaginaAtual=(\d+)/.exec(pedido)![1];
      corpo = html.replace('name="hdnInfraPaginaAtual" value="0"', `name="hdnInfraPaginaAtual" value="${n}"`);
    }
    await r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(corpo, 'latin1') });
  });
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.goto(url);
  const retorno = (await page.evaluate(SCRIPT.replace('const PAGINAS = [0];', "const PAGINAS = [0, 1, 'ultima'];"))) as { arquivos: { nome: string }[]; sobras: string[] };
  expect(retorno.sobras).toEqual([]);
  expect(retorno.arquivos.map((a) => a.nome)).toEqual(['acompanhamento_listar.html', 'acompanhamento_listar_p1.html', 'acompanhamento_listar_p13.html']);
  await expect.poll(() => downloads.length).toBe(3);
  // O action do #frmAcompanhamentoLista que a tela entregou; os campos dele, só com a página trocada.
  const action = /<form id="frmAcompanhamentoLista"[^>]*action="([^"]+)"/.exec(html)![1]!.replace(/&amp;/g, '&');
  expect(posts.map((p) => p.split(' ')[0])).toEqual([1, 13, 0].map(() => new URL(action, url).href));
  const campos = (p: string) => p.split(' ')[1]!.split('&').map((c) => c.split('=')[0]);
  expect(campos(posts[0]!)).toEqual(campos(posts[1]!));
  expect(campos(posts[0]!)).toEqual(expect.arrayContaining(['hdnInfraPaginaAtual', 'hdnInfraHashCriterios', 'hdnInfraCampoOrd', 'hdnInfraTipoOrd', 'hdnInfraNroItens']));
  expect(posts.map((p) => /hdnInfraPaginaAtual=(\d+)/.exec(p)![1])).toEqual(['1', '13', '0']);
});

// ---- Blocos de assinatura: o estado do bloco é valor do SEI e fica; o resto sai. ----

const BLOCOS = `<!DOCTYPE html>
<html lang="pt-br"><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - Blocos de Assinatura</title></head>
<body>
<a id="lnkUsuarioSistema" title="Joana D'Ávila Lima - joana.lima/SEAD">Joana D'Ávila Lima</a>
<div id="divInfraSidebarMenu"><ul id="infraMenu"><li><a id="linkMenu5" class="infraAnchorMenu" aria-controls="collapseMenu"><img src="menu/blocos.svg"><span>Blocos</span></a>
<ul id="infraSubMenu5"><li><a id="linkMenu6" href="controlador.php?acao=bloco_assinatura_listar&infra_hash=${H('b2')}">Assinatura</a></li></ul></li></ul></div>
<form id="frmBlocoLista" method="post" action="controlador.php?acao=bloco_assinatura_listar&infra_hash=${H('d4')}">
<input type="checkbox" id="chkSinEstadoGerado" name="chkSinEstadoGerado" checked> <label for="chkSinEstadoGerado">Gerado</label>
<table id="tblBlocos" class="infraTable">
<caption class="infraCaption">Lista de Blocos de Assinatura (3 registros):</caption>
<tr><th></th><th>Número</th><th>Estado</th><th>Geradora</th><th>Disponibilização</th><th>Grupo</th><th>Descrição</th><th>Ações</th></tr>
<tr><td><input type="checkbox" value="88101"></td><td><a href="controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=88101&infra_hash=${H('e5')}">88101</a></td><td>Gerado</td><td><a title="Secretaria de Administração" class="ancoraSigla">SEAD-GAB</a></td><td></td><td>Contratos TI</td><td>Ofícios da Joana para o Marcos</td>
<td><a href="#" onclick="acaoAssinar('88101');"><img src="/infra_css/svg/assinar.svg" title="Assinar Documentos do Bloco"></a></td></tr>
<tr><td><input type="checkbox" value="88102"></td><td><a href="controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=88102&infra_hash=${H('e6')}">88102</a></td><td>Disponibilizado</td><td><a title="Secretaria de Administração" class="ancoraSigla">SEAD-GAB</a></td><td><a title="Procuradoria Setorial" class="ancoraSigla">SEAD-PROC</a></td><td></td><td>Parecer sobre notebooks</td><td></td></tr>
<tr><td><input type="checkbox" value="88103"></td><td><a href="controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=88103&infra_hash=${H('e7')}">88103</a></td><td>Retornado</td><td><a title="Secretaria de Administração" class="ancoraSigla">SEAD-GAB</a></td><td></td><td></td><td>Concluído?</td><td></td></tr>
</table>
<input type="hidden" id="hdnInfraPrefixoCookie" name="hdnInfraPrefixoCookie" value="SEAD_SEI_joana_lima">
</form></body></html>`;

test('blocos de assinatura: o estado (Gerado, Disponibilizado, Retornado) fica; nomes, unidades e descrições saem', async ({ page }) => {
  const url = `https://sei.orgao-teste.gov.br/sei/controlador.php?acao=bloco_assinatura_listar&infra_hash=${H('9c')}`;
  const { arquivo, retorno, nome } = await capturar(page, url, BLOCOS);
  expect(nome).toBe('bloco_assinatura_listar.html');
  expect(retorno).toMatchObject({ linhas: 3, sobras: [] });
  for (const original of ['Joana', 'SEAD', 'Secretaria', 'Procuradoria', 'Contratos TI', 'Ofícios', 'Marcos', 'notebooks', 'Concluído?', 'orgao-teste'])
    expect(arquivo, original).not.toContain(original);
  for (const mantido of ['<td>Gerado</td>', '<td>Disponibilizado</td>', '<td>Retornado</td>', '<label for="chkSinEstadoGerado">Gerado</label>', 'title="Assinar Documentos do Bloco"', 'id_bloco=88101', '>88101</a>', '<th>Estado</th>', '<span>Blocos</span>', 'Lista de Blocos de Assinatura (3 registros):'])
    expect(arquivo, mantido).toContain(mantido);
});

// ---- Documentos de um bloco de assinatura: quem assinou sai; a dica fixa do ícone ("Assinatura") fica. ----

const DOCUMENTOS_BLOCO = `<!DOCTYPE html>
<html lang="pt-br"><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - Documentos do Bloco de Assinatura 88101</title></head>
<body>
<div id="divInfraBarraLocalizacao">Documentos do Bloco de Assinatura 88101</div>
<form id="frmRelBlocoProtocoloLista" method="post" action="controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=88101&infra_hash=${H('f1')}">
<table id="tblProtocolosBlocos" class="infraTable">
<caption class="infraCaption">Lista de Processos/Documentos (1 registro):</caption>
<tr><th></th><th>Seq.</th><th>Processo</th><th>Documento</th><th>Tipo</th><th>Assinaturas</th><th>Anotações</th><th>Ações</th></tr>
<tr><td><input type="checkbox" value="5001-88101"></td><td data-label="Seq.">1</td><td data-label="Processo"><a href="controlador.php?acao=procedimento_trabalhar&id_procedimento=777&id_documento=5001&infra_hash=${H('f2')}" title="Aquisição de notebooks">12345.000777/2026-01</a></td>
<td data-label="Documento"><a href="#" title="Despacho">0104321</a></td><td data-label="Tipo">Despacho</td>
<td data-label="Assinaturas"><div class="divItemCelula"><div class="divIconeItemCelula"><img src="svg/tabela_item_celula.svg" title="Assinatura"></div><div class="divRotuloItemCelula">Joana D'Ávila Lima</div></div></td>
<td data-label="Anotações">Ver com o Marcos</td><td><a href="#" onclick="acaoAssinar('5001-88101');"><img src="svg/documento_assinar.svg" title="Assinar Documento"></a></td></tr>
</table>
<input type="hidden" id="hdnInfraPrefixoCookie" name="hdnInfraPrefixoCookie" value="SEAD_SEI_joana_lima">
</form></body></html>`;

test('documentos do bloco: assinante, processo e anotação saem; a dica "Assinatura" e o título da tela ficam', async ({ page }) => {
  const url = `https://sei.orgao-teste.gov.br/sei/controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=88101&infra_hash=${H('9d')}`;
  const { arquivo, retorno, nome } = await capturar(page, url, DOCUMENTOS_BLOCO);
  expect(nome).toBe('rel_bloco_protocolo_listar.html');
  expect(retorno).toMatchObject({ sobras: [] });
  for (const original of ['Joana', 'Marcos', 'notebooks', '12345.000777/2026-01', 'orgao-teste'])
    expect(arquivo, original).not.toContain(original);
  for (const mantido of ['title="Assinatura"', 'Documentos do Bloco de Assinatura 88101', '<th>Assinaturas</th>', 'title="Assinar Documento"', 'id_documento=5001'])
    expect(arquivo, mantido).toContain(mantido);
});

test('modo de páginas numa tela sem páginas: salva só a tela, sem POST', async ({ page }) => {
  const posts: string[] = [];
  await page.route('https://sei.orgao-teste.gov.br/**', (r) => {
    if (r.request().method() === 'POST') posts.push(r.request().url());
    return r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(BLOCOS, 'latin1') });
  });
  const downloads: string[] = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  await page.goto(`https://sei.orgao-teste.gov.br/sei/controlador.php?acao=bloco_assinatura_listar&infra_hash=${H('9c')}`);
  const retorno = (await page.evaluate(SCRIPT.replace('const PAGINAS = [0];', "const PAGINAS = [0, 1, 'ultima'];"))) as { arquivos: { nome: string }[]; sobras: string[] };
  expect(retorno.arquivos.map((a) => a.nome)).toEqual(['bloco_assinatura_listar.html']);
  expect(retorno.sobras).toEqual([]);
  expect(posts).toEqual([]);
  await expect.poll(() => downloads.length).toBe(1);
});

test('o SEI lembrava a 2ª página: o arquivo leva o número dela, a 1ª vem por POST e o SEI volta à 2ª', async ({ page }) => {
  const { posts, downloads, retorno } = await capturarPaginas(page, "[0, 1, 'ultima']", undefined, 1);
  expect(retorno?.sobras).toEqual([]);
  expect(retorno?.arquivos?.map((a) => a.nome)).toEqual(['acompanhamento_listar_p1.html', 'acompanhamento_listar.html', 'acompanhamento_listar_p2.html']);
  expect(posts.map((p) => /hdnInfraPaginaAtual=(\d+)/.exec(p.corpo.toString('latin1'))![1])).toEqual(['0', '2', '1']);
  await expect.poll(() => downloads.length).toBe(3);
  const relida = readFileSync((await downloads[0]!.path())!, 'utf8');
  expect(relida).toContain('Lista de Acompanhamentos (5 registros - 3 a 4):');
  expect(relida.split('\n')[1]).toMatch(/^<!DOCTYPE/); // a relida é GET: sem a linha do POST
});

// ---- Várias telas de uma vez (TELAS): pelos links do menu, mesmos fictícios em todos os arquivos. ----

/** Uma tela de lista mínima, com o menu do SEI 5 (atributo `link`) e uma tabela com o nome de quem aparece nela. */
const telaDoLote = (acao: string, linhas: string) => `<!DOCTYPE html>
<html lang="pt-br"><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - ${acao}</title></head>
<body>
<a id="lnkUsuarioSistema" title="Joana D'Ávila Lima - joana.lima/SEAD">Joana D'Ávila Lima</a>
<div id="divInfraSidebarMenu"><ul id="infraMenu">
<li><a id="linkMenu1" link="procedimento_controlar" href="controlador.php?acao=procedimento_controlar&infra_hash=${H('a1')}"><span>Controle de Processos</span></a></li>
<li><a id="linkMenu5" class="infraAnchorMenu" href="#infraSubMenu5"><span>Blocos</span></a><ul id="infraSubMenu5">
<li><a id="linkMenu7" link="bloco_interno_listar" href="controlador.php?acao=bloco_interno_listar&infra_item_menu=7&infra_hash=${H('b7')}"><span>Internos</span></a></li></ul></li>
<li><a id="linkMenu9" link="retorno_programado_listar" href="controlador.php?acao=retorno_programado_listar&infra_item_menu=9&infra_hash=${H('c9')}"><span>Retorno Programado</span></a></li>
</ul></div>
<table class="infraTable"><caption class="infraCaption">Lista:</caption><tr><th>Número</th><th>Descrição</th></tr>${linhas}</table>
<input type="hidden" id="hdnInfraPrefixoCookie" name="hdnInfraPrefixoCookie" value="SEAD_SEI_joana_lima">
</body></html>`;

test('várias telas de uma vez: os links do menu, um bloco com dois itens, os mesmos fictícios e aviso do que faltou', async ({ page }) => {
  const origem = 'https://sei.orgao-teste.gov.br';
  const gets: string[] = [];
  const posts: string[] = [];
  const bloco = (id: string) => `<a href="controlador.php?acao=rel_bloco_protocolo_listar&id_bloco=${id}&infra_hash=${H('d' + id.slice(-1))}">${id}</a>`;
  const telas: Record<string, string> = {
    procedimento_controlar: telaDoLote('procedimento_controlar', ''),
    bloco_interno_listar: telaDoLote('bloco_interno_listar', `<tr><td>${bloco('71')}</td><td>Reforma do prédio da Joana</td></tr><tr><td>${bloco('72')}</td><td>Contratos TI</td></tr>`),
    retorno_programado_listar: telaDoLote('retorno_programado_listar', '<tr><td>12345.000777/2026-01</td><td>Contratos TI</td></tr>'),
  };
  await page.route(`${origem}/**`, (r) => {
    const u = new URL(r.request().url());
    if (r.request().method() === 'POST') posts.push(u.href);
    else gets.push(u.href);
    const acao = u.searchParams.get('acao') ?? '';
    let html = telas[acao] ?? '<html><body>outra</body></html>';
    if (acao === 'rel_bloco_protocolo_listar') {
      // O bloco 71 tem um processo; o 72, dois: o script fica com o 72.
      const n = u.searchParams.get('id_bloco') === '71' ? 1 : 2;
      html = telaDoLote('rel_bloco_protocolo_listar', Array.from({ length: n }, (_, i) => `<tr><td>12345.00077${i}/2026-0${i}</td><td>Ofício para Joana</td></tr>`).join(''));
    }
    return r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(html, 'latin1') });
  });
  const downloads: Array<{ nome: string; caminho: Promise<string | null> }> = [];
  page.on('download', (d) => downloads.push({ nome: d.suggestedFilename(), caminho: d.path() }));
  const log: string[] = [];
  page.on('console', (m) => log.push(m.text()));
  await page.goto(`${origem}/sei/controlador.php?acao=procedimento_controlar&infra_hash=${H('a1')}`);
  gets.length = 0;
  const script = SCRIPT.replace('const TELAS = [];', "const TELAS = ['bloco_interno_listar', 'bloco_reuniao_listar', 'retorno_programado_listar'];");
  const retorno = (await page.evaluate(script)) as { arquivos: { nome: string; linhas: number }[]; sobras: string[]; avisos: string[] };
  expect(retorno.arquivos.map((a) => a.nome)).toEqual(['bloco_interno_listar.html', 'rel_bloco_protocolo_listar_bloco_interno_listar.html', 'retorno_programado_listar.html']);
  expect(retorno.sobras).toEqual([]);
  expect(retorno.avisos).toEqual(['bloco_reuniao_listar: não está no menu desta tela; não foi lida.']);
  // Só GETs, e só dos links que o SEI entregou (o menu e os números dos blocos), com o hash deles.
  expect(posts).toEqual([]);
  expect(gets.map((g) => new URL(g).searchParams.get('acao'))).toEqual(['bloco_interno_listar', 'rel_bloco_protocolo_listar', 'rel_bloco_protocolo_listar', 'retorno_programado_listar']);
  expect(gets[1]).toContain(`infra_hash=${H('d1')}`);
  await expect.poll(() => downloads.length).toBe(3);
  const arquivos = await Promise.all(downloads.map(async (d) => readFileSync((await d.caminho)!, 'utf8')));
  const tudo = arquivos.join('\n');
  for (const original of ['Joana', 'SEAD', 'Contratos TI', '12345.000777/2026-01', 'orgao-teste']) expect(tudo, original).not.toContain(original);
  // O mesmo texto vira o mesmo fictício em telas diferentes.
  const ficticio = /<td>(Descrição \d+)<\/td><\/tr><\/tbody><\/table>/.exec(arquivos[0]!)?.[1];
  expect(ficticio).toBeTruthy();
  expect(arquivos[2]).toContain(`<td>${ficticio}</td>`);
  expect(arquivos[1]).toContain('id_bloco=72');
  expect(log.join('\n')).toContain('Telas: bloco_interno_listar, rel_bloco_protocolo_listar, retorno_programado_listar');
});

// Tela do processo na interface original, com a estrutura de quadros da tela real do SEI 4.1 (`trabalhar.html`,
// `processo_visualizar.html`): a árvore (`procedimento_visualizar`), a moldura `arvore_visualizar` e, dentro dela, o
// `ifrVisualizacao`, onde abrem as telas de ação.
const ORIGEM_PROCESSO = 'https://sei.orgao-teste.gov.br';
const link = (acao: string, h: string) => `controlador.php?acao=${acao}&id_procedimento=555&infra_hash=${H(h)}`;
const AJAX = `controlador_ajax.php?acao_ajax=unidade_auto_completar_envio_processo&amp;infra_sistema=100000100&amp;infra_hash=${H('c3')}`;
function telasDoProcesso(acaoQuadro: string, quadro: string): Record<string, string> {
  const pagina = (titulo: string, corpo: string) =>
    `<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - ${titulo}</title></head><body>${corpo}</body></html>`;
  return {
    procedimento_trabalhar: pagina(
      'Processo',
      `<div id="divInfraBarraSistemaPadraoD"><a id="lnkInfraUnidade" title="SEAD-SEG - Segurança da Joana">SEG</a><a id="lnkUsuarioSistema" title="Joana Lima - joana.lima/SEAD">Joana Lima</a></div>
<iframe id="ifrArvore" name="ifrArvore" src="${link('procedimento_visualizar', 'a2')}"></iframe>
<iframe id="ifrConteudoVisualizacao" name="ifrConteudoVisualizacao" src="${link('arvore_visualizar', 'a3')}"></iframe>`,
    ),
    procedimento_visualizar: pagina('Árvore', '<div id="divArvore"><a>12345.678901/2025-12</a><span>Contratação da Joana</span></div><form id="frmArvore"></form>'),
    arvore_visualizar: pagina('Processo', `<form id="frmArvoreVisualizar"><div id="divArvoreAcoes">Barra</div></form><iframe id="ifrVisualizacao" name="ifrVisualizacao" src="${link(acaoQuadro, 'a4')}"></iframe>`),
    [acaoQuadro]: pagina('Tela do processo', quadro),
  };
}

async function capturarProcesso(page: import('@playwright/test').Page, telas: Record<string, string>, constantes: string, ajax?: string) {
  const pedidos: Array<{ metodo: string; url: string; corpo: Buffer | null; tipo?: string }> = [];
  await page.route(`${ORIGEM_PROCESSO}/**`, (r) => {
    const u = new URL(r.request().url());
    pedidos.push({ metodo: r.request().method(), url: u.href, corpo: r.request().postDataBuffer(), tipo: r.request().headers()['content-type'] });
    if (u.pathname.endsWith('controlador_ajax.php'))
      return r.fulfill({ status: 200, headers: { 'Content-Type': 'text/xml; charset=iso-8859-1' }, body: Buffer.from(ajax ?? '<itens></itens>', 'latin1') });
    const html = telas[u.searchParams.get('acao') ?? ''] ?? '<html><body>outra</body></html>';
    return r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(html, 'latin1') });
  });
  const downloads: Array<{ nome: string; caminho: Promise<string | null> }> = [];
  page.on('download', (d) => downloads.push({ nome: d.suggestedFilename(), caminho: d.path() }));
  const log: string[] = [];
  page.on('console', (m) => log.push(m.text()));
  await page.goto(`${ORIGEM_PROCESSO}/sei/${link('procedimento_trabalhar', 'a1')}`);
  await expect(page.frameLocator('#ifrConteudoVisualizacao').frameLocator('#ifrVisualizacao').locator('form').first()).toBeAttached();
  pedidos.length = 0;
  const script = SCRIPT.replace('const QUADRO = false;', 'const QUADRO = true;').replace("const TERMO_UNIDADE = '';", constantes);
  expect(script).not.toBe(SCRIPT);
  const retorno = (await page.evaluate(script)) as { arquivos: { nome: string; linhas: number }[]; sobras: string[]; avisos: string[] } | undefined;
  const arquivos = async () => Promise.all(downloads.map(async (d) => ({ nome: d.nome, texto: readFileSync((await d.caminho)!, 'utf8') })));
  return { pedidos, downloads, retorno, arquivos, log };
}

test('tela aberta dentro do processo (QUADRO): lê o quadro da direita do navegador, sem pedir nada ao SEI; árvore e moldura ficam de fora', async ({ page }) => {
  const quadro = `<div id="divInfraBarraLocalizacao">Concluir Processo</div>
<form id="frmConcluir" method="post" action="${link('procedimento_concluir', 'b1')}">
<label for="txtDataReabertura">Reabertura programada:</label><input type="text" id="txtDataReabertura" value="Prazo da Joana">
<table class="infraTable"><tr><th>Processo</th><th>Interessado</th></tr><tr><td>12345.678901/2025-12</td><td>Joana D'Ávila Lima</td></tr></table>
<button type="submit" id="sbmSalvar" name="sbmSalvar" class="infraButton">Salvar</button>
</form>`;
  const { pedidos, downloads, retorno, arquivos } = await capturarProcesso(page, telasDoProcesso('procedimento_concluir', quadro), "const TERMO_UNIDADE = '';");
  expect(retorno?.arquivos).toEqual([{ nome: 'procedimento_concluir.html', linhas: 1 }]);
  expect(retorno?.sobras).toEqual([]);
  expect(pedidos, 'nenhuma requisição: nem F5 da tela, nem o Salvar').toEqual([]);
  await expect.poll(() => downloads.length).toBe(1);
  const [{ texto }] = await arquivos();
  expect(texto.startsWith(`<!-- url: https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_concluir&id_procedimento=555&infra_hash=${ZEROS} -->\n<!-- quadro: ifrConteudoVisualizacao > ifrVisualizacao; o DOM da tela aberta, sem nova requisição`)).toBe(true);
  expect(texto).toContain('id="frmConcluir"');
  expect(texto).toContain('name="sbmSalvar"');
  expect(texto).toContain('Reabertura programada:');
  for (const original of ['Joana', 'joana', '12345.678901', 'orgao-teste', H('b1'), 'divArvore', 'frmArvoreVisualizar']) expect(texto, original).not.toContain(original);
});

test('QUADRO sem tela aberta dentro do processo: nada é salvo e o console diz o que fazer', async ({ page }) => {
  // Só a árvore e a moldura (nenhuma ação aberta no quadro da direita).
  const telas = telasDoProcesso('procedimento_concluir', '');
  telas.arvore_visualizar = '<!DOCTYPE html><html><body><form id="frmArvoreVisualizar"><div>Barra</div></form></body></html>';
  await page.route(`${ORIGEM_PROCESSO}/**`, (r) =>
    r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' }, body: Buffer.from(telas[new URL(r.request().url()).searchParams.get('acao') ?? ''] ?? '', 'latin1') }),
  );
  const downloads: unknown[] = [];
  page.on('download', (d) => downloads.push(d));
  const log: string[] = [];
  page.on('console', (m) => log.push(m.text()));
  await page.goto(`${ORIGEM_PROCESSO}/sei/${link('procedimento_trabalhar', 'a1')}`);
  await expect(page.frameLocator('#ifrConteudoVisualizacao').locator('#frmArvoreVisualizar')).toBeAttached();
  const retorno = await page.evaluate(SCRIPT.replace('const QUADRO = false;', 'const QUADRO = true;'));
  expect(retorno).toBeUndefined();
  expect(log.join('\n')).toContain('Nenhuma tela aberta dentro do processo');
  await page.waitForTimeout(300);
  expect(downloads).toHaveLength(0);
});

test('TERMO_UNIDADE: as sugestões do campo "Unidades" do Enviar Processo, pelo mesmo POST do sei-nucleo; siglas e nomes trocados', async ({ page }) => {
  const quadro = `<div id="divInfraBarraLocalizacao">Enviar Processo</div>
<form id="frmAtividadeListar" method="post" action="${link('procedimento_enviar', 'b2')}">
<label id="lblUnidades" for="txtUnidade">Unidades:</label><input type="text" id="txtUnidade"><input type="hidden" id="hdnIdUnidade">
<select id="selUnidades" multiple><option value="110000050">SEAD-SEG - Segurança da Joana</option></select>
<table class="infraTable"><tr><th>Processo</th></tr><tr><td>12345.678901/2025-12</td></tr></table>
</form>
<script type="text/javascript">
objAutoCompletarUnidade = new infraAjaxAutoCompletar('hdnIdUnidade','txtUnidade','${AJAX}');
objAutoCompletarUnidade.prepararExecucao = function(){ return 'palavras_pesquisa='+document.getElementById('txtUnidade').value+'&id_orgao=&unidade_atual=0'; };
</script>`;
  const xml = `<?xml version="1.0" encoding="iso-8859-1"?>
<itens><item id="110000050" descricao="SEAD-SEG - Segurança da Joana" complemento="Órgão da Joana"></item><item id="110000051" descricao="SEGOV - Gabinete do Governador"></item></itens>`;
  const { pedidos, downloads, retorno, arquivos } = await capturarProcesso(page, telasDoProcesso('procedimento_enviar', quadro), "const TERMO_UNIDADE = 'SEG';", xml);
  expect(retorno?.avisos).toEqual([]);
  expect(retorno?.sobras).toEqual([]);
  expect(retorno?.arquivos).toEqual([
    { nome: 'procedimento_enviar.html', linhas: 1 },
    { nome: 'unidade_auto_completar_envio_processo.xml', linhas: 2 },
  ]);
  // Um pedido só: o das sugestões, no endereço que a tela trouxe, com os campos do sei-nucleo, em Latin-1.
  expect(pedidos.map((p) => `${p.metodo} ${p.url}`)).toEqual([
    `POST ${ORIGEM_PROCESSO}/sei/controlador_ajax.php?acao_ajax=unidade_auto_completar_envio_processo&infra_sistema=100000100&infra_hash=${H('c3')}`,
  ]);
  expect(pedidos[0]!.corpo?.toString('latin1')).toBe('palavras_pesquisa=SEG&id_orgao=&unidade_atual=0');
  expect(pedidos[0]!.tipo).toBe('application/x-www-form-urlencoded; charset=ISO-8859-1');
  await expect.poll(() => downloads.length).toBe(2);
  const [tela, sugestoes] = (await arquivos()).map((a) => a.texto);
  expect(sugestoes!.startsWith(`<?xml version="1.0" encoding="iso-8859-1"?>\n<!-- url: https://sei.exemplo.gov.br/sei/controlador_ajax.php?acao_ajax=unidade_auto_completar_envio_processo&infra_sistema=100000100&infra_hash=${ZEROS} -->\n<!-- post: palavras_pesquisa=Termo 01&id_orgao=&unidade_atual=0 -->\n<itens>`)).toBe(true);
  // A mesma unidade vira o mesmo fictício na tela e nas sugestões; o separador " - " fica.
  // Um complemento sem " - " vira sigla fictícia (o que o SEI 5 põe nele aparece na captura).
  expect(sugestoes).toContain('<item id="110000050" descricao="SIGLA 01 - Unidade 01" complemento="SIGLA 02">');
  expect(sugestoes).toContain('<item id="110000051" descricao="SIGLA 03 - Unidade 02">');
  expect(tela).toContain('<option value="110000050">SIGLA 01 - Unidade 01</option>');
  for (const original of ['SEAD', 'SEGOV', 'Joana', 'Gabinete', 'Governador', 'Órgão', 'orgao-teste', H('c3')])
    for (const t of [tela!, sugestoes!]) expect(t, original).not.toContain(original);
});

test('calendário (retorno programado): meses e dias da semana ficam; nomes saem; "SEG" da barra da unidade também sai', async ({ page }) => {
  const html = `<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1"><title>SEI - Retorno Programado</title></head><body>
<div id="divInfraBarraSistemaPadraoD"><a id="lnkInfraUnidade">SEG</a></div>
<table class="infraTable" id="tblCalendario"><tr><td colspan="7" class="mes">Dezembro de 2026</td></tr>
<tr><td>Dom</td><td>Seg</td><td>Ter</td><td>Qua</td><td>Qui</td><td>Sex</td><td>Sáb</td></tr>
<tr><td>D</td><td>S</td><td>T</td><td>Q</td><td>Q</td><td>S</td><td>S</td></tr>
<tr><td>Segunda-feira</td><td title="Retorno da Joana Lima">14</td><td>Março/2027</td></tr></table>
</body></html>`;
  const { arquivo, retorno } = await capturar(page, `${ORIGEM_PROCESSO}/sei/controlador.php?acao=retorno_programado_listar&infra_hash=${H('a1')}`, html);
  expect(retorno.sobras).toEqual([]);
  for (const t of ['Dezembro de 2026', 'Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Segunda-feira', 'Março/2027']) expect(arquivo, t).toContain(`>${t}</td>`);
  expect(arquivo).toContain('<td>D</td><td>S</td><td>T</td>');
  expect(arquivo).not.toContain('Joana');
  expect(arquivo).not.toMatch(/id="lnkInfraUnidade">SEG</);
});
