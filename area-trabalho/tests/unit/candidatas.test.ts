/**
 * Entrega 3 · C: unidades candidatas do envio, estruturadas, a partir do erro REAL de `resolverUnidade` do núcleo e
 * da demonstração. Siglas e nomes fictícios.
 */
import { describe, expect, it } from 'vitest';
import type { Sei } from '../../../sei-nucleo/src/sei';
import { resolverUnidade } from '../../../sei-nucleo/src/dominio/tramitacao';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { planejarAcaoDemo, resolverUnidades } from '../../src/adaptadores/demo/acoesDemo';
import { ACOES_ABERTO } from '../../src/adaptadores/demo/gerador';
import { candidatasDoErro, candidatasDoNucleo, comCandidatas, siglaDaCandidata } from '../../src/dominio/candidatas';
import { codigoDoErro, mensagemParaUsuario } from '../../src/seguranca/registro';
import { trocarSigla } from '../../src/ui/workspace/CandidatasUnidade';
import { processo } from './apoio';

/** `Sei` falso: só o autocompletar de unidades, com respostas por palavra pesquisada. */
function seiCom(respostas: Record<string, Array<{ id: string; texto: string }>>): Sei {
  return { ajax: async (_url: string, campos: Array<[string, string]>) => respostas[campos[0]![1]] ?? [] } as unknown as Sei;
}

async function erroDe(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('não falhou');
}

describe('candidatas a partir do ErroSei do núcleo (resolverUnidade)', () => {
  it('sigla ambígua: termo e candidatas "SIGLA - Nome", mensagem e código intactos', async () => {
    const e = await erroDe(
      resolverUnidade(
        seiCom({
          'ABC-C': [
            { id: '1', texto: 'ABC-CGL - Coordenação Fictícia de Licitações' },
            { id: '2', texto: 'ABC-CGP - Coordenação Fictícia de Pessoas' },
          ],
        }),
        'ajax',
        'ABC-C',
      ),
    );
    expect(e).toBeInstanceOf(ErroSei);
    expect(candidatasDoNucleo(e)).toEqual({ termo: 'ABC-C', opcoes: ['ABC-CGL - Coordenação Fictícia de Licitações', 'ABC-CGP - Coordenação Fictícia de Pessoas'] });
    // O que o usuário lê e o que vai para o registro não mudam.
    expect(mensagemParaUsuario(e)).toBe('A unidade "ABC-C" é ambígua. Indique a sigla exata.');
    expect(codigoDoErro(e)).toBe('ARGUMENTO_INVALIDO');
  });

  it('busca pelo pedaço da sigla (segunda tentativa do núcleo) também traz as candidatas', async () => {
    const e = await erroDe(resolverUnidade(seiCom({ XYZ: [{ id: '1', texto: 'XYZ-A - Unidade A' }, { id: '2', texto: 'XYZ-B - Unidade B' }] }), 'ajax', 'XYZ-Q'));
    expect(candidatasDoNucleo(e)).toEqual({ termo: 'XYZ-Q', opcoes: ['XYZ-A - Unidade A', 'XYZ-B - Unidade B'] });
  });

  it('sigla sem casamento exato com um único resultado parecido: recusa e mostra a candidata (nunca envia à outra unidade)', async () => {
    const e = await erroDe(
      resolverUnidade(seiCom({ TESTE: [{ id: '2', texto: 'TESTE2 - Unidade Parecida' }] }), 'ajax', 'TESTE'),
    );
    expect(e).toBeInstanceOf(ErroSei);
    expect(candidatasDoNucleo(e)).toEqual({ termo: 'TESTE', opcoes: ['TESTE2 - Unidade Parecida'] });
    expect(codigoDoErro(e)).toBe('ARGUMENTO_INVALIDO');
  });

  it('nome completo (com espaço) que casa com uma única unidade: aceita', async () => {
    const u = await resolverUnidade(
      seiCom({ 'Coordenação Fictícia': [{ id: '1', texto: 'ABC-CGL - Coordenação Fictícia de Licitações' }] }),
      'ajax',
      'Coordenação Fictícia',
    );
    expect(u).toEqual({ id: '1', texto: 'ABC-CGL - Coordenação Fictícia de Licitações' });
  });

  it('inexistente: termo sem candidatas', async () => {
    const e = await erroDe(resolverUnidade(seiCom({}), 'ajax', 'NADA-1'));
    expect(candidatasDoNucleo(e)).toEqual({ termo: 'NADA-1', opcoes: [] });
  });

  it('outros erros não têm candidatas', () => {
    expect(candidatasDoNucleo(new ErroSei('ARGUMENTO_INVALIDO', 'Informe ao menos uma unidade de destino.'))).toBeUndefined();
    expect(candidatasDoNucleo(new ErroSei('SEI_VALIDACAO', 'A unidade "X" é ambígua.', 'X - Y'))).toBeUndefined();
    expect(candidatasDoNucleo(new Error('A unidade "X" é ambígua.'))).toBeUndefined();
  });

  it('anexar ao erro: o mesmo objeto, lido de volta; sem anexo, nada', () => {
    const e = new ErroSei('ARGUMENTO_INVALIDO', 'qualquer');
    expect(comCandidatas(e, { termo: 'T', opcoes: ['A - a'] })).toBe(e);
    expect(candidatasDoErro(e)).toEqual({ termo: 'T', opcoes: ['A - a'] });
    expect(candidatasDoErro(new ErroSei('ARGUMENTO_INVALIDO', 'qualquer'))).toBeUndefined();
    expect(candidatasDoErro('texto')).toBeUndefined();
  });
});

describe('candidatas na demonstração', () => {
  it('"DEMO-CG": três candidatas estruturadas, mensagem de antes', () => {
    const e = (() => {
      try {
        resolverUnidades(['demo-cg']);
      } catch (x) {
        return x;
      }
    })();
    expect(candidatasDoErro(e)).toEqual({
      termo: 'DEMO-CG',
      opcoes: ['DEMO-CGL - Coordenação-Geral de Licitações (fictícia)', 'DEMO-CGP - Coordenação-Geral de Pessoas (fictícia)', 'DEMO-CGO - Coordenação-Geral de Orçamento (fictícia)'],
    });
    expect((e as Error).message).toMatch(/corresponde a 3 unidades/);
  });

  it('inexistente: sem candidatas; pela prévia do "SEI fictício", o mesmo erro', () => {
    const hoje = new Date(2026, 11, 7);
    let e: unknown;
    try {
      planejarAcaoDemo({ processo: processo(), acoes: ACOES_ABERTO }, { tipo: 'enviar', unidades: ['ZZZ-NADA'], manterAberto: false, removerAnotacao: false, enviarEmail: false }, { hoje, agora: hoje, login: 'x' });
    } catch (x) {
      e = x;
    }
    expect(candidatasDoErro(e)).toEqual({ termo: 'ZZZ-NADA', opcoes: [] });
  });
});

describe('escolher uma candidata troca a sigla no formulário', () => {
  it('sigla da candidata', () => {
    expect(siglaDaCandidata('DEMO-CGL - Coordenação (fictícia)')).toBe('DEMO-CGL');
    expect(siglaDaCandidata('SEM-NOME')).toBe('SEM-NOME');
  });

  it('troca só o termo ambíguo, mantém as outras e não repete', () => {
    expect(trocarSigla('DEMO-CG', 'DEMO-CG', 'DEMO-CGL')).toBe('DEMO-CGL');
    expect(trocarSigla('demo-gab, demo-cg; DEMO-AJU', 'DEMO-CG', 'DEMO-CGP')).toBe('DEMO-GAB, DEMO-CGP, DEMO-AJU');
    expect(trocarSigla('DEMO-CGL, DEMO-CG', 'DEMO-CG', 'DEMO-CGL')).toBe('DEMO-CGL');
    // O termo sumiu do campo (o usuário editou): acrescenta.
    expect(trocarSigla('DEMO-GAB', 'DEMO-CG', 'DEMO-CGO')).toBe('DEMO-GAB, DEMO-CGO');
  });
});
