#!/usr/bin/env node
/**
 * "SEI falso" para os testes de ponta a ponta e para experimentar a extensão sem um SEI real.
 *
 * Serve as telas REAIS ANONIMIZADAS do upstream (`sei-nucleo/tests/fixtures/sei41`: SEI SP Treinamento 4.1.5, com
 * hashes zerados e nomes trocados) conforme o parâmetro `acao`, em Latin-1 como o SEI entrega. Não implementa regra
 * nenhuma do SEI: é um roteador de fixtures. Conteúdo de documento é gerado aqui, fictício.
 *
 * Escritas (Entrega 2): os formulários das ações do processo são as telas reais. O POST de gravação NÃO muda nada:
 * fica registrado em memória (acao + campos decodificados de Latin-1) e a resposta é um redirecionamento para a tela
 * do processo (`arvore_visualizar`), que é o que as funções de escrita do núcleo aceitam como "saiu do formulário".
 * Só para os testes, fora do `controlador.php`:
 *   GET  /__sei-falso/escritas  -> { "escritas": [{ "acao", "idProcedimento", "campos": [[nome, valor], ...] }] }
 *   POST /__sei-falso/zerar     -> limpa o registro (204)
 * Incluir documento (Entrega 3 · B): `documento_escolher_tipo` por GET é a tela real. O POST dela é NAVEGAÇÃO, não
 * gravação (registrado à parte em `navegacoes`): sem `hdnIdSerie` devolve a mesma tela (lista "todos os tipos"); com
 * `hdnIdSerie` devolve a tela de cadastro, que é uma APROXIMAÇÃO (não há captura da tela de cadastro): a tela real
 * "Alterar Documento" (`sei41/despacho_alterar.html`, mesmo formulário `#frmDocumentoCadastro`) apontando para
 * `documento_cadastrar`, com o tipo escolhido e sem descrição, como faz o teste do `sei-nucleo`. O POST de
 * `documento_cadastrar` é a gravação: registrado em `escritas` e respondido com a tela do processo; a partir daí a
 * árvore (`procedimento_visualizar`) traz um documento fictício a mais por cadastro (nó copiado do Despacho 0103947,
 * com id e número fictícios). A resposta real do cadastro (que abre o editor) também não tem captura.
 *   GET  /__sei-falso/escritas  -> { ..., "navegacoes": [{ "acao", "idSerie" }] }
 * Ações sem tela capturada ficam SEM rota (o SEI falso responde com a página de exceção): o autocompletar de unidade
 * do envio (`unidade_auto_completar_envio_processo`), a tela de Concluir Processo e a reabertura.
 *
 * PDF do processo (Entrega 3 · A): `procedimento_gerar_pdf` é a tela REAL do SEI 4.1; a lupa `documento_selecionar` é
 * SINTÉTICA (como a de `sei-nucleo/tests/verificar-acoes-lote.ts`, feita a partir de `documento_selecao.php` do SEI 5)
 * e oferece os documentos da árvore menos os vídeos (sem PDF). O POST de geração NÃO é escrita de processo: fica num
 * registro à parte e a resposta é a mesma tela com o `ifrDownload` apontando para um `exibir_arquivo`, que serve um PDF
 * fictício.
 *   GET  /__sei-falso/pdfs      -> { "pdfs": [{ "idProcedimento", "campos": [[nome, valor], ...] }] }
 *   (o /__sei-falso/zerar também limpa este registro)
 *
 * Acompanhamento Especial: as páginas 1, 2, 3 e 14 (de 14) são as capturas REAIS do SEI 5.0.4; as páginas 4 a 13 são
 * SINTÉTICAS, a 3ª com a página, a legenda, os ids e os números de processo trocados (`00003.` a `00012.`). As páginas
 * 2, 3 e 14 vêm de outra captura que a 1ª, com os números fictícios recomeçando do 1: aqui eles ganham o prefixo
 * `00099.`, para que o mesmo número não apareça em dois processos. Como o SEI real, o SEI falso LEMBRA a última página
 * pedida: o GET devolve essa página e o POST do formulário (paginação, só leitura) muda a lembrada. Só para os testes:
 *   GET  /__sei-falso/escritas  -> { ..., "paginacoes": [{ "pagina", "campos": [nome, ...] }], "paginaLembrada" }
 *   POST /__sei-falso/acompanhamento?falhar=N -> o POST da página N (base 0) passa a responder 500 (204)
 *   (o /__sei-falso/zerar também limpa este registro, a falha e volta a lembrada à 1ª página)
 *
 * Blocos de Assinatura: o mesmo esquema. As páginas 1, 2 e 7 (de 7, 311 blocos) são as capturas REAIS do SEI 5.0.4;
 * as páginas 3 a 6 são SINTÉTICAS, a 2ª com a página, a legenda e os ids dos blocos trocados (o número da página na
 * frente do id). A página lembrada e o registro dos POSTs são separados dos do acompanhamento:
 *   GET  /__sei-falso/escritas  -> { ..., "paginacoesBlocos": [{ "pagina", "campos" }], "blocoLembrado" }
 *   POST /__sei-falso/blocos?falhar=N -> o POST da página N (base 0) passa a responder 500 (204)
 *
 * Sessão encerrada: com ela ligada, TODO pedido ao `controlador.php`/`controlador_ajax.php` (GET ou POST) é
 * respondido com um redirecionamento para `/sip/login.php`, que é o que o `sei-nucleo` trata como sessão encerrada
 * (`verificarPagina`: o SEI redireciona para o login do SIP). Nada é gravado nem paginado nesse estado. A tela de
 * login servida é SINTÉTICA (não há captura): só o endereço importa.
 *   POST /__sei-falso/sessao?encerrada=1|0 -> liga ou desliga (204); o /__sei-falso/zerar desliga
 *   GET  /__sei-falso/escritas  -> { ..., "negadas": [{ "metodo", "acao" }] } (pedidos recusados por sessão encerrada)
 *
 * Outra unidade: o Controle pedido com `infra_unidade_atual=110000002` é a mesma tela real com a unidade trocada no
 * cabeçalho e nos links (sigla TESTE2), sem o processo 001.00000003/2026-62 e com o 99991.000052/2023-22 trocado por
 * um processo que só essa unidade tem (99992.000099/2026-01, id 912825). Variação SINTÉTICA, para conferir que o SEI
 * Pro Max separa o que é de cada unidade. A tela de troca de unidade (`infra_trocar_unidade`) não tem captura nem rota.
 *
 * Uso: node scripts/servidor-sei-falso.mjs [porta]  (padrão 8765)
 * O endereço precisa casar com os padrões do manifesto (`*://*.br/sei/*`): no Chromium, mapeie um nome .br para
 * 127.0.0.1 com --host-resolver-rules="MAP sei.exemplo.gov.br 127.0.0.1" e abra
 * http://sei.exemplo.gov.br:8765/sei/controlador.php?acao=procedimento_controlar
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const FIXTURES = new URL('../../sei-nucleo/tests/fixtures/', import.meta.url);

/** acao do SEI -> fixture (só telas de leitura). SEI 4.1 em /sei/; SEI 5 em /sei5/sei/ (só o que há captura real). */
const ROTAS = {
  procedimento_controlar: 'sei41/caixa.html',
  procedimento_trabalhar: 'sei41/trabalhar.html',
  procedimento_visualizar: 'sei41/arvore_completa.html',
  procedimento_consultar_historico: 'sei41/historico.html',
  protocolo_pesquisa_rapida: 'sei41/trabalhar.html',
  // Consultar/Alterar Processo (dados do processo): a árvore oferece `procedimento_alterar`; a consulta usa a mesma tela.
  procedimento_alterar: 'sei41/p_procedimento_alterar.html',
  procedimento_consultar: 'sei41/p_procedimento_alterar.html',
  // Tela do processo (quadro da direita): para onde as gravações redirecionam.
  arvore_visualizar: 'sei41/processo_visualizar.html',
  // Formulários das ações que a árvore (`arvore_completa.html`, processo 148265) oferece.
  anotacao_registrar: 'sei41/p_anotacao_registrar.html',
  procedimento_atualizar_andamento: 'sei41/p_procedimento_atualizar_andamento.html',
  procedimento_atribuicao_cadastrar: 'sei41/p_procedimento_atribuicao_cadastrar.html',
  // Sem acompanhamento no processo, o SEI abre direto o formulário de cadastro (a captura veio de `acompanhamento_cadastrar`).
  acompanhamento_gerenciar: 'sei41/p_acompanhamento_gerenciar.html',
  acompanhamento_cadastrar: 'sei41/p_acompanhamento_gerenciar.html',
  andamento_marcador_gerenciar: 'sei41/p_andamento_marcador_gerenciar.html',
  andamento_marcador_cadastrar: 'sei41/marcador_cadastrar.html',
  procedimento_enviar: 'sei41/p_procedimento_enviar.html',
  // Entrega 3 · B: "Incluir Documento" (tela real "Escolher Tipo do Documento").
  documento_escolher_tipo: 'sei41/p_documento_escolher_tipo.html',
  // Acompanhamento Especial: só há captura do SEI 5.0.4 (678 registros); serve também em /sei/, porque o menu do
  // Controle do SEI 4.1 (`caixa.html`) é o que tem o link. As páginas: `paginaDoAcompanhamento`.
  acompanhamento_listar: 'sei5/acompanhamento_listar.html',
  // Blocos de Assinatura: idem (311 blocos). As páginas: `paginaDosBlocos`.
  bloco_assinatura_listar: 'sei5/bloco_assinatura_listar.html',
  // Blocos de Reunião (26 blocos, uma página) e Blocos Internos (a lista vazia: é a única captura real).
  bloco_reuniao_listar: 'sei5/bloco_reuniao_listar.html',
  bloco_interno_listar: 'sei5/bloco_interno_listar.html',
  // Itens de um bloco: a tela muda com a lista de origem (`acao_origem` do link que a lista entregou); ver
  // `ITENS_DO_BLOCO`. Esta é a de assinatura (captura real do SEI 5.0.4, bloco 910688), a mesma para qualquer bloco.
  rel_bloco_protocolo_listar: 'sei5/rel_bloco_assinatura_protocolo_listar.html',
};

/** Tela `rel_bloco_protocolo_listar` conforme a lista de onde veio o link (o SEI põe `acao_origem` nele). */
const ITENS_DO_BLOCO = {
  bloco_reuniao_listar: 'sei5/rel_bloco_reuniao_protocolo_listar.html',
  bloco_interno_listar: 'sei5/rel_bloco_protocolo_listar.html',
};

/** POST nestas ações é gravação: registrado e respondido com redirecionamento, sem fixture. */
const ESCRITAS = new Set([
  'anotacao_registrar',
  'procedimento_atualizar_andamento',
  'procedimento_atribuicao_cadastrar',
  'acompanhamento_cadastrar',
  'acompanhamento_alterar',
  'andamento_marcador_cadastrar',
  'andamento_marcador_remover',
  'procedimento_enviar',
  'documento_cadastrar', // Entrega 3 · B: só o POST do cadastro cria o documento
]);
const ROTAS_SEI5 = {
  ...ROTAS,
  procedimento_controlar: 'sei5/controle_gerados.html',
  procedimento_visualizar: 'sei5/arvore_processo.html',
  documento_escolher_tipo: 'sei5/documento_externo_escolher.html',
};

const cache = new Map();
function fixture(nome) {
  if (!cache.has(nome)) {
    const bruto = readFileSync(new URL(nome, FIXTURES), 'utf8').replace(/^<!-- url: .*? -->\n/, '');
    cache.set(nome, bruto);
  }
  return cache.get(nome);
}

/** Texto -> bytes Latin-1; o que não cabe vira referência numérica (o SEI faz o mesmo). */
function latin1(texto) {
  const seguro = texto.replace(/[^\u0000-ÿ]/gu, (c) => `&#${c.codePointAt(0)};`);
  return Buffer.from(seguro, 'latin1');
}

const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function documentoFicticio(id) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="iso-8859-1"><title>Documento ${escapar(id)}</title></head>
<body style="font-family: Georgia, serif; max-width: 720px; margin: 32px auto">
<h1 id="titulo-documento-ficticio">Documento fictício ${escapar(id)}</h1>
<p>Conteúdo gerado pelo SEI falso dos testes do SEI Pro Max. Não corresponde a nenhum documento real.</p>
<img id="imagem-documento-ficticio" alt="" width="40" height="40" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40'%3E%3Crect width='40' height='40' fill='%23c00'/%3E%3C/svg%3E">
<script>document.title = 'script executou';</script>
</body></html>`;
}

/** Um valor x-www-form-urlencoded em Latin-1 (como o SEI e o núcleo enviam): cada %XX é um byte = um caractere. */
const decodificar = (s) => s.replace(/\+/g, ' ').replace(/%([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

/** Corpo de formulário -> pares [nome, valor], na ordem e com repetições. */
export function camposDoCorpo(bytes) {
  const texto = bytes.toString('latin1');
  if (!texto) return [];
  return texto.split('&').map((par) => {
    const i = par.indexOf('=');
    return i < 0 ? [decodificar(par), ''] : [decodificar(par.slice(0, i)), decodificar(par.slice(i + 1))];
  });
}

export function criarServidorSeiFalso() {
  /** Gravações recebidas desde o início (ou o último zerar). Só em memória. */
  const escritas = [];
  // Entrega 3 · B: POSTs de navegação da inclusão de documento (escolha do tipo) e documentos criados.
  const navegacoes = [];
  const criados = { n: 0 };
  const pdfs = []; // Entrega 3 · A: POSTs de geração de PDF (não são escrita)
  const paginacoes = []; // Acompanhamento Especial: POSTs de paginação (leitura)
  const paginacoesBlocos = []; // Blocos de Assinatura: idem
  // Listas paginadas do SEI: cada uma lembra a sua página, como o SEI real.
  const listas = {
    acompanhamento_listar: { lembrada: 0, falhar: -1, registro: paginacoes, pagina: paginaDoAcompanhamento },
    bloco_assinatura_listar: { lembrada: 0, falhar: -1, registro: paginacoesBlocos, pagina: paginaDosBlocos },
  };
  const acompanhamento = listas.acompanhamento_listar;
  const sessao = { encerrada: false, negadas: [] };
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const responder = (status, tipo, corpo) => {
      res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
      res.end(corpo);
    };
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', () => {
      const corpo = Buffer.concat(partes);
      if (url.pathname === '/__sei-falso/escritas' && req.method === 'GET') {
        return responder(200, 'application/json; charset=utf-8', JSON.stringify({ escritas, navegacoes, paginacoes, paginaLembrada: acompanhamento.lembrada, paginacoesBlocos, blocoLembrado: listas.bloco_assinatura_listar.lembrada, negadas: sessao.negadas }));
      }
      // Entrega 3 · A
      if (url.pathname === '/__sei-falso/pdfs' && req.method === 'GET') {
        return responder(200, 'application/json; charset=utf-8', JSON.stringify({ pdfs }));
      }
      if (url.pathname === '/__sei-falso/zerar' && req.method === 'POST') pdfs.length = 0;
      if ((url.pathname === '/__sei-falso/acompanhamento' || url.pathname === '/__sei-falso/blocos') && req.method === 'POST') {
        const lista = url.pathname.endsWith('/blocos') ? listas.bloco_assinatura_listar : acompanhamento;
        lista.falhar = Number(url.searchParams.get('falhar') ?? -1);
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (url.pathname === '/__sei-falso/anexo' && req.method === 'POST') {
        const tipo = url.searchParams.get('tipo') ?? '';
        if (!Object.hasOwn(ARQUIVOS_DO_ANEXO, tipo)) return responder(400, 'text/plain', 'tipo de anexo desconhecido');
        tipoDoAnexo = tipo;
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (url.pathname === '/__sei-falso/sessao' && req.method === 'POST') {
        sessao.encerrada = url.searchParams.get('encerrada') === '1';
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (url.pathname === '/sip/login.php') return responder(200, 'text/html; charset=iso-8859-1', latin1(TELA_LOGIN));
      if (url.pathname === '/__sei-falso/zerar' && req.method === 'POST') {
        sessao.encerrada = false;
        sessao.negadas.length = 0;
        escritas.length = 0;
        navegacoes.length = 0; // Entrega 3 · B
        for (const lista of Object.values(listas)) {
          lista.registro.length = 0;
          lista.lembrada = 0;
          lista.falhar = -1;
        }
        criados.n = 0;
        tipoDoAnexo = 'xlsx';
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (/^\/(sei5\/)?sei\/$/.test(url.pathname) && !sessao.encerrada) return responder(200, 'text/html; charset=iso-8859-1', latin1(paginaInicial(url.pathname)));
      if (!/\/sei\/controlador(_ajax)?\.php$/.test(url.pathname)) return responder(404, 'text/plain', '');
      const acao = url.searchParams.get('acao') ?? '';
      if (sessao.encerrada) {
        sessao.negadas.push({ metodo: req.method, acao });
        res.writeHead(302, { Location: '/sip/login.php?sigla_orgao_sistema=ORGAO&sigla_sistema=SEI', 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (acao === 'principal') return responder(200, 'text/html; charset=iso-8859-1', latin1(paginaInicial(url.pathname)));
      if (acao === 'procedimento_controlar' && url.searchParams.get('infra_unidade_atual') === UNIDADE_2 && !url.pathname.startsWith('/sei5/')) {
        return responder(200, 'text/html; charset=iso-8859-1', latin1(controleDaUnidade2()));
      }
      // Entrega 3 · B: escolha do tipo do documento (navegação: nada é criado aqui).
      if (req.method === 'POST' && acao === 'documento_escolher_tipo' && url.pathname.endsWith('/controlador.php')) {
        const idSerie = camposDoCorpo(corpo).find(([n]) => n === 'hdnIdSerie')?.[1] ?? '';
        navegacoes.push({ acao, idSerie });
        if (idSerie) return responder(200, 'text/html; charset=iso-8859-1', latin1(telaCadastroAproximada(idSerie)));
        return rotear(url, acao, responder, criados.n);
      }
      if (req.method === 'POST' && ESCRITAS.has(acao) && url.pathname.endsWith('/controlador.php')) {
        const idProcedimento = url.searchParams.get('id_procedimento') ?? '';
        escritas.push({ acao, idProcedimento, campos: camposDoCorpo(corpo) });
        // Entrega 3 · B: o documento criado ganha um id fictício (a resposta real abriria o editor dele).
        const doc = acao === 'documento_cadastrar' ? `&id_documento=${ID_CRIADO_BASE + ++criados.n}` : '';
        const destino = `controlador.php?acao=arvore_visualizar&acao_origem=${encodeURIComponent(acao)}&id_procedimento=${encodeURIComponent(idProcedimento)}${doc}`;
        res.writeHead(302, { Location: destino, 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (rotaPdf(req, url, acao, corpo, responder, res, pdfs)) return; // Entrega 3 · A
      const lista = Object.hasOwn(listas, acao) && url.pathname.endsWith('/controlador.php') ? listas[acao] : undefined;
      if (lista) {
        if (req.method === 'POST') {
          const campos = camposDoCorpo(corpo);
          const pagina = Number(campos.find(([c]) => c === 'hdnInfraPaginaAtual')?.[1] ?? 0);
          lista.registro.push({ pagina, campos: campos.map(([c]) => c) });
          if (pagina === lista.falhar) return responder(500, 'text/plain', 'falha simulada');
          lista.lembrada = pagina;
        }
        return responder(200, 'text/html; charset=iso-8859-1', latin1(lista.pagina(lista.lembrada)));
      }
      // Pesquisa rápida: como o SEI real, redireciona para a tela do processo (id fora da caixa; URL assinada vira `linkProcesso`).
      if (req.method === 'POST' && acao === 'protocolo_pesquisa_rapida' && url.pathname.endsWith('/controlador.php')) {
        const destino = `controlador.php?acao=procedimento_trabalhar&acao_origem=protocolo_pesquisa_rapida&id_procedimento=999148&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=${H0}`;
        res.writeHead(302, { Location: destino, 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (acao === 'procedimento_trabalhar' && url.searchParams.get('id_procedimento') === '999148') {
        return responder(200, 'text/html; charset=iso-8859-1', latin1(fixture('sei41/trabalhar.html').replace(/id_procedimento=148265/g, 'id_procedimento=999148')));
      }
      // Os demais POSTs (paginação do Controle, histórico) respondem com a fixture, como um GET.
      return rotear(url, acao, responder, criados.n);
    });
  });
}

// Entrega 3 · A: PDF do processo ---------------------------------------------------------------------------------

const H0 = '0'.repeat(64);
/** Documentos da árvore `sei41/arvore_completa.html` que a lupa do PDF oferece (os vídeos 160177 e 160192 ficam de fora). */
const OFERECIDOS_PDF = [
  ['148266', 'Autorização 01 para assinatura de contrato 0094776'],
  ['148268', 'Despacho teste 0094793'],
  ['160172', 'Abaixo-Assinado Anexo Documentos da vistoria 0103925'],
  ['160173', 'Despacho 0103947'],
  ['160174', 'Despacho Maria Souza 0103948'],
  ['160175', 'Despacho Joao Lima 0103926'],
  ['160176', 'Despacho 0103927'],
  ['160178', 'Abaixo-Assinado Documentos da vistoria 0103949'],
  ['160179', 'Relatório Documentos da vistoria 0103969'],
  ['160180', 'Laudo teste B1.3 0103950'],
];

/** `documento_selecao.php` do SEI 5 (sintética): uma linha por documento, `chkInfraItemN` com value = id_documento. */
function telaSelecaoPdf(idProcedimento) {
  const linhas = OFERECIDOS_PDF.map(
    ([id, t], i) =>
      `<tr class="infraTrClara"><td><input class="infraCheckbox" id="chkInfraItem${i}" name="chkInfraItem${i}" title="${escapar(t)}" type="checkbox" value="${id}" onclick="infraSelecionarItens(this,'Infra');"/></td><td>${escapar(t)}</td></tr>`,
  ).join('\n');
  return `<html><head><title>SEI - Selecionar Documentos</title></head><body>
<form id="frmDocumentoSelecao" method="post" action="controlador.php?acao=documento_selecionar&acao_origem=documento_selecionar&id_procedimento=${escapar(idProcedimento)}&tipo_selecao_documento=PDF&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=${H0}">
<input type="hidden" id="hdnInfraPaginaAtual" name="hdnInfraPaginaAtual" value="0"/>
<table class="infraTable"><tr><th class="infraTh"></th><th class="infraTh">Documento</th></tr>
${linhas}
</table>
</form></body></html>`;
}

/** PDF 1.4 mínimo com uma página de texto fictício (ASCII). */
function pdfFicticio(texto) {
  const fluxo = `BT /F1 14 Tf 56 780 Td (${texto.replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, (c) => `\\${c}`)}) Tj ET`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let saida = '%PDF-1.4\n';
  const pos = objetos.map((o, i) => {
    const p = saida.length;
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return p;
  });
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}

/** Rotas do PDF do processo. Devolve `true` se respondeu. */
function rotaPdf(req, url, acao, corpo, responder, res, pdfs) {
  if (!url.pathname.endsWith('/controlador.php')) return false;
  const idProcedimento = url.searchParams.get('id_procedimento') ?? '';
  if (acao === 'documento_selecionar' && url.searchParams.get('tipo_selecao_documento') === 'PDF') {
    responder(200, 'text/html; charset=iso-8859-1', latin1(telaSelecaoPdf(idProcedimento)));
    return true;
  }
  if (acao === 'procedimento_gerar_pdf' && req.method === 'POST') {
    pdfs.push({ idProcedimento, campos: camposDoCorpo(corpo) });
    const link = `controlador.php?acao=exibir_arquivo&nome_arquivo=sei_pdf_ficticio_${pdfs.length}.pdf&nome_download=SEI-99906.713-630.000032_2025-82.pdf&acao_origem=procedimento_gerar_pdf&acao_retorno=procedimento_gerar_pdf&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=${H0}`;
    const tela = fixture('sei41/p_procedimento_gerar_pdf.html').replace(/<\/body>/i, `<script type="text/javascript">function inicializarDownload(){ document.getElementById('ifrDownload').src = '${link}'; }</script></body>`);
    responder(200, 'text/html; charset=iso-8859-1', latin1(tela));
    return true;
  }
  if (acao === 'procedimento_gerar_pdf') {
    responder(200, 'text/html; charset=iso-8859-1', latin1(fixture('sei41/p_procedimento_gerar_pdf.html')));
    return true;
  }
  if (acao === 'exibir_arquivo' && req.method === 'GET') {
    const nome = (url.searchParams.get('nome_download') ?? 'arquivo.pdf').replace(/[^\w.-]/g, '_');
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' });
    res.end(pdfFicticio('PDF ficticio do SEI falso (testes do SEI Pro Max).'));
    return true;
  }
  return false;
}

/** Telas de leitura: fixture por `acao` (GET, e os POSTs que não são gravação). */
/** Página `n` (base 0) do Acompanhamento Especial: captura real (0, 1, 2, 13) ou derivada da 3ª (3 a 12). */
const PAGINAS_ACOMPANHAMENTO = { 0: 'sei5/acompanhamento_listar.html', 1: 'sei5/acompanhamento_listar_p1.html', 2: 'sei5/acompanhamento_listar_p2.html', 13: 'sei5/acompanhamento_listar_p13.html' };
const segundaCaptura = (html) => html.replace(/\b00000([.-]\d)/g, '00099$1');
export function paginaDoAcompanhamento(n) {
  if (n === 0 || !(n >= 1 && n <= 13)) return fixture(PAGINAS_ACOMPANHAMENTO[0]);
  if (PAGINAS_ACOMPANHAMENTO[n]) return segundaCaptura(fixture(PAGINAS_ACOMPANHAMENTO[n]));
  const lote = String(n).padStart(5, '0');
  return fixture(PAGINAS_ACOMPANHAMENTO[2])
    .replace('name="hdnInfraPaginaAtual" value="2"', `name="hdnInfraPaginaAtual" value="${n}"`)
    .replace('(678 registros - 101 a 150)', `(678 registros - ${n * 50 + 1} a ${n * 50 + 50})`)
    .replace(/(id_procedimento=|id_acompanhamento=)(\d+)/g, (_, c, id) => `${c}${n}${id}`)
    .replace(/(name="chkInfraItem\d+"[^>]*value=")(\d+)"/g, (_, a, id) => `${a}${n}${id}"`)
    .replace(/acaoExcluir\('(\d+)'/g, (_, id) => `acaoExcluir('${n}${id}'`)
    .replace(/\b00000([.-]\d)/g, `${lote}$1`);
}

/** Página `n` (base 0) dos Blocos de Assinatura: captura real (0, 1, 6) ou derivada da 2ª (2 a 5). */
const PAGINAS_BLOCOS = { 0: 'sei5/bloco_assinatura_listar.html', 1: 'sei5/bloco_assinatura_listar_p1.html', 6: 'sei5/bloco_assinatura_listar_p6.html' };
export function paginaDosBlocos(n) {
  if (!(n >= 0 && n <= 6)) return fixture(PAGINAS_BLOCOS[0]);
  if (PAGINAS_BLOCOS[n]) return fixture(PAGINAS_BLOCOS[n]);
  const base = fixture(PAGINAS_BLOCOS[1]);
  const ids = new Set([...base.matchAll(/name="chkInfraItem\d+"[^>]*value="(\d+)"/g)].map((m) => m[1]));
  return base
    .replace('name="hdnInfraPaginaAtual" value="1"', `name="hdnInfraPaginaAtual" value="${n}"`)
    .replace('(311 registros - 51 a 100)', `(311 registros - ${n * 50 + 1} a ${n * 50 + 50})`)
    .replace(/(?<!\d)\d{6,8}(?!\d)/g, (id) => (ids.has(id) ? `${n}${id}` : id));
}

/**
 * Anexo do documento 160172 (na captura, um .zip sem visualização no SEI): aqui, uma planilha .xlsx fictícia ou, depois
 * de `POST /__sei-falso/anexo?tipo=docx` (ou `ods`, `odt`, `pptx`, `odp`), outro arquivo fictício (`/zerar` volta à planilha .xlsx).
 */
const ANEXO = '26976';
const ARQUIVOS_DO_ANEXO = { xlsx: 'planilha-ficticia.xlsx', docx: 'texto-ficticio.docx', ods: 'planilha-ficticia.ods', odt: 'texto-ficticio.odt', pptx: 'slides-ficticios.pptx', odp: 'slides-ficticios.odp' };
let tipoDoAnexo = 'xlsx';

/** Anexos da árvore (`id_anexo`) com ícone de PDF. */
const PDFS_DA_ARVORE = new Set(['26978', '26979', '26980', '26981']);

function rotear(url, acao, responder, criados = 0) {
  if (acao === 'documento_download_anexo' && url.searchParams.get('id_anexo') === ANEXO) {
    return responder(200, 'application/octet-stream', readFileSync(new URL(`../tests/fixtures/${ARQUIVOS_DO_ANEXO[tipoDoAnexo]}`, import.meta.url)));
  }
  if (acao === 'documento_download_anexo' && PDFS_DA_ARVORE.has(url.searchParams.get('id_anexo'))) return responder(200, 'application/pdf', pdfFicticio('Laudo ficticio do SEI falso.'));
  if (acao === 'documento_visualizar' || acao === 'documento_download_anexo') {
    return responder(200, 'text/html; charset=iso-8859-1', latin1(documentoFicticio(url.searchParams.get('id_documento') ?? '')));
  }
  const origem = url.searchParams.get('acao_origem') ?? '';
  const nome = acao === 'rel_bloco_protocolo_listar' && Object.hasOwn(ITENS_DO_BLOCO, origem) ? ITENS_DO_BLOCO[origem] : (url.pathname.startsWith('/sei5/') ? ROTAS_SEI5 : ROTAS)[acao];
  if (!nome) {
    return responder(200, 'text/html; charset=iso-8859-1', latin1(`<html><body><div id="divInfraExcecao">Tela "${escapar(acao)}" não existe no SEI falso.</div></body></html>`));
  }
  // Entrega 3 · B: a árvore mostra os documentos criados pelo cadastro.
  if (acao === 'procedimento_visualizar' && criados) return responder(200, 'text/html; charset=iso-8859-1', latin1(comDocumentosCriados(fixture(nome), criados)));
  return responder(200, 'text/html; charset=iso-8859-1', latin1(fixture(nome)));
}

// Sessão encerrada e outra unidade -----------------------------------------------------------------------------------

const TELA_LOGIN = `<!doctype html><html lang="pt-BR"><head><meta charset="iso-8859-1"><title>SEI - Login (SEI falso)</title></head>
<body><h1 id="login-sei-falso">Entrar no SEI</h1><p>Tela sintética do SEI falso: a sessão foi encerrada.</p></body></html>`;

const UNIDADE_2 = '110000002';

/** Página inicial do SEI: SINTÉTICA (não há captura), o Controle real (cabeçalho e menu) sem o formulário da lista. */
function paginaInicial(caminho) {
  return fixture(caminho.startsWith('/sei5/') ? ROTAS_SEI5.procedimento_controlar : ROTAS.procedimento_controlar)
    .replace(/<form[^>]*id="frmProcedimentoControlar"[\s\S]*?<\/form>/, '<div id="pagina-inicial-falsa"></div>');
}

/** O Controle real (`sei41/caixa.html`) visto de outra unidade: variação sintética (ver o cabeçalho deste arquivo). */
function controleDaUnidade2() {
  return fixture('sei41/caixa.html')
    .replace(/110000001/g, UNIDADE_2) // links e os campos do filtro, que levam o id da unidade no nome
    .replace(/(id="lnkInfraUnidade"[^>]*title=")Unidade de Teste 1("[^>]*>)TESTE</g, '$1Unidade de Teste 2$2TESTE2<')
    .replace(/<tr id="P154676"[\s\S]*?<\/tr>/, '')
    .replace(/112825/g, '912825')
    .replace(/99991\.(<wbr>)?000052\/2023-22/g, (_, wbr = '') => `99992.${wbr}000099/2026-01`);
}

// Entrega 3 · B ------------------------------------------------------------------------------------------------------

const ID_CRIADO_BASE = 999000;

/**
 * Tela de cadastro do documento novo: APROXIMAÇÃO a partir da tela real "Alterar Documento" (mesmo
 * `#frmDocumentoCadastro`), apontando para `documento_cadastrar`, com o tipo escolhido e os campos vazios.
 */
function telaCadastroAproximada(idSerie) {
  return fixture('sei41/despacho_alterar.html')
    .replace(/acao=documento_alterar&acao_origem=documento_alterar/g, 'acao=documento_cadastrar&acao_origem=documento_escolher_tipo')
    .replace(/(id="txtDescricao"[^>]*value=")[^"]*"/, '$1"')
    .replace(/(id="hdnIdSerie"[^>]*value=")[^"]*"/, `$1${idSerie.replace(/\D/g, '')}"`)
    .replace(/(id="hdnIdDocumento"[^>]*value=")[^"]*"/, '$1"');
}

/** A árvore real com N documentos fictícios a mais (cópias do nó do Despacho 0103947, id e número trocados). */
function comDocumentosCriados(html, n) {
  const no = /^Nos\[(\d+)\] = new infraArvoreNo\("DOCUMENTO","160173".*$/m.exec(html);
  const src = /^Nos\[\d+\]\.src = 'controlador\.php\?acao=documento_visualizar[^\n]*id_documento=160173[^\n]*$/m.exec(html);
  if (!no || !src) return html;
  let extra = '';
  for (let i = 1; i <= n; i += 1) {
    const id = String(ID_CRIADO_BASE + i);
    const numero = String(109000 + i).padStart(7, '0');
    const k = 900 + i;
    extra += `\n${no[0].replace(/^Nos\[\d+\]/, `Nos[${k}]`).replaceAll('160173', id).replaceAll('0103947', numero)}`;
    extra += `\n${src[0].replace(/^Nos\[\d+\]/, `Nos[${k}]`).replaceAll('160173', id)}`;
  }
  return html.replace(src[0], `${src[0]}${extra}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.argv[2] ?? process.env.PORTA ?? 8765);
  criarServidorSeiFalso().listen(porta, '127.0.0.1', () => {
    console.log(`SEI falso em http://127.0.0.1:${porta}/sei/controlador.php?acao=procedimento_controlar`);
    console.log('No Chromium: --host-resolver-rules="MAP sei.exemplo.gov.br 127.0.0.1" e abra');
    console.log(`  http://sei.exemplo.gov.br:${porta}/sei/controlador.php?acao=procedimento_controlar`);
  });
}
