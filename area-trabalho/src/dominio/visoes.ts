/**
 * As visões da coluna de navegação. Cada visão de LISTA é um recorte da caixa da unidade (predicado puro sobre o
 * modelo da grade-controle); as demais abrem o painel, a configuração ou a interface original do SEI.
 */
import { normalizarTexto } from '../../../sei-comum/src/texto';
import type { TipoBloco } from './blocos';
import { diasParaVencer, resumoDoPrazo, type Ctx, type Processo } from './processos';

export type IdVisao =
  | 'painel'
  | 'recebidos'
  | 'gerados'
  | 'meus'
  | 'favoritos'
  | 'monitorados'
  | 'prazos'
  | 'pendencias'
  | 'blocos'
  | 'blocosReuniao'
  | 'blocosInternos'
  | 'historico'
  | 'pesquisa'
  | 'configuracoes';

export type NomeIcone =
  | 'painel'
  | 'caixa'
  | 'enviados'
  | 'usuario'
  | 'estrela'
  | 'olho'
  | 'relogio'
  | 'alerta'
  | 'caneta'
  | 'camadas'
  | 'pasta'
  | 'historico'
  | 'busca'
  | 'engrenagem';

export interface DefinicaoVisao {
  id: IdVisao;
  rotulo: string;
  icone: NomeIcone;
  /** `lista`: recorte da caixa; `externa`: lista de outra origem (favoritos e histórico do SEI Pro, acompanhamento do SEI). */
  tipo: 'painel' | 'lista' | 'externa' | 'blocos' | 'nativo' | 'pesquisa' | 'configuracoes';
  /** Visões `blocos`: qual lista de blocos do SEI. */
  bloco?: TipoBloco;
  dica: string;
  secao: 'trabalho' | 'ferramentas';
}

export const VISOES: DefinicaoVisao[] = [
  { id: 'painel', rotulo: 'Visão geral', icone: 'painel', tipo: 'painel', dica: 'Resumo da caixa da unidade e o que pede atenção', secao: 'trabalho' },
  { id: 'recebidos', rotulo: 'Recebidos', icone: 'caixa', tipo: 'lista', dica: 'Processos recebidos na unidade', secao: 'trabalho' },
  { id: 'gerados', rotulo: 'Gerados', icone: 'enviados', tipo: 'lista', dica: 'Processos gerados na unidade', secao: 'trabalho' },
  { id: 'meus', rotulo: 'Atribuídos a mim', icone: 'usuario', tipo: 'lista', dica: 'Processos atribuídos ao seu usuário', secao: 'trabalho' },
  { id: 'pendencias', rotulo: 'Pendências', icone: 'alerta', tipo: 'lista', dica: 'Não visualizados, documentos novos, prazos vencendo, retornos atrasados e anotações prioritárias', secao: 'trabalho' },
  { id: 'prazos', rotulo: 'Prazos', icone: 'relogio', tipo: 'lista', dica: 'Processos com prazo ou retorno programado, do mais urgente ao mais distante', secao: 'trabalho' },
  // Externa: a linha da caixa não diz se o processo está no acompanhamento; a lista vem da tela própria do SEI
  // (`acompanhamento_listar`), lida pelo link do menu. Só a primeira página (ver docs/COMPATIBILITY.md).
  { id: 'monitorados', rotulo: 'Acompanhamento especial', icone: 'olho', tipo: 'externa', dica: 'Processos no acompanhamento especial da unidade, da tela do SEI', secao: 'trabalho' },
  { id: 'favoritos', rotulo: 'Favoritos', icone: 'estrela', tipo: 'externa', dica: 'Favoritos do SEI Pro', secao: 'ferramentas' },
  { id: 'historico', rotulo: 'Histórico', icone: 'historico', tipo: 'externa', dica: 'Processos visitados, do Histórico do SEI Pro (somente leitura)', secao: 'ferramentas' },
  { id: 'blocos', rotulo: 'Blocos de assinatura', icone: 'caneta', tipo: 'blocos', bloco: 'assinatura', dica: 'Blocos de assinatura da unidade, da tela do SEI (assinar continua no SEI)', secao: 'ferramentas' },
  { id: 'blocosReuniao', rotulo: 'Blocos de reunião', icone: 'camadas', tipo: 'blocos', bloco: 'reuniao', dica: 'Blocos de reunião da unidade, da tela do SEI', secao: 'ferramentas' },
  { id: 'blocosInternos', rotulo: 'Blocos internos', icone: 'pasta', tipo: 'blocos', bloco: 'interno', dica: 'Blocos internos da unidade, da tela do SEI', secao: 'ferramentas' },
  { id: 'pesquisa', rotulo: 'Pesquisa', icone: 'busca', tipo: 'pesquisa', dica: 'Localizar processo ou documento pelo número; pesquisa avançada do SEI', secao: 'ferramentas' },
];

export const VISAO_CONFIGURACOES: DefinicaoVisao = {
  id: 'configuracoes',
  rotulo: 'Configurações',
  icone: 'engrenagem',
  tipo: 'configuracoes',
  dica: 'Tema, lista, atalhos, notas, privacidade e diagnóstico',
  secao: 'ferramentas',
};

export const definicaoDe = (id: IdVisao): DefinicaoVisao => VISOES.find((v) => v.id === id) ?? VISAO_CONFIGURACOES;

const ehEu = (p: Processo, ctx: Ctx): boolean =>
  !!ctx.eu && !!p.atribuicao && normalizarTexto(p.atribuicao.sigla) === normalizarTexto(ctx.eu);

/** Prazo que pede atenção: vencido, vence hoje ou nos próximos `dias`. */
export function prazoProximo(p: Processo, ctx: Ctx, dias = 3): boolean {
  const d = diasParaVencer(p, ctx);
  return d !== null && d <= dias;
}

export function emPendencia(p: Processo, ctx: Ctx): boolean {
  return (
    p.naoVisualizado ||
    p.documentoNovo ||
    !!p.anotacao?.prioridade ||
    !!p.urgente ||
    p.retornos.some((r) => r.atrasado) ||
    prazoProximo(p, ctx)
  );
}

export function temPrazo(p: Processo, ctx: Ctx): boolean {
  const r = resumoDoPrazo(p, ctx);
  return (!!r && r.situacao !== 'concluido') || p.retornos.length > 0;
}

/** Predicado da visão de lista; `null` para visões que não são recorte da caixa. */
export function predicadoDa(id: IdVisao, ctx: Ctx): ((p: Processo) => boolean) | null {
  switch (id) {
    case 'recebidos':
      return (p) => p.grupo === 'recebidos';
    case 'gerados':
      return (p) => p.grupo === 'gerados';
    case 'meus':
      return (p) => ehEu(p, ctx);
    case 'prazos':
      return (p) => temPrazo(p, ctx);
    case 'pendencias':
      return (p) => emPendencia(p, ctx);
    default:
      return null;
  }
}

export interface Contagens {
  total: number;
  recebidos: number;
  gerados: number;
  meus: number;
  naoVisualizados: number;
  documentoNovo: number;
  pendencias: number;
  prazos: number;
  prazosVencidos: number;
  prazosProximos: number;
  urgentes: number;
  semResponsavel: number;
  retornosAtrasados: number;
}

export function contar(processos: readonly Processo[], ctx: Ctx): Contagens {
  const c: Contagens = {
    total: processos.length,
    recebidos: 0,
    gerados: 0,
    meus: 0,
    naoVisualizados: 0,
    documentoNovo: 0,
    pendencias: 0,
    prazos: 0,
    prazosVencidos: 0,
    prazosProximos: 0,
    urgentes: 0,
    semResponsavel: 0,
    retornosAtrasados: 0,
  };
  for (const p of processos) {
    if (p.grupo === 'recebidos') c.recebidos += 1;
    else c.gerados += 1;
    if (ehEu(p, ctx)) c.meus += 1;
    if (p.naoVisualizado) c.naoVisualizados += 1;
    if (p.documentoNovo) c.documentoNovo += 1;
    if (emPendencia(p, ctx)) c.pendencias += 1;
    if (temPrazo(p, ctx)) c.prazos += 1;
    const d = diasParaVencer(p, ctx);
    if (d !== null && d < 0) c.prazosVencidos += 1;
    else if (d !== null && d <= 3) c.prazosProximos += 1;
    if (p.urgente) c.urgentes += 1;
    if (!p.atribuicao) c.semResponsavel += 1;
    if (p.retornos.some((r) => r.atrasado)) c.retornosAtrasados += 1;
  }
  return c;
}

/** Quanto cada visão de lista mostra (contador da navegação). */
export function contagemDaVisao(id: IdVisao, c: Contagens): number | undefined {
  switch (id) {
    case 'recebidos':
      return c.recebidos;
    case 'gerados':
      return c.gerados;
    case 'meus':
      return c.meus;
    case 'prazos':
      return c.prazos;
    case 'pendencias':
      return c.pendencias;
    default:
      return undefined;
  }
}

/** A visão de cada tipo de bloco. */
export const visaoDoBloco = (tipo: TipoBloco): IdVisao => VISOES.find((v) => v.bloco === tipo)!.id;
