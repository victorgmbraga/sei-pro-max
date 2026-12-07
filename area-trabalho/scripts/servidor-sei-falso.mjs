#!/usr/bin/env node
/**
 * "SEI falso" para os testes de ponta a ponta e para experimentar a extensão sem um SEI real.
 *
 * Serve as telas REAIS ANONIMIZADAS do upstream (`sei-nucleo/tests/fixtures/sei41`: SEI SP Treinamento 4.1.5, com
 * hashes zerados e nomes trocados) conforme o parâmetro `acao`, em Latin-1 como o SEI entrega. Não implementa regra
 * nenhuma do SEI: é um roteador de fixtures, só para leitura. Conteúdo de documento é gerado aqui, fictício.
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
};
const ROTAS_SEI5 = { ...ROTAS, procedimento_controlar: 'sei5/controle_gerados.html' };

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
<script>document.title = 'script executou';</script>
</body></html>`;
}

export function criarServidorSeiFalso() {
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    // Corpo de POST (paginação, histórico) é descartado: as respostas são sempre a mesma fixture.
    req.resume();
    const responder = (status, tipo, corpo) => {
      res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
      res.end(corpo);
    };
    if (!/\/sei\/controlador(_ajax)?\.php$/.test(url.pathname)) return responder(404, 'text/plain', '');
    const acao = url.searchParams.get('acao') ?? '';
    if (acao === 'documento_visualizar' || acao === 'documento_download_anexo') {
      return responder(200, 'text/html; charset=iso-8859-1', latin1(documentoFicticio(url.searchParams.get('id_documento') ?? '')));
    }
    const nome = (url.pathname.startsWith('/sei5/') ? ROTAS_SEI5 : ROTAS)[acao];
    if (!nome) {
      return responder(200, 'text/html; charset=iso-8859-1', latin1(`<html><body><div id="divInfraExcecao">Tela "${escapar(acao)}" não existe no SEI falso.</div></body></html>`));
    }
    return responder(200, 'text/html; charset=iso-8859-1', latin1(fixture(nome)));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.argv[2] ?? process.env.PORTA ?? 8765);
  criarServidorSeiFalso().listen(porta, '127.0.0.1', () => {
    console.log(`SEI falso em http://127.0.0.1:${porta}/sei/controlador.php?acao=procedimento_controlar`);
    console.log('No Chromium: --host-resolver-rules="MAP sei.exemplo.gov.br 127.0.0.1" e abra');
    console.log(`  http://sei.exemplo.gov.br:${porta}/sei/controlador.php?acao=procedimento_controlar`);
  });
}
