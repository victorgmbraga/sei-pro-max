/**
 * Regras de endereço do SEI Pro Max.
 *
 * 1. Links do SEI são assinados (`infra_hash`) e o SEI DESLOGA diante de link sem assinatura ou com hash inválido.
 *    Por isso o SEI Pro Max NUNCA monta, completa ou altera link assinado: só repassa os que o SEI entregou.
 * 2. Só aceitamos endereços da MESMA ORIGEM da tela do SEI, em http(s). Qualquer outro (javascript:, data:, outro
 *    host) é descartado antes de virar `href` ou `src` de quadro.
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

/** Link de página da própria extensão (demonstração): só `chrome-extension://` / `moz-extension://` do mesmo id. */
export function linkDaExtensao(link: string, base: string): string | undefined {
  try {
    const u = new URL(link, base);
    const b = new URL(base);
    return /^(chrome|moz)-extension:$/.test(u.protocol) && u.origin === b.origin ? u.href : undefined;
  } catch {
    return undefined;
  }
}
