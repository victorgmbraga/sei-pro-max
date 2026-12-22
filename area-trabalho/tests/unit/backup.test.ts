/** Backup das notas, favoritos e preferências em arquivo. Dados fictícios. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areaMemoria, type Area } from '../../../sei-comum/src/armazenamento/area';
import { lerFavoritos } from '../../src/adaptadores/sei/externos';
import { criarFavoritador } from '../../src/adaptadores/sei/favoritar';
import { criarFonteDemo } from '../../src/adaptadores/demo/fonteDemo';
import { criarWorkspace } from '../../src/estado/workspace';
import { criarArmazemBackup, ErroBackup } from '../../src/persistencia/backup';
import { chaveNota, criarArmazemNotas, LIMITES_NOTAS } from '../../src/persistencia/notas';
import { criarArmazemPreferencias, preferenciasPadrao } from '../../src/persistencia/preferencias';
import { processo } from './apoio';

const HOST = 'sei.exemplo.gov.br';
const LOGIN = 'Usuario.Ficticio';
const unidade = (id: string) => ({ host: HOST, login: LOGIN, unidade: { id, sigla: `U${id}` } });
const QUANDO = new Date(2026, 11, 22, 10).getTime();
const abrir = (area: Area, login = LOGIN, host = HOST) => criarArmazemBackup(area, host, login, () => QUANDO);
const notasDe = (area: Area) => criarArmazemNotas(area, HOST, LOGIN);
const textoDe = async (area: Area, id: string) => (await notasDe(area).carregar()).get(id)?.texto;

/** Navegador antigo: 2 notas, favoritos em duas unidades e um sigiloso. */
async function navegadorAntigo() {
  const area = areaMemoria();
  await criarArmazemNotas(area, HOST, LOGIN, () => 100).salvar({ id: '1', sigiloso: false }, 'nota um');
  await criarArmazemNotas(area, HOST, LOGIN, () => 200).salvar({ id: '2', sigiloso: false }, 'nota dois');
  await criarFavoritador(area, unidade('10'), () => 300).alternar(processo({ id: '1', protocolo: '00001.000001/2026-01', especificacao: 'Assunto A' }), true);
  await criarFavoritador(area, unidade('20'), () => 400).alternar(processo({ id: '3', protocolo: '00001.000003/2026-03' }), true);
  await criarFavoritador(area, unidade('10'), () => 500).alternar(processo({ id: '4', protocolo: '00001.000004/2026-04', sigiloso: true }), true);
  // De outra pessoa no mesmo navegador: não entra.
  await criarArmazemNotas(area, HOST, 'outra.pessoa').salvar({ id: '1', sigiloso: false }, 'nota alheia');
  return area;
}

afterEach(() => vi.restoreAllMocks());

describe('backup em arquivo', () => {
  it('salva e restaura num navegador vazio: notas, favoritos de todas as unidades e preferências, sem requisição', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const arquivo = await abrir(await navegadorAntigo()).exportar({ ...preferenciasPadrao(), tema: 'escuro', roteiro: { 1: 'certo' } });
    expect(arquivo).toMatchObject({ nome: 'sei-pro-max-backup-2026-12-22.json', notas: 2, favoritos: 2, sigilosos: 1 });
    expect(arquivo.texto).not.toContain('nota alheia');
    expect(arquivo.texto).not.toContain('00001.000004/2026-04');
    expect(arquivo.texto).not.toContain('roteiro');

    const novo = areaMemoria();
    const b = abrir(novo, 'usuario.ficticio');
    const lido = b.ler(arquivo.texto);
    expect(lido).toMatchObject({ criadoEm: QUANDO, invalidos: 0, preferencias: { tema: 'escuro' } });
    const plano = { notasNovas: 2, notasIguais: 0, notasDiferentes: 0, notasSemLugar: 0, favoritosNovos: 2, favoritosIguais: 0 };
    expect(await b.planejar(lido)).toEqual(plano);
    expect(await novo.obter(null), 'conferir não grava nada').toEqual({});
    expect(await b.restaurar(lido, { substituirNotas: false })).toEqual(plano);
    expect((await notasDe(novo).carregar()).get('2')).toEqual({ texto: 'nota dois', atualizadoEm: 200 });
    expect(await lerFavoritos(novo, unidade('10'))).toMatchObject([{ id: '1', protocolo: '00001.000001/2026-01', titulo: 'Assunto A', quando: 300 }]);
    expect((await lerFavoritos(novo, unidade('20'))).map((f) => f.id)).toEqual(['3']);
    // O que voltou é um registro comum do módulo: dá para desfavoritar.
    expect(await criarFavoritador(novo, unidade('20')).alternar(processo({ id: '3' }), false)).toBe(false);
    // De novo: nada a fazer com as notas; só o favorito tirado voltaria.
    expect(await b.planejar(lido)).toEqual({ ...plano, notasNovas: 0, notasIguais: 2, favoritosNovos: 1, favoritosIguais: 1 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('nota diferente só é trocada a pedido; o que não está no arquivo continua', async () => {
    const area = await navegadorAntigo();
    const b = abrir(area);
    const lido = b.ler((await b.exportar(preferenciasPadrao())).texto);
    await notasDe(area).salvar({ id: '1', sigiloso: false }, 'nota um, editada depois');
    await notasDe(area).salvar({ id: '9', sigiloso: false }, 'nota nova');
    expect(await b.planejar(lido)).toMatchObject({ notasNovas: 0, notasIguais: 1, notasDiferentes: 1 });
    await b.restaurar(lido, { substituirNotas: false });
    expect(await textoDe(area, '1')).toBe('nota um, editada depois');
    await b.restaurar(lido, { substituirNotas: true });
    expect(await textoDe(area, '1')).toBe('nota um');
    expect(await textoDe(area, '9')).toBe('nota nova');
  });

  it('favorito tirado depois do backup volta; o que está na Pessoal não duplica', async () => {
    const area = await navegadorAntigo();
    const b = abrir(area);
    const lido = b.ler((await b.exportar(preferenciasPadrao())).texto);
    await criarFavoritador(area, unidade('10')).alternar(processo({ id: '1' }), false);
    await criarFavoritador(area, unidade('20')).alternar(processo({ id: '3' }), false);
    await criarFavoritador(area, unidade('')).alternar(processo({ id: '3' }), true); // agora na Pessoal
    expect(await b.restaurar(lido, { substituirNotas: false })).toMatchObject({ favoritosNovos: 1, favoritosIguais: 1 });
    expect((await lerFavoritos(area, unidade('10'))).map((f) => f.id).sort()).toEqual(['1', '3', '4']); // o 4, sigiloso, nunca saiu daqui
    expect((await lerFavoritos(area, unidade('20'))).map((f) => f.id)).toEqual(['3']);
  });

  it('processo que hoje é sigiloso não sai nem volta', async () => {
    const area = await navegadorAntigo();
    const b = abrir(area);
    const hoje = (id: string) => id === '1';
    expect(await b.exportar(preferenciasPadrao(), hoje)).toMatchObject({ notas: 1, favoritos: 1, sigilosos: 3 });
    const lido = b.ler((await b.exportar(preferenciasPadrao())).texto);
    const novo = areaMemoria();
    expect(await abrir(novo).restaurar(lido, { substituirNotas: true }, hoje)).toMatchObject({ notasNovas: 1, favoritosNovos: 1 });
    expect(Object.keys(await novo.obter(null)).filter((k) => k.endsWith('/1'))).toEqual([]);
  });

  it('respeita o limite de notas, ficando com as mais recentes', async () => {
    const area = areaMemoria(
      Object.fromEntries(Array.from({ length: LIMITES_NOTAS.quantidade - 1 }, (_, i) => [chaveNota(HOST, LOGIN, `9${i}`), { texto: 'x', atualizadoEm: 1 }])),
    );
    const b = abrir(area);
    const lido = b.ler((await abrir(await navegadorAntigo()).exportar(preferenciasPadrao())).texto);
    expect(await b.restaurar(lido, { substituirNotas: false })).toMatchObject({ notasNovas: 1, notasSemLugar: 1 });
    expect(await textoDe(area, '2')).toBe('nota dois');
    expect(await textoDe(area, '1')).toBeUndefined();
  });

  it('recusa arquivo de outro SEI, de outro usuário, de outra versão ou que não é backup', async () => {
    const { texto } = await abrir(await navegadorAntigo()).exportar(preferenciasPadrao());
    const codigo = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return e instanceof ErroBackup ? e.codigo : 'outro erro';
      }
      return 'aceitou';
    };
    const vazia = areaMemoria();
    expect(codigo(() => abrir(vazia, LOGIN, 'outro-sei.exemplo.gov.br').ler(texto))).toBe('BACKUP_OUTRO');
    expect(codigo(() => abrir(vazia, 'outra.pessoa').ler(texto))).toBe('BACKUP_OUTRO');
    expect(codigo(() => abrir(vazia).ler(texto.replace('"versao": 1', '"versao": 2')))).toBe('BACKUP_VERSAO');
    for (const ruim of ['', 'null', '[]', '{', '{"tipo":"outra coisa"}', texto.slice(0, -20)]) expect(codigo(() => abrir(vazia).ler(ruim))).toBe('BACKUP_ARQUIVO');
    expect(codigo(() => abrir(vazia, ' ').ler(texto))).toBe('BACKUP_USUARIO');
    expect(abrir(vazia, ' ').disponivel).toBe(false);
  });

  it('arquivo editado à mão: registro inválido é ignorado e nenhum campo ou chave estranha entra', async () => {
    const area = areaMemoria();
    const b = abrir(area);
    const lido = b.ler(
      JSON.stringify({
        tipo: 'sei-pro-max/backup', versao: 1, host: HOST, login: 'usuario.ficticio', criadoEm: 'ontem', preferencias: { tema: 'roxo' },
        notas: [null, { id: '../x', texto: 'a' }, { id: '5', texto: 7 }, { id: '6', texto: 'n'.repeat(5000), atualizadoEm: -1 }],
        favoritos: [
          7,
          { lista: 'pessoal/f/1', id: '1', protocolo: 'p' },
          { lista: 'u:10', id: 'a/b', protocolo: 'p' },
          { lista: 'u:10', id: '8', protocolo: 'p', sigiloso: true },
          { lista: 'u:10', id: '7', protocolo: '00001.000007/2026-07', ordem: '???', estranho: 1, tipo: {} },
        ],
      }),
    );
    expect(lido).toMatchObject({ criadoEm: 0, invalidos: 7, preferencias: { tema: 'auto' } });
    await b.restaurar(lido, { substituirNotas: true });
    const tudo = await area.obter(null);
    expect(Object.keys(tudo).sort()).toEqual([`favoritos/${HOST}|usuario.ficticio|u:10/f/7`, chaveNota(HOST, LOGIN, '6'), 'seipro/dispositivo'].sort());
    expect(tudo[chaveNota(HOST, LOGIN, '6')]).toEqual({ texto: 'n'.repeat(LIMITES_NOTAS.texto), atualizadoEm: 0 });
    expect(Object.keys(tudo[`favoritos/${HOST}|usuario.ficticio|u:10/f/7`] as object).sort()).toEqual(['atualizadoEm', 'criadoEm', 'dispositivo', 'etiquetas', 'id', 'ordem', 'protocolo']);
  });

  it('armazenamento cheio: avisa e nada fica pela metade', async () => {
    const lido = abrir(areaMemoria()).ler((await abrir(await navegadorAntigo()).exportar(preferenciasPadrao())).texto);
    const area = areaMemoria({ 'seipro/dispositivo': 'x' });
    area.gravar = async () => {
      throw new Error('QUOTA_BYTES');
    };
    await expect(abrir(area).restaurar(lido, { substituirNotas: true })).rejects.toMatchObject({ codigo: 'BACKUP_ARMAZENAMENTO' });
    expect(Object.keys(await area.obter(null))).toEqual(['seipro/dispositivo']);
  });

  it('no workspace: restaurar atualiza as notas na tela; preferências só se pedidas, sem mexer no roteiro', async () => {
    const area = areaMemoria();
    const fonte = criarFonteDemo({ quantidade: 20, latencia: 0 });
    const c = fonte.contexto();
    const ws = criarWorkspace(fonte, criarArmazemPreferencias(area, c.host, c.usuario.login, 0), {
      sairParaOriginal() {},
      trocarUnidade() {},
      notas: criarArmazemNotas(area, c.host, c.usuario.login),
      backup: criarArmazemBackup(area, c.host, c.usuario.login),
    });
    await ws.iniciar();
    const alvo = ws.store.get().processos.find((p) => !p.sigiloso)!;
    await ws.salvarNota(alvo.id, 'nota fictícia');
    ws.mudarPrefs({ tema: 'escuro' });
    const { texto } = (await ws.backup.exportar())!;
    await ws.apagarTodasNotas();
    ws.mudarPrefs({ tema: 'claro', roteiro: { 2: 'errado' } });

    const { conteudo, plano } = (await ws.backup.conferir(texto))!;
    expect(plano.notasNovas).toBe(1);
    expect(await ws.backup.restaurar(conteudo, { substituirNotas: false, preferencias: false })).toBe(true);
    expect(ws.store.get().notas.get(alvo.id)?.texto).toBe('nota fictícia');
    expect(ws.store.get().prefs.tema).toBe('claro');
    await ws.backup.restaurar(conteudo, { substituirNotas: false, preferencias: true });
    expect(ws.store.get().prefs).toMatchObject({ tema: 'escuro', roteiro: { 2: 'errado' } });

    expect(await ws.backup.conferir('não é backup')).toBeNull();
    expect(ws.store.get().aviso).toMatchObject({ tom: 'erro', texto: expect.stringContaining('não é um backup') });
    await ws.encerrar();
  });
});
