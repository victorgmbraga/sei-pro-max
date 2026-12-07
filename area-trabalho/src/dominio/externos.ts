/**
 * Listas que vêm de outros módulos do SEI Pro (Favoritos e Histórico). O SEI Pro Max só as LÊ: quem grava continua
 * sendo o módulo dono. Um item que também está na caixa da unidade aparece com os dados da caixa (link assinado,
 * marcadores...); os demais aparecem como "fora da caixa", só com o que o módulo guardou.
 */
import type { Processo } from './processos';

export type OrigemExterna = 'favoritos' | 'historico';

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
}

/** Processo mínimo para um item fora da caixa (sem link: abre pela pesquisa rápida do SEI). */
export function processoExterno(item: ItemExterno): Processo {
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
    const p = daCaixa ?? processoExterno(item);
    if (vistos.has(p.id)) continue;
    vistos.add(p.id);
    if (!daCaixa) foraDaCaixa.add(p.id);
    processos.push(p);
  }
  return { processos, foraDaCaixa };
}
