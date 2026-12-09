/** Apoio dos testes de unidade: processos FICTÍCIOS montados à mão e o analisador de HTML do núcleo (linkedom). */
import { DOMParser as DOMParserLinkedom } from 'linkedom';
import { readFileSync } from 'node:fs';
import { definirAnalisador } from '../../../sei-nucleo/src/sessao/dom';
import type { Pagina } from '../../../sei-nucleo/src/sessao/http';
import type { Ctx, Processo } from '../../src/dominio/processos';

const parser = new DOMParserLinkedom();
const analisar = (html: string) => parser.parseFromString(html, 'text/html') as unknown as Document;
definirAnalisador(analisar);

export const HOJE = '2026-12-07';
export const ctx = (o: Partial<Ctx> = {}): Ctx => ({ hoje: HOJE, agora: Date.parse(`${HOJE}T12:00:00`), eu: 'usuario.demo', ...o });

let seq = 0;
export function processo(o: Partial<Processo> = {}): Processo {
  seq += 1;
  return {
    id: String(800000 + seq),
    protocolo: `00001.${String(seq).padStart(6, '0')}/2026-00`,
    grupo: 'recebidos',
    tipo: 'Comunicação: Ofício',
    especificacao: 'Assunto fictício',
    sigiloso: false,
    naoVisualizado: false,
    marcadores: [],
    retornos: [],
    acompanhamentoEspecial: false,
    documentoNovo: false,
    pagina: 0,
    naPaginaAtual: true,
    ...o,
  };
}

/** Fixture anonimizada do upstream (`sei-nucleo/tests/fixtures`): primeira linha `<!-- url: ... -->`. */
export function paginaDaFixture(caminho: string): Pagina {
  const bruto = readFileSync(new URL(`../../../${caminho}`, import.meta.url), 'utf8');
  const url = /^<!-- url: (.*?) -->/.exec(bruto)?.[1] ?? 'https://sei.exemplo.gov.br/sei/controlador.php';
  const html = bruto.replace(/^<!-- url: .*? -->\n/, '');
  let doc: Document | null = null;
  return {
    url,
    status: 200,
    html,
    get doc() {
      return (doc ??= analisar(html));
    },
  };
}

export const documentoDaFixture = (caminho: string): Document => paginaDaFixture(caminho).doc;

/** HTML qualquer (variação de uma fixture) analisado como o núcleo analisa. */
export const documentoDeHtml = (html: string): Document => analisar(html);
