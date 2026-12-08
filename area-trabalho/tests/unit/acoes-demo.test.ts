/**
 * Ações do processo na demonstração (SEI fictício em memória) e a lógica pura dos formulários da interface.
 * O fluxo prévia → confirmação do workspace está em `acoes.test.ts`; aqui, o que a demonstração calcula e grava.
 */
import { describe, expect, it } from 'vitest';
import { dataProgramada, NADA_A_ALTERAR, OPCOES_DEMO, planejarAcaoDemo, resolverUnidades } from '../../src/adaptadores/demo/acoesDemo';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { ACOES_ABERTO, ACOES_FECHADO, acoesDemo, gerarDemo } from '../../src/adaptadores/demo/gerador';
import type { AcaoProcesso } from '../../src/dominio/acoes';
import type { Processo } from '../../src/dominio/processos';
import { acoesDoProcesso, avisoDeImpacto, avisoDoFormulario, dataBr, LIMITE, MANTER_GRUPO, montarAcao, separarSiglas, usuarioAtual, valoresDaAcao, valoresIniciais } from '../../src/ui/formularioAcao';

const HOJE = new Date(2026, 11, 7);
const O = { hoje: HOJE, agora: new Date(2026, 11, 7, 14, 30), login: 'usuario.demo' };

function processo(extra: Partial<Processo> = {}): Processo {
  return {
    id: '1',
    protocolo: '00001.000001/2026-18',
    grupo: 'recebidos',
    tipo: 'Tipo fictício',
    especificacao: 'Especificação fictícia',
    sigiloso: false,
    naoVisualizado: false,
    marcadores: [],
    retornos: [],
    acompanhamentoEspecial: false,
    documentoNovo: false,
    pagina: 0,
    naPaginaAtual: false,
    ...extra,
  };
}
const aberto = (p: Processo) => ({ processo: p, acoes: ACOES_ABERTO });

describe('demonstração: ações oferecidas', () => {
  it('a maioria tem todas; alguns estão fechados na unidade (só reabrir e acompanhamento); sigiloso nenhuma', () => {
    const base = gerarDemo(1200, HOJE);
    const comuns = base.processos.filter((p) => !p.sigiloso);
    const fechados = comuns.filter((p) => base.detalhes.get(p.id)!.acoes.reabrir);
    expect(fechados.length / comuns.length).toBeGreaterThan(0.03);
    expect(fechados.length / comuns.length).toBeLessThan(0.15);
    for (const p of fechados) expect(base.detalhes.get(p.id)!.acoes).toEqual(ACOES_FECHADO);
    for (const p of comuns.filter((x) => !fechados.includes(x))) expect(base.detalhes.get(p.id)!.acoes).toEqual(ACOES_ABERTO);
    for (const p of base.processos.filter((x) => x.sigiloso)) expect(base.detalhes.get(p.id)!.acoes).toEqual({});
  });
  it('não mudam os dados que já existiam (semente própria) e são determinísticas', () => {
    expect(acoesDemo('700010', false)).toEqual(acoesDemo('700010', false));
    expect(gerarDemo(30, HOJE).processos).toEqual(gerarDemo(30, HOJE).processos);
  });
});

describe('demonstração: prévia (antes → depois)', () => {
  it('anotação: nova, alterada, prioridade, removida e "nada a alterar"', () => {
    const sem = processo();
    const nova = planejarAcaoDemo(aberto(sem), { tipo: 'anotacao', texto: '  Nova nota  ', prioridade: true }, O);
    expect(nova.mudancas).toEqual([
      { campo: 'Anotação', antes: '', depois: 'Nova nota' },
      { campo: 'Prioridade', antes: 'Não', depois: 'Sim' },
    ]);
    expect(nova.depois.processo.anotacao).toEqual({ texto: 'Nova nota', autor: 'usuario.demo em 07/12/2026 14:30', prioridade: true });
    // O estado de entrada não muda (a prévia não grava nada).
    expect(sem.anotacao).toBeUndefined();

    const com = processo({ anotacao: { texto: 'Antiga', autor: 'x', prioridade: false } });
    expect(planejarAcaoDemo(aberto(com), { tipo: 'anotacao', texto: 'Antiga', prioridade: false }, O)).toMatchObject({ mudancas: [], resumo: NADA_A_ALTERAR });
    const removida = planejarAcaoDemo(aberto(com), { tipo: 'anotacao', texto: '', prioridade: false }, O);
    expect(removida.mudancas).toEqual([{ campo: 'Anotação', antes: 'Antiga', depois: '' }]);
    expect(removida.depois.processo.anotacao).toBeUndefined();
    expect(planejarAcaoDemo(aberto(sem), { tipo: 'anotacao', texto: '', prioridade: false }, O).mudancas).toEqual([]);
    expect(() => planejarAcaoDemo(aberto(sem), { tipo: 'anotacao', texto: 'x'.repeat(501), prioridade: false }, O)).toThrow(/limite é 500/);
  });

  it('atribuir: usuário da lista, mesma pessoa, remover e usuário inexistente', () => {
    const p = processo({ atribuicao: { sigla: 'ana.lima', nome: 'Ana Lima' } });
    const bruno = OPCOES_DEMO.usuarios.find((u) => u.id === 'bruno.costa')!;
    expect(bruno.nome).toBe('bruno.costa - Bruno Costa');
    const r = planejarAcaoDemo(aberto(p), { tipo: 'atribuir', usuario: bruno }, O);
    expect(r.mudancas).toEqual([{ campo: 'Atribuído a', antes: 'ana.lima - Ana Lima', depois: 'bruno.costa - Bruno Costa' }]);
    expect(r.depois.processo.atribuicao).toEqual({ sigla: 'bruno.costa', nome: 'Bruno Costa' });
    expect(r.andamento).toBe('Processo atribuído para bruno.costa');
    const ana = OPCOES_DEMO.usuarios.find((u) => u.id === 'ana.lima')!;
    expect(planejarAcaoDemo(aberto(p), { tipo: 'atribuir', usuario: ana }, O).mudancas).toEqual([]);
    expect(planejarAcaoDemo(aberto(p), { tipo: 'atribuir', usuario: null }, O).depois.processo.atribuicao).toBeUndefined();
    expect(() => planejarAcaoDemo(aberto(p), { tipo: 'atribuir', usuario: { id: 'ninguem', nome: 'ninguem - Ninguém' } }, O)).toThrow(expect.objectContaining({ codigo: 'ARGUMENTO_INVALIDO' }));
  });

  it('marcador: adiciona com a cor da unidade, muda o texto, retira e recusa marcador fora da lista', () => {
    const urgente = OPCOES_DEMO.marcadores.find((m) => m.nome === 'Urgente')!;
    const p = processo();
    const add = planejarAcaoDemo(aberto(p), { tipo: 'marcador', marcador: urgente, texto: 'hoje' }, O);
    expect(add.mudancas).toEqual([{ campo: 'Marcador', antes: '', depois: 'Urgente: hoje' }]);
    expect(add.depois.processo.marcadores).toEqual([{ nome: 'Urgente', cor: 'vermelho', texto: 'hoje' }]);
    const com = add.depois.processo;
    expect(planejarAcaoDemo(aberto(com), { tipo: 'marcador', marcador: urgente, texto: 'hoje' }, O).mudancas).toEqual([]);
    expect(planejarAcaoDemo(aberto(com), { tipo: 'marcador', marcador: urgente, texto: 'amanhã' }, O).mudancas).toEqual([{ campo: 'Marcador "Urgente"', antes: 'Urgente: hoje', depois: 'Urgente: amanhã' }]);
    const tirar = planejarAcaoDemo(aberto(com), { tipo: 'marcador', marcador: urgente, remover: true }, O);
    expect(tirar.depois.processo.marcadores).toEqual([]);
    expect(planejarAcaoDemo(aberto(p), { tipo: 'marcador', marcador: urgente, remover: true }, O).resumo).toBe(NADA_A_ALTERAR);
    expect(() => planejarAcaoDemo(aberto(p), { tipo: 'marcador', marcador: { id: 'x', nome: 'Inventado' } }, O)).toThrow(/Escolha um marcador da lista/);
  });

  it('acompanhamento: entra, muda de grupo, mantém o grupo quando ausente, observação', () => {
    const p = processo();
    const g = OPCOES_DEMO.grupos_acompanhamento[0]!;
    const r = planejarAcaoDemo(aberto(p), { tipo: 'acompanhamento', grupo: g, observacao: 'ver' }, O);
    expect(r.mudancas.map((m) => m.campo)).toEqual(['Acompanhamento especial', 'Grupo', 'Observação']);
    const depois = r.depois;
    expect(planejarAcaoDemo(depois, { tipo: 'acompanhamento' }, O).mudancas).toEqual([]);
    expect(planejarAcaoDemo(depois, { tipo: 'acompanhamento', observacao: 'ver' }, O).mudancas).toEqual([]);
    expect(planejarAcaoDemo(depois, { tipo: 'acompanhamento', grupo: null }, O).mudancas).toEqual([{ campo: 'Grupo', antes: g.nome, depois: '' }]);
  });

  it('andamento: texto obrigatório; fica no histórico', () => {
    expect(() => planejarAcaoDemo(aberto(processo()), { tipo: 'andamento', texto: '  ' }, O)).toThrow(expect.objectContaining({ codigo: 'ARGUMENTO_INVALIDO' }));
    const r = planejarAcaoDemo(aberto(processo()), { tipo: 'andamento', texto: 'Encaminhado para análise' }, O);
    expect(r.andamento).toBe('Encaminhado para análise');
    expect(r.naCaixa).toBe(true);
  });

  it('enviar: sai da caixa (ou fica, mantendo aberto), retorno programado, remover anotação', () => {
    const p = processo({ anotacao: { texto: 'nota', autor: 'x', prioridade: false } });
    const sai = planejarAcaoDemo(aberto(p), { tipo: 'enviar', unidades: ['demo-gab'], manterAberto: false, removerAnotacao: true, enviarEmail: true, retornoEm: '10' }, O);
    expect(sai.naCaixa).toBe(false);
    expect(sai.depois.acoes).toEqual(ACOES_FECHADO);
    expect(sai.depois.processo.anotacao).toBeUndefined();
    expect(sai.mudancas.find((m) => m.campo === 'Retorno programado')?.depois).toBe('17/12/2026');
    const fica = planejarAcaoDemo(aberto(p), { tipo: 'enviar', unidades: ['DEMO-GAB'], manterAberto: true, removerAnotacao: false, enviarEmail: false }, O);
    expect(fica.naCaixa).toBe(true);
    expect(fica.depois.acoes).toEqual(ACOES_ABERTO);
  });

  it('concluir e reabrir trocam as ações oferecidas; ação não oferecida e sigiloso são recusados', () => {
    const c = planejarAcaoDemo(aberto(processo()), { tipo: 'concluir', reabrirEm: '31/12/2026' }, O);
    expect(c.naCaixa).toBe(false);
    expect(c.mudancas.at(-1)).toEqual({ campo: 'Reabertura programada', antes: '', depois: '31/12/2026' });
    expect(() => planejarAcaoDemo(c.depois, { tipo: 'concluir' }, O)).toThrow(expect.objectContaining({ codigo: 'SEI_ACAO_INDISPONIVEL' }));
    const r = planejarAcaoDemo(c.depois, { tipo: 'reabrir' }, O);
    expect(r.naCaixa).toBe(true);
    expect(r.depois.acoes).toEqual(ACOES_ABERTO);
    expect(() => planejarAcaoDemo({ processo: processo({ sigiloso: true }), acoes: ACOES_ABERTO }, { tipo: 'reabrir' }, O)).toThrow(expect.objectContaining({ codigo: 'SEI_SIGILOSO' }));
  });
});

describe('demonstração: unidades e datas', () => {
  it('sigla exata resolve (sem caixa); começo ambíguo, incompleto, inexistente e a própria unidade são erro com o que fazer', () => {
    expect(resolverUnidades([' demo-gab ', 'DEMO-GAB', 'DEMO-AJU']).map((u) => u.sigla)).toEqual(['DEMO-GAB', 'DEMO-AJU']);
    expect(() => resolverUnidades(['DEMO-CG'])).toThrow(/corresponde a 3 unidades: DEMO-CGL .*DEMO-CGP .*DEMO-CGO .*sigla completa/);
    expect(() => resolverUnidades(['DEMO-GA'])).toThrow(/Você quis dizer DEMO-GAB/);
    expect(() => resolverUnidades(['XYZ'])).toThrow(/não encontrada/);
    expect(() => resolverUnidades(['DEMO-CTI'])).toThrow(/já está na DEMO-CTI/);
    expect(() => resolverUnidades([])).toThrow(/ao menos uma unidade/);
    try {
      resolverUnidades(['DEMO-CG']);
    } catch (e) {
      expect(e).toMatchObject({ codigo: 'ARGUMENTO_INVALIDO' });
    }
  });
  it('data programada: dias, data futura e formas inválidas', () => {
    expect(dataProgramada('', HOJE, 'X')).toBeUndefined();
    expect(dataProgramada('1', HOJE, 'X')).toEqual(new Date(2026, 11, 8));
    expect(dataProgramada('01/01/2027', HOJE, 'X')).toEqual(new Date(2027, 0, 1));
    expect(() => dataProgramada('07/12/2026', HOJE, 'X')).toThrow(/depois de hoje/);
    expect(() => dataProgramada('31/02/2027', HOJE, 'X')).toThrow(/não existe/);
    expect(() => dataProgramada('0', HOJE, 'X')).toThrow(/1 a 365/);
    expect(() => dataProgramada('amanhã', HOJE, 'X')).toThrow(/dd\/mm\/aaaa/);
  });
});

describe('demonstração: fonte', () => {
  it('a prévia não altera nada; a gravação altera a caixa, o detalhe e o histórico em memória', async () => {
    const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: HOJE });
    const p = fonte.base.processos.find((x) => !x.sigiloso && fonte.base.detalhes.get(x.id)!.acoes.concluir && !x.anotacao)!;
    const acao: AcaoProcesso = { tipo: 'anotacao', texto: 'Nota fictícia', prioridade: false };
    const previa = await fonte.executarAcao(p, acao, { aplicar: false });
    expect(previa).toMatchObject({ alvo: p.protocolo, aplicado: false, mudancas: [{ campo: 'Anotação', antes: '', depois: 'Nota fictícia' }] });
    expect((await fonte.listarProcessos({})).processos.find((x) => x.id === p.id)!.anotacao).toBeUndefined();

    const gravado = await fonte.executarAcao(p, acao, { aplicar: true });
    expect(gravado.aplicado).toBe(true);
    expect((await fonte.listarProcessos({})).processos.find((x) => x.id === p.id)!.anotacao?.texto).toBe('Nota fictícia');
    // O objeto antigo (que a interface já tinha) não foi alterado no lugar.
    expect(p.anotacao).toBeUndefined();
    // Gravar de novo: nada a alterar, nada aplicado.
    expect(await fonte.executarAcao(p, acao, { aplicar: true })).toMatchObject({ aplicado: false, mudancas: [], resumo: NADA_A_ALTERAR });

    // Concluir: sai da caixa, o detalhe passa a oferecer "reabrir" e o histórico ganha o andamento.
    const antes = fonte.base.processos.length;
    await fonte.executarAcao(p, { tipo: 'concluir' }, { aplicar: true });
    expect(fonte.base.processos.length).toBe(antes - 1);
    expect((await fonte.detalhe(p)).acoes).toEqual(ACOES_FECHADO);
    expect((await fonte.andamentos(p)).itens[0]).toMatchObject({ descricao: 'Conclusão do processo na unidade', unidade: 'DEMO-CTI' });
    expect((await fonte.andamentos(p)).itens.some((a) => a.aberto)).toBe(false);
    // Reabrir: volta para a mesma posição da caixa.
    const indice = gerarDemo(200, HOJE).processos.findIndex((x) => x.id === p.id);
    await fonte.executarAcao(p, { tipo: 'reabrir' }, { aplicar: true });
    expect(fonte.base.processos.findIndex((x) => x.id === p.id)).toBe(indice);
  });

  it('enviar com sigla ambígua é erro na prévia; sigiloso é recusado; opções fictícias', async () => {
    const fonte = criarFonteDemo({ quantidade: 300, latencia: 0, hoje: HOJE });
    const p = fonte.base.processos.find((x) => !x.sigiloso && fonte.base.detalhes.get(x.id)!.acoes.enviar)!;
    await expect(fonte.executarAcao(p, { tipo: 'enviar', unidades: ['DEMO-CG'], manterAberto: false, removerAnotacao: false, enviarEmail: false }, { aplicar: false })).rejects.toMatchObject({
      codigo: 'ARGUMENTO_INVALIDO',
      message: expect.stringContaining('DEMO-CGL'),
    });
    const sig = fonte.base.processos.find((x) => x.sigiloso)!;
    await expect(fonte.executarAcao(sig, { tipo: 'reabrir' }, { aplicar: false })).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    await expect(fonte.opcoesAcao(sig, 'usuarios')).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    const usuarios = await fonte.opcoesAcao(p, 'usuarios');
    for (const u of usuarios) expect(u.nome).toMatch(/^[a-z.]+ - .+/);
    expect((await fonte.opcoesAcao(p, 'marcadores')).length).toBeGreaterThan(3);
    expect((await fonte.opcoesAcao(p, 'grupos_acompanhamento')).length).toBeGreaterThan(1);
  });
});

describe('formulários das ações (interface)', () => {
  const p = processo({ anotacao: { texto: 'Nota', autor: 'x', prioridade: true }, atribuicao: { sigla: 'ana.lima', nome: 'Ana Lima' }, acompanhamentoEspecial: true });

  it('só as ações oferecidas, na ordem do menu; sigiloso e sem árvore: nenhuma', () => {
    const d = gerarDemo(1, HOJE).detalhes.values().next().value!;
    expect(acoesDoProcesso(p, { ...d, acoes: ACOES_ABERTO })).toEqual(['incluirDocumento', 'anotacao', 'atribuir', 'marcador', 'acompanhamento', 'andamento', 'enviar', 'concluir']);
    expect(acoesDoProcesso(p, { ...d, acoes: ACOES_FECHADO })).toEqual(['acompanhamento', 'reabrir']);
    expect(acoesDoProcesso({ ...p, sigiloso: true }, { ...d, acoes: ACOES_ABERTO })).toEqual([]);
    expect(acoesDoProcesso(p, undefined)).toEqual([]);
  });

  it('valores iniciais: a anotação vem da linha; o grupo do acompanhamento começa em "manter"', () => {
    expect(valoresDaAcao('anotacao', p)).toMatchObject({ texto: 'Nota', prioridade: true });
    expect(valoresDaAcao('andamento', p).texto).toBe('');
    expect(valoresIniciais(p).grupoId).toBe(MANTER_GRUPO);
    expect(valoresIniciais(processo()).grupoId).toBe('');
  });

  it('monta a ação, ou diz o que corrigir e qual campo', () => {
    const v = valoresIniciais(p);
    expect(montarAcao('anotacao', { ...v, texto: '' }, {})).toEqual({ erro: expect.stringContaining('Remover anotação'), campo: 'texto' });
    expect(montarAcao('anotacao', { ...v, texto: ' x ', prioridade: true }, {})).toEqual({ acao: { tipo: 'anotacao', texto: 'x', prioridade: true } });
    expect(montarAcao('anotacao', { ...v, remover: true, texto: 'ignorado' }, {})).toEqual({ acao: { tipo: 'anotacao', texto: '', prioridade: false } });
    expect(montarAcao('anotacao', { ...v, texto: 'x'.repeat(LIMITE.anotacao + 1) }, {})).toMatchObject({ campo: 'texto' });
    expect(montarAcao('andamento', v, {})).toMatchObject({ campo: 'texto' });
    expect(montarAcao('atribuir', v, { usuarios: OPCOES_DEMO.usuarios })).toMatchObject({ campo: 'usuario' });
    expect(montarAcao('atribuir', { ...v, usuarioId: 'carla.dias' }, { usuarios: OPCOES_DEMO.usuarios })).toEqual({ acao: { tipo: 'atribuir', usuario: { id: 'carla.dias', nome: 'carla.dias - Carla Dias' } } });
    expect(montarAcao('atribuir', { ...v, remover: true }, {})).toEqual({ acao: { tipo: 'atribuir', usuario: null } });
    expect(montarAcao('marcador', v, { marcadores: OPCOES_DEMO.marcadores })).toMatchObject({ campo: 'marcador' });
    expect(montarAcao('acompanhamento', v, {})).toEqual({ acao: { tipo: 'acompanhamento' } });
    expect(montarAcao('acompanhamento', { ...v, grupoId: '', observacao: ' obs ' }, {})).toEqual({ acao: { tipo: 'acompanhamento', grupo: null, observacao: 'obs' } });
    expect(montarAcao('enviar', v, {})).toMatchObject({ campo: 'unidades' });
    expect(montarAcao('enviar', { ...v, unidades: 'demo-gab; DEMO-AJU demo-gab', programar: 'data', data: '2026-12-20' }, {})).toEqual({
      acao: { tipo: 'enviar', unidades: ['DEMO-GAB', 'DEMO-AJU'], manterAberto: false, removerAnotacao: false, enviarEmail: false, retornoEm: '20/12/2026' },
    });
    expect(montarAcao('enviar', { ...v, unidades: 'X', programar: 'data', data: '' }, {})).toMatchObject({ campo: 'data' });
    expect(montarAcao('concluir', { ...v, programar: 'dias', dias: '0' }, {})).toMatchObject({ campo: 'dias' });
    expect(montarAcao('concluir', { ...v, programar: 'dias', dias: '015' }, {})).toEqual({ acao: { tipo: 'concluir', reabrirEm: '15' } });
    expect(montarAcao('reabrir', v, {})).toEqual({ acao: { tipo: 'reabrir' } });
  });

  it('apoios: siglas, data, usuário atual e avisos de impacto', () => {
    expect(separarSiglas(' a, b;c\nA ')).toEqual(['A', 'B', 'C']);
    expect(dataBr('2026-12-31')).toBe('31/12/2026');
    expect(dataBr('31/12/2026')).toBe('');
    expect(usuarioAtual(p, OPCOES_DEMO.usuarios)?.id).toBe('ana.lima');
    expect(usuarioAtual(processo(), OPCOES_DEMO.usuarios)).toBeUndefined();
    expect(avisoDeImpacto({ tipo: 'enviar', unidades: ['A'], manterAberto: true, removerAnotacao: false, enviarEmail: false })).toBeNull();
    expect(avisoDeImpacto({ tipo: 'enviar', unidades: ['A'], manterAberto: false, removerAnotacao: false, enviarEmail: false })).toMatch(/sairá da caixa/);
    expect(avisoDeImpacto({ tipo: 'andamento', texto: 'x' })).toMatch(/histórico/);
    expect(avisoDeImpacto({ tipo: 'anotacao', texto: 'x', prioridade: false })).toBeNull();
    expect(avisoDoFormulario('concluir', { manterAberto: false })).toMatch(/concluído/);
    expect(avisoDoFormulario('enviar', { manterAberto: true })).toBeNull();
    expect(avisoDoFormulario('marcador', { manterAberto: false })).toBeNull();
  });
});
