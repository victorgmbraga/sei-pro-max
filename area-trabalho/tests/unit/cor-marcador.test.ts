/**
 * Entrega 3 · C: cor do marcador nas opções do formulário (tela real anonimizada `marcador_cadastrar.html`) e no
 * efeito da ação na linha da caixa.
 */
import { describe, expect, it } from 'vitest';
import { lerTabelas } from '../../../grade-controle/src/leitura/tabela';
import { opcoesDeMarcador } from '../../src/adaptadores/sei/marcadores';
import { OPCOES_DEMO } from '../../src/adaptadores/demo/acoesDemo';
import { MARCADORES } from '../../src/adaptadores/demo/gerador';
import { efeitoNaLinha } from '../../src/dominio/acoes';
import { corDoIconeMarcador } from '../../src/dominio/corMarcador';
import { documentoDaFixture } from './apoio';
import { processo } from './apoio';

describe('cor a partir do ícone', () => {
  it('nome do SVG, com ou sem versão; sem ícone, vazio', () => {
    expect(corDoIconeMarcador('svg/marcador_azul_marinho.svg?18')).toBe('azul_marinho');
    expect(corDoIconeMarcador('imagens/sei_marcador_vermelho.svg')).toBe('vermelho');
    expect(corDoIconeMarcador('svg/outro.svg')).toBe('');
    expect(corDoIconeMarcador(undefined)).toBe('');
  });

  it('a mesma regra da grade: as cores lidas da caixa real batem com os ícones da tela', () => {
    const doc = documentoDaFixture('grade-controle/tests/fixtures/sei41/caixa_prazos.html');
    const daGrade = new Set(lerTabelas(doc).processos.flatMap((p) => p.marcadores.map((m) => m.cor)));
    const icones = [...doc.querySelectorAll('a[href*="acao=andamento_marcador_gerenciar"] img')].map((i) => corDoIconeMarcador(i.getAttribute('src')));
    expect(daGrade.size).toBeGreaterThan(0);
    expect(new Set(icones.filter(Boolean))).toEqual(daGrade);
    expect(daGrade.has('azul_marinho')).toBe(true);
  });
});

describe('opções do formulário de marcador (tela real)', () => {
  const doc = documentoDaFixture('sei-nucleo/tests/fixtures/sei41/marcador_cadastrar.html');
  // A mesma forma que `lerOpcoesMarcador` (sei-nucleo) devolve: valor, texto e o ícone `data-imagesrc`.
  const lidas = [...doc.querySelectorAll('#selMarcador option')]
    .map((o) => ({ valor: o.getAttribute('value') ?? '', texto: (o.textContent ?? '').trim(), icone: o.getAttribute('data-imagesrc') ?? undefined }))
    .filter((o) => o.valor && o.valor !== 'null' && o.texto)
    .map((o) => (o.icone ? o : { valor: o.valor, texto: o.texto }));
  const opcoes = opcoesDeMarcador(lidas);

  it('cada opção com ícone ganha a cor', () => {
    expect(opcoes.length).toBe(lidas.length);
    expect(opcoes).toContainEqual({ id: '6', nome: 'Marcador Teste 1', cor: 'amarelo' });
    expect(opcoes).toContainEqual({ id: '5510', nome: 'Enviado para auditoria', cor: 'vermelho' });
    expect(opcoes.find((o) => o.cor === 'azul_marinho')).toBeDefined();
    expect(opcoes.every((o) => o.cor && /^[a-z_0-9]+$/.test(o.cor))).toBe(true);
  });

  it('opção sem ícone: sem cor (não inventa)', () => {
    expect(opcoesDeMarcador([{ valor: '1', texto: 'Sem ícone' }])).toEqual([{ id: '1', nome: 'Sem ícone' }]);
  });

  it('demonstração: as opções trazem a cor dos marcadores fictícios', () => {
    expect(OPCOES_DEMO.marcadores.map((m) => m.cor)).toEqual(MARCADORES.map((m) => m.cor));
  });
});

describe('efeitoNaLinha: marcador recém-aplicado com a cor', () => {
  const eu = { login: 'usuario.demo' };

  it('marcador novo: a cor da opção', () => {
    const p = processo({ marcadores: [] });
    const r = efeitoNaLinha(p, { tipo: 'marcador', marcador: { id: '6', nome: 'Marcador Teste 1', cor: 'amarelo' }, texto: 'x' }, eu);
    expect(r.processo?.marcadores).toEqual([{ nome: 'Marcador Teste 1', cor: 'amarelo', texto: 'x' }]);
  });

  it('marcador que já estava: a cor da opção prevalece; sem cor na opção, mantém a da linha', () => {
    const p = processo({ marcadores: [{ nome: 'Urgente', cor: 'cinza', texto: 'a' }] });
    expect(efeitoNaLinha(p, { tipo: 'marcador', marcador: { id: '1', nome: 'Urgente', cor: 'vermelho' }, texto: 'b' }, eu).processo?.marcadores).toEqual([{ nome: 'Urgente', cor: 'vermelho', texto: 'b' }]);
    expect(efeitoNaLinha(p, { tipo: 'marcador', marcador: { id: '1', nome: 'Urgente' }, texto: 'b' }, eu).processo?.marcadores).toEqual([{ nome: 'Urgente', cor: 'cinza', texto: 'b' }]);
  });

  it('sem cor em lugar nenhum: vazio (como antes)', () => {
    const r = efeitoNaLinha(processo(), { tipo: 'marcador', marcador: { id: '9', nome: 'Novo' } }, eu);
    expect(r.processo?.marcadores).toEqual([{ nome: 'Novo', cor: '', texto: '' }]);
  });
});
