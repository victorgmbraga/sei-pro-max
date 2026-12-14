/** Tema escuro nos documentos do SEI (`ui/documentoEscuro.ts`): só uma folha constante entra no documento, e sai. */
import { parseHTML } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { aplicarDocumentoEscuro, comFolhaEscura, CSS_DOCUMENTO_ESCURO, ID_FOLHA_ESCURA } from '../../src/ui/documentoEscuro';
import { normalizar, preferenciasPadrao } from '../../src/persistencia/preferencias';

const documento = () =>
  parseHTML('<!doctype html><html><head><title>Ofício fictício</title></head><body><p>Texto fictício</p><img src="data:image/png;base64,AA=="></body></html>').document as unknown as Document;

describe('documento no tema escuro', () => {
  it('põe uma folha só, com texto constante, e tira ao voltar ao claro sem mexer no resto', () => {
    const doc = documento();
    const antes = doc.body.innerHTML;
    expect(aplicarDocumentoEscuro(doc, true)).toBe(true);
    expect(aplicarDocumentoEscuro(doc, true)).toBe(true); // nova carga do mesmo documento: não duplica
    const folhas = doc.querySelectorAll(`#${ID_FOLHA_ESCURA}`);
    expect(folhas.length).toBe(1);
    expect(folhas[0]!.parentNode).toBe(doc.head);
    expect(folhas[0]!.textContent).toBe(CSS_DOCUMENTO_ESCURO);
    expect(doc.body.innerHTML).toBe(antes);
    expect(aplicarDocumentoEscuro(doc, false)).toBe(true);
    expect(doc.getElementById(ID_FOLHA_ESCURA)).toBeNull();
    expect(doc.body.innerHTML).toBe(antes);
  });

  it('a folha só devolve as cores de imagens e mídia; não tem script, url nem import', () => {
    expect(CSS_DOCUMENTO_ESCURO).toMatch(/img,video,canvas,object,embed\{filter:invert\(1\) hue-rotate\(180deg\)!important\}/);
    expect(CSS_DOCUMENTO_ESCURO).not.toMatch(/url\(|@import|expression|<|>/i);
  });

  it('folha posta que não pega (o estilo calculado não a mostra): desiste do escuro', () => {
    let prova = '';
    const doc = documento();
    Object.defineProperty(doc, 'defaultView', { value: { getComputedStyle: () => ({ getPropertyValue: () => prova }) } });
    expect(aplicarDocumentoEscuro(doc, true)).toBe(false);
    prova = ' 1';
    expect(aplicarDocumentoEscuro(doc, true)).toBe(true);
  });

  it('documento inalcançável (outra origem): escuro não pega, claro fica como está', () => {
    expect(aplicarDocumentoEscuro(null, true)).toBe(false);
    expect(aplicarDocumentoEscuro(null, false)).toBe(true);
  });

  it('demonstração: a folha vai no fim do HTML, sem tirar o documento do modo padrão', () => {
    const html = '<!doctype html><html><body>x</body></html>';
    expect(comFolhaEscura(html).startsWith('<!doctype html>')).toBe(true);
    expect(comFolhaEscura(html)).toContain(CSS_DOCUMENTO_ESCURO);
  });

  it('preferência ligada por padrão; só false explícito desliga', () => {
    expect(preferenciasPadrao().documentosEscuros).toBe(true);
    expect(normalizar({}).documentosEscuros).toBe(true);
    expect(normalizar({ documentosEscuros: 'nao' }).documentosEscuros).toBe(true);
    expect(normalizar({ documentosEscuros: false }).documentosEscuros).toBe(false);
  });
});
