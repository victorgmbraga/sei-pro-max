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
 * Ações sem tela capturada ficam SEM rota (o SEI falso responde com a página de exceção): o autocompletar de unidade
 * do envio (`unidade_auto_completar_envio_processo`), a tela de Concluir Processo e a reabertura.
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
]);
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
        return responder(200, 'application/json; charset=utf-8', JSON.stringify({ escritas }));
      }
      if (url.pathname === '/__sei-falso/zerar' && req.method === 'POST') {
        escritas.length = 0;
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        return res.end();
      }
      if (!/\/sei\/controlador(_ajax)?\.php$/.test(url.pathname)) return responder(404, 'text/plain', '');
      const acao = url.searchParams.get('acao') ?? '';
      if (req.method === 'POST' && ESCRITAS.has(acao) && url.pathname.endsWith('/controlador.php')) {
        const idProcedimento = url.searchParams.get('id_procedimento') ?? '';
        escritas.push({ acao, idProcedimento, campos: camposDoCorpo(corpo) });
        const destino = `controlador.php?acao=arvore_visualizar&acao_origem=${encodeURIComponent(acao)}&id_procedimento=${encodeURIComponent(idProcedimento)}`;
        res.writeHead(302, { Location: destino, 'Cache-Control': 'no-store' });
        return res.end();
      }
      // Os demais POSTs (paginação do Controle, histórico, pesquisa rápida) respondem com a fixture, como um GET.
      return rotear(url, acao, responder);
    });
  });
}

/** Telas de leitura: fixture por `acao` (GET, e os POSTs que não são gravação). */
function rotear(url, acao, responder) {
  if (acao === 'documento_visualizar' || acao === 'documento_download_anexo') {
    return responder(200, 'text/html; charset=iso-8859-1', latin1(documentoFicticio(url.searchParams.get('id_documento') ?? '')));
  }
  const nome = (url.pathname.startsWith('/sei5/') ? ROTAS_SEI5 : ROTAS)[acao];
  if (!nome) {
    return responder(200, 'text/html; charset=iso-8859-1', latin1(`<html><body><div id="divInfraExcecao">Tela "${escapar(acao)}" não existe no SEI falso.</div></body></html>`));
  }
  return responder(200, 'text/html; charset=iso-8859-1', latin1(fixture(nome)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.argv[2] ?? process.env.PORTA ?? 8765);
  criarServidorSeiFalso().listen(porta, '127.0.0.1', () => {
    console.log(`SEI falso em http://127.0.0.1:${porta}/sei/controlador.php?acao=procedimento_controlar`);
    console.log('No Chromium: --host-resolver-rules="MAP sei.exemplo.gov.br 127.0.0.1" e abra');
    console.log(`  http://sei.exemplo.gov.br:${porta}/sei/controlador.php?acao=procedimento_controlar`);
  });
}
