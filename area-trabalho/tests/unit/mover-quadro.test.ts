/**
 * Entrega 3 · C: mover cartão no quadro → diálogo de ação preenchido (nunca grava). Coluna → ação, e o preenchimento
 * do formulário quando a lista de apoio chega. Dados fictícios.
 */
import { describe, expect, it } from 'vitest';
import { agrupar } from '../../src/dominio/processos';
import { OPCOES_DEMO } from '../../src/adaptadores/demo/acoesDemo';
import { montarAcao, valoresDaAcao } from '../../src/ui/formularioAcao';
import { aplicarPreenchimento, descreverPreenchimento, usuarioDaSigla } from '../../src/ui/preenchimentoAcao';
import { acaoAoMover, acaoDaColuna, anuncioDoMover, motivoSemMover, quadroAceitaMover } from '../../src/ui/workspace/arrastarQuadro';
import { ctx, processo } from './apoio';

describe('coluna → ação preenchida', () => {
  it('só marcador e responsável aceitam mover', () => {
    expect(quadroAceitaMover('marcador')).toBe(true);
    expect(quadroAceitaMover('responsavel')).toBe(true);
    expect(quadroAceitaMover('tipo')).toBe(false);
    expect(quadroAceitaMover('prazo')).toBe(false);
  });

  it('pelas chaves reais do agrupamento da grade', () => {
    const ps = [
      processo({ marcadores: [{ nome: 'Urgente', cor: 'vermelho', texto: '' }], atribuicao: { sigla: 'ana.f', nome: 'Ana Fictícia' } }),
      processo({ marcadores: [] }),
    ];
    const porMarcador = agrupar(ps, 'marcador', ctx()).map((g) => [g.chave, acaoDaColuna('marcador', g.chave)]);
    expect(porMarcador).toEqual([
      ['m:Urgente', { tipo: 'marcador', marcador: 'Urgente' }],
      ['sem', null],
    ]);
    const porResponsavel = agrupar(ps, 'responsavel', ctx()).map((g) => [g.chave, acaoDaColuna('responsavel', g.chave)]);
    expect(porResponsavel).toEqual([
      ['u:ana.f', { tipo: 'atribuir', sigla: 'ana.f' }],
      ['sem', { tipo: 'atribuir', sigla: null }],
    ]);
    for (const c of ['tipo', 'prazo'] as const) for (const g of agrupar(ps, c, ctx())) expect(acaoDaColuna(c, g.chave)).toBeNull();
  });

  it('mesma coluna não faz nada; marcador com ":" no nome fica inteiro', () => {
    expect(acaoAoMover('marcador', 'm:A', 'm:A')).toBeNull();
    expect(acaoAoMover('marcador', 'sem', 'm:Prazo: 10 dias')).toEqual({ tipo: 'marcador', marcador: 'Prazo: 10 dias' });
    expect(acaoAoMover('responsavel', 'u:x', 'sem')).toEqual({ tipo: 'atribuir', sigla: null });
  });

  it('dicas e anúncio dizem o que acontece', () => {
    expect(motivoSemMover('tipo', 't:X')).toMatch(/tipo/);
    expect(motivoSemMover('prazo', 'vencido')).toMatch(/prazo/);
    expect(motivoSemMover('marcador', 'sem')).toMatch(/retirar/);
    expect(anuncioDoMover({ tipo: 'marcador', marcador: 'Urgente' })).toBe('Abre “Marcador” para adicionar o marcador “Urgente”. Nada é gravado antes de você revisar e confirmar.');
    expect(descreverPreenchimento({ tipo: 'atribuir', sigla: null })).toBe('remover a atribuição');
    expect(descreverPreenchimento({ tipo: 'atribuir', sigla: 'ana.f' })).toBe('atribuir a ana.f');
  });
});

describe('preenchimento do formulário', () => {
  const p = processo({ marcadores: [{ nome: 'Urgente', cor: 'vermelho', texto: 'texto atual' }], atribuicao: { sigla: 'ana.f', nome: 'Ana' } });
  const usuarios = [
    { id: '10', nome: 'ana.f - Ana Fictícia' },
    { id: '11', nome: 'BRUNO.F - Bruno Fictício' },
  ];

  it('marcador: escolhe a opção pelo nome (sem acento e caixa) e traz o texto que o processo já tem', () => {
    const v = valoresDaAcao('marcador', p);
    const r = aplicarPreenchimento({ tipo: 'marcador', marcador: 'urgente' }, v, p, OPCOES_DEMO.marcadores);
    const urgente = OPCOES_DEMO.marcadores.find((m) => m.nome === 'Urgente')!;
    expect(r).toEqual({ valores: { ...v, marcadorId: urgente.id, marcadorTexto: 'texto atual' }, achou: true });
    // O formulário preenchido monta a ação de ADICIONAR, que ainda passa pela prévia.
    expect(montarAcao('marcador', r.valores, { marcadores: OPCOES_DEMO.marcadores })).toEqual({ acao: { tipo: 'marcador', marcador: urgente, texto: 'texto atual' } });
  });

  it('marcador fora da lista: não escolhe nada e avisa', () => {
    const v = valoresDaAcao('marcador', p);
    expect(aplicarPreenchimento({ tipo: 'marcador', marcador: 'Inexistente' }, v, p, OPCOES_DEMO.marcadores)).toEqual({ valores: v, achou: false });
  });

  it('lista ainda não chegou: pendente', () => {
    const v = valoresDaAcao('marcador', p);
    expect(aplicarPreenchimento({ tipo: 'marcador', marcador: 'Urgente' }, v, p, undefined)).toEqual({ valores: v, achou: false, pendente: true });
  });

  it('atribuir: pela sigla (sem caixa); "sem responsável" remove a atribuição', () => {
    const v = valoresDaAcao('atribuir', p);
    expect(usuarioDaSigla('bruno.f', usuarios)?.id).toBe('11');
    const r = aplicarPreenchimento({ tipo: 'atribuir', sigla: 'bruno.f' }, v, p, usuarios);
    expect(r.valores.usuarioId).toBe('11');
    expect(montarAcao('atribuir', r.valores, { usuarios })).toEqual({ acao: { tipo: 'atribuir', usuario: usuarios[1] } });
    const sem = aplicarPreenchimento({ tipo: 'atribuir', sigla: null }, v, p, undefined);
    expect(sem.achou).toBe(true);
    expect(montarAcao('atribuir', sem.valores, { usuarios })).toEqual({ acao: { tipo: 'atribuir', usuario: null } });
  });
});
