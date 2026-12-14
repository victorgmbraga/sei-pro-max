/** Ícone da aba (`conteudo/favicon.ts`): o do SEI Pro Max só enquanto o workspace está aberto; o do SEI volta igual. */
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { FAVICON_SEI_PRO_MAX, ID_FAVICON, trocarFavicon } from '../../src/conteudo/favicon';

// Cabeçalho como o das telas do SEI 5 em sei-nucleo/tests/fixtures/sei5.
const CABECALHO = `<link rel="apple-touch-icon" href="favicon/apple-touch-icon.png">
<link rel="icon" type="image/svg+xml" href="favicon/favicon.svg">
<link rel="manifest" href="favicon/site.webmanifest">
<link rel="shortcut icon" sizes="any" href="favicon/favicon.ico">`;
const pagina = () => parseHTML(`<!doctype html><html><head><title>SEI</title>${CABECALHO}</head><body></body></html>`).document as unknown as Document;
const iconesDaAba = (doc: Document) =>
  Array.from(doc.querySelectorAll('link[rel]')).filter((l) => (l.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).includes('icon'));

describe('ícone da aba', () => {
  it('aberto: só o ícone do SEI Pro Max vale para a aba; apple-touch-icon e manifesto ficam', () => {
    const doc = pagina();
    trocarFavicon(doc, true);
    trocarFavicon(doc, true); // ativar de novo não duplica nem perde o rel guardado
    const icones = iconesDaAba(doc);
    expect(icones.map((l) => l.id)).toEqual([ID_FAVICON]);
    expect(icones[0]!.getAttribute('href')).toBe(FAVICON_SEI_PRO_MAX);
    expect(doc.querySelector('link[rel="apple-touch-icon"]')).not.toBeNull();
    expect(doc.querySelector('link[rel="manifest"]')).not.toBeNull();
  });

  it('fechado: o cabeçalho do SEI volta exatamente como era', () => {
    const doc = pagina();
    const antes = doc.head.innerHTML;
    trocarFavicon(doc, true);
    trocarFavicon(doc, false);
    expect(doc.head.innerHTML).toBe(antes);
    trocarFavicon(doc, false); // fechar sem ter aberto: nada muda
    expect(doc.head.innerHTML).toBe(antes);
  });

  it('o ícone é o desenho da extensão embutido, sem endereço externo', () => {
    expect(FAVICON_SEI_PRO_MAX.startsWith('data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(FAVICON_SEI_PRO_MAX)).toContain('fill="#4f46e5"');
  });

  it('é o mesmo favicon da demonstração', () => {
    const demo = readFileSync(new URL('../../estatico/area-trabalho-demo.html', import.meta.url), 'utf8');
    expect(demo).toContain(`href="${FAVICON_SEI_PRO_MAX}"`);
  });
});
