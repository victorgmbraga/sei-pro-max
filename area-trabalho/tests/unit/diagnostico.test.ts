/**
 * Diagnóstico: o texto que a pessoa cola num relato de problema NÃO pode identificar processo, documento, pessoa,
 * unidade ou o SEI do órgão. Confere com os dados da demonstração (tudo conhecido) e com a tela real anonimizada do
 * Controle de Processos do SEI 5.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { criarFonteSei } from '../../src/adaptadores/sei/fonteSei';
import { montarDiagnostico, type AmbienteDiagnostico } from '../../src/diagnostico/montar';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { falhasRecentes, limparFalhas, registrarFalha } from '../../src/seguranca/registro';
import { zerarContadores } from '../../src/diagnostico/contadores';
import { paginaDaFixture } from './apoio';

const AMB: AmbienteDiagnostico = { extensao: '3.9.7 + SEI Pro Max 0.1.0-build.9', navegador: 'Brave 142 · Chromium 142', plataforma: 'Windows', tela: { largura: 1440, altura: 900, escala: 1 }, agora: new Date(2026, 11, 7, 15, 30) };
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean) {
  for (let i = 0; i < 300 && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

/** Textos que não podem aparecer: só os longos o bastante para não colidir com palavras do próprio diagnóstico. */
function proibidos(...listas: Array<Array<string | undefined>>): string[] {
  return [...new Set(listas.flat().filter((t): t is string => !!t && t.trim().length >= 5).map((t) => t.trim()))];
}

afterEach(() => {
  limparFalhas();
  zerarContadores();
});

describe('diagnóstico', () => {
  it('na demonstração: só contagens e códigos, nada dos processos abertos', async () => {
    const fonte = criarFonteDemo({ quantidade: 400, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0), { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
    await ws.iniciar();
    const s0 = ws.store.get();
    const comuns = s0.processos.filter((p) => !p.sigiloso).slice(0, 3);
    const sigiloso = s0.processos.find((p) => p.sigiloso)!;
    for (const p of [...comuns, sigiloso]) ws.abrir(p.id, { novaAba: true });
    ws.carregarAndamentos(comuns[0]!.id);
    for (const p of comuns) ws.carregarDados(p.id);
    await ate(() => comuns.every((p) => ws.store.get().dados[p.id]?.estado === 'pronto'));
    await ate(() => [...comuns, sigiloso].every((p) => ['pronto', 'erro'].includes(ws.store.get().detalhes[p.id]?.estado ?? '')));
    await ate(() => ws.store.get().andamentos[comuns[0]!.id]?.estado === 'pronto');
    // Uma falha cuja mensagem cita o processo: só o código pode sair.
    registrarFalha('carga', new ErroSei('SEI_EXCECAO', `Erro no processo ${comuns[0]!.protocolo}`));

    const s = ws.store.get();
    const texto = montarDiagnostico(s, fonte, falhasRecentes(), AMB);
    const docs = Object.values(s.detalhes).flatMap((d) => d.dados?.documentos ?? []);
    const ands = Object.values(s.andamentos).flatMap((a) => a.dados?.itens ?? []);
    expect(docs.length).toBeGreaterThan(0);
    for (const t of proibidos(
      s.processos.map((p) => p.protocolo),
      s.processos.map((p) => p.especificacao),
      s.processos.map((p) => p.tipo),
      s.processos.flatMap((p) => p.marcadores.map((m) => m.nome)),
      docs.map((d) => d.numero),
      docs.map((d) => d.titulo),
      ands.map((a) => a.descricao),
      Object.values(s.dados).flatMap((d) => [...(d.dados?.assuntos ?? []), ...(d.dados?.interessados ?? []), d.dados?.observacoes, d.dados?.hipotese, d.dados?.autuacao, ...(d.dados?.observacoesOutras ?? []).flatMap((o) => [o.unidade, o.observacao])]),
      [s.contexto.host, s.contexto.unidade.sigla, s.contexto.unidade.nome, s.contexto.usuario.login, s.contexto.usuario.nome],
    )) {
      expect(texto, `vazou: ${t}`).not.toContain(t);
    }
    expect(texto).toContain('SEI: demonstração');
    expect(texto).toContain('Brave 142');
    expect(texto).toMatch(/Detalhe: .*pronto 3/);
    expect(texto).toMatch(/erro SEI_SIGILOSO 1/);
    expect(texto).toMatch(/Dados do processo: pronto 3/);
    expect(texto).toMatch(/dados do processo: pronto 3/);

    // Fechar o painel esquece os processos, mas o resumo da sessão continua (só contagens).
    ws.fecharPainel();
    const depois = montarDiagnostico(ws.store.get(), fonte, falhasRecentes(), AMB);
    expect(depois).toContain('processos abertos agora no painel: 0');
    expect(depois).toMatch(/Detalhe: pronto 3, SEI_SIGILOSO 1; tramitações: pronto 1; dados do processo: pronto 3/);
    expect(depois).toMatch(/Dados do processo com: assuntos \d+, interessados \d+/);
    expect(texto).toMatch(/Por processo aberto: 1\) \d+ doc\., \d+ pastas; 2\) /);
    expect(texto).toMatch(/\+\d\d:\d\d carga: SEI_EXCECAO/);
    expect(texto).not.toContain('Erro no processo');
  });

  it('Entrega 3: ações oferecidas, listas dos formulários e candidatas do envio só como contagem', async () => {
    const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0), { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
    await ws.iniciar();
    const p = ws.store.get().processos.find((x) => !x.sigiloso && x.grupo === 'recebidos')!;
    ws.abrir(p.id);
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
    expect(ws.store.get().detalhes[p.id]!.dados!.acoes.enviar).toBe(true);
    ws.carregarOpcoesAcao('marcadores', p.id);
    ws.carregarOpcoesAcao('usuarios', p.id);
    await ate(() => ['marcadores', 'usuarios'].every((k) => ws.store.get().opcoesAcao[k as 'marcadores']?.estado === 'pronto'));
    // Sigla ambígua: erro na prévia com candidatas (nada é enviado).
    ws.preverAcao(p.id, { tipo: 'enviar', unidades: ['DEMO-CG'], manterAberto: false, removerAnotacao: false, enviarEmail: false });
    await ate(() => ws.store.get().acao?.fase === 'erro');
    const s = ws.store.get();
    expect(s.acao?.candidatas?.opcoes.length).toBe(3);

    const texto = montarDiagnostico(s, fonte, falhasRecentes(), AMB);
    const marcadores = s.opcoesAcao.marcadores!.dados!;
    expect(texto).toMatch(/Ações oferecidas pela árvore: .*enviar 1.*; sem nenhuma 0/);
    expect(texto).toContain(`marcadores pronto ${marcadores.length} (com cor ${marcadores.filter((m) => !!m.cor).length})`);
    expect(texto).toMatch(/usuarios pronto \d+/);
    expect(texto).toContain('Candidatas do envio: 1 vez(es), até 3 opções');
    for (const t of proibidos(
      marcadores.map((m) => m.nome),
      (s.opcoesAcao.usuarios?.dados ?? []).map((u) => u.nome),
      s.acao?.candidatas?.opcoes ?? [],
      [p.protocolo, p.especificacao],
    )) {
      expect(texto, `vazou: ${t}`).not.toContain(t);
    }
    expect(texto).not.toContain('DEMO-CG');
  });

  it('no SEI 5 (tela real anonimizada): sonda a tela sem trazer endereço, unidade, usuário ou processo', async () => {
    const pag = paginaDaFixture('sei-nucleo/tests/fixtures/sei5/controle_gerados.html');
    const fonte = criarFonteSei({ doc: pag.doc, url: pag.url });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    const s = ws.store.get();
    expect(s.processos.length).toBeGreaterThan(0);
    const sd = fonte.sondas();
    expect(sd.estruturas['#frmProcedimentoControlar']).toBe(true);
    expect(sd.contagens['lidos na tela']).toBe(s.processos.length);

    const texto = montarDiagnostico(s, fonte, falhasRecentes(), AMB);
    for (const t of proibidos(
      s.processos.map((p) => p.protocolo),
      s.processos.map((p) => p.especificacao),
      s.processos.map((p) => p.tipo),
      s.processos.flatMap((p) => p.marcadores.map((m) => m.nome)),
      s.processos.map((p) => p.atribuicao?.nome),
      [s.contexto.host, s.contexto.unidade.nome, s.contexto.usuario.login, s.contexto.usuario.nome, 'exemplo.gov.br', 'infra_hash'],
    )) {
      expect(texto, `vazou: ${t}`).not.toContain(t);
    }
    // A sigla da unidade pode ser curta (ex.: "TESTE"): confere à parte, como palavra.
    if (s.contexto.unidade.sigla) expect(texto).not.toMatch(new RegExp(`\\b${s.contexto.unidade.sigla.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
    expect(texto).toContain('#tblProcessosGerados sim');
    expect(texto).toMatch(/lidos na tela \d+/);
    // Se o usuário e a unidade foram lidos (as notas e "novos" dependem disso), só como sim/não.
    expect(texto).toContain(`Usuário identificado: ${s.contexto.usuario.login ? 'sim' : 'não'}; unidade identificada: ${s.contexto.unidade.id ? 'sim' : 'não'}`);
  });
});
