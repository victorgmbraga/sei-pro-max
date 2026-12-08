/**
 * Fase 2 · B: favoritar e desfavoritar pelo SEI Pro Max, gravando com o código do módulo Favoritos
 * (`RepositorioFavoritos`) e lendo de volta pelo leitor já existente (`lerFavoritos`). Dados fictícios.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { RepositorioFavoritos } from '../../../favoritos/src/repositorio';
import { lerFavoritos } from '../../src/adaptadores/sei/externos';
import { criarFavoritador, dadosParaFavorito } from '../../src/adaptadores/sei/favoritar';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemPreferencias } from '../../src/persistencia/preferencias';
import { processo } from './apoio';

const C = { host: 'sei.exemplo.gov.br', login: 'Usuario.Ficticio', unidade: { id: '110000123', sigla: 'UNID-TESTE' } };
const SEM_UNIDADE = { ...C, unidade: { id: '', sigla: '' } };
const chaveUnidade = (id: string) => `favoritos/sei.exemplo.gov.br|usuario.ficticio|u:110000123/f/${id}`;
const chavePessoal = (id: string) => `favoritos/sei.exemplo.gov.br|usuario.ficticio|pessoal/f/${id}`;

afterEach(() => vi.restoreAllMocks());

describe('favoritar no armazenamento do módulo Favoritos', () => {
  it('grava na lista da unidade, com as chaves do módulo, e lerFavoritos lê de volta', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const area = areaMemoria();
    const f = criarFavoritador(area, C, () => 1_700_000_000_000);
    const p = processo({ id: '900001', protocolo: '00001.000901/2026-10', tipo: 'Comunicação: Ofício', especificacao: 'Assunto fictício A' });
    expect(await f.alternar(p, true)).toBe(true);

    const tudo = await area.obter(null);
    expect(tudo[chaveUnidade('900001')]).toMatchObject({ id: '900001', protocolo: p.protocolo, tipo: p.tipo, especificacao: 'Assunto fictício A', criadoEm: 1_700_000_000_000 });
    expect(typeof (tudo[chaveUnidade('900001')] as { ordem: unknown }).ordem).toBe('string');
    expect(tudo['seipro/dispositivo']).toEqual(expect.any(String));
    expect(tudo[chavePessoal('900001')]).toBeUndefined();

    const lidos = await lerFavoritos(area, C);
    expect(lidos).toEqual([{ id: '900001', protocolo: p.protocolo, titulo: 'Assunto fictício A', tipo: p.tipo, quando: 1_700_000_000_000, lista: 'UNID-TESTE' }]);
    // O próprio repositório do módulo enxerga o favorito.
    const repo = new RepositorioFavoritos(area, { host: C.host, login: 'usuario.ficticio', lista: 'unidade', unidade: C.unidade }, () => ({ agora: 1, dispositivo: 'x' }));
    expect(await repo.contem('900001')).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('desfavoritar remove das duas listas (lápide) e some da leitura', async () => {
    const area = areaMemoria();
    const carimbo = () => ({ agora: 5, dispositivo: 'outro' });
    // Favorito antigo na Pessoal, feito pelo próprio módulo.
    await new RepositorioFavoritos(area, { host: C.host, login: 'usuario.ficticio', lista: 'pessoal' }, carimbo).adicionar({ id: '900002', protocolo: '00001.000902/2026-11' });
    const f = criarFavoritador(area, C, () => 10);
    const p = processo({ id: '900002', protocolo: '00001.000902/2026-11' });
    // Já é favorito (na Pessoal): favoritar de novo não duplica na unidade.
    expect(await f.alternar(p, true)).toBe(true);
    expect((await area.obter(chaveUnidade('900002')))[chaveUnidade('900002')]).toBeUndefined();

    expect(await f.alternar(p, false)).toBe(false);
    expect((await area.obter(chavePessoal('900002')))[chavePessoal('900002')]).toMatchObject({ removidoEm: 10 });
    expect(await lerFavoritos(area, C)).toEqual([]);
    // Favoritar de novo tira da lixeira.
    await f.alternar(p, true);
    expect((await lerFavoritos(area, C)).map((x) => x.id)).toEqual(['900002']);
  });

  it('sem unidade conhecida, vai para a lista Pessoal', async () => {
    const area = areaMemoria();
    const f = criarFavoritador(area, SEM_UNIDADE);
    await f.alternar(processo({ id: '900003' }), true);
    expect(Object.keys(await area.obter(null)).filter((k) => k.startsWith('favoritos/'))).toEqual([chavePessoal('900003')]);
    expect((await lerFavoritos(area, SEM_UNIDADE)).map((x) => [x.id, x.lista])).toEqual([['900003', 'Pessoal']]);
  });

  it('processo sigiloso: guarda só número e tipo, sem especificação', async () => {
    const area = areaMemoria();
    const p = processo({ id: '900004', sigiloso: true, especificacao: 'não deveria existir' });
    expect(dadosParaFavorito(p)).not.toHaveProperty('especificacao');
    await criarFavoritador(area, C).alternar(p, true);
    const salvo = (await area.obter(chaveUnidade('900004')))[chaveUnidade('900004')] as Record<string, unknown>;
    expect(salvo.sigiloso).toBe(true);
    expect(salvo).not.toHaveProperty('especificacao');
    expect(await lerFavoritos(area, C)).toEqual([expect.objectContaining({ id: '900004', sigiloso: true })]);
    expect((await lerFavoritos(area, C))[0]).not.toHaveProperty('titulo');
  });

  it('avisa mudanças de favoritos deste SEI e usuário', async () => {
    const area = areaMemoria();
    const f = criarFavoritador(area, C);
    let n = 0;
    const parar = f.aoMudar(() => (n += 1));
    await area.gravar({ 'seipromax/sei.exemplo.gov.br|usuario.ficticio/preferencias': {} });
    await area.gravar({ 'favoritos/sei.exemplo.gov.br|outro.usuario|pessoal/f/1': {} });
    expect(n).toBe(0);
    await f.alternar(processo({ id: '900005' }), true);
    expect(n).toBeGreaterThan(0);
    parar();
  });
});

describe('favoritos no workspace (demonstração)', () => {
  const espera = () => new Promise((r) => setTimeout(r, 0));
  async function ate(condicao: () => boolean, limite = 300) {
    for (let i = 0; i < limite && !condicao(); i += 1) await espera();
    expect(condicao()).toBe(true);
  }

  it('estrela, visão Favoritos relida, seleção múltipla e erro com aviso', async () => {
    const fonte = criarFonteDemo({ quantidade: 200, latencia: 0, hoje: new Date(2026, 11, 7) });
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(null, 'h', 'u', 0), { sairParaOriginal: () => {} });
    await ws.iniciar();
    await ate(() => ws.store.get().favoritos.size > 0);
    expect(ws.podeFavoritar()).toBe(true);
    const alvo = fonte.base.processos.find((p) => !ws.store.get().favoritos.has(p.id))!;

    ws.definirVisao('favoritos');
    await ate(() => ws.store.get().externos.favoritos?.estado === 'pronto');
    await ws.alternarFavorito(alvo.id);
    expect(ws.store.get().favoritos.has(alvo.id)).toBe(true);
    expect(ws.store.get().externos.favoritos?.dados?.some((i) => i.id === alvo.id)).toBe(true);

    await ws.alternarFavorito(alvo.id);
    expect(ws.store.get().favoritos.has(alvo.id)).toBe(false);
    expect(ws.store.get().externos.favoritos?.dados?.some((i) => i.id === alvo.id)).toBe(false);

    const outros = fonte.base.processos.filter((p) => !ws.store.get().favoritos.has(p.id)).slice(0, 3).map((p) => p.id);
    await ws.favoritarVarios(outros);
    for (const id of outros) expect(ws.store.get().favoritos.has(id)).toBe(true);
    expect(ws.store.get().aviso?.texto).toMatch(/3 processos favoritados/);

    // Falha ao gravar: aviso de erro e estado relido (continua como estava).
    vi.spyOn(fonte, 'alternarFavorito').mockRejectedValueOnce(new Error('cota'));
    await ws.alternarFavorito(outros[0]!);
    expect(ws.store.get().aviso?.tom).toBe('erro');
    expect(ws.store.get().favoritos.has(outros[0]!)).toBe(true);
    await ws.encerrar();
  });
});
