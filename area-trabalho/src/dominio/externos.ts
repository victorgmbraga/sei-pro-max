/**
 * Listas que não são recorte da caixa: Favoritos e Histórico (módulos do SEI Pro) e o Acompanhamento Especial (tela
 * do próprio SEI). O SEI Pro Max só as LÊ: quem grava continua sendo o módulo dono ou o SEI. Um item que também está
 * na caixa da unidade aparece com os dados da caixa (link assinado, marcadores...); os demais aparecem como "fora da
 * caixa", só com o que a origem informou.
 */
import type { Processo } from './processos';

/** `monitorados`: o Acompanhamento Especial do SEI (o id é o da visão). */
export type OrigemExterna = 'favoritos' | 'historico' | 'monitorados';

export interface ItemExterno {
  id: string;
  protocolo: string;
  /** Apelido (favoritos) ou especificação guardada. Nunca preenchido para sigiloso. */
  titulo?: string;
  tipo?: string;
  sigiloso?: boolean;
  /** Última visita (histórico) ou última alteração (favoritos), em ms. */
  quando?: number;
  /** Nome da lista de origem ("Pessoal", sigla da unidade). */
  lista?: string;
  /** Link assinado que a tela do SEI entregou para abrir o processo (acompanhamento especial), já validado. */
  link?: string;
  /** O processo está no acompanhamento especial da unidade: grupos e observações dos acompanhamentos dele. */
  acompanhamento?: { grupos: string[]; observacoes: string[] };
}

/** Uma lista externa e quanto a origem diz ter. */
export interface ListaExterna {
  itens: ItemExterno[];
  /** Registros que a origem informa (no acompanhamento do SEI, acompanhamentos de todas as páginas). */
  total: number;
  /** Registros lidos (o SEI entrega uma página por vez). Menor que `total`: a lista está incompleta. */
  lidos: number;
  /** Por que a leitura parou antes do fim: uma página falhou, ou a lista passa do limite de páginas lidas. */
  motivo?: 'falha' | 'limite';
}

/** Processo do acompanhamento especial: a observação vem da lista do SEI e fica só em memória. */
export type ProcessoAcompanhado = Processo & { acompanhamentoObservacao?: string };

/** Observação do acompanhamento especial, quando o processo veio da lista do SEI. */
export const observacaoDoAcompanhamento = (p: Processo): string | undefined => (p as ProcessoAcompanhado).acompanhamentoObservacao;

/** Dica do ícone de acompanhamento especial na lista: grupo e observação, quando há. */
export function dicaDoAcompanhamento(p: Processo): string {
  const obs = observacaoDoAcompanhamento(p);
  return `Acompanhamento especial${p.acompanhamentoGrupo ? `: ${p.acompanhamentoGrupo}` : ''}${obs ? `\nObservação: ${obs}` : ''}`;
}

/** O que a lista do acompanhamento diz do processo, nos campos que a lista e o painel já mostram. */
function marcasDoAcompanhamento(item: ItemExterno): Partial<ProcessoAcompanhado> {
  const a = item.acompanhamento;
  if (!a) return {};
  const grupo = a.grupos.join(', ');
  const observacao = a.observacoes.join(' · ');
  return { acompanhamentoEspecial: true, ...(grupo ? { acompanhamentoGrupo: grupo } : {}), ...(observacao ? { acompanhamentoObservacao: observacao } : {}) };
}

/** Processo mínimo para um item fora da caixa (sem link: abre pela pesquisa rápida do SEI). */
export function processoExterno(item: ItemExterno): ProcessoAcompanhado {
  return {
    id: item.id,
    protocolo: item.protocolo,
    grupo: 'recebidos',
    tipo: item.tipo ?? '',
    especificacao: item.sigiloso ? '' : (item.titulo ?? ''),
    sigiloso: !!item.sigiloso,
    naoVisualizado: false,
    marcadores: [],
    retornos: [],
    acompanhamentoEspecial: false,
    documentoNovo: false,
    pagina: -1,
    naPaginaAtual: false,
    ...(item.link ? { link: item.link } : {}),
    ...marcasDoAcompanhamento(item),
  };
}

/** Junta a lista externa com a caixa: o que está na caixa usa a linha da caixa; a ordem é a da lista externa. */
export function combinarComCaixa(itens: readonly ItemExterno[], caixa: readonly Processo[]): { processos: Processo[]; foraDaCaixa: Set<string> } {
  const porId = new Map(caixa.map((p) => [p.id, p]));
  const porProtocolo = new Map(caixa.map((p) => [p.protocolo, p]));
  const foraDaCaixa = new Set<string>();
  const vistos = new Set<string>();
  const processos: Processo[] = [];
  for (const item of itens) {
    const daCaixa = porId.get(item.id) ?? porProtocolo.get(item.protocolo);
    const p = daCaixa ? (item.acompanhamento ? { ...daCaixa, ...marcasDoAcompanhamento(item) } : daCaixa) : processoExterno(item);
    if (vistos.has(p.id)) continue;
    vistos.add(p.id);
    if (!daCaixa) foraDaCaixa.add(p.id);
    processos.push(p);
  }
  return { processos, foraDaCaixa };
}
