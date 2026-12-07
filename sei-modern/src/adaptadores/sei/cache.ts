/**
 * Cache em memória, limitado e com validade (nada vai para armazenamento persistente), e limitador de concorrência.
 * Conteúdo de documento NUNCA passa por aqui: o leitor abre o endereço do SEI direto no quadro.
 */

export interface CacheLimitado<T> {
  obter(chave: string): T | undefined;
  gravar(chave: string, valor: T): void;
  invalidar(chave?: string): void;
  readonly tamanho: number;
}

export function criarCacheLimitado<T>(maximo: number, validadeMs: number, agora: () => number = () => Date.now()): CacheLimitado<T> {
  const mapa = new Map<string, { quando: number; valor: T }>();
  return {
    obter(chave) {
      const e = mapa.get(chave);
      if (!e) return undefined;
      if (agora() - e.quando > validadeMs) {
        mapa.delete(chave);
        return undefined;
      }
      // Reinsere para virar o mais recente (LRU pela ordem de inserção do Map).
      mapa.delete(chave);
      mapa.set(chave, e);
      return e.valor;
    },
    gravar(chave, valor) {
      mapa.delete(chave);
      mapa.set(chave, { quando: agora(), valor });
      while (mapa.size > maximo) mapa.delete(mapa.keys().next().value as string);
    },
    invalidar(chave) {
      if (chave === undefined) mapa.clear();
      else mapa.delete(chave);
    },
    get tamanho() {
      return mapa.size;
    },
  };
}

/** No máximo `n` tarefas ao mesmo tempo; as demais esperam na fila, na ordem de chegada. */
export function criarLimitador(n: number): <T>(tarefa: () => Promise<T>) => Promise<T> {
  let ativos = 0;
  const fila: Array<() => void> = [];
  const proximo = () => {
    if (ativos >= n) return;
    const f = fila.shift();
    if (f) f();
  };
  return <T>(tarefa: () => Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      fila.push(() => {
        ativos += 1;
        tarefa()
          .then(resolve, reject)
          .finally(() => {
            ativos -= 1;
            proximo();
          });
      });
      proximo();
    });
}
