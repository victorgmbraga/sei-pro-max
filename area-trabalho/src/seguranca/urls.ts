import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';

/**
 * Regras de endereço do SEI Pro Max.
 *
 * 1. Links do SEI são assinados (`infra_hash`) e o SEI DESLOGA diante de link sem assinatura ou com hash inválido.
 *    Por isso o SEI Pro Max NUNCA monta, completa ou altera link assinado: só repassa os que o SEI entregou.
 * 2. Só aceitamos endereços da MESMA ORIGEM da tela do SEI, em http(s). Qualquer outro (javascript:, data:, outro
 *    host) é descartado antes de virar `href` ou `src` de quadro.
 * 3. Toda requisição ao SEI passa por `fetchSoDaOrigem`: nada sai para outro servidor, nem seguindo link de tela.
 */

/** O link resolvido contra `base`, se for http(s) da mesma origem; `undefined` caso contrário. */
export function linkMesmaOrigem(link: string | undefined | null, base: string): string | undefined {
  if (!link) return undefined;
  const limpo = link.trim().replace(/&amp;/g, '&');
  if (!limpo || /^\s*(javascript|data|vbscript|blob):/i.test(limpo)) return undefined;
  let u: URL;
  let b: URL;
  try {
    b = new URL(base);
    u = new URL(limpo, b);
  } catch {
    return undefined;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
  if (u.origin !== b.origin) return undefined;
  return u.href;
}

/**
 * O endereço é o da tela de login do SEI (ou da saída): a sessão terminou. Mesma regra de `verificarPagina` do
 * `sei-nucleo`, que trata assim as respostas das requisições; aqui, para o que o SEI carrega num quadro (o leitor).
 */
export function enderecoDeLogin(url: string | undefined | null): boolean {
  if (!url) return false;
  return /\/login\.php/i.test(url) || /[?&]acao=(?:infra_)?sair\b/.test(url);
}

/**
 * `fetch` que só fala com a origem do SEI. O núcleo segue links e formulários das telas do SEI; se uma tela trouxesse
 * endereço de outro servidor, a requisição sairia do navegador (sem cookies, mas com o que estiver no endereço ou no
 * corpo). Aqui ela é recusada antes de sair. A função de rede é procurada na hora (os testes trocam a global).
 */
export function fetchSoDaOrigem(base: string, fazer: typeof fetch = (...a) => fetch(...a)): typeof fetch {
  return (entrada, init) => {
    const bruto = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (!linkMesmaOrigem(bruto, base))
      return Promise.reject(new ErroSei('SEI_RESPOSTA_INESPERADA', 'O SEI Pro Max só faz requisições ao próprio SEI: um endereço de outro servidor foi recusado.'));
    return fazer(entrada, init);
  };
}
