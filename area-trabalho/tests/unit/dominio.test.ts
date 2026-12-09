import { describe, expect, it } from 'vitest';
import { alternarTermo, consultar, filtroLigado, ordemPadrao, termoDeFaceta, termosDa } from '../../src/dominio/consulta';
import { combinarComCaixa, processoExterno } from '../../src/dominio/externos';
import { contagemDaVisao, contar, emPendencia, predicadoDa, temPrazo } from '../../src/dominio/visoes';
import { ctx, HOJE, processo } from './apoio';

const prazo = (id: string, vencimento: string) => ({ idProcedimento: id, origem: 'nativo' as const, vencimento });

describe('visões', () => {
  const eu = processo({ atribuicao: { sigla: 'usuario.demo', nome: 'Usuária Demonstração' } });
  const gerado = processo({ grupo: 'gerados' });
  const vencido = processo({ id: '1', prazo: prazo('1', '2026-12-01') });
  const longe = processo({ id: '2', prazo: prazo('2', '2027-03-01') });
  const novo = processo({ naoVisualizado: true });
  const todos = [eu, gerado, vencido, longe, novo];

  it('recorta recebidos, gerados e atribuídos; acompanhamento especial não é recorte da caixa', () => {
    const c = ctx();
    expect(todos.filter(predicadoDa('gerados', c)!)).toEqual([gerado]);
    expect(todos.filter(predicadoDa('meus', c)!)).toEqual([eu]);
    // A linha da caixa não diz se o processo está em acompanhamento especial: a visão leva à tela do SEI.
    expect(predicadoDa('monitorados', c)).toBeNull();
    expect(todos.filter(predicadoDa('recebidos', c)!)).not.toContain(gerado);
    expect(predicadoDa('painel', c)).toBeNull();
  });

  it('pendência = não visualizado, documento novo, urgente, retorno atrasado ou prazo em até 3 dias', () => {
    const c = ctx();
    expect(emPendencia(novo, c)).toBe(true);
    expect(emPendencia(vencido, c)).toBe(true);
    expect(emPendencia(longe, c)).toBe(false);
    expect(emPendencia(processo({ urgente: true }), c)).toBe(true);
    expect(emPendencia(processo({ retornos: [{ tipo: 'programado', descricao: 'x', atrasado: true }] }), c)).toBe(true);
    expect(emPendencia(processo({ anotacao: { texto: 'a', autor: 'b', prioridade: true } }), c)).toBe(true);
    expect(emPendencia(eu, c)).toBe(false);
  });

  it('prazos inclui prazo nativo aberto e retornos', () => {
    const c = ctx();
    expect(temPrazo(longe, c)).toBe(true);
    expect(temPrazo(processo({ retornos: [{ tipo: 'aguardando', descricao: 'x', atrasado: false }] }), c)).toBe(true);
    expect(temPrazo(eu, c)).toBe(false);
  });

  it('conta tudo numa passada', () => {
    const c = contar(todos, ctx());
    expect(c.total).toBe(5);
    expect(c.gerados).toBe(1);
    expect(c.recebidos).toBe(4);
    expect(c.meus).toBe(1);
    expect(c.prazosVencidos).toBe(1);
    expect(c.naoVisualizados).toBe(1);
    expect(contagemDaVisao('gerados', c)).toBe(1);
    expect(contagemDaVisao('pesquisa', c)).toBeUndefined();
    expect(contagemDaVisao('monitorados', c)).toBeUndefined();
  });
});

describe('consulta', () => {
  const a = processo({ tipo: 'Pessoal: Férias', especificacao: 'Férias de dezembro' });
  const b = processo({ tipo: 'Comunicação: Ofício', especificacao: 'Ofício ao órgão' });
  const c = processo({ tipo: 'Comunicação: Ofício', especificacao: 'Resposta', grupo: 'gerados', naoVisualizado: true });

  it('aplica visão, busca com operadores e agrupamento', () => {
    const r = consultar([a, b, c], { visao: 'recebidos', busca: 'ofício', ordem: [], agrupar: 'nenhum' }, ctx());
    expect(r.base).toHaveLength(2);
    expect(r.filtrados.map((p) => p.id)).toEqual([b.id]);
    expect(r.linhas).toHaveLength(1);

    const g = consultar([a, b, c], { visao: 'pesquisa', busca: '', ordem: [], agrupar: 'tipo' }, ctx());
    expect(g.grupos.length).toBeGreaterThanOrEqual(2);
    expect(g.linhas.filter((l) => l.tipo === 'grupo').length).toBe(g.grupos.length);
  });

  it('filtros rápidos são termos da busca, combináveis', () => {
    const r = consultar([a, b, c], { visao: 'pesquisa', busca: 'novo:sim', ordem: [], agrupar: 'nenhum' }, ctx());
    expect(r.filtrados.map((p) => p.id)).toEqual([c.id]);
    expect(alternarTermo('', 'novo:sim')).toBe('novo:sim');
    expect(alternarTermo('ofício novo:sim', 'novo:sim')).toBe('ofício');
    expect(filtroLigado('tipo:"Ofício circular" novo:sim', 'novo:sim')).toBe(true);
    expect(termosDa('tipo:"Ofício circular" x')).toEqual(['tipo:"Ofício circular"', 'x']);
    expect(termoDeFaceta('tipo', 'Comunicação: Ofício')).toBe('tipo:"Comunicação: Ofício"');
    expect(termoDeFaceta('resp', 'ana.lima')).toBe('resp:ana.lima');
  });

  it('a visão Prazos ordena pelo vencimento por padrão', () => {
    expect(ordemPadrao('prazos')).toEqual([{ campo: 'prazo', decrescente: false }]);
    const tarde = processo({ id: '10', prazo: prazo('10', '2027-01-10') });
    const cedo = processo({ id: '11', prazo: prazo('11', HOJE) });
    const r = consultar([tarde, cedo], { visao: 'prazos', busca: '', ordem: [], agrupar: 'nenhum' }, ctx());
    expect(r.filtrados.map((p) => p.id)).toEqual(['11', '10']);
  });

  it('recolher um grupo esconde as linhas dele', () => {
    const r = consultar([a, b, c], { visao: 'pesquisa', busca: '', ordem: [], agrupar: 'tipo' }, ctx());
    const chave = r.grupos[0]!.chave;
    const recolhido = consultar([a, b, c], { visao: 'pesquisa', busca: '', ordem: [], agrupar: 'tipo' }, ctx(), { recolhidos: new Set([chave]) });
    expect(recolhido.linhas.length).toBe(r.linhas.length - r.grupos[0]!.itens.length);
  });
});

describe('favoritos e histórico (externos)', () => {
  it('usa a linha da caixa quando o processo está nela e marca os de fora', () => {
    const naCaixa = processo({ id: '500' });
    const r = combinarComCaixa(
      [
        { id: '500', protocolo: naCaixa.protocolo },
        { id: '900', protocolo: '00001.000900/2026-00', titulo: 'De outra unidade' },
      ],
      [naCaixa],
    );
    expect(r.processos[0]).toBe(naCaixa);
    expect(r.processos[1]!.id).toBe('900');
    expect([...r.foraDaCaixa]).toEqual(['900']);
  });

  it('processo externo sigiloso não leva título', () => {
    const p = processoExterno({ id: '7', protocolo: 'x', titulo: 'segredo', sigiloso: true });
    expect(p.sigiloso).toBe(true);
    expect(p.especificacao).not.toContain('segredo');
    expect(p.naPaginaAtual).toBe(false);
  });
});
