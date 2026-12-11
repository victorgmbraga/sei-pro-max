/**
 * Autoteste de leitura (bloco A do roteiro): roda as conferências no workspace da demonstração, marca só os passos
 * inteiramente automáticos, desfaz o que fez no navegador (estrela, nota) e não toca na estrela ou na nota da pessoa.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { autotestarLeitura, CONFERENCIAS, esquecerAutoteste, EXPLICACAO, type ResultadoAutoteste } from '../../src/diagnostico/autoteste';
import { zerarContadores } from '../../src/diagnostico/contadores';
import { montarDiagnostico } from '../../src/diagnostico/montar';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemHistorico } from '../../src/persistencia/historico';
import { criarArmazemNotas } from '../../src/persistencia/notas';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { limparFalhas } from '../../src/seguranca/registro';
import { criarArmazemIdade } from '../../src/persistencia/idade';
import './apoio'; // analisador de HTML (trecho da prévia)

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 300) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

async function montar() {
  const area = areaMemoria();
  const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: HOJE });
  const ctx = fonte.contexto();
  const notas = criarArmazemNotas(area, ctx.host, ctx.usuario.login);
  const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, ctx.usuario.login, 0), {
    sairParaOriginal: () => {},
    hoje: () => '2026-12-07',
    notas,
    idade: criarArmazemIdade(area, ctx.host, ctx.usuario.login, ctx.unidade.id, 0),
    historico: criarArmazemHistorico(area, ctx.host, ctx.usuario.login, ctx.unidade),
  });
  await ws.iniciar();
  await ws.carregar();
  await ate(() => ws.store.get().carga.estado === 'pronto' && ws.store.get().notasCarregadas);
  return { ws, fonte, notas };
}

/**
 * Abre no painel um processo não sigiloso e espera a árvore. Na demonstração a lista do Histórico é fixa (não
 * acompanha as visitas): o processo vem dela. O caminho real (visita gravada → lista relida) é o do e2e no SEI falso.
 */
async function abrirProcesso(ws: Awaited<ReturnType<typeof montar>>['ws']) {
  const doHistorico = new Set((await ws.fonte.externos('historico')).filter((x) => !x.sigiloso).map((x) => x.id));
  const p = ws.store.get().processos.find((x) => !x.sigiloso && !!x.link && doHistorico.has(x.id))!;
  ws.abrir(p.id);
  await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
  return p;
}

const resultado = (r: ResultadoAutoteste, id: string) => r.conferencias.find((c) => c.id === id);

afterEach(() => {
  esquecerAutoteste();
  limparFalhas();
  zerarContadores();
});

describe('autoteste de leitura', () => {
  it('sem processo aberto: confere a lista e deixa o resto pendente, sem marcar o passo 2 em diante', async () => {
    const { ws } = await montar();
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    expect(r.conferencias.map((c) => c.id)).toEqual(CONFERENCIAS.map((c) => c.id));
    expect(resultado(r, 'usuario')?.resultado).toBe('certo');
    expect(resultado(r, 'unidade')?.resultado).toBe('certo');
    expect(resultado(r, 'caixa')?.resultado).toBe('certo');
    expect(resultado(r, 'links')?.resultado).toBe('certo');
    // Primeira visita: falta voltar depois de alguns minutos.
    expect(resultado(r, 'novos')).toMatchObject({ resultado: 'pendente', codigo: 'PRIMEIRA_VISITA' });
    for (const c of r.conferencias.filter((x) => x.passo >= 2)) expect(c).toMatchObject({ resultado: 'pendente', codigo: 'SEM_PROCESSO' });
    expect(r.marcas).toEqual({});
    expect(ws.store.get().prefs.roteiro).toEqual({});
  });

  it('com o processo aberto: tudo certo, marca 1, 2, 4 e 5 e desfaz a estrela e a nota', async () => {
    const { ws, notas } = await montar();
    ws.store.set({ novidades: { ...ws.store.get().novidades, visitaAnterior: Date.now() - 3_600_000 } });
    const p = await abrirProcesso(ws);
    const vistas: string[] = [];
    const r = await autotestarLeitura(ws, { esperaMs: 2000, aoConferir: (c) => vistas.push(c.id) });
    expect(vistas).toEqual(CONFERENCIAS.map((c) => c.id));
    for (const c of r.conferencias) expect(c, c.id).toMatchObject({ resultado: 'certo' });
    expect(r.marcas).toEqual({ '1': 'certo', '2': 'certo', '4': 'certo', '5': 'certo' });
    expect(ws.store.get().prefs.roteiro).toEqual({ '1': 'certo', '2': 'certo', '4': 'certo', '5': 'certo' });
    // Desfez o que fez no navegador.
    expect(ws.store.get().favoritos.has(p.id)).toBe(false);
    expect((await ws.fonte.externos('favoritos')).some((x) => x.id === p.id)).toBe(false);
    expect(ws.store.get().notas.has(p.id)).toBe(false);
    expect((await notas.carregar()).has(p.id)).toBe(false);
  });

  it('não mexe na estrela nem na nota que a pessoa já tinha', async () => {
    const { ws, notas } = await montar();
    const p = await abrirProcesso(ws);
    await ws.alternarFavorito(p.id, true);
    await ws.salvarNota(p.id, 'Nota da pessoa');
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    expect(resultado(r, 'favorito')).toMatchObject({ resultado: 'pulado', codigo: 'JA_FAVORITO' });
    expect(resultado(r, 'nota')).toMatchObject({ resultado: 'pulado', codigo: 'JA_TEM_NOTA' });
    expect(ws.store.get().favoritos.has(p.id)).toBe(true);
    expect((await notas.carregar()).get(p.id)?.texto).toBe('Nota da pessoa');
    // Pulado não vira "certo": o passo 4 fica sem marca.
    expect(r.marcas['4']).toBeUndefined();
  });

  it('processo sigiloso aberto: não lê nada dele', async () => {
    const { ws } = await montar();
    const s = ws.store.get().processos.find((x) => x.sigiloso)!;
    ws.store.set({ aberto: s.id, abas: [s.id] });
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    for (const c of r.conferencias.filter((x) => x.passo >= 2)) expect(c).toMatchObject({ resultado: 'pendente', codigo: 'SIGILOSO' });
    expect(ws.store.get().andamentos[s.id]).toBeUndefined();
    expect(ws.store.get().dados[s.id]).toBeUndefined();
  });

  it('leitura que falha: errado com o código, e o passo fica marcado como errado', async () => {
    const { ws, fonte } = await montar();
    fonte.andamentos = async () => {
      throw new ErroSei('SEI_EXCECAO', 'tela diferente');
    };
    await abrirProcesso(ws);
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    expect(resultado(r, 'tramitacoes')).toMatchObject({ resultado: 'errado', codigo: 'SEI_EXCECAO' });
    expect(r.marcas['2']).toBe('errado');
  });

  it('processo que não entrou no Histórico: errado', async () => {
    const { ws } = await montar();
    const doHistorico = new Set((await ws.fonte.externos('historico')).map((x) => x.id));
    const p = ws.store.get().processos.find((x) => !x.sigiloso && !doHistorico.has(x.id))!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    expect(resultado(r, 'historico')).toMatchObject({ resultado: 'errado', codigo: 'NAO_REGISTRADO' });
  });

  it('com “Registrar o histórico” desligado: não se aplica', async () => {
    const { ws } = await montar();
    ws.mudarPrefs({ registrarHistorico: false });
    await abrirProcesso(ws);
    const r = await autotestarLeitura(ws, { esperaMs: 2000 });
    expect(resultado(r, 'historico')).toMatchObject({ resultado: 'pulado', codigo: 'HISTORICO_DESLIGADO' });
  });

  it('no diagnóstico: só ids, resultados e códigos, nada do processo', async () => {
    const { ws, fonte } = await montar();
    const p = await abrirProcesso(ws);
    await autotestarLeitura(ws, { esperaMs: 2000 });
    const texto = montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(2026, 11, 7, 10, 0) });
    expect(texto).toContain('## Autoteste de leitura (nesta aba)');
    expect(texto).toMatch(/passo 1: usuario certo, unidade certo, caixa certo, links certo, novos pendente PRIMEIRA_VISITA; passo 2: processo certo/);
    expect(texto).not.toContain(p.protocolo);
    expect(texto).not.toContain('Teste automático');
    const det = ws.store.get().detalhes[p.id]!.dados!;
    for (const d of det.documentos) if (d.titulo.length >= 5) expect(texto).not.toContain(d.titulo);
  });

  it('todo código de pendente ou pulado tem explicação na tela', () => {
    for (const c of ['SEM_PROCESSO', 'SIGILOSO', 'PRIMEIRA_VISITA', 'JA_FAVORITO', 'JA_TEM_NOTA', 'HISTORICO_DESLIGADO', 'SEM_DOCUMENTO_HTML']) expect(EXPLICACAO[c], c).toBeTruthy();
  });
});
