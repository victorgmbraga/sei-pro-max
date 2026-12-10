/**
 * Histórico dos processos abertos: a visita é gravada quando o painel lê a árvore do processo, que é o momento em que
 * o SEI registra a visualização, e quando a tela do processo na interface original carrega a árvore no quadro dela
 * (`conteudo/historicoOriginal.ts`, lida do que o SEI já carregou). O formato é o do módulo Histórico do SEI Pro, gravado com o código
 * do próprio módulo (`RepositorioHistorico`, `historico/src/repositorio.ts`, e as regras de `modelo/visita.ts`):
 *
 *   historico/<host>|<login em minúsculas>/v/<id_procedimento>
 *     → { id, protocolo, tipo, especificacao, nivel, unidades, primeira, ultima, vezes }
 *
 * Por isso o que o módulo gravou antes (até 09/12/2026 ele vinha no pacote, com o mesmo ID de extensão) continua
 * valendo, e `lerHistorico` (`adaptadores/sei/externos.ts`) lê as duas coisas sem diferença.
 *
 * - Nenhuma requisição ao SEI: só o que a linha da lista (no painel) e a árvore já trouxeram (número, tipo, nível, a
 *   especificação da linha) e a unidade atual (id e sigla). Interessados e assuntos não são lidos; os que o módulo
 *   gravou antes são preservados.
 * - Processo sigiloso não entra (o painel nem o abre; aqui é a segunda barreira).
 * - Sem login identificado na tela do SEI, fica DESLIGADO, como as notas locais: numa chave comum, o histórico de uma
 *   pessoa apareceria para outra que usasse o mesmo navegador.
 * - Até `LIMITE_HISTORICO` processos; passou, saem os abertos há mais tempo (`aPodar` do módulo).
 */
import type { Area } from '../../../sei-comum/src/armazenamento/area';
import { chaveEscopo, escopoValido, MAX_ESPECIFICACAO } from '../../../historico/src/modelo/constantes';
import { cortar } from '../../../historico/src/modelo/visita';
import { RepositorioHistorico } from '../../../historico/src/repositorio';
import type { NivelAcesso } from '../dominio/detalhe';

/** Quantos processos o histórico guarda (o padrão do módulo Histórico do SEI Pro). */
export const LIMITE_HISTORICO = 1000;

/** Por que o histórico está desligado (sem login identificado). Texto para o usuário. */
export const HISTORICO_SEM_USUARIO =
  'Histórico desligado: o SEI Pro Max não identificou o seu usuário nesta tela do SEI, e sem isso o histórico poderia aparecer para outra pessoa que use este navegador.';

/** O que se sabe do processo ao abri-lo: a linha da lista e a árvore lida. */
export interface ProcessoAberto {
  id: string;
  protocolo: string;
  tipo?: string;
  /** Especificação da linha da lista (a árvore não a traz). */
  especificacao?: string;
  sigiloso: boolean;
  nivel?: NivelAcesso;
}

export interface ArmazemHistorico {
  /** `false` quando o usuário não foi identificado: nada é lido nem gravado (ver `HISTORICO_SEM_USUARIO`). */
  readonly disponivel: boolean;
  /** Registra a abertura do processo. Devolve `false` quando não gravou (sigiloso, id estranho, desligado). */
  registrar(p: ProcessoAberto): Promise<boolean>;
  /** Quantos processos o histórico deste SEI e usuário guarda. */
  contar(): Promise<number>;
  /** Apaga o histórico deste SEI e usuário. Devolve quantos processos apagou. */
  apagarTudo(): Promise<number>;
}

/** Id do procedimento no SEI (numérico; a demonstração usa letras e números). Nada que vire caminho de chave estranho. */
const idValido = (id: string): boolean => /^[A-Za-z0-9_-]{1,40}$/.test(id);

export function criarArmazemHistorico(
  area: Area,
  host: string,
  login: string,
  unidade: { id: string; sigla: string },
  agora: () => number = () => Date.now(),
): ArmazemHistorico {
  const escopo = chaveEscopo(host, login);
  const disponivel = !!host && escopoValido(escopo);
  const repo = new RepositorioHistorico(area, escopo);
  const daUnidade = unidade.id ? { id: unidade.id, sigla: unidade.sigla } : null;

  return {
    disponivel,

    async registrar(p) {
      if (!disponivel || p.sigiloso || p.nivel === 'sigiloso' || !idValido(p.id) || !p.protocolo) return false;
      const t = agora();
      const v = await repo.registrarVisita({ id: p.id, protocolo: p.protocolo, ...(p.tipo ? { tipo: p.tipo } : {}), ...(p.nivel ? { nivel: p.nivel } : {}), unidade: daUnidade }, t);
      // A especificação vem da linha da lista. `completar` do módulo regrava só o que recebe: os interessados e os
      // assuntos que o módulo leu antes vão junto, para não se perderem.
      const especificacao = p.especificacao?.trim();
      if (especificacao && cortar(especificacao, MAX_ESPECIFICACAO) !== v.especificacao) {
        await repo.completar(
          p.id,
          {
            especificacao,
            ...(v.tipo ? { tipo: v.tipo } : {}),
            ...(v.nivel ? { nivel: v.nivel } : {}),
            ...(v.interessados ? { interessados: v.interessados } : {}),
            ...(v.assuntos ? { assuntos: v.assuntos } : {}),
          },
          t,
        );
      }
      await repo.podar(LIMITE_HISTORICO);
      return true;
    },

    contar: async () => (disponivel ? repo.contar() : 0),

    apagarTudo: async () => (disponivel ? repo.apagarPeriodo('tudo', agora()) : 0),
  };
}
