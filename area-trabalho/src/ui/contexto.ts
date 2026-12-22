/** O workspace e o resultado da consulta atual, disponíveis para toda a árvore de componentes. */
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { ResultadoConsulta } from '../dominio/consulta';
import type { Contagens } from '../dominio/visoes';
import type { Ctx } from '../dominio/processos';
import type { Workspace } from '../estado/workspace';

export interface Derivados {
  ctx: Ctx;
  consulta: ResultadoConsulta;
  contagens: Contagens;
}

export const ContextoWorkspace = createContext<Workspace | null>(null);
export const ContextoDerivados = createContext<Derivados | null>(null);

export function useWorkspace(): Workspace {
  const ws = useContext(ContextoWorkspace);
  if (!ws) throw new Error('Workspace fora do contexto');
  return ws;
}

export function useDerivados(): Derivados {
  const d = useContext(ContextoDerivados);
  if (!d) throw new Error('Derivados fora do contexto');
  return d;
}

/** Elemento que hospeda o Shadow DOM do workspace. */
export const ID_HOSPEDEIRO = 'sei-pro-max-host';
