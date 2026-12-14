/**
 * Ícone da aba: enquanto o SEI Pro Max cobre a tela, a aba mostra o ícone da extensão; ao voltar para a interface
 * original, volta o do SEI. Assim dá para distinguir, na barra de abas, a área de trabalho de uma tela comum do SEI.
 *
 * Como: os `<link rel="icon">`/`"shortcut icon"` do SEI ficam com o `rel` guardado num atributo próprio (e o navegador
 * deixa de usá-los) e entra um `<link rel="icon">` com o desenho de `icones/icone-32.svg` embutido como `data:` (sem
 * `web_accessible_resources`, nenhuma permissão nova, nenhuma requisição). Desligar devolve cada `rel` como estava e
 * tira o link do SEI Pro Max. `apple-touch-icon` e o manifesto do SEI não mudam (não são o ícone da aba).
 */

/** O mesmo desenho do favicon da demonstração (`estatico/area-trabalho-demo.html`) e de `icones/icone-32.svg`. */
export const FAVICON_SEI_PRO_MAX =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Crect width=%2232%22 height=%2232%22 rx=%227%22 fill=%22%234f46e5%22/%3E%3Cg fill=%22none%22 stroke=%22%23fff%22 stroke-width=%223.25%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Cpath d=%22M8.5 16.6 L16 9.1 L23.5 16.6%22/%3E%3Cpath d=%22M8.5 23.6 L16 16.1 L23.5 23.6%22 opacity=%22.55%22/%3E%3C/g%3E%3C/svg%3E';

export const ID_FAVICON = 'sei-pro-max-favicon';
/** Guarda o `rel` original de cada ícone do SEI enquanto o do SEI Pro Max está na aba. */
const REL_GUARDADO = 'data-sei-pro-max-rel';

/** Ícone da aba: `rel` que contém a palavra `icon` ("icon", "shortcut icon"), fora `apple-touch-icon` e afins. */
const ehIconeDaAba = (rel: string): boolean => rel.toLowerCase().split(/\s+/).includes('icon');

export function trocarFavicon(doc: Document, ativo: boolean): void {
  if (ativo) {
    for (const link of Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel]'))) {
      if (link.id === ID_FAVICON || !ehIconeDaAba(link.getAttribute('rel') ?? '')) continue;
      link.setAttribute(REL_GUARDADO, link.getAttribute('rel') ?? '');
      link.setAttribute('rel', 'sei-pro-max-icone-original');
    }
    if (!doc.getElementById(ID_FAVICON)) {
      const nosso = doc.createElement('link');
      nosso.id = ID_FAVICON;
      nosso.rel = 'icon';
      nosso.type = 'image/svg+xml';
      nosso.href = FAVICON_SEI_PRO_MAX;
      (doc.head ?? doc.documentElement).appendChild(nosso);
    }
    return;
  }
  doc.getElementById(ID_FAVICON)?.remove();
  for (const link of Array.from(doc.querySelectorAll<HTMLLinkElement>(`link[${REL_GUARDADO}]`))) {
    link.setAttribute('rel', link.getAttribute(REL_GUARDADO) ?? 'icon');
    link.removeAttribute(REL_GUARDADO);
  }
}
