/**
 * Adaptadores contra telas reais ANONIMIZADAS do SEI (fixtures do upstream: `sei-nucleo/tests/fixtures/sei41` e
 * `grade-controle/tests/fixtures/sei41`). Nada aqui faz rede.
 */
import { describe, expect, it } from 'vitest';
import { lerTabelas } from '../../../grade-controle/src/leitura/tabela';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import { lerHistorico } from '../../../sei-nucleo/src/dominio/historico';
import { andamentoDe, conteudoDe, detalheDe, documentoDe } from '../../src/adaptadores/sei/mapear';
import type { DocumentoProcesso } from '../../src/dominio/detalhe';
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
    expect(conteudoDe(doc({ formato: 'pdf', externo: true }))).toMatchObject({ tipo: 'quadro', sandbox: false });
  });
  it('planilha, cancelado ou sem link: abre pelo SEI', () => {
    expect(conteudoDe(doc({ formato: 'planilha', externo: true })).tipo).toBe('indisponivel');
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
