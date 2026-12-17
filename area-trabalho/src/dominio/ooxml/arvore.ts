/** XML em árvore, para documentos de texto (a planilha usa a varredura direta de `xml.ts`). */
import { ErroArquivo } from './erro';
import { percorrerXml } from './xml';

export const TEXTO = '#texto';
/** Elementos do OOXML que têm texto dentro. */
const COM_TEXTO = new Set(['t', 'instrText', 'tableStyleId']);
const MAX_NOS = 1_500_000;
const MAX_NIVEIS = 150;

export interface No {
  nome: string;
  a: Record<string, string>;
  filhos: No[];
  texto: string;
}

/**
 * A árvore do XML. No OOXML, texto só existe dentro de alguns elementos e fica em `No.texto`. No ODF, texto e elementos
 * se misturam (`misto`): cada pedaço vira um filho de nome `TEXTO`, na ordem.
 */
export function arvore(xml: string, misto = false): { raiz: No; cortado: boolean } {
  const raiz: No = { nome: '', a: {}, filhos: [], texto: '' };
  const pilha = [raiz];
  let total = 0;
  percorrerXml(xml, {
    abre(nome, a) {
      const no: No = { nome, a, filhos: [], texto: '' };
      pilha.at(-1)!.filhos.push(no);
      pilha.push(no);
      total += 1;
      // Aninhamento sem fim derrubaria quem percorre a árvore.
      if (pilha.length > MAX_NIVEIS) throw new ErroArquivo('O documento tem uma estrutura que o painel não consegue ler. Baixe-o pelo SEI.');
    },
    fecha() {
      if (pilha.length > 1) pilha.pop();
    },
    texto(t) {
      const no = pilha.at(-1)!;
      if (misto) {
        no.filhos.push({ nome: TEXTO, a: {}, filhos: [], texto: t });
        total += 1;
      } else if (COM_TEXTO.has(no.nome)) no.texto += t;
    },
    parar: () => total >= MAX_NOS,
  });
  return { raiz: raiz.filhos.find((f) => f.nome !== TEXTO) ?? raiz, cortado: total >= MAX_NOS };
}

export const filho = (no: No | undefined, nome: string): No | undefined => no?.filhos.find((f) => f.nome === nome);

/** Todos os descendentes com um dos nomes, sem entrar neles. */
export function achar(no: No, nomes: readonly string[], saida: No[] = []): No[] {
  for (const f of no.filhos) {
    if (nomes.includes(f.nome)) saida.push(f);
    else achar(f, nomes, saida);
  }
  return saida;
}
