/**
 * Backup das notas locais, favoritos e preferências (`persistencia/backup.ts`) ligado ao estado do workspace: o que se
 * sabe da lista (processo sigiloso) entra na conta, e as falhas viram aviso. Só por ação explícita.
 */
import { ErroBackup, type ArmazemBackup, type ArquivoSalvo, type ConteudoBackup, type PlanoBackup } from '../persistencia/backup';
import type { Preferencias } from '../persistencia/preferencias';
import type { Store } from './store';
import type { Aviso, EstadoWorkspace } from './workspace';

export interface EscolhasRestaurar {
  /** Trocar as notas daqui que têm outro texto no arquivo. */
  substituirNotas: boolean;
  preferencias: boolean;
}

export interface ControleBackup {
  disponivel: boolean;
  /** Monta o arquivo (a interface o entrega para baixar). `null`: falhou, com aviso. */
  exportar(): Promise<ArquivoSalvo | null>;
  /** Lê o arquivo escolhido e diz o que mudaria, sem gravar. `null`: recusado, com aviso. */
  conferir(texto: string): Promise<{ conteudo: ConteudoBackup; plano: PlanoBackup } | null>;
  /** Grava. Devolve se deu certo. */
  restaurar(c: ConteudoBackup, o: EscolhasRestaurar): Promise<boolean>;
}

export interface DependenciasBackup {
  store: Store<EstadoWorkspace>;
  armazem: ArmazemBackup | null;
  avisar(texto: string, tom?: Aviso['tom']): void;
  falhou(onde: string, e: unknown): unknown;
  aplicarPrefs(p: Preferencias): void;
}

const conta = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

export function criarControleBackup(d: DependenciasBackup): ControleBackup {
  const sigiloso = (id: string) => d.store.get().porId.get(id)?.sigiloso === true;
  async function tentar<T>(padrao: string, f: (a: ArmazemBackup) => Promise<T>): Promise<T | null> {
    if (!d.armazem) return null;
    try {
      return await f(d.armazem);
    } catch (e) {
      if (!(e instanceof ErroBackup)) d.falhou('backup', e);
      d.avisar(e instanceof ErroBackup ? e.message : padrao, 'erro');
      return null;
    }
  }
  return {
    disponivel: !!d.armazem?.disponivel,

    exportar: () => tentar('Não foi possível montar o backup.', (a) => a.exportar(d.store.get().prefs, sigiloso)),

    conferir: (texto) =>
      tentar('Não foi possível ler o backup. Nada foi mudado.', async (a) => {
        const conteudo = a.ler(texto);
        return { conteudo, plano: await a.planejar(conteudo, sigiloso) };
      }),

    async restaurar(c, o) {
      const feito = await tentar('Não foi possível restaurar o backup.', (a) => a.restaurar(c, o, sigiloso));
      if (!feito) return false;
      if (o.preferencias && c.preferencias) d.aplicarPrefs(c.preferencias);
      const notas = feito.notasNovas + (o.substituirNotas ? feito.notasDiferentes : 0);
      const partes = [conta(notas, 'nota', 'notas'), conta(feito.favoritosNovos, 'favorito', 'favoritos')];
      if (o.preferencias && c.preferencias) partes.push('preferências');
      d.avisar(`Backup restaurado: ${partes.join(', ')}.`, 'ok');
      return true;
    },
  };
}
