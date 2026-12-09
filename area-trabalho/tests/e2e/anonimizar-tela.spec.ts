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
