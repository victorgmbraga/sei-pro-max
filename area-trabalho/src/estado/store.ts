/**
 * Estado observável mínimo (o papel do Zustand, sem a dependência): `get`, `set` com atualização parcial e
 * `subscribe`. O gancho `useStore` re-renderiza o componente só quando a fatia escolhida muda (comparação rasa).
 */
import { useEffect, useRef, useState } from 'preact/hooks';

export interface Store<S> {
  get(): S;
  set(parcial: Partial<S> | ((s: S) => Partial<S>)): void;
  subscribe(ouvinte: (s: S) => void): () => void;
}

export function criarStore<S extends object>(inicial: S): Store<S> {
  let estado = inicial;
  const ouvintes = new Set<(s: S) => void>();
  return {
    get: () => estado,
    set(parcial) {
      const mudanca = typeof parcial === 'function' ? parcial(estado) : parcial;
      let mudou = false;
      for (const k of Object.keys(mudanca) as Array<keyof S>) {
        if (!Object.is(estado[k], mudanca[k])) {
          mudou = true;
          break;
        }
      }
      if (!mudou) return;
      estado = { ...estado, ...mudanca };
      for (const o of [...ouvintes]) o(estado);
    },
    subscribe(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
  };
}

export function iguaisRaso(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function useStore<S, T>(store: Store<S>, seletor: (s: S) => T): T {
  const [, forcar] = useState(0);
  const atual = useRef<T>(seletor(store.get()));
  const sel = useRef(seletor);
  sel.current = seletor;
  atual.current = seletor(store.get());
  useEffect(() => {
    const verificar = (s: S) => {
      const novo = sel.current(s);
      if (!iguaisRaso(novo, atual.current)) {
        atual.current = novo;
        forcar((n) => n + 1);
      }
    };
    const cancelar = store.subscribe(verificar);
    // O efeito roda depois da pintura: o que mudou entre o render e a inscrição não pode se perder.
    verificar(store.get());
    return cancelar;
  }, [store]);
  return atual.current;
}
