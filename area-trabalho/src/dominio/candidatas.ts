/**
 * Entrega 3 · C: unidades candidatas do envio, de forma ESTRUTURADA.
 *
 * Enviar para uma sigla ambígua ou inexistente é erro na prévia (nada é enviado). Além da mensagem, o erro leva as
 * candidatas (`{ termo, opcoes }`) para a interface mostrar botões: quem escolhe a unidade é sempre o usuário.
 *
 * O caminho é o mesmo nas duas fontes: o adaptador anexa as candidatas ao próprio erro (`comCandidatas`) e o estado
 * as lê (`candidatasDoErro`). O erro continua o mesmo objeto (`ErroSei`), com a mesma mensagem e o mesmo código: quem
 * não usa os botões lê a mensagem, e o registro de falhas continua vendo só o código.
 */
import { ehErroSei } from '../../../sei-nucleo/src/sessao/erros';

export interface CandidatasUnidade {
  /** O que o usuário digitou (como foi pedido ao SEI). */
  termo: string;
  /** Como o SEI as mostra: "SIGLA - Nome". Vazio: nenhuma unidade encontrada. */
  opcoes: string[];
}

const anexadas = new WeakMap<object, CandidatasUnidade>();

/** Anexa as candidatas ao erro (o mesmo objeto, devolvido para `throw`). */
export function comCandidatas<E>(e: E, c: CandidatasUnidade): E {
  if (typeof e === 'object' && e !== null) anexadas.set(e, { termo: c.termo, opcoes: [...c.opcoes] });
  return e;
}

/** Candidatas anexadas ao erro pelo adaptador, se houver. */
export function candidatasDoErro(e: unknown): CandidatasUnidade | undefined {
  return typeof e === 'object' && e !== null ? anexadas.get(e) : undefined;
}

/**
 * Candidatas a partir do erro de `resolverUnidade` do `sei-nucleo` (`dominio/tramitacao.ts`): `ARGUMENTO_INVALIDO`,
 * mensagem 'A unidade "<termo>" é ambígua…' ou 'Nenhuma unidade encontrada para "<termo>".', e `detalhe` com as
 * candidatas unidas por " | " (até 20). Qualquer outro erro: `undefined`.
 */
export function candidatasDoNucleo(e: unknown): CandidatasUnidade | undefined {
  if (!ehErroSei(e) || e.codigo !== 'ARGUMENTO_INVALIDO') return undefined;
  const m = /^A unidade "(.*)" \u00E9 amb\u00EDgua/su.exec(e.message) ?? /^Nenhuma unidade encontrada para "(.*)"\.$/su.exec(e.message);
  if (!m) return undefined;
  const opcoes = [...new Set((e.detalhe ?? '').split(' | ').map((s) => s.trim()).filter(Boolean))];
  return { termo: m[1]!, opcoes };
}

/** Sigla de uma candidata "SIGLA - Nome" (sem o " - Nome", a própria opção). */
export function siglaDaCandidata(opcao: string): string {
  return (opcao.split(' - ')[0] ?? '').trim();
}
