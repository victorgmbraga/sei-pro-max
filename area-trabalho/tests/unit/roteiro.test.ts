/** Roteiro de teste no SEI 5 dentro das Configurações: mesmo conteúdo do documento, marcações só como número e marca. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { montarDiagnostico } from '../../src/diagnostico/montar';
import { linhaRoteiro, normalizarMarcas, PASSOS, ROTEIRO } from '../../src/dominio/roteiro';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias, normalizar } from '../../src/persistencia/preferencias';

const DOC = readFileSync(new URL('../../../docs/ROTEIRO-SEI5.md', import.meta.url), 'utf8');

describe('roteiro: o mesmo do documento', () => {
  it('blocos, números e títulos dos passos batem com docs/ROTEIRO-SEI5.md', () => {
    const blocos = [...DOC.matchAll(/^## Bloco ([A-E]): (.+)$/gm)].map((m) => ({ id: m[1], titulo: m[2] }));
    expect(blocos).toEqual(ROTEIRO.map((b) => ({ id: b.id, titulo: b.titulo })));
    const passos = [...DOC.matchAll(/^(\d+)\. \*\*(.+?)\.\*\*/gm)].map((m) => ({ n: Number(m[1]), titulo: m[2] }));
    expect(passos).toEqual(PASSOS.map((p) => ({ n: p.n, titulo: p.titulo })));
    // Cada passo no bloco certo: o passo do documento fica entre o título do seu bloco e o do próximo.
    for (const b of ROTEIRO) {
      const ini = DOC.indexOf(`## Bloco ${b.id}:`);
      const fim = b.id === 'E' ? DOC.length : DOC.indexOf('## Bloco', ini + 1);
      for (const p of b.passos) expect(DOC.slice(ini, fim), `passo ${p.n} no bloco ${b.id}`).toMatch(new RegExp(`^${p.n}\\. \\*\\*`, 'm'));
    }
    expect(PASSOS.map((p) => p.n)).toEqual(PASSOS.map((_, i) => i + 1));
  });
});

describe('marcações', () => {
  it('só passos que existem e marcas conhecidas', () => {
    expect(normalizarMarcas({ '1': 'certo', '2': 'errado', '3': 'naoFiz', '18': 'certo', '0': 'certo', x: 'certo', '4': 'talvez', '5': 1 })).toEqual({
      '1': 'certo',
      '2': 'errado',
      '3': 'naoFiz',
    });
    for (const lixo of [null, undefined, 'certo', [], 7]) expect(normalizarMarcas(lixo)).toEqual({});
  });

  it('linha do diagnóstico: faixas por marca; nada sem marcação', () => {
    expect(linhaRoteiro({})).toBeNull();
    expect(linhaRoteiro({ '1': 'certo', '2': 'certo', '4': 'certo', '3': 'errado', '9': 'naoFiz' })).toBe('certo 1–2, 4; errado 3; não fiz 9; sem marca 5–8, 10–17');
    const todos = Object.fromEntries(PASSOS.map((p) => [String(p.n), 'certo' as const]));
    expect(linhaRoteiro(todos)).toBe('certo 1–17; errado —; não fiz —; sem marca —');
  });

  it('ficam nas preferências (normalizadas) e sobrevivem a "Restaurar preferências"', async () => {
    expect(normalizar({ roteiro: { '1': 'certo', '99': 'certo' } }).roteiro).toEqual({ '1': 'certo' });
    expect(normalizar({}).roteiro).toEqual({});

    const area = areaMemoria();
    const fonte = criarFonteDemo({ quantidade: 20, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ctx = fonte.contexto();
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, ctx.host, ctx.usuario.login, 0), { sairParaOriginal: () => {}, hoje: () => '2026-12-07' });
    await ws.iniciar();
    ws.mudarPrefs({ roteiro: { '1': 'certo', '3': 'errado' }, tema: 'escuro' });
    ws.restaurarPadroes();
    expect(ws.store.get().prefs.tema).toBe('auto');
    expect(ws.store.get().prefs.roteiro).toEqual({ '1': 'certo', '3': 'errado' });

    // O diagnóstico leva a seção só com marcação, e só números e marcas.
    const texto = montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(2026, 11, 7) });
    expect(texto).toContain('## Roteiro de teste (docs/ROTEIRO-SEI5.md)\ncerto 1; errado 3; não fiz —; sem marca 2, 4–17');
    ws.mudarPrefs({ roteiro: {} });
    expect(montarDiagnostico(ws.store.get(), fonte, [], { agora: new Date(2026, 11, 7) })).not.toContain('Roteiro de teste');
    await ws.encerrar();
  });
});
