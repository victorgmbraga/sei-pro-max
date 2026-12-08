/**
 * Favoritar e desfavoritar pelo SEI Pro Max (Fase 2 · B), gravando no armazenamento do módulo Favoritos do SEI Pro
 * com o PRÓPRIO código dele, sem cópia:
 *  - `RepositorioFavoritos` (`favoritos/src/repositorio.ts`), um por lista (a da unidade e a Pessoal);
 *  - `escoposDoContexto` (`favoritos/src/modelo/escopo.ts`), que dá as mesmas chaves lidas por `lerFavoritos`:
 *    `favoritos/<host>|<login>|u:<idUnidade>/f/<id>` e `favoritos/<host>|<login>|pessoal/f/<id>`;
 *  - `idDispositivo` (`sei-comum`), o carimbo que a sincronia do módulo usa para desempatar gravações.
 * Montados como em `favoritos/src/pagina/main.ts`; a regra é a de `ServicoFavoritosPagina.alternar`
 * (`favoritos/src/pagina/servico.ts`): favoritar grava na lista da unidade (na Pessoal, se a unidade não é conhecida);
 * desfavoritar remove das duas listas (lápide: o item vai para a lixeira do módulo, que o restaura).
 *
 * Os dados vêm só da linha que o SEI Pro Max já tem (id, protocolo, tipo, especificação, sigilo; sem especificação
 * quando sigiloso). NENHUMA requisição ao SEI.
 */
import type { Area, Mudancas } from '../../../../sei-comum/src/armazenamento/area';
import { idDispositivo } from '../../../../sei-comum/src/armazenamento/dispositivo';
import { escoposDoContexto } from '../../../../favoritos/src/modelo/escopo';
import type { ContextoAba, DadosProcesso } from '../../../../favoritos/src/modelo/tipos';
import { RepositorioFavoritos } from '../../../../favoritos/src/repositorio';
import type { Processo } from '../../dominio/processos';
import type { ContextoExternos } from './externos';

type Repos = { unidade: RepositorioFavoritos | null; pessoal: RepositorioFavoritos };

/** O que o módulo Favoritos guarda de um processo, a partir da linha da lista. */
export function dadosParaFavorito(p: Pick<Processo, 'id' | 'protocolo' | 'tipo' | 'especificacao' | 'sigiloso'>): DadosProcesso {
  return {
    id: p.id,
    protocolo: p.protocolo,
    ...(p.tipo ? { tipo: p.tipo } : {}),
    ...(!p.sigiloso && p.especificacao ? { especificacao: p.especificacao } : {}),
    sigiloso: p.sigiloso,
  };
}

export interface Favoritador {
  /** Favorita (`true`) ou desfavorita (`false`). Devolve o estado final (favorito ou não). */
  alternar(p: Processo, favoritar: boolean): Promise<boolean>;
  /** Mudanças nas listas de favoritos deste SEI e usuário (outra aba, o módulo Favoritos, o painel lateral). */
  aoMudar(cb: () => void): () => void;
}

export function criarFavoritador(area: Area, c: ContextoExternos, agora: () => number = () => Date.now()): Favoritador {
  const ctx: ContextoAba = {
    host: c.host,
    login: c.login.trim().toLowerCase(),
    nome: '',
    unidade: c.unidade.id ? { id: c.unidade.id, sigla: c.unidade.sigla, nome: '' } : null,
    versao: '',
    temaEscuro: false,
  };
  let repos: Promise<Repos> | null = null;
  // Montados só no primeiro uso: `idDispositivo` pode gravar (cria o id deste navegador, se ainda não houver).
  const obterRepos = () =>
    (repos ??= (async () => {
      const dispositivo = await idDispositivo(area);
      const carimbo = () => ({ agora: agora(), dispositivo });
      const esc = escoposDoContexto(ctx);
      return {
        unidade: esc.unidade ? new RepositorioFavoritos(area, esc.unidade, carimbo) : null,
        pessoal: new RepositorioFavoritos(area, esc.pessoal, carimbo),
      };
    })().catch((e) => {
      repos = null;
      throw e;
    }));

  return {
    async alternar(p, favoritar) {
      if (!c.host || !c.login) throw new Error('Sem SEI ou usuário identificado: favoritos indisponíveis.');
      const r = await obterRepos();
      const [naUnidade, naPessoal] = await Promise.all([r.unidade ? r.unidade.contem(p.id) : Promise.resolve(false), r.pessoal.contem(p.id)]);
      if (!favoritar) {
        // Como `ServicoFavoritosPagina.alternar`: sai das duas listas (lápide; vai para a lixeira do módulo).
        await Promise.all([naUnidade ? r.unidade!.remover([p.id]) : null, naPessoal ? r.pessoal.remover([p.id]) : null]);
        return false;
      }
      // Já favorito em alguma lista: nada a gravar (não duplica nem mexe na ordem manual do módulo).
      if (naUnidade || naPessoal) return true;
      await (r.unidade ?? r.pessoal).adicionar(dadosParaFavorito(p));
      return true;
    },

    aoMudar(cb) {
      const prefixo = `favoritos/${c.host}|${c.login.trim().toLowerCase()}|`;
      return area.aoMudar((m: Mudancas) => {
        if (Object.keys(m).some((k) => k.startsWith(prefixo) && k.slice(prefixo.length).includes('/f/'))) cb();
      });
    },
  };
}
