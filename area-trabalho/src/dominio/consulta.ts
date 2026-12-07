/**
 * O caminho de uma visão até as linhas da lista: recorte da visão -> busca (com operadores) -> ordem -> grupos ->
 * linhas achatadas (para a virtualização). Tudo puro: a interface só chama `consultar` com o estado atual.
 *
 * Os filtros rápidos e as facetas viram termos da busca (`novo:sim`, `tipo:"Ofício"`): a busca é a fonte única do
 * filtro, o que torna os filtros combináveis, legíveis como chips e salváveis como texto.
 */
import { achatar, type LinhaLista } from '../../../grade-controle/src/modelo/linhas';
import {
  agrupar,
  filtrarPorBusca,
  ordenar,
  type AgruparPor,
  type CriterioOrdem,
  type Ctx,
  type GrupoLista,
  type Processo,
} from './processos';
import { predicadoDa, type IdVisao } from './visoes';

export type { LinhaLista };

export interface Consulta {
  visao: IdVisao;
  busca: string;
  ordem: CriterioOrdem[];
  agrupar: AgruparPor;
}

export interface ResultadoConsulta {
  /** Processos da visão antes da busca (base das facetas e dos contadores dos filtros rápidos). */
  base: Processo[];
  filtrados: Processo[];
  grupos: GrupoLista[];
  linhas: LinhaLista[];
}

/** Ordem padrão de cada visão quando o usuário não escolheu nenhuma. */
export function ordemPadrao(visao: IdVisao): CriterioOrdem[] {
  if (visao === 'prazos') return [{ campo: 'prazo', decrescente: false }];
  return [];
}

export function consultar(
  processos: readonly Processo[],
  c: Consulta,
  ctx: Ctx,
  o: { externos?: readonly Processo[]; recolhidos?: ReadonlySet<string> } = {},
): ResultadoConsulta {
  const predicado = predicadoDa(c.visao, ctx);
  const base = o.externos ? [...o.externos] : predicado ? processos.filter(predicado) : [...processos];
  const filtrados = c.busca.trim() ? filtrarPorBusca(base, c.busca, ctx) : base;
  const ordem = c.ordem.length ? c.ordem : ordemPadrao(c.visao);
  const ordenados = ordenar(filtrados, ordem, ctx);
  const grupos = agrupar(ordenados, c.agrupar, ctx);
  const linhas = achatar(grupos, o.recolhidos ?? new Set(), c.agrupar !== 'nenhum');
  return { base, filtrados: ordenados, grupos, linhas };
}

/** Filtros rápidos (chips) oferecidos acima da lista: cada um é um termo da busca. */
export const FILTROS_RAPIDOS: ReadonlyArray<{ id: string; rotulo: string; termo: string; dica: string }> = [
  { id: 'naoVisualizados', rotulo: 'Não visualizados', termo: 'novo:sim', dica: 'Processos que ninguém da unidade abriu desde que chegaram' },
  { id: 'meus', rotulo: 'Atribuídos a mim', termo: 'resp:eu', dica: 'Atribuídos ao seu usuário' },
  { id: 'semResponsavel', rotulo: 'Sem responsável', termo: 'resp:sem', dica: 'Sem atribuição' },
  { id: 'comPrazo', rotulo: 'Prazo em 7 dias', termo: 'prazo:<7d', dica: 'Vencidos ou vencendo nos próximos 7 dias' },
  { id: 'comAnotacao', rotulo: 'Com anotação', termo: 'anot:com', dica: 'Processos com anotação da unidade' },
  { id: 'semMarcador', rotulo: 'Sem marcador', termo: 'marcador:sem', dica: 'Processos sem nenhum marcador' },
];

/** Divide a busca em termos (respeitando aspas), para saber se um filtro rápido está ligado. */
export function termosDa(busca: string): string[] {
  return busca.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
}

export function filtroLigado(busca: string, termo: string): boolean {
  return termosDa(busca).includes(termo);
}

export function alternarTermo(busca: string, termo: string): string {
  const termos = termosDa(busca);
  const i = termos.indexOf(termo);
  if (i >= 0) termos.splice(i, 1);
  else termos.push(termo);
  return termos.join(' ');
}

/** Termo de faceta com aspas quando o valor tem espaço (`tipo:"Ofício circular"`). */
export function termoDeFaceta(campo: 'tipo' | 'marcador' | 'resp', valor: string): string {
  const limpo = valor.replace(/"/g, '');
  return /\s/.test(limpo) ? `${campo}:"${limpo}"` : `${campo}:${limpo}`;
}
