/** Fase 2 · B: notas locais por processo (só no navegador, por instância e usuário). Dados fictícios. */
import { describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { montarDiagnostico } from '../../src/diagnostico/montar';
import { criarWorkspace } from '../../src/estado/workspace';
import { chaveNota, criarArmazemNotas, ErroNota, LIMITES_NOTAS, normalizarNota, NOTAS_SEM_USUARIO, prefixoNotas } from '../../src/persistencia/notas';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';

const HOST = 'sei.exemplo.gov.br';
const espera = () => new Promise((r) => setTimeout(r, 0));
async function ate(condicao: () => boolean, limite = 200) {
  for (let i = 0; i < limite && !condicao(); i += 1) await espera();
  expect(condicao()).toBe(true);
}
const comum = (id = '100200') => ({ id, sigiloso: false });

describe('chave das notas', () => {
  it('uma chave por nota, por instância e usuário (login em minúsculas)', () => {
    expect(chaveNota(HOST, 'Usuario.Ficticio', '100200')).toBe('seipromax/sei.exemplo.gov.br|usuario.ficticio/notas/100200');
    expect(prefixoNotas(HOST, '  ')).toBe('seipromax/sei.exemplo.gov.br|anonimo/notas/');
  });
});

describe('normalização', () => {
  it('ignora valor corrompido ou vazio e limita o texto', () => {
    expect(normalizarNota(null)).toBeNull();
    expect(normalizarNota('texto solto')).toBeNull();
    expect(normalizarNota([{ texto: 'x' }])).toBeNull();
    expect(normalizarNota({ texto: 42 })).toBeNull();
    expect(normalizarNota({ texto: '   ' })).toBeNull();
    expect(normalizarNota({ texto: 'ok', atualizadoEm: 'ontem' })).toEqual({ texto: 'ok', atualizadoEm: 0 });
    expect(normalizarNota({ texto: 'a'.repeat(5000), atualizadoEm: 5 })!.texto).toHaveLength(LIMITES_NOTAS.texto);
  });
  it('a leitura descarta o que estiver corrompido e chaves estranhas', async () => {
    const area = areaMemoria({
      [chaveNota(HOST, 'u', '1')]: { texto: 'boa', atualizadoEm: 10 },
      [chaveNota(HOST, 'u', '2')]: 'corrompida',
      [chaveNota(HOST, 'u', '3')]: { texto: '' },
      [`${prefixoNotas(HOST, 'u')}../x`]: { texto: 'chave estranha', atualizadoEm: 1 },
    });
    const notas = await criarArmazemNotas(area, HOST, 'u').carregar();
    expect([...notas.keys()]).toEqual(['1']);
  });
});

describe('armazém de notas', () => {
  it('salva, lê de volta e texto vazio apaga', async () => {
    const area = areaMemoria();
    const a = criarArmazemNotas(area, HOST, 'usuario.um', () => 1234);
    expect(await a.salvar(comum('7'), 'Ligar para o interessado')).toEqual({ texto: 'Ligar para o interessado', atualizadoEm: 1234 });
    expect((await area.obter(chaveNota(HOST, 'usuario.um', '7')))[chaveNota(HOST, 'usuario.um', '7')]).toEqual({ texto: 'Ligar para o interessado', atualizadoEm: 1234 });
    expect((await a.carregar()).get('7')?.texto).toBe('Ligar para o interessado');
    expect(await a.salvar(comum('7'), '  \n ')).toBeNull();
    expect(await area.obter(null)).toEqual({});
  });

  it('isola usuários e instâncias do SEI', async () => {
    const area = areaMemoria();
    await criarArmazemNotas(area, HOST, 'usuario.um').salvar(comum('7'), 'nota do um');
    await criarArmazemNotas(area, 'outro-sei.exemplo.gov.br', 'usuario.um').salvar(comum('7'), 'nota de outro SEI');
    expect((await criarArmazemNotas(area, HOST, 'USUARIO.UM').carregar()).get('7')?.texto).toBe('nota do um');
    expect((await criarArmazemNotas(area, HOST, 'usuario.dois').carregar()).size).toBe(0);
    expect((await criarArmazemNotas(area, 'outro-sei.exemplo.gov.br', 'usuario.um').carregar()).get('7')?.texto).toBe('nota de outro SEI');
    // Apagar todas só leva as deste SEI e usuário.
    expect(await criarArmazemNotas(area, HOST, 'usuario.um').apagarTodas()).toBe(1);
    expect(Object.keys(await area.obter(null))).toEqual([chaveNota('outro-sei.exemplo.gov.br', 'usuario.um', '7')]);
  });

  it('recusa processo sigiloso, texto longo e nota nova acima do limite (sem apagar as antigas)', async () => {
    const area = areaMemoria();
    const a = criarArmazemNotas(area, HOST, 'u');
    await expect(a.salvar({ id: '9', sigiloso: true }, 'x')).rejects.toMatchObject({ codigo: 'NOTA_SIGILOSO' });
    await expect(a.salvar(comum('9'), 'x'.repeat(LIMITES_NOTAS.texto + 1))).rejects.toBeInstanceOf(ErroNota);
    expect(await area.obter(null)).toEqual({});
    await a.salvar(comum('9'), 'x'.repeat(LIMITES_NOTAS.texto));

    const cheias = areaMemoria(
      Object.fromEntries(Array.from({ length: LIMITES_NOTAS.quantidade }, (_, i) => [chaveNota(HOST, 'u', String(i + 1)), { texto: `nota ${i + 1}`, atualizadoEm: 1 }])),
    );
    const b = criarArmazemNotas(cheias, HOST, 'u');
    const erro = await b.salvar(comum('5000'), 'nova').catch((e: unknown) => e);
    expect(erro).toMatchObject({ codigo: 'NOTA_LIMITE' });
    expect((erro as Error).message).toMatch(/Limite de 1\.000 notas/);
    expect((await b.carregar()).size).toBe(LIMITES_NOTAS.quantidade);
    // Editar uma nota que já existe continua valendo.
    expect(await b.salvar(comum('3'), 'editada')).toMatchObject({ texto: 'editada' });
  });

  it('sem login identificado: desligadas; não lê a chave comum nem grava nada', async () => {
    // Uma nota numa chave sem usuário (de antes desta regra, ou de outra pessoa no mesmo navegador) não aparece.
    const area = areaMemoria({ [chaveNota(HOST, '', '7')]: { texto: 'de alguém', atualizadoEm: 1 } });
    for (const login of ['', '   ']) {
      const a = criarArmazemNotas(area, HOST, login);
      expect(a.disponivel).toBe(false);
      expect((await a.carregar()).size).toBe(0);
      await expect(a.salvar(comum('8'), 'x')).rejects.toMatchObject({ codigo: 'NOTA_USUARIO', message: NOTAS_SEM_USUARIO });
      expect(await a.apagarTodas()).toBe(0);
    }
    expect(Object.keys(await area.obter(null))).toEqual([chaveNota(HOST, '', '7')]);
    expect(criarArmazemNotas(area, HOST, 'u').disponivel).toBe(true);
  });

  it('avisa mudanças feitas por outra aba (só deste SEI e usuário)', async () => {
    const area = areaMemoria();
    const a = criarArmazemNotas(area, HOST, 'u');
    const vistas: Array<[string, string | null]> = [];
    const parar = a.aoMudar((m) => {
      for (const [id, n] of m) vistas.push([id, n?.texto ?? null]);
    });
    await criarArmazemNotas(area, HOST, 'u').salvar(comum('1'), 'da outra aba');
    await criarArmazemNotas(area, HOST, 'outro').salvar(comum('1'), 'de outro usuário');
    await area.remover(chaveNota(HOST, 'u', '1'));
    parar();
    expect(vistas).toEqual([
      ['1', 'da outra aba'],
      ['1', null],
    ]);
  });
});

describe('notas no workspace', () => {
  function montar(area = areaMemoria()) {
    const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ctx = fonte.contexto();
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, ctx.usuario.login, 0), {
      sairParaOriginal: () => {},
      hoje: () => '2026-12-07',
      notas: criarArmazemNotas(area, ctx.host, ctx.usuario.login),
    });
    return { ws, fonte, area, ctx };
  }

  it('carrega no início, salva, reflete outra aba e apaga todas', async () => {
    const area = areaMemoria();
    const { ws, fonte, ctx } = montar(area);
    const [p1, p2] = fonte.base.processos.filter((p) => !p.sigiloso);
    await area.gravar({ [chaveNota(ctx.host, ctx.usuario.login, p1!.id)]: { texto: 'já existia', atualizadoEm: 1 } });
    await ws.iniciar();
    await ate(() => ws.store.get().notasCarregadas);
    expect(ws.store.get().notas.get(p1!.id)?.texto).toBe('já existia');

    expect(await ws.salvarNota(p2!.id, 'Conferir prazo com a chefia')).toBe(true);
    expect(ws.store.get().notas.get(p2!.id)?.texto).toBe('Conferir prazo com a chefia');

    // Outra aba apaga a nota do p1.
    await criarArmazemNotas(area, ctx.host, ctx.usuario.login).apagar(p1!.id);
    expect(ws.store.get().notas.has(p1!.id)).toBe(false);

    expect(await ws.apagarTodasNotas()).toBe(1);
    expect(ws.store.get().notas.size).toBe(0);
    await ws.encerrar();
  });

  it('processo sigiloso: recusa com aviso, sem gravar', async () => {
    const area = areaMemoria();
    const { ws, fonte } = montar(area);
    await ws.iniciar();
    const sig = fonte.base.processos.find((p) => p.sigiloso)!;
    expect(await ws.salvarNota(sig.id, 'não pode')).toBe(false);
    expect(ws.store.get().aviso?.tom).toBe('erro');
    expect(Object.keys(await area.obter(null)).some((k) => k.includes('/notas/'))).toBe(false);
    await ws.encerrar();
  });

  it('sem usuário identificado: o workspace sabe que as notas estão desligadas e o diagnóstico diz', async () => {
    const area = areaMemoria();
    const fonte = criarFonteDemo({ quantidade: 20, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ctx = fonte.contexto();
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, '', 0), {
      sairParaOriginal: () => {},
      hoje: () => '2026-12-07',
      notas: criarArmazemNotas(area, ctx.host, ''),
    });
    await ws.iniciar();
    await ate(() => ws.store.get().notasCarregadas);
    expect(ws.store.get().notasDisponiveis).toBe(false);
    const p = fonte.base.processos.find((x) => !x.sigiloso)!;
    expect(await ws.salvarNota(p.id, 'não grava')).toBe(false);
    expect(ws.store.get().aviso?.texto).toBe(NOTAS_SEM_USUARIO);
    expect(Object.keys(await area.obter(null)).some((k) => k.includes('/notas/'))).toBe(false);
    expect(montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(2026, 11, 7) })).toContain('Notas locais: desligadas (usuário não identificado)');
    await ws.encerrar();
  });

  it('o diagnóstico leva só a contagem, nunca o texto', async () => {
    const { ws, fonte } = montar();
    await ws.iniciar();
    await ate(() => ws.store.get().notasCarregadas);
    const p = fonte.base.processos.find((x) => !x.sigiloso)!;
    await ws.salvarNota(p.id, 'Texto secreto da nota XYZ-123');
    const texto = montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(2026, 11, 7) });
    expect(texto).toContain('Notas locais: 1');
    expect(texto).not.toContain('secreto');
    expect(texto).not.toContain('XYZ-123');
    await ws.encerrar();
  });
});
