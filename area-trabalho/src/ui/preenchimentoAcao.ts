/**
 * Entrega 3 · C: diálogo de ação aberto JÁ PREENCHIDO (pelo quadro: arrastar um cartão ou "Mover para…").
 *
 * Preencher não grava nada: só escolhe valores no formulário, que segue o fluxo normal (Revisar → prévia do SEI →
 * "Confirmar e gravar no SEI"). Funções puras, sem DOM. O preenchimento é por NOME (marcador) ou SIGLA (usuário),
 * que é o que o quadro conhece; o id da opção vem da lista de apoio da unidade, quando ela chega.
 */
import type { OpcaoAcao } from '../dominio/acoes';
import type { Processo } from '../dominio/processos';
import { opcaoDoMarcador, type ValoresAcao } from './formularioAcao';

export type PreenchimentoAcao =
  /** Adicionar o marcador com este nome. */
  | { tipo: 'marcador'; marcador: string }
  /** Atribuir ao usuário desta sigla; `null` = remover a atribuição. */
  | { tipo: 'atribuir'; sigla: string | null };

/** Usuário da lista com esta sigla ("sigla - Nome", sem caixa). */
export function usuarioDaSigla(sigla: string, usuarios: readonly OpcaoAcao[]): OpcaoAcao | undefined {
  const s = sigla.trim().toLowerCase();
  return s ? usuarios.find((u) => (u.nome.split(' - ')[0] ?? '').trim().toLowerCase() === s) : undefined;
}

/**
 * Aplica o preenchimento aos valores do formulário.
 * - `pendente`: falta a lista de apoio (aplicar de novo quando ela chegar);
 * - `achou: false`: a lista chegou e não tem a opção (o usuário escolhe; a interface avisa).
 */
export function aplicarPreenchimento(
  pre: PreenchimentoAcao,
  v: ValoresAcao,
  p: Processo,
  lista: readonly OpcaoAcao[] | undefined,
): { valores: ValoresAcao; achou: boolean; pendente?: true } {
  if (pre.tipo === 'atribuir' && pre.sigla === null) return { valores: { ...v, remover: true, usuarioId: '' }, achou: true };
  if (!lista) return { valores: v, achou: false, pendente: true };
  if (pre.tipo === 'atribuir') {
    const u = usuarioDaSigla(pre.sigla ?? '', lista);
    return u ? { valores: { ...v, remover: false, usuarioId: u.id }, achou: true } : { valores: v, achou: false };
  }
  const op = opcaoDoMarcador(pre.marcador, lista);
  if (!op) return { valores: v, achou: false };
  // O processo já tem o marcador: o texto atual vem junto (como ao escolher no seletor).
  const atual = p.marcadores.find((m) => opcaoDoMarcador(m.nome, [op]));
  return { valores: { ...v, marcadorId: op.id, marcadorTexto: atual?.texto ?? '' }, achou: true };
}

/** O que o diálogo preenchido vai propor, em palavras (anúncio e nota do formulário). */
export function descreverPreenchimento(pre: PreenchimentoAcao): string {
  if (pre.tipo === 'marcador') return `adicionar o marcador “${pre.marcador}”`;
  return pre.sigla === null ? 'remover a atribuição' : `atribuir a ${pre.sigla}`;
}
