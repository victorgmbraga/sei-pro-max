/**
 * Fase 2 · B: notas locais por processo e favoritos (estrela), ligados ao estado do workspace.
 *
 * - Notas: carregadas uma vez no início (em memória), salvas só por ação explícita (botão ou Ctrl+Enter) e
 *   atualizadas quando outra aba muda o armazenamento. O texto nunca vai para log, aviso ou diagnóstico.
 * - Favoritos: o conjunto de ids vem de `fonte.externos('favoritos')` (o módulo Favoritos do SEI Pro); a estrela grava
 *   pela `fonte.alternarFavorito` e relê. Se a visão Favoritos já foi aberta, ela é relida sem piscar.
 */
import type { FonteDados } from '../adaptadores/fonte';
import type { ItemExterno } from '../dominio/externos';
import { ErroNota, type ArmazemNotas, type NotaLocal } from '../persistencia/notas';
import type { Store } from './store';
import type { AbaPainel, Aviso, EstadoWorkspace } from './workspace';

export interface AcoesLocais {
  /** Salva a nota do processo (texto vazio apaga). Devolve se gravou; recusa vira aviso. */
  salvarNota(id: string, texto: string): Promise<boolean>;
  apagarNota(id: string): Promise<boolean>;
  /** Apaga todas as notas deste SEI e usuário (a interface confirma antes). Devolve quantas apagou. */
  apagarTodasNotas(): Promise<number>;
  /** Abre o processo nos Detalhes e leva o foco à nota local. */
  editarNota(id: string): void;
  /** A interface já levou o foco à nota pedida por `editarNota`. */
  notaFocada(): void;
  /** A fonte sabe favoritar (no SEI real, com o armazenamento da extensão). */
  podeFavoritar(): boolean;
  /** Favorita ou desfavorita (sem `favoritar`: inverte o estado atual). */
  alternarFavorito(id: string, favoritar?: boolean): Promise<void>;
  /** Favorita vários processos (seleção múltipla). Os que já são favoritos ficam como estão. */
  favoritarVarios(ids: readonly string[]): Promise<void>;
}

export interface DependenciasLocais {
  store: Store<EstadoWorkspace>;
  fonte: FonteDados;
  notas: ArmazemNotas;
  avisar(texto: string, tom?: Aviso['tom']): void;
  falhou(onde: string, e: unknown): { erro: string; codigo: string };
  abrir(id: string, o?: { aba?: AbaPainel }): void;
  /** Publica a lista de favoritos relida (como o fim de `carregarExternos`), sem passar por "carregando". */
  publicarFavoritos(itens: ItemExterno[]): void;
}

export interface Locais {
  acoes: AcoesLocais;
  iniciar(): Promise<void>;
  encerrar(): void;
}

export function criarLocais(d: DependenciasLocais): Locais {
  const { store, fonte, notas } = d;
  const paradas: Array<() => void> = [];
  let leituraFavoritos = 0;

  async function lerFavoritos(publicar: boolean): Promise<void> {
    const minha = ++leituraFavoritos;
    try {
      const itens = await fonte.externos('favoritos');
      if (minha !== leituraFavoritos) return;
      store.set({ favoritos: new Set(itens.map((i) => i.id)) });
      if (publicar && store.get().externos.favoritos?.estado === 'pronto') d.publicarFavoritos(itens);
    } catch (e) {
      // Sem favoritos (módulo sem dados ou storage indisponível): as estrelas ficam apagadas.
      if (minha === leituraFavoritos) d.falhou('favoritos', e);
    }
  }

  function trocarFavorando(id: string, ligado: boolean) {
    const favoritando = new Set(store.get().favoritando);
    if (ligado) favoritando.add(id);
    else favoritando.delete(id);
    store.set({ favoritando });
  }

  function erroDaNota(e: unknown): void {
    if (e instanceof ErroNota) d.avisar(e.message, 'erro');
    else {
      d.falhou('nota-local', e);
      d.avisar('Não foi possível salvar a nota neste navegador.', 'erro');
    }
  }

  const acoes: AcoesLocais = {
    async salvarNota(id, texto) {
      const p = store.get().porId.get(id);
      if (!p) return false;
      try {
        const nota = await notas.salvar({ id, sigiloso: p.sigiloso }, texto);
        const mapa = new Map(store.get().notas);
        if (nota) mapa.set(id, nota);
        else mapa.delete(id);
        store.set({ notas: mapa });
        d.avisar(nota ? 'Nota local salva (só neste navegador).' : 'Nota local apagada.', 'ok');
        return true;
      } catch (e) {
        erroDaNota(e);
        return false;
      }
    },

    async apagarNota(id) {
      try {
        await notas.apagar(id);
        const mapa = new Map(store.get().notas);
        mapa.delete(id);
        store.set({ notas: mapa });
        d.avisar('Nota local apagada.', 'ok');
        return true;
      } catch (e) {
        erroDaNota(e);
        return false;
      }
    },

    async apagarTodasNotas() {
      try {
        const n = await notas.apagarTodas();
        store.set({ notas: new Map() });
        d.avisar(n === 1 ? '1 nota local apagada.' : `${n.toLocaleString('pt-BR')} notas locais apagadas.`, 'ok');
        return n;
      } catch (e) {
        d.falhou('nota-local', e);
        d.avisar('Não foi possível apagar as notas locais.', 'erro');
        return 0;
      }
    },

    editarNota(id) {
      const p = store.get().porId.get(id);
      if (!p) return;
      if (p.sigiloso) {
        d.avisar('Processos sigilosos não têm nota local.', 'info');
        return;
      }
      d.abrir(id, { aba: 'detalhes' });
      store.set({ focarNota: id });
    },

    notaFocada() {
      if (store.get().focarNota) store.set({ focarNota: null });
    },

    podeFavoritar: () => typeof fonte.alternarFavorito === 'function',

    async alternarFavorito(id, favoritar) {
      const s = store.get();
      const p = s.porId.get(id);
      if (!p || !fonte.alternarFavorito || s.favoritando.has(id)) return;
      const quer = favoritar ?? !s.favoritos.has(id);
      trocarFavorando(id, true);
      try {
        const agora = await fonte.alternarFavorito(p, quer);
        const favoritos = new Set(store.get().favoritos);
        if (agora) favoritos.add(id);
        else favoritos.delete(id);
        store.set({ favoritos });
        d.avisar(agora ? `${p.protocolo} nos favoritos.` : `${p.protocolo} removido dos favoritos.`, 'ok');
      } catch (e) {
        const f = d.falhou('favoritar', e);
        d.avisar(`Não foi possível ${quer ? 'favoritar' : 'remover dos favoritos'}. ${f.erro}`, 'erro');
      } finally {
        trocarFavorando(id, false);
      }
      await lerFavoritos(true);
    },

    async favoritarVarios(ids) {
      const s = store.get();
      if (!fonte.alternarFavorito) return;
      const alvos = ids.filter((id) => s.porId.has(id) && !s.favoritos.has(id));
      let feitos = 0;
      let falhas = 0;
      for (const id of alvos) {
        try {
          if (await fonte.alternarFavorito(s.porId.get(id)!, true)) feitos += 1;
        } catch (e) {
          d.falhou('favoritar', e);
          falhas += 1;
        }
      }
      await lerFavoritos(true);
      const ja = ids.length - alvos.length;
      const partes = [`${feitos} ${feitos === 1 ? 'processo favoritado' : 'processos favoritados'}`];
      if (ja) partes.push(`${ja} já ${ja === 1 ? 'era favorito' : 'eram favoritos'}`);
      if (falhas) partes.push(`${falhas} com erro`);
      d.avisar(`${partes.join('; ')}.`, falhas ? 'erro' : 'ok');
    },
  };

  return {
    acoes,
    async iniciar() {
      // Mudanças que chegam durante a primeira leitura (outra aba) valem mais que ela: ficam guardadas e são aplicadas
      // por cima do que foi lido.
      let pendentes: Map<string, NotaLocal | null> | null = new Map();
      const aplicar = (mapa: Map<string, NotaLocal>, mudancas: ReadonlyMap<string, NotaLocal | null>) => {
        for (const [id, nota] of mudancas) {
          if (nota) mapa.set(id, nota);
          else mapa.delete(id);
        }
        return mapa;
      };
      paradas.push(
        notas.aoMudar((mudancas) => {
          if (pendentes) for (const [id, nota] of mudancas) pendentes.set(id, nota);
          else store.set({ notas: aplicar(new Map(store.get().notas), mudancas) });
        }),
      );
      if (fonte.aoMudarFavoritos) {
        let agendado: ReturnType<typeof setTimeout> | null = null;
        // Uma operação do módulo grava várias chaves: relê uma vez só.
        const parar = fonte.aoMudarFavoritos(() => {
          if (agendado) return;
          agendado = setTimeout(() => {
            agendado = null;
            void lerFavoritos(true);
          }, 50);
        });
        paradas.push(() => {
          parar();
          if (agendado) clearTimeout(agendado);
        });
      }
      const [lidas] = await Promise.all([
        notas.carregar().catch((e): Map<string, NotaLocal> => {
          d.falhou('nota-local', e);
          return new Map();
        }),
        lerFavoritos(false),
      ]);
      const mapa = aplicar(aplicar(lidas, pendentes), store.get().notas);
      pendentes = null;
      store.set({ notas: mapa, notasCarregadas: true, notasDisponiveis: notas.disponivel });
    },
    encerrar() {
      for (const p of paradas.splice(0)) p();
    },
  };
}
