/**
 * Trecho de texto de um documento, para o cartão de prévia (Fase 2 · C).
 *
 * SÓ TEXTO: o HTML do documento é analisado num documento inerte (`DOMParser`, pelo `analisarHtml` do núcleo: não
 * roda script, não carrega imagem) e dele sai apenas `textContent`. Nada do documento volta a ser HTML: a interface
 * mostra a string pelo Preact, que escapa tudo.
 */
import { analisarHtml } from '../../../sei-nucleo/src/sessao/dom';
import type { ConteudoDocumento, DocumentoProcesso } from './detalhe';

export const MAX_TRECHO = 500;

/** Elementos que não são texto do documento. */
const FORA = 'script, style, noscript, template, head, iframe, object, embed, svg, button, select';
/** Elementos de bloco: separados por espaço no texto (`textContent` cola "Título" e "Texto" de dois parágrafos). */
const BLOCOS = 'p, div, br, li, tr, td, th, h1, h2, h3, h4, h5, h6, section, article, header, footer, blockquote, dt, dd, table, ul, ol';

export function extrairTrecho(html: string, max = MAX_TRECHO): string {
  const doc = analisarHtml(html);
  const raiz = doc.documentElement ?? doc.body;
  if (!raiz) return '';
  for (const el of Array.from(raiz.querySelectorAll(FORA))) el.remove();
  for (const el of Array.from(raiz.querySelectorAll(BLOCOS))) {
    el.parentNode?.insertBefore(doc.createTextNode(' '), el);
    el.appendChild(doc.createTextNode(' '));
  }
  const texto = (raiz.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max);
  // Corta no último espaço, se não perder muito texto.
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco > max * 0.8 ? corte.slice(0, espaco) : corte).trimEnd()}…`;
}

/**
 * Só documento gerado no SEI (HTML), não cancelado e que o leitor mostra no painel tem trecho. PDF e externo: só os
 * metadados (o trecho exigiria baixar o arquivo). Documento sigiloso: nunca.
 */
export function temTrecho(d: DocumentoProcesso, conteudo: ConteudoDocumento): boolean {
  if (d.externo || d.cancelado || d.formato === 'pdf' || d.nivel === 'sigiloso') return false;
  return conteudo.tipo === 'html' || (conteudo.tipo === 'quadro' && conteudo.sandbox);
}
