/**
 * Ações do processo (Entrega 2): o fluxo prévia → confirmação no estado do workspace e o efeito local na caixa.
 * A fonte é a da demonstração com `executarAcao` trocado por um dublê que registra cada chamada: o que importa aqui é
 * QUANDO a gravação (`aplicar: true`) acontece, e que ela nunca acontece sem uma prévia confirmada.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import type { FonteDados } from '../../src/adaptadores/fonte';
import { contadoresDaSessao, zerarContadores } from '../../src/diagnostico/contadores';
import { montarDiagnostico } from '../../src/diagnostico/montar';
import { acaoDeImpacto, efeitoNaLinha, type AcaoProcesso, type ResultadoAcao } from '../../src/dominio/acoes';
import type { Processo } from '../../src/dominio/processos';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { falhasRecentes, limparFalhas } from '../../src/seguranca/registro';

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 300) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

interface Chamada {
  id: string;
  acao: AcaoProcesso;
  aplicar: boolean;
  sinal?: AbortSignal;
}

/** Dublê: cada chamada fica pendente até o teste resolver (ou rejeitar) explicitamente. */
function montar() {
  const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: HOJE });
  const chamadas: Chamada[] = [];
  const pendentes: Array<{ ok: (r: ResultadoAcao) => void; falha: (e: unknown) => void }> = [];
  const dubla: FonteDados = {
    ...fonte,
    executarAcao: (p, acao, o) =>
      new Promise<ResultadoAcao>((ok, falha) => {
        chamadas.push({ id: p.id, acao, aplicar: o.aplicar, ...(o.sinal ? { sinal: o.sinal } : {}) });
        pendentes.push({ ok, falha });
      }),
  };
  const ws = criarWorkspace(dubla, criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0), {
    sairParaOriginal: () => {},
    hoje: () => '2026-12-07',
  });
  const responder = (r: Partial<ResultadoAcao> = {}) =>
    pendentes.shift()!.ok({ alvo: 'X', mudancas: [{ campo: 'Anotação', antes: '', depois: 'novo' }], aplicado: chamadas.at(-1)!.aplicar, resumo: 'ok', ...r });
  const recusar = (e: unknown) => pendentes.shift()!.falha(e);
  return { ws, fonte, chamadas, responder, recusar };
}

async function comProcessoAberto() {
  const m = montar();
  await m.ws.carregar();
  const p = m.ws.store.get().processos.find((x) => !x.sigiloso)!;
  m.ws.abrir(p.id);
  return { ...m, p };
}

const ANOTACAO: AcaoProcesso = { tipo: 'anotacao', texto: 'Texto fictício de teste', prioridade: false };

afterEach(() => {
  zerarContadores();
  limparFalhas();
});

describe('ações: prévia e confirmação', () => {
  it('a prévia não grava; só confirmar grava, uma vez', async () => {
    const { ws, p, chamadas, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    expect(ws.store.get().acao).toMatchObject({ id: p.id, fase: 'previa' });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]!.aplicar).toBe(false);

    // Confirmar antes de a prévia chegar não faz nada.
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(1);

    responder();
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    expect(ws.store.get().acao?.previa?.mudancas).toHaveLength(1);

    const gravacao = ws.confirmarAcao();
    expect(ws.store.get().acao?.fase).toBe('gravando');
    expect(chamadas).toHaveLength(2);
    expect(chamadas[1]).toMatchObject({ aplicar: true, acao: ANOTACAO });
    // Durante a gravação: nada de nova prévia, nada de cancelar, nada de gravar de novo.
    ws.preverAcao(p.id, { tipo: 'andamento', texto: 'outro' });
    ws.cancelarAcao();
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(2);
    expect(ws.store.get().acao?.fase).toBe('gravando');

    responder({ resumo: 'Anotação definida.' });
    await gravacao;
    expect(ws.store.get().acao).toMatchObject({ fase: 'feito', resultado: { resumo: 'Anotação definida.' } });
    expect(ws.store.get().aviso).toMatchObject({ texto: 'Anotação definida.', tom: 'ok' });
    // A linha da caixa reflete a anotação.
    expect(ws.store.get().porId.get(p.id)?.anotacao?.texto).toBe(ANOTACAO.texto);
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(2);
  });

  it('prévia sem mudança não deixa confirmar', async () => {
    const { ws, p, chamadas, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    responder({ mudancas: [], resumo: 'Nada a alterar: já está assim.' });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(1);
  });

  it('cancelar a prévia aborta a leitura e ignora a resposta', async () => {
    const { ws, p, chamadas, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    ws.cancelarAcao();
    expect(chamadas[0]!.sinal?.aborted).toBe(true);
    expect(ws.store.get().acao).toBeNull();
    responder();
    await espera();
    expect(ws.store.get().acao).toBeNull();
  });

  it('nova prévia substitui a anterior (a resposta velha é ignorada)', async () => {
    const { ws, p, chamadas, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    ws.preverAcao(p.id, { tipo: 'andamento', texto: 'Andamento fictício' });
    expect(chamadas[0]!.sinal?.aborted).toBe(true);
    responder({ resumo: 'velha' });
    responder({ resumo: 'nova' });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    expect(ws.store.get().acao).toMatchObject({ acao: { tipo: 'andamento' }, previa: { resumo: 'nova' } });
  });

  it('erro na prévia: nada enviado, mensagem do SEI', async () => {
    const { ws, p, chamadas, recusar } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    recusar(new ErroSei('SEI_ACAO_INDISPONIVEL', '"Anotações" não está disponível no processo.'));
    await ate(() => ws.store.get().acao?.fase === 'erro');
    expect(ws.store.get().acao).toMatchObject({ etapaErro: 'previa', codigo: 'SEI_ACAO_INDISPONIVEL' });
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(1);
  });

  it('erro na gravação: a linha não muda e o painel relê o processo', async () => {
    const { ws, p, responder, recusar } = await comProcessoAberto();
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
    const antes = ws.store.get().porId.get(p.id);
    ws.preverAcao(p.id, ANOTACAO);
    responder();
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    const g = ws.confirmarAcao();
    recusar(new ErroSei('SEI_RESPOSTA_INESPERADA', 'O SEI não confirmou a gravação.'));
    await g;
    expect(ws.store.get().acao).toMatchObject({ fase: 'erro', etapaErro: 'gravacao', codigo: 'SEI_RESPOSTA_INESPERADA' });
    expect(ws.store.get().porId.get(p.id)).toBe(antes);
    expect(ws.store.get().detalhes[p.id]?.estado).toBe('carregando');
  });

  it('concluir tira o processo da caixa, mas a aba do painel continua', async () => {
    const { ws, p, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, { tipo: 'concluir' });
    responder();
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    const g = ws.confirmarAcao();
    responder({ resumo: 'Processo concluído na unidade.' });
    await g;
    const s = ws.store.get();
    expect(s.processos.some((x) => x.id === p.id)).toBe(false);
    expect(s.porId.has(p.id)).toBe(true);
    expect(s.foraDaCaixa.has(p.id)).toBe(true);
    expect(s.abas).toContain(p.id);
  });

  it('fechar a aba do processo descarta a prévia', async () => {
    const { ws, p, chamadas, responder } = await comProcessoAberto();
    ws.preverAcao(p.id, ANOTACAO);
    responder();
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    ws.fecharAba(p.id);
    expect(ws.store.get().acao).toBeNull();
    await ws.confirmarAcao();
    expect(chamadas).toHaveLength(1);
  });

  it('diagnóstico conta as ações sem levar o que foi escrito', async () => {
    const { ws, p, fonte, responder } = await comProcessoAberto();
    const segredo = 'Conteúdo sigiloso fictício 12345';
    ws.preverAcao(p.id, { tipo: 'anotacao', texto: segredo, prioridade: true });
    responder({ mudancas: [{ campo: 'Anotação', antes: 'antes fictício 999', depois: segredo }] });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    const g = ws.confirmarAcao();
    responder();
    await g;
    expect([...contadoresDaSessao().acoes]).toEqual([
      ['anotacao previa pronto', 1],
      ['anotacao gravacao pronto', 1],
    ]);
    const amb = { extensao: 'x', navegador: 'y', plataforma: 'z', tela: { largura: 1, altura: 1, escala: 1 }, agora: HOJE };
    const texto = montarDiagnostico(ws.store.get(), fonte, falhasRecentes(), amb);
    expect(texto).toContain('anotacao gravacao pronto 1');
    for (const t of [segredo, 'antes fictício 999', p.protocolo]) expect(texto).not.toContain(t);
  });
});

describe('ações: efeito na linha da caixa', () => {
  const base: Processo = {
    id: '1',
    protocolo: '00001.000001/2026-18',
    grupo: 'recebidos',
    tipo: 'T',
    especificacao: '',
    sigiloso: false,
    naoVisualizado: false,
    marcadores: [{ nome: 'Urgente', cor: 'vermelho', texto: 'até sexta' }],
    anotacao: { texto: 'antiga', autor: 'fulano', prioridade: false },
    retornos: [],
    acompanhamentoEspecial: false,
    documentoNovo: false,
    pagina: 0,
    naPaginaAtual: true,
  } as Processo;
  const eu = { login: 'usuario.demo' };

  it('anotação: define (mantém o autor) e remove', () => {
    expect(efeitoNaLinha(base, { tipo: 'anotacao', texto: 'nova', prioridade: true }, eu).processo?.anotacao).toEqual({ texto: 'nova', autor: 'fulano', prioridade: true });
    expect(efeitoNaLinha(base, { tipo: 'anotacao', texto: '', prioridade: true }, eu).processo).not.toHaveProperty('anotacao');
  });
  it('atribuir: "sigla - Nome" e remover', () => {
    expect(efeitoNaLinha(base, { tipo: 'atribuir', usuario: { id: '9', nome: 'fic.pessoa - Pessoa Fictícia' } }, eu).processo?.atribuicao).toEqual({ sigla: 'fic.pessoa', nome: 'Pessoa Fictícia' });
    expect(efeitoNaLinha({ ...base, atribuicao: { sigla: 'a', nome: 'b' } }, { tipo: 'atribuir', usuario: null }, eu).processo).not.toHaveProperty('atribuicao');
  });
  it('marcador: adiciona, muda o texto (mantém a cor) e remove', () => {
    const novo = efeitoNaLinha(base, { tipo: 'marcador', marcador: { id: '2', nome: 'Aguardando' }, texto: 'x' }, eu).processo!;
    expect(novo.marcadores.map((m) => m.nome)).toEqual(['Urgente', 'Aguardando']);
    const texto = efeitoNaLinha(base, { tipo: 'marcador', marcador: { id: '1', nome: 'urgente' }, texto: 'segunda' }, eu).processo!;
    expect(texto.marcadores).toEqual([{ nome: 'urgente', cor: 'vermelho', texto: 'segunda' }]);
    expect(efeitoNaLinha(base, { tipo: 'marcador', marcador: { id: '1', nome: 'Urgente' }, remover: true }, eu).processo!.marcadores).toEqual([]);
  });
  it('acompanhamento: liga, com e sem grupo', () => {
    expect(efeitoNaLinha(base, { tipo: 'acompanhamento', grupo: { id: '3', nome: 'Prioritários' } }, eu).processo).toMatchObject({ acompanhamentoEspecial: true, acompanhamentoGrupo: 'Prioritários' });
    expect(efeitoNaLinha({ ...base, acompanhamentoGrupo: 'X' }, { tipo: 'acompanhamento', grupo: null }, eu).processo).not.toHaveProperty('acompanhamentoGrupo');
  });
  it('enviar, concluir, reabrir e andamento', () => {
    const enviar: Extract<AcaoProcesso, { tipo: 'enviar' }> = { tipo: 'enviar', unidades: ['UNID'], manterAberto: false, removerAnotacao: false, enviarEmail: false };
    expect(efeitoNaLinha(base, enviar, eu)).toEqual({ saiDaCaixa: true });
    expect(efeitoNaLinha(base, { ...enviar, manterAberto: true }, eu)).toEqual({});
    expect(efeitoNaLinha(base, { ...enviar, manterAberto: true, removerAnotacao: true }, eu).processo).not.toHaveProperty('anotacao');
    expect(efeitoNaLinha(base, { tipo: 'concluir' }, eu)).toEqual({ saiDaCaixa: true });
    expect(efeitoNaLinha(base, { tipo: 'reabrir' }, eu)).toEqual({ recarregar: true });
    expect(efeitoNaLinha(base, { tipo: 'andamento', texto: 'x' }, eu)).toEqual({});
  });
  it('ações de impacto pedem ênfase na confirmação', () => {
    expect(acaoDeImpacto({ tipo: 'concluir' })).toBe(true);
    expect(acaoDeImpacto({ tipo: 'andamento', texto: 'x' })).toBe(true);
    expect(acaoDeImpacto({ tipo: 'enviar', unidades: ['A'], manterAberto: true, removerAnotacao: false, enviarEmail: false })).toBe(false);
    expect(acaoDeImpacto({ tipo: 'anotacao', texto: 'x', prioridade: false })).toBe(false);
  });
});
