/**
 * Normalização de `porVisao` (filtros e ordem lembrados por visão, Fase 2 · A). Só visões de lista conhecidas; só
 * termos que passam por `termoGravavel` (texto livre e dados do processo nunca entram, nem se alguém editar o
 * armazenamento à mão); limites de quantidade e tamanho. Ordem e agrupamento são validados por quem chama
 * (`preferencias.ts`), com as mesmas regras dos campos globais.
 */
import type { AgruparPor, CriterioOrdem } from '../dominio/processos';
import { MAX_TERMOS, termoGravavel, visaoLembravel, type PorVisao, type PreferenciaVisao } from '../dominio/filtrosVisao';
import { VISOES } from '../dominio/visoes';

export interface ValidadoresVisao {
  /** Ordem válida (já limitada) ou `undefined` se o valor não for uma lista. */
  ordem(v: unknown): CriterioOrdem[] | undefined;
  /** Agrupamento válido ou `undefined`. */
  agrupar(v: unknown): AgruparPor | undefined;
}

export function normalizarPorVisao(bruto: unknown, v: ValidadoresVisao): PorVisao {
  const saida: PorVisao = {};
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return saida;
  const b = bruto as Record<string, unknown>;
  for (const def of VISOES) {
    if (!visaoLembravel(def.id)) continue;
    const item = b[def.id];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const i = item as Record<string, unknown>;
    const filtros = Array.isArray(i.filtros)
      ? [...new Set(i.filtros.filter((t): t is string => typeof t === 'string' && termoGravavel(t)))].slice(0, MAX_TERMOS)
      : [];
    const ordem = v.ordem(i.ordem);
    const agrupar = v.agrupar(i.agrupar);
    const pv: PreferenciaVisao = { filtros, ...(ordem ? { ordem } : {}), ...(agrupar ? { agrupar } : {}) };
    if (pv.filtros.length || pv.ordem || pv.agrupar) saida[def.id] = pv;
  }
  return saida;
}
