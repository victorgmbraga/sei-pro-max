import { describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { dadosDemo, gerarDemo, htmlDoDocumento, protocoloDemo } from '../../src/adaptadores/demo/gerador';
import { consultar } from '../../src/dominio/consulta';
import { criarWorkspace, MAX_ABAS } from '../../src/estado/workspace';
import { chavePreferencias, criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';

const HOJE = new Date(2026, 11, 7);
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 200) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}

function montar(area = areaMemoria()) {
  const fonte = criarFonteDemo({ quantidade: 300, latencia: 0, hoje: HOJE });
  const saidas: Array<string | undefined> = [];
  const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, 'demonstracao.sei-pro-max', 'usuario.demo', 0), {
    sairParaOriginal: (link) => saidas.push(link),
    hoje: () => '2026-12-07',
  });
  return { ws, fonte, saidas, area };
}

describe('dados de demonstração', () => {
  it('são determinísticos e fictícios', () => {
    const a = gerarDemo(50, HOJE);
    const b = gerarDemo(50, HOJE);
    expect(a.processos).toEqual(b.processos);
    for (const p of a.processos) expect(p.protocolo).toMatch(/^00001\.\d{6}\/2026-\d{2}$/);
    expect(protocoloDemo(1)).toBe('00001.000001/2026-18');
  });
  it('processo sigiloso não expõe especificação', () => {
    const base = gerarDemo(1000, HOJE);
    const sigilosos = base.processos.filter((p) => p.sigiloso);
    expect(sigilosos.length).toBeGreaterThan(0);
    for (const p of sigilosos) expect(p.especificacao).toBe('');
  });
  it('HTML do documento escapa tudo que vem dos dados', () => {
    const base = gerarDemo(1, HOJE);
    const d = { ...base.detalhes.get(base.processos[0]!.id)!.documentos[0]!, titulo: '<img src=x onerror=alert(1)>' };
    const html = htmlDoDocumento({ protocolo: '"><script>alert(1)</script>', tipo: 't', especificacao: '<b>x</b>' }, d);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;img');
  });
  it('a fonte recusa detalhe de processo sigiloso', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const sig = fonte.base.processos.find((p) => p.sigiloso)!;
    await expect(fonte.detalhe(sig)).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
  });
  it('dados do processo: determinísticos, variados e coerentes com a árvore e o histórico', async () => {
    const fonte = criarFonteDemo({ quantidade: 400, latencia: 0, hoje: HOJE });
    const comuns = fonte.base.processos.filter((p) => !p.sigiloso);
    const todos = await Promise.all(comuns.map((p) => fonte.dados(p)));
    // Mesmo processo, mesmos dados (inclusive numa base gerada de novo).
    expect(await fonte.dados(comuns[0]!)).toEqual(todos[0]);
    expect(dadosDemo(comuns[0]!, gerarDemo(400, HOJE).detalhes.get(comuns[0]!.id), fonte.base.andamentos.get(comuns[0]!.id)!)).toEqual(todos[0]);
    todos.forEach((d, i) => {
      const p = comuns[i]!;
      const detalhe = fonte.base.detalhes.get(p.id)!;
      const ands = fonte.base.andamentos.get(p.id)!;
      expect(d.tipo).toBe(p.tipo);
      expect(d.especificacao).toBe(p.especificacao);
      expect(d.assuntos.length).toBeGreaterThan(0);
      expect(d.nivel).toBe(detalhe.nivel);
      // Restrito traz hipótese legal; público, não.
      expect(!!d.hipotese).toBe(d.nivel === 'restrito');
      // Autuação: o dia do andamento mais antigo, no formato do SEI.
      expect(d.autuacao).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(d.autuacao).toBe(ands[ands.length - 1]!.data.slice(0, 10));
      // Interessados claramente fictícios.
      for (const x of d.interessados) expect(x).toMatch(/Fictíci|Exemplo|Imaginári|Demonstrativa|fictíci/);
    });
    const fracao = (f: (d: (typeof todos)[number]) => boolean) => todos.filter(f).length / todos.length;
    expect(fracao((d) => d.observacoes === '')).toBeGreaterThan(0.3);
    expect(fracao((d) => d.observacoes !== '')).toBeGreaterThan(0.1);
    expect(fracao((d) => d.observacoesOutras.length > 0)).toBeGreaterThan(0.1);
    expect(fracao((d) => d.interessados.length === 0)).toBeGreaterThan(0);
    expect(fracao((d) => d.interessados.length > 1)).toBeGreaterThan(0.1);
    expect(fracao((d) => d.editavel)).toBeGreaterThan(0.75);
    expect(fracao((d) => !d.editavel)).toBeGreaterThan(0);
    expect(fracao((d) => d.nivel === 'restrito')).toBeGreaterThan(0);
  });
  it('dados do processo: sigiloso é recusado; processo de fora da base só pode ser consultado', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const sig = fonte.base.processos.find((p) => p.sigiloso)!;
    await expect(fonte.dados(sig)).rejects.toMatchObject({ codigo: 'SEI_SIGILOSO' });
    const { processo } = await fonte.localizar('00001.999999/2025-01');
    const d = await fonte.dados(processo);
    expect(d.editavel).toBe(false);
    expect(d.autuacao).toBeUndefined();
  });
  it('localizar acha processo e documento pelo número; o resto é "não encontrado"', async () => {
    const fonte = criarFonteDemo({ quantidade: 20, latencia: 0, hoje: HOJE });
    const p = fonte.base.processos[3]!;
    expect((await fonte.localizar(p.protocolo)).processo.id).toBe(p.id);
    const doc = fonte.base.detalhes.get(p.id)!.documentos[1]!;
    expect(await fonte.localizar(doc.numero)).toMatchObject({ processo: { id: p.id }, idDocumento: doc.id });
    await expect(fonte.localizar('99999999999')).rejects.toMatchObject({ codigo: 'SEI_NAO_ENCONTRADO' });
  });
});

describe('workspace', () => {
  it('carrega a lista e respeita a visão escolhida', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const s = ws.store.get();
    expect(s.carga.estado).toBe('pronto');
    expect(s.processos.length).toBe(300);
    ws.definirVisao('gerados');
    const r = consultar(ws.store.get().processos, { visao: 'gerados', busca: '', ordem: [], agrupar: 'nenhum' }, ws.ctx());
    expect(r.filtrados.every((p) => p.grupo === 'gerados')).toBe(true);
  });

  it('abrir um processo carrega o detalhe em aba; abas são limitadas', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const ids = ws.store.get().processos.filter((p) => !p.sigiloso).map((p) => p.id);
    ws.abrir(ids[0]!);
    await ate(() => ws.store.get().detalhes[ids[0]!]?.estado === 'pronto');
    expect(ws.store.get().aberto).toBe(ids[0]);
    for (const id of ids.slice(1, MAX_ABAS + 3)) ws.abrir(id, { novaAba: true });
    expect(ws.store.get().abas.length).toBe(MAX_ABAS);
    // O que saiu das abas sai também do cache em memória.
    expect(ws.store.get().detalhes[ids[0]!]).toBeUndefined();
  });

  it('clicar em vários processos troca o processo aberto em vez de acumular abas', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const [a, b, c, d] = ws.store.get().processos.filter((p) => !p.sigiloso).map((p) => p.id);
    ws.abrir(a!);
    ws.abrir(b!);
    ws.abrir(c!);
    expect(ws.store.get()).toMatchObject({ abas: [c], aberto: c });
    expect(ws.store.get().detalhes[a!]).toBeUndefined();
    // Com abas abertas de propósito, o clique troca só a aba ativa e mantém as outras.
    ws.abrir(a!, { novaAba: true });
    ws.abrir(b!, { novaAba: true });
    ws.abrir(c!); // já está em aba: só ativa
    expect(ws.store.get()).toMatchObject({ abas: [c, a, b], aberto: c });
    ws.abrir(d!);
    expect(ws.store.get()).toMatchObject({ abas: [d, a, b], aberto: d });
  });

  it('dados do processo: carregam sob demanda, ficam em cache e saem com a aba', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const [a, b] = ws.store.get().processos.filter((p) => !p.sigiloso);
    ws.abrir(a!.id);
    ws.carregarDados(a!.id);
    expect(ws.store.get().dados[a!.id]?.estado).toBe('carregando');
    await ate(() => ws.store.get().dados[a!.id]?.estado === 'pronto');
    expect(ws.store.get().dados[a!.id]?.dados?.tipo).toBe(a!.tipo);
    const antes = ws.store.get().dados[a!.id];
    ws.carregarDados(a!.id);
    expect(ws.store.get().dados[a!.id]).toBe(antes);
    ws.abrir(b!.id);
    ws.fecharAba(a!.id);
    expect(ws.store.get().dados[a!.id]).toBeUndefined();
  });

  it('dados de processo sigiloso: erro, sem conteúdo', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    const sig = ws.store.get().processos.find((p) => p.sigiloso)!;
    ws.abrir(sig.id);
    ws.carregarDados(sig.id);
    await ate(() => ws.store.get().dados[sig.id]?.estado === 'erro');
    expect(ws.store.get().dados[sig.id]).toMatchObject({ codigo: 'SEI_SIGILOSO' });
  });

  it('sigiloso: o painel mostra o erro e não o conteúdo', async () => {
    const fonte = criarFonteDemo({ quantidade: 1000, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    const sig = ws.store.get().processos.find((p) => p.sigiloso)!;
    ws.abrir(sig.id);
    await ate(() => ws.store.get().detalhes[sig.id]?.estado === 'erro');
    expect(ws.store.get().detalhes[sig.id]).toMatchObject({ estado: 'erro', codigo: 'SEI_SIGILOSO' });
  });

  it('filtros rápidos e filtros salvos viram busca e persistem por usuário', async () => {
    const area = areaMemoria();
    const { ws } = montar(area);
    await ws.iniciar();
    ws.alternarFiltro('novo:sim');
    expect(ws.store.get().busca).toBe('novo:sim');
    ws.salvarFiltro('Novos');
    ws.mudarPrefs({ tema: 'escuro' });
    ws.encerrar();
    await espera();
    const gravado = (await area.obter(chavePreferencias('demonstracao.sei-pro-max', 'usuario.demo'))) as Record<string, { tema: string; filtrosSalvos: Array<{ nome: string; busca: string }> }>;
    const prefs = Object.values(gravado)[0]!;
    expect(prefs.tema).toBe('escuro');
    expect(prefs.filtrosSalvos).toMatchObject([{ nome: 'Novos', busca: 'novo:sim' }]);
  });

  it('blocos de assinatura: lista lida da fonte, sem sair para o SEI; "Abrir no SEI" segue o link do menu ou avisa', async () => {
    const { ws, fonte, saidas } = montar();
    await ws.iniciar();
    ws.definirVisao('blocos');
    expect(ws.store.get().visao).toBe('blocos');
    await ate(() => ws.store.get().blocos.assinatura?.estado === 'pronto');
    const b = ws.store.get().blocos.assinatura!;
    expect(b.dados!.length).toBeGreaterThan(0);
    expect(b).toMatchObject({ total: b.dados!.length, lidos: b.dados!.length });
    expect(saidas).toEqual([]);
    // Já lida: voltar à visão não relê.
    const leituras: string[] = [];
    const original = fonte.blocos.bind(fonte);
    fonte.blocos = (tipo, sinal, aoParcial) => (leituras.push(tipo), original(tipo, sinal, aoParcial));
    ws.definirVisao('recebidos');
    ws.definirVisao('blocos');
    expect(leituras).toEqual([]);
    ws.carregarBlocos('assinatura', true);
    expect(leituras).toEqual(['assinatura']);
    // A demonstração não tem SEI: sem link, não navega e avisa.
    ws.abrirTelaDoSei('blocosAssinatura', 'Blocos de Assinatura');
    expect(saidas).toEqual([]);
    expect(ws.store.get().aviso).toMatchObject({ tom: 'erro', texto: expect.stringContaining('Blocos de Assinatura') });
  });

  it('cada tipo de bloco tem a sua visão e a sua leitura; trocar de tipo cancela a do outro', async () => {
    const { ws, fonte } = montar();
    const sinais = new Map<string, AbortSignal>();
    const original = fonte.blocos.bind(fonte);
    fonte.blocos = (tipo, sinal, aoParcial) => {
      sinais.set(tipo, sinal!);
      if (tipo === 'reuniao') return new Promise((_, rejeitar) => sinal!.addEventListener('abort', () => rejeitar(sinal!.reason)));
      return original(tipo, sinal, aoParcial);
    };
    await ws.iniciar();
    ws.definirVisao('blocosReuniao');
    expect(ws.store.get().blocos.reuniao?.estado).toBe('carregando');
    ws.definirVisao('blocosInternos');
    expect(sinais.get('reuniao')!.aborted).toBe(true);
    expect(ws.store.get().blocos.reuniao).toBeUndefined();
    await ate(() => ws.store.get().blocos.interno?.estado === 'pronto');
    expect(ws.store.get().blocos.interno!.dados!.length).toBeGreaterThan(0);
    expect(ws.store.get().blocos.assinatura).toBeUndefined();
  });

  it('itens do bloco: lidos ao abrir o bloco (uma vez), relidos depois de reler a lista; abrir um documento abre o processo nele', async () => {
    const { ws, fonte, saidas } = montar();
    await ws.iniciar();
    ws.definirVisao('blocos');
    await ate(() => ws.store.get().blocos.assinatura?.estado === 'pronto');
    const bloco = ws.store.get().blocos.assinatura!.dados![0]!;
    let leituras = 0;
    const original = fonte.itensDoBloco.bind(fonte);
    fonte.itensDoBloco = (t, b, s) => ((leituras += 1), original(t, b, s));
    ws.carregarItensDoBloco('assinatura', bloco.id);
    ws.carregarItensDoBloco('assinatura', bloco.id);
    const chave = `assinatura:${bloco.id}`;
    await ate(() => ws.store.get().itensBloco[chave]?.estado === 'pronto');
    expect(leituras).toBe(1);
    const d = ws.store.get().itensBloco[chave]!.dados!.itens[0]!;
    expect(d.documento).toBeDefined();
    ws.abrirItemDoBloco(d);
    expect(ws.store.get().abas).toContain(d.processo.id);
    expect(ws.store.get().documento[d.processo.id]).toBe(d.documento!.id);
    expect(saidas).toEqual([]);
    ws.carregarBlocos('assinatura', true);
    expect(ws.store.get().itensBloco).toEqual({});
    ws.carregarItensDoBloco('assinatura', 'nao-existe'); // bloco que não está na lista: nada
    expect(ws.store.get().itensBloco).toEqual({});
  });

  it('itens de um bloco de reunião: processos, sem documento; abrir um deles abre o processo', async () => {
    const { ws } = montar();
    await ws.iniciar();
    ws.definirVisao('blocosReuniao');
    await ate(() => ws.store.get().blocos.reuniao?.estado === 'pronto');
    const bloco = ws.store.get().blocos.reuniao!.dados![0]!;
    ws.carregarItensDoBloco('reuniao', bloco.id);
    await ate(() => ws.store.get().itensBloco[`reuniao:${bloco.id}`]?.estado === 'pronto');
    const itens = ws.store.get().itensBloco[`reuniao:${bloco.id}`]!.dados!.itens;
    expect(itens.length).toBeGreaterThan(0);
    expect(itens.every((i) => !i.documento)).toBe(true);
    ws.abrirItemDoBloco(itens[0]!);
    expect(ws.store.get().abas).toContain(itens[0]!.processo.id);
  });

  it('documento de processo fora da caixa: entra como processo de fora, com o link do SEI', async () => {
    const { ws } = montar();
    await ws.iniciar();
    ws.abrirItemDoBloco({ seq: '1', tipo: 'Ofício', processo: { id: 'fora9', protocolo: '00000.000009/0000-00', link: 'https://sei.exemplo.gov.br/sei/controlador.php?acao=procedimento_trabalhar&id_procedimento=fora9' }, documento: { id: '77', numero: '1000001', assinaturas: [] }, anotacoes: [] });
    expect(ws.store.get().foraDaCaixa.has('fora9')).toBe(true);
    expect(ws.store.get().porId.get('fora9')).toMatchObject({ protocolo: '00000.000009/0000-00', link: expect.stringContaining('fora9') });
  });

  it('blocos: páginas chegando (lendo); sair no meio cancela e descarta; falha fica com o código', async () => {
    const { ws, fonte } = montar();
    const bloco = (n: number) => ({ id: String(n), numero: String(n), estado: 'Gerado', descricao: '', geradora: { sigla: 'DEMO', nome: '' }, disponibilizado: [], grupo: '', atribuido: '' });
    const sinais: AbortSignal[] = [];
    fonte.blocos = (_tipo, sinal, aoParcial) => {
      sinais.push(sinal!);
      aoParcial?.({ blocos: [bloco(1)], total: 311, lidos: 1 });
      return new Promise((_, rejeitar) => sinal!.addEventListener('abort', () => rejeitar(sinal!.reason)));
    };
    await ws.iniciar();
    ws.definirVisao('blocos');
    await ate(() => ws.store.get().blocos.assinatura?.lendo === true);
    expect(ws.store.get().blocos.assinatura).toMatchObject({ estado: 'pronto', total: 311, lidos: 1 });
    ws.definirVisao('recebidos');
    expect(sinais[0]!.aborted).toBe(true);
    expect(ws.store.get().blocos.assinatura).toBeUndefined();
    await new Promise((r) => setTimeout(r, 10));
    expect(ws.store.get().blocos.assinatura).toBeUndefined(); // a rejeição do cancelamento não vira erro
    fonte.blocos = async () => {
      throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Esta tela do SEI não oferece o link dos Blocos de Assinatura no menu.');
    };
    ws.definirVisao('blocos');
    await ate(() => ws.store.get().blocos.assinatura?.estado === 'erro');
    expect(ws.store.get().blocos.assinatura?.codigo).toBe('SEI_ACAO_INDISPONIVEL');
    fonte.blocos = async () => ({ blocos: [bloco(1), bloco(2)], total: 2, lidos: 2 });
    ws.carregarBlocos('assinatura', true);
    await ate(() => ws.store.get().blocos.assinatura?.estado === 'pronto');
    expect(ws.store.get().blocos.assinatura).toMatchObject({ total: 2, lidos: 2 });
    expect(ws.store.get().blocos.assinatura?.lendo).toBeUndefined();
  });

  it('acompanhamento especial é uma lista lida da fonte, sem sair para o SEI', async () => {
    const { ws, fonte, saidas } = montar();
    await ws.iniciar();
    ws.definirVisao('monitorados');
    expect(ws.store.get().visao).toBe('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.estado === 'pronto');
    const r = ws.store.get().externos.monitorados!;
    const marcados = fonte.base.processos.filter((p) => p.acompanhamentoEspecial);
    expect(marcados.length).toBeGreaterThan(0);
    expect(r).toMatchObject({ total: marcados.length, lidos: marcados.length });
    expect(r.dados!.map((i) => i.id)).toEqual(marcados.map((p) => p.id));
    expect(saidas).toEqual([]);
  });

  it('lista parcial do SEI: guarda total e lidos; "ver todos" segue o link do menu ou avisa sem ele', async () => {
    const { ws, fonte, saidas } = montar();
    fonte.acompanhamentos = async () => ({ itens: [{ id: 'fora1', protocolo: '00000.000001/0000-00', acompanhamento: { grupos: ['Grupo 01'], observacoes: [] } }], total: 678, lidos: 50 });
    await ws.iniciar();
    ws.definirVisao('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.estado === 'pronto');
    expect(ws.store.get().externos.monitorados).toMatchObject({ total: 678, lidos: 50 });
    expect(ws.store.get().foraDaCaixa.has('fora1')).toBe(true);
    expect(ws.store.get().porId.get('fora1')).toMatchObject({ acompanhamentoEspecial: true, acompanhamentoGrupo: 'Grupo 01' });
    ws.abrirTelaDoSei('acompanhamento', 'Acompanhamento Especial');
    expect(saidas).toEqual([]);
    expect(ws.store.get().aviso).toMatchObject({ tom: 'erro', texto: expect.stringContaining('Acompanhamento Especial') });
    fonte.linkNativo = (d) => (d === 'acompanhamento' ? 'https://sei.exemplo.gov.br/sei/controlador.php?acao=acompanhamento_listar' : undefined);
    ws.abrirTelaDoSei('acompanhamento', 'Acompanhamento Especial');
    expect(saidas).toEqual(['https://sei.exemplo.gov.br/sei/controlador.php?acao=acompanhamento_listar']);
  });

  it('páginas do SEI chegando: a lista aparece já na primeira (lendo), cresce e termina sem "lendo"', async () => {
    const { ws, fonte } = montar();
    const item = (n: number) => ({ id: `p${n}`, protocolo: `00000.00000${n}/0000-00`, acompanhamento: { grupos: [], observacoes: [] } });
    let terminar!: () => void;
    fonte.acompanhamentos = async (_sinal, aoParcial) => {
      aoParcial?.({ itens: [item(1)], total: 3, lidos: 1 });
      aoParcial?.({ itens: [item(1), item(2)], total: 3, lidos: 2 });
      await new Promise<void>((r) => (terminar = r));
      return { itens: [item(1), item(2), item(3)], total: 3, lidos: 3 };
    };
    await ws.iniciar();
    ws.definirVisao('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.lidos === 2);
    expect(ws.store.get().externos.monitorados).toMatchObject({ estado: 'pronto', lendo: true, total: 3 });
    expect(ws.store.get().foraDaCaixa.has('p2')).toBe(true);
    terminar();
    await ate(() => ws.store.get().externos.monitorados?.lidos === 3);
    expect(ws.store.get().externos.monitorados?.lendo).toBeUndefined();
  });

  it('sair do acompanhamento no meio da leitura cancela e descarta; voltar relê', async () => {
    const { ws, fonte } = montar();
    const sinais: AbortSignal[] = [];
    fonte.acompanhamentos = (sinal, aoParcial) => {
      sinais.push(sinal!);
      aoParcial?.({ itens: [], total: 678, lidos: 50 });
      return new Promise((_, rejeitar) => sinal!.addEventListener('abort', () => rejeitar(sinal!.reason)));
    };
    await ws.iniciar();
    ws.definirVisao('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.lendo === true);
    ws.definirVisao('recebidos');
    expect(sinais[0]!.aborted).toBe(true);
    expect(ws.store.get().externos.monitorados).toBeUndefined();
    await new Promise((r) => setTimeout(r, 10));
    expect(ws.store.get().externos.monitorados).toBeUndefined(); // a rejeição do cancelamento não vira erro
    ws.definirVisao('monitorados');
    expect(sinais).toHaveLength(2);
    expect(sinais[1]!.aborted).toBe(false);
  });

  it('falha ao ler o acompanhamento fica na lista, com o código; tentar de novo relê', async () => {
    const { ws, fonte } = montar();
    let vezes = 0;
    const original = fonte.acompanhamentos.bind(fonte);
    fonte.acompanhamentos = async (sinal) => {
      vezes += 1;
      if (vezes === 1) throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Esta tela do SEI não oferece o link do Acompanhamento Especial no menu.');
      return original(sinal);
    };
    await ws.iniciar();
    ws.definirVisao('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.estado === 'erro');
    expect(ws.store.get().externos.monitorados?.codigo).toBe('SEI_ACAO_INDISPONIVEL');
    ws.carregarExternos('monitorados', true);
    await ate(() => ws.store.get().externos.monitorados?.estado === 'pronto');
    expect(vezes).toBe(2);
  });

  it('gravar um acompanhamento relê a lista (à vista) ou a descarta (fora da vista)', async () => {
    const { ws, fonte } = montar();
    let leituras = 0;
    const original = fonte.acompanhamentos.bind(fonte);
    fonte.acompanhamentos = (sinal) => ((leituras += 1), original(sinal));
    await ws.iniciar();
    ws.definirVisao('monitorados');
    await ate(() => ws.store.get().externos.monitorados?.estado === 'pronto');
    const p = ws.store.get().processos.find((x) => !x.sigiloso && !x.acompanhamentoEspecial && fonte.base.detalhes.get(x.id)!.acoes.acompanhamento)!;
    const gravar = async () => {
      ws.abrir(p.id);
      await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto');
      ws.preverAcao(p.id, { tipo: 'acompanhamento', observacao: `Observação fictícia ${leituras}` });
      await ate(() => ws.store.get().acao?.fase === 'revisar');
      await ws.confirmarAcao();
      expect(ws.store.get().acao?.fase).toBe('feito');
    };
    await gravar();
    await ate(() => leituras === 2 && ws.store.get().externos.monitorados?.estado === 'pronto');
    expect(ws.store.get().externos.monitorados!.dados!.some((i) => i.id === p.id)).toBe(true);
    ws.definirVisao('recebidos');
    await gravar();
    expect(ws.store.get().externos.monitorados).toBeUndefined();
    expect(leituras).toBe(2);
  });

  it('encerrar cancela leituras de listas paginadas em curso (acompanhamento e blocos)', async () => {
    const { ws, fonte } = montar();
    const sinais: AbortSignal[] = [];
    fonte.acompanhamentos = (sinal) =>
      new Promise(() => {
        if (sinal) sinais.push(sinal);
      });
    fonte.blocos = (_tipo, sinal) =>
      new Promise(() => {
        if (sinal) sinais.push(sinal);
      });
    ws.carregarExternos('monitorados');
    ws.carregarBlocos('assinatura');
    expect(sinais).toHaveLength(2);
    expect(sinais.every((s) => !s.aborted)).toBe(true);
    await ws.encerrar();
    expect(sinais.every((s) => s.aborted)).toBe(true);
  });

  it('copiar sem área de transferência (página sem HTTPS) avisa, sem exceção', async () => {
    const fonte = criarFonteDemo({ quantidade: 10, latencia: 0, hoje: HOJE });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), {
      sairParaOriginal: () => {},
      copiar: () => {
        throw new TypeError('sem clipboard');
      },
    });
    expect(() => ws.copiar('x', 'Diagnóstico')).not.toThrow();
    await ate(() => ws.store.get().aviso?.tom === 'erro');
  });

  it('demonstração: ação com prévia e confirmação reflete na linha, no detalhe e no histórico; concluir tira da caixa', async () => {
    const { ws, fonte } = montar();
    await ws.carregar();
    const p = ws.store.get().processos.find((x) => !x.sigiloso && fonte.base.detalhes.get(x.id)!.acoes.concluir && !x.anotacao)!;
    ws.abrir(p.id, { aba: 'tramitacoes' });
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto' && ws.store.get().andamentos[p.id]?.estado === 'pronto');
    ws.preverAcao(p.id, { tipo: 'anotacao', texto: 'Nota da demonstração', prioridade: true });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    expect(ws.store.get().acao?.previa?.mudancas.map((m) => m.campo)).toEqual(['Anotação', 'Prioridade']);
    expect(ws.store.get().porId.get(p.id)!.anotacao).toBeUndefined();
    await ws.confirmarAcao();
    expect(ws.store.get().acao?.fase).toBe('feito');
    expect(ws.store.get().porId.get(p.id)!.anotacao).toMatchObject({ texto: 'Nota da demonstração', prioridade: true });
    // Recarregar a caixa (o "SEI" fictício) mantém a anotação gravada.
    await ws.carregar();
    expect(ws.store.get().porId.get(p.id)!.anotacao?.texto).toBe('Nota da demonstração');

    ws.preverAcao(p.id, { tipo: 'concluir' });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    await ws.confirmarAcao();
    const s = ws.store.get();
    expect(s.processos.some((x) => x.id === p.id)).toBe(false);
    expect(s.foraDaCaixa.has(p.id)).toBe(true);
    expect(s.aberto).toBe(p.id);
    await ate(() => ws.store.get().detalhes[p.id]?.estado === 'pronto' && !!ws.store.get().detalhes[p.id]?.dados?.acoes.reabrir);
    await ate(() => ws.store.get().andamentos[p.id]?.dados?.itens[0]?.descricao === 'Conclusão do processo na unidade');

    // Reabrir: a caixa é relida e o processo volta.
    ws.preverAcao(p.id, { tipo: 'reabrir' });
    await ate(() => ws.store.get().acao?.fase === 'revisar');
    await ws.confirmarAcao();
    await ate(() => ws.store.get().carga.estado === 'pronto' && ws.store.get().processos.some((x) => x.id === p.id));
    expect(ws.store.get().foraDaCaixa.has(p.id)).toBe(false);
  });

  it('seleção por intervalo e limpar', async () => {
    const { ws } = montar();
    await ws.iniciar();
    const r = consultar(ws.store.get().processos, { visao: 'recebidos', busca: '', ordem: [], agrupar: 'nenhum' }, ws.ctx());
    const ids = r.filtrados.map((p) => p.id);
    ws.selecionar(ids[0]!, {}, r.linhas);
    ws.selecionar(ids[4]!, { intervalo: true }, r.linhas);
    expect(ws.store.get().selecao.size).toBe(5);
    ws.limparSelecao();
    expect(ws.store.get().selecao.size).toBe(0);
  });
});

describe('workspace: visão escolhida enquanto as preferências carregam', () => {
  it('iniciar não troca a visão que a pessoa escolheu antes de as preferências chegarem', async () => {
    const fonte = criarFonteDemo({ quantidade: 50, latencia: 0, hoje: HOJE });
    const base = criarArmazemPreferencias(areaMemoria(), 'demonstracao.sei-pro-max', 'usuario.demo', 0);
    let liberar: () => void = () => undefined;
    const lento = { ...base, carregar: () => new Promise<Awaited<ReturnType<typeof base.carregar>>>((r) => (liberar = () => void base.carregar().then(r))) };
    const ws = criarWorkspace(fonte, lento, { sairParaOriginal: () => undefined, hoje: () => '2026-12-07' });
    const iniciando = ws.iniciar();
    await espera();
    ws.definirVisao('painel');
    liberar();
    await iniciando;
    expect(ws.store.get().prefsCarregadas).toBe(true);
    expect(ws.store.get().visao).toBe('painel');
  });
});
