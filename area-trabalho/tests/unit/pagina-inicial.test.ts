import { describe, expect, it } from 'vitest';
import { chegouAoControle, naPaginaInicial, podeIrAoControle } from '../../src/conteudo/paginaInicial';

const SEI = 'https://sei.exemplo.gov.br';

describe('página inicial do SEI', () => {
  it.each(['/sei', '/sei/', '/orgao/sei/', '/sei/controlador.php?acao=principal&infra_hash=0'])('%s é a página inicial', (c) => {
    expect(naPaginaInicial(SEI + c)).toBe(true);
  });
  it.each([
    '/sei/controlador.php?acao=procedimento_controlar',
    '/sei/controlador.php?acao=procedimento_trabalhar&acao_origem=principal',
    '/sei/controlador.php',
    '/sip/',
    '/sei/publicacoes/',
  ])('%s não é', (c) => {
    expect(naPaginaInicial(SEI + c)).toBe(false);
  });

  it('não repete a ida se o SEI devolver à página inicial; depois de abrir no Controle, a próxima é livre', () => {
    const m = new Map<string, string>();
    const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
    expect(podeIrAoControle(() => s, 1_000_000)).toBe(true);
    expect(podeIrAoControle(() => s, 1_002_000)).toBe(false);
    expect(podeIrAoControle(() => s, 1_020_000)).toBe(true);
    chegouAoControle(() => s);
    expect(podeIrAoControle(() => s, 1_020_500)).toBe(true);
  });

  it('sem armazenamento, não vai', () => {
    expect(podeIrAoControle(() => { throw new Error('bloqueado'); })).toBe(false);
  });
});
