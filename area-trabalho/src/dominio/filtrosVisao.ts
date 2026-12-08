/**
 * Filtros e ordem lembrados por visão (Fase 2 · A).
 *
 * Cada visão de lista (`lista` ou `externa`) tem a SUA busca, ordem e agrupamento. Na sessão, a busca inteira de cada
 * visão fica só em memória (texto livre inclusive). Nas preferências, por visão, vão só:
 *
 * - a ordem (até 3 critérios) e o agrupamento;
 * - os FILTROS da busca: termos com operador (`campo:valor`), e apenas os que descrevem um recorte da caixa, não um
 *   processo. Ver `termoGravavel`.
 *
 * Regra dos termos gravados (nada de dado processual nas preferências):
 * - texto livre (sem operador) NUNCA é gravado: pode ser número de processo, nome de pessoa, trecho de especificação;
 * - `protocolo:`, `interessado:` e `espec:` NUNCA são gravados: o valor é dado do processo (número, pessoa, assunto);
 * - `anot:` só com as palavras-chave do filtro rápido (`com`, `sem`, `sim`, `nao`, `prioridade`, `prioritaria`);
 *   `anot:<texto>` busca no texto da anotação e não é gravado;
 * - `novo`, `sigilo`, `grupo`, `retorno`, `prazo`, `caixa` e `parado` são gravados quando o valor é palavra-chave ou
 *   número de dias (vocabulário fixo do operador);
 * - `tipo`, `marcador`, `resp` e `prio` são gravados: o valor é do vocabulário da unidade (tipo de processo, nome de
 *   marcador, sigla de usuário da unidade, prioridade), o mesmo que as facetas e os filtros rápidos oferecem;
 * - limites: até `MAX_TERMOS` termos por visão, cada um com até `MAX_CARACTERES_TERMO` caracteres.
 */
import { interpretar, type AgruparPor, type CriterioOrdem } from './processos';
import { definicaoDe, VISOES, type IdVisao } from './visoes';

export const MAX_TERMOS = 20;
export const MAX_CARACTERES_TERMO = 200;
export const MAX_CRITERIOS = 3;

/** O que fica gravado de uma visão. Sem `ordem`/`agrupar`: vale o padrão global (preferência antiga). */
export interface PreferenciaVisao {
  filtros: string[];
  ordem?: CriterioOrdem[];
  agrupar?: AgruparPor;
}

export type PorVisao = Partial<Record<IdVisao, PreferenciaVisao>>;

/** Visões com lista própria (as que lembram filtros e ordem). */
export const visaoLembravel = (id: IdVisao): boolean => {
  const t = definicaoDe(id).tipo;
  return (t === 'lista' || t === 'externa') && VISOES.some((v) => v.id === id);
};

const PALAVRAS_ANOT = /^(com|sem|sim|nao|prioridade|prioritaria)$/;
/** Palavra-chave (letras) ou número de dias (`7`, `7d`, `7dias`). */
const VOCABULARIO = /^([a-z]+|\d+\s*(d|dia|dias)?)$/;

/** Decide se um termo da busca (como digitado) pode ser gravado nas preferências. Ver a regra no topo. */
export function termoGravavel(texto: string): boolean {
  if (!texto || texto.length > MAX_CARACTERES_TERMO) return false;
  const c = interpretar(texto);
  if (c.termos.length !== 1) return false;
  const t = c.termos[0]!;
  if (!t.campo) return false;
  switch (t.campo) {
    case 'protocolo':
    case 'interessado':
    case 'espec':
      return false;
    case 'anot':
      return PALAVRAS_ANOT.test(t.valor);
    case 'novo':
    case 'sigilo':
    case 'grupo':
    case 'retorno':
    case 'prazo':
    case 'caixa':
    case 'parado':
      return VOCABULARIO.test(t.valor);
    case 'tipo':
    case 'marcador':
    case 'resp':
    case 'prio':
      return !!t.valor;
    default:
      return false;
  }
}

/** Os termos da busca que podem ser gravados (na ordem, sem repetir, dentro dos limites). */
export function termosGravaveis(busca: string): string[] {
  const saida: string[] = [];
  for (const { texto } of interpretar(busca).tokens) {
    if (saida.length >= MAX_TERMOS) break;
    if (termoGravavel(texto) && !saida.includes(texto)) saida.push(texto);
  }
  return saida;
}

/** Estado de lista de uma visão: a busca da sessão, se houver; senão os filtros gravados; ordem/agrupar gravados ou padrão. */
export function estadoDaVisao(
  porVisao: PorVisao,
  id: IdVisao,
  padrao: { ordem: CriterioOrdem[]; agrupar: AgruparPor },
  buscaDaSessao?: string,
): { busca: string; ordem: CriterioOrdem[]; agrupar: AgruparPor } {
  const p = porVisao[id];
  return {
    busca: buscaDaSessao ?? (p?.filtros ?? []).join(' '),
    ordem: p?.ordem ?? padrao.ordem,
    agrupar: p?.agrupar ?? padrao.agrupar,
  };
}

/** Atualiza uma visão em `porVisao` (sem mutar). Visão sem nada próprio sai do mapa. */
export function comVisao(porVisao: PorVisao, id: IdVisao, mudanca: Partial<PreferenciaVisao>): PorVisao {
  const atual: PreferenciaVisao = { filtros: [], ...porVisao[id] };
  const nova: PreferenciaVisao = { ...atual, ...mudanca };
  const saida: PorVisao = { ...porVisao };
  if (!nova.filtros.length && nova.ordem === undefined && nova.agrupar === undefined) delete saida[id];
  else saida[id] = nova;
  return saida;
}

const mesmosTermos = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** `porVisao` com os filtros gravados da busca, ou o mesmo objeto se nada mudou (evita gravar a cada tecla). */
export function comFiltrosDaBusca(porVisao: PorVisao, id: IdVisao, busca: string): PorVisao {
  const filtros = termosGravaveis(busca);
  if (mesmosTermos(filtros, porVisao[id]?.filtros ?? [])) return porVisao;
  return comVisao(porVisao, id, { filtros });
}
