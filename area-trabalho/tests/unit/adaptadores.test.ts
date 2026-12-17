/**
 * Adaptadores contra telas reais ANONIMIZADAS do SEI (fixtures do upstream: `sei-nucleo/tests/fixtures/sei41` e
 * `grade-controle/tests/fixtures/sei41`). Nada aqui faz rede.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enderecoDoPdf } from '../../src/ui/leitorPdf';
import { normalizar } from '../../src/persistencia/preferencias';
import { lerTabelas } from '../../../grade-controle/src/leitura/tabela';
import { lerLinhaCaixa } from '../../../sei-nucleo/src/dominio/caixa';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import { lerHistorico } from '../../../sei-nucleo/src/dominio/historico';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { andamentoDe, conteudoDe, detalheDe, documentoDe } from '../../src/adaptadores/sei/mapear';
import type { DocumentoProcesso } from '../../src/dominio/detalhe';
import { analisarHtml } from '../../../sei-nucleo/src/sessao/dom';
import { documentoDaFixture, paginaDaFixture } from './apoio';

const BASE = 'https://treinamento.sei.sp.gov.br/sei/controlador.php';

describe('lista (Controle de Processos, SEI 4.1)', () => {
  it('lê processos reais com o modelo da grade-controle, sem alteração', () => {
    const l = lerTabelas(documentoDaFixture('grade-controle/tests/fixtures/sei41/caixa_prazos.html'));
    expect(l.processos.length).toBeGreaterThan(0);
    for (const p of l.processos) {
      expect(p.id).toMatch(/^\d+$/);
      expect(p.protocolo.length).toBeGreaterThan(0);
      expect(['recebidos', 'gerados']).toContain(p.grupo);
      // Links vêm assinados do próprio SEI (hash zerado na fixture) e nunca são montados aqui.
      if (p.link) expect(p.link).toMatch(/infra_hash=/);
    }
  });

  it('lê atribuído e acompanhamento mesmo com colunas/marcas extras do SEI Pro na linha', () => {
    const doc = analisarHtml(`<table><tbody id="tblProcessosRecebidos">
      <tr id="P77">
        <td><input type="checkbox" value="77" title="00001.000077/2026-01"></td>
        <td><a class="acompanhamentoesp_icon" data-spro-grupo="Prioritários" onmouseover="return infraTooltipMostrar('Obs', 'Grupo Antigo');"></a></td>
        <td><a href="controlador.php?acao=procedimento_trabalhar&amp;id_procedimento=77&amp;infra_hash=0">00001.000077/2026-01</a></td>
        <td>(<a href="controlador.php?acao=procedimento_atribuicao_listar&amp;id_usuario_atribuicao=9" class="ancoraSigla" title="Atribuído para Ana Silva">ana</a>)</td>
        <td class="prazoBoxDisplay"><a>Adicionar prazo</a></td>
      </tr>
    </tbody></table>`);
    const tr = doc.querySelector('tr#P77')!;
    expect(lerLinhaCaixa(tr, 'recebidos')?.atribuido).toBe('ana');
    const l = lerTabelas(doc);
    expect(l.processos[0]).toMatchObject({
      id: '77',
      atribuicao: { sigla: 'ana', nome: 'Ana Silva' },
      acompanhamentoEspecial: true,
      acompanhamentoGrupo: 'Prioritários',
    });
  });
});

describe('árvore -> detalhe do painel', () => {
  const arv = lerArvore(paginaDaFixture('sei-nucleo/tests/fixtures/sei41/arvore_completa.html'));
  const d = detalheDe(arv, BASE);

  it('traz protocolo, tipo, nível e documentos', () => {
    expect(d.id).toBe(arv.idProcedimento);
    expect(d.protocolo).toBe(arv.protocolo);
    expect(d.documentos.length).toBe(arv.documentos.length);
    expect(d.documentos.length).toBeGreaterThan(0);
    expect(['publico', 'restrito', 'sigiloso']).toContain(d.nivel);
  });

  it('só guarda links da mesma origem, como o SEI entregou', () => {
    for (const doc of d.documentos) {
      if (!doc.linkConteudo) continue;
      expect(new URL(doc.linkConteudo).origin).toBe(new URL(BASE).origin);
      expect(doc.linkConteudo).not.toContain('&amp;');
    }
  });

  it('documento de outra origem perde o link', () => {
    const doc = documentoDe({ ...arv.documentos[0]!, src: 'https://malicioso.exemplo/x' }, BASE);
    expect(doc.linkConteudo).toBeUndefined();
  });

  it('relacionados: lidos da árvore que os tem', () => {
    const rel = detalheDe(lerArvore(paginaDaFixture('sei-nucleo/tests/fixtures/sei41/arvore_relacionados.html')), BASE);
    expect(rel.relacionados.length).toBe(2);
  });

  it('árvore real anonimizada do SEI 5: protocolo, documentos (interno, PDF, formulário), ações e PDF', () => {
    const pag = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/arvore_processo.html');
    const arv5 = lerArvore(pag);
    const d5 = detalheDe(arv5, pag.url);
    expect(d5.id).toBe('2');
    expect(d5.protocolo).toBe('26.0.000000002-6');
    expect(d5.tipo).toBe('Requerimento');
    expect(d5.documentos.length).toBe(11);
    expect(d5.documentos.some((x) => !x.externo && x.formato === 'interno')).toBe(true);
    expect(d5.documentos.some((x) => x.externo && x.formato === 'pdf')).toBe(true);
    const recibo = d5.documentos.find((x) => x.formato === 'formulario2');
    expect(recibo).toBeDefined();
    expect(recibo!.externo).toBe(false);
    expect(conteudoDe(recibo!)).toMatchObject({ tipo: 'quadro', sandbox: true, escurecivel: true });
    expect(d5.documentos.some((x) => x.assinado)).toBe(true);
    expect(d5.acoes).toMatchObject({
      anotacao: true,
      andamento: true,
      atribuir: true,
      acompanhamento: true,
      marcador: true,
      enviar: true,
      concluir: true,
      reabrir: false,
      incluirDocumento: true,
    });
    expect(d5.pdf).toBe(true);
    expect(d5.temHistorico).toBe(true);
    for (const x of d5.documentos) {
      if (x.linkConteudo) expect(new URL(x.linkConteudo).origin).toBe(new URL(pag.url).origin);
    }
  });
});

describe('conteúdo do leitor', () => {
  const doc = (o: Partial<DocumentoProcesso>): DocumentoProcesso => ({
    id: '1',
    numero: '0000001',
    titulo: 'Despacho',
    pasta: null,
    formato: 'interno',
    externo: false,
    nivel: 'publico',
    assinado: true,
    assinaturas: [],
    cancelado: false,
    linkConteudo: `${BASE}?acao=documento_visualizar&id_documento=1&infra_hash=0`,
    ...o,
  });
  it('documento do SEI vai em quadro sem scripts', () => {
    expect(conteudoDe(doc({}))).toMatchObject({ tipo: 'quadro', sandbox: true });
  });
  it('só o documento gerado no SEI acompanha o tema escuro; externo (imagem, HTML, PDF) fica como veio', () => {
    expect(conteudoDe(doc({}))).toMatchObject({ escurecivel: true });
    for (const formato of ['html', 'imagem', 'pdf', 'email']) {
      const c = conteudoDe(doc({ formato, externo: true }));
      expect(c.tipo === 'quadro' && c.escurecivel, formato).toBeFalsy();
    }
  });
  it('PDF usa o leitor do navegador (sem sandbox), no mesmo endereço do SEI', () => {
    expect(conteudoDe(doc({ formato: 'pdf', externo: true }))).toMatchObject({ tipo: 'quadro', sandbox: false, pdf: true });
    const link = 'https://sei.exemplo.gov.br/sei/controlador.php?acao=x&infra_hash=0';
    expect(enderecoDoPdf(link, false)).toBe(`${link}#toolbar=0&navpanes=0&view=FitH`);
    expect(enderecoDoPdf(`${link}#velho`, true)).toBe(`${link}#toolbar=1&navpanes=0&view=FitH`);
    expect(new URL(enderecoDoPdf(link, false)).search).toBe(new URL(link).search);
  });
  it('barra do PDF: escondida por padrão; só true explícito mostra', () => {
    expect([normalizar({}), normalizar({ ferramentasPdf: 'sim' }), normalizar({ ferramentasPdf: true })].map((p) => p.ferramentasPdf)).toEqual([false, false, true]);
  });
  it('planilha, documento de texto e apresentação abrem no painel; formato desconhecido, só se a pessoa pedir; vídeo, sigiloso e arquivo enorme, pelo SEI', () => {
    const { linkConteudo: url, ...semSrc } = doc({ externo: true, formato: 'planilha' });
    const anexo = (o: Partial<DocumentoProcesso>) => conteudoDe({ ...semSrc, linkAnexo: url!, ...o });
    expect(anexo({})).toEqual({ tipo: 'anexo', automatico: true, url });
    expect(anexo({ formato: 'zip' })).toEqual({ tipo: 'anexo', automatico: false, url });
    for (const o of [{ titulo: 'Anexo custos.xlsx' }, { titulo: 'Minuta.DOCX' }, { titulo: 'Mapa.ods' }, { titulo: 'Minuta.odt' }, { titulo: 'Aula.pptx' }, { titulo: 'Aula.PPSX' }, { titulo: 'Aula.odp' }, { formato: 'word' }, { formato: 'docx' }, { formato: 'ods' }, { formato: 'odt' }, { formato: 'powerpoint' }, { formato: 'pptx' }, { formato: 'odp' }]) expect(anexo({ formato: 'zip', ...o }), JSON.stringify(o)).toMatchObject({ automatico: true });
    for (const o of [{ formato: 'video' }, { nivel: 'sigiloso' }, { tamanhoAnexo: 26 * 1024 * 1024 }, { cancelado: true }, { formato: 'pdf' }] as const)
      expect(anexo(o), JSON.stringify(o)).toMatchObject({ tipo: 'indisponivel', url });
  });
  it('cancelado ou sem link: abre pelo SEI', () => {
    expect(conteudoDe(doc({ cancelado: true })).tipo).toBe('indisponivel');
    const { linkConteudo: _sem, ...semLink } = doc({});
    expect(conteudoDe(semLink as DocumentoProcesso).tipo).toBe('indisponivel');
  });
});

describe('histórico -> tramitações', () => {
  it('converte os andamentos reais', () => {
    const itens = lerHistorico(paginaDaFixture('sei-nucleo/tests/fixtures/sei41/historico.html')).map(andamentoDe);
    expect(itens.length).toBeGreaterThan(0);
    for (const a of itens) {
      expect(a.data).toMatch(/^\d{2}\/\d{2}\/\d{4}/);
      expect(a.unidade.length).toBeGreaterThan(0);
      expect(a.descricao.length).toBeGreaterThan(0);
    }
  });
});

describe('pesquisa rápida -> link assinado do processo (Localizado.linkProcesso)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('localizar preserva o link assinado da mesma origem para "Abrir no SEI" e descarta outra origem', async () => {
    const caixa = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/caixa.html');
    const trabalhar = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/trabalhar.html');
    const arvore = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/arvore_completa.html');
    const urlProcesso = `${BASE}?acao=procedimento_trabalhar&acao_origem=protocolo_pesquisa_rapida&id_procedimento=148265&infra_hash=0`;
    const responder = (html: string, url: string) => {
      const r = new Response(Buffer.from(html, 'latin1'), { status: 200, headers: { 'Content-Type': 'text/html; charset=iso-8859-1' } });
      Object.defineProperty(r, 'url', { value: url });
      return r;
    };

    let destino = urlProcesso;
    vi.stubGlobal('fetch', async (entrada: string) => {
      const u = new URL(entrada, caixa.url);
      const acao = u.searchParams.get('acao');
      if (acao === 'protocolo_pesquisa_rapida') return responder(trabalhar.html, destino);
      if (acao === 'procedimento_visualizar') return responder(arvore.html, u.href);
      throw new Error(`requisição inesperada: ${acao}`);
    });

    const f1 = criarFonteSei({ doc: caixa.doc, url: caixa.url });
    const achado = await f1.localizar('99906.713-630.000032/2025-82');
    expect(achado.processo.link).toBe(urlProcesso);
    expect(f1.linkProcesso(achado.processo)).toBe(urlProcesso);

    // Link de outra origem devolvido no redirecionamento é descartado por `linkMesmaOrigem`.
    destino = 'https://outro.exemplo/sei/controlador.php?acao=procedimento_trabalhar&id_procedimento=148265&infra_hash=0';
    const f2 = criarFonteSei({ doc: caixa.doc, url: caixa.url });
    const outro = await f2.localizar('99906.713-630.000032/2025-82');
    expect(outro.processo.link).toBeUndefined();
    expect(f2.linkProcesso(outro.processo)).toBeUndefined();
  });
});
