/** O documento de texto que a interface desenha, comum a .docx e .odt, e o que os dois leitores dividem. */
import { MB } from './pacote';
import type { Zip } from './zip';

export type AlinhamentoTexto = 'esquerda' | 'centro' | 'direita' | 'justificado';

export interface EstiloTexto {
  negrito?: boolean;
  italico?: boolean;
  sublinhado?: boolean;
  riscado?: boolean;
  maiusculas?: boolean;
  /** `#rrggbb`, já validadas. */
  cor?: string;
  realce?: string;
  /** Em px. */
  tamanho?: number;
  /** Nome da fonte, só letras, números, espaço e hífen. */
  fonte?: string;
  posicao?: 'sub' | 'sup';
}

export interface Trecho extends EstiloTexto {
  texto: string;
  /** Endereço de um link, só para mostrar. */
  dica?: string;
}

export interface Imagem {
  /** Nome da parte, para `DocumentoTexto.imagem`. */
  imagem: string;
  largura: number;
  altura: number;
  alt: string;
}

export interface Paragrafo {
  tipo: 'p';
  /** 1 a 9, se for título. */
  titulo?: number;
  /** "1.", "a)", "•"... */
  marcador?: string;
  alinhar?: AlinhamentoTexto;
  /** Medidas em px. `primeira` negativa: recuo deslocado. */
  esquerda?: number;
  direita?: number;
  primeira?: number;
  antes?: number;
  depois?: number;
  /** Múltiplo da altura da letra. */
  entrelinha?: number;
  fundo?: string;
  /** Letra do parágrafo, quando não é a do documento (slides): dá a altura da linha e o marcador. */
  estilo?: EstiloTexto;
  /** Só o que o marcador tem de diferente do parágrafo. */
  estiloMarcador?: EstiloTexto;
  itens: Array<Trecho | Imagem>;
}

export interface CelulaTexto {
  colunas: number;
  linhas: number;
  fundo?: string;
  blocos: Bloco[];
}

export interface TabelaTexto {
  tipo: 'tabela';
  bordas: boolean;
  /** Largura relativa das colunas (soma 1), se o arquivo disser. */
  larguras: number[];
  linhas: CelulaTexto[][];
}

export type Bloco = Paragrafo | TabelaTexto | { tipo: 'quebra' } | { tipo: 'caixa'; blocos: Bloco[] };

export interface DocumentoTexto {
  /** Largura da página e margem lateral, em px. */
  largura: number;
  margem: number;
  base: EstiloTexto;
  cabecalho: Bloco[];
  blocos: Bloco[];
  notas: Array<{ n: number; blocos: Bloco[] }>;
  rodape: Bloco[];
  /** O documento é grande demais: veio só o começo. */
  cortado: boolean;
  temAlteracoes: boolean;
  temComentarios: boolean;
  /** A imagem, se for de um tipo que o navegador mostra; `null` se não (EMF, WMF, TIFF...). */
  imagem(nome: string): Promise<Blob | null>;
}

const MAX_IMAGEM = 15 * MB;
const MAX_IMAGENS = 80 * MB;

export const entre = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));

const ROMANOS: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

export function contador(n: number, formato: string): string {
  switch (formato) {
    case 'lowerLetter':
    case 'upperLetter': {
      // a..z, aa, bb, cc (repete a letra, como o Word)
      const l = n > 0 ? String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.min(20, Math.ceil(n / 26))) : '';
      return formato === 'upperLetter' ? l.toUpperCase() : l;
    }
    case 'lowerRoman':
    case 'upperRoman': {
      if (n <= 0 || n > 3999) return String(n);
      let s = '';
      let x = n;
      for (const [v, r] of ROMANOS) for (; x >= v; x -= v) s += r;
      return formato === 'upperRoman' ? s.toUpperCase() : s;
    }
    case 'ordinal':
      return `${n}º`;
    case 'decimalZero':
      return String(n).padStart(2, '0');
    case 'none':
      return '';
    default:
      return String(n);
  }
}

/** Marcador de lista: as fontes de símbolos usam códigos que só elas desenham, e esses viram "•". */
export const marcaDeLista = (t: string): string => (t === 'o' ? '◦' : /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(t) ? t : '•');

const CHAVES_ESTILO = ['negrito', 'italico', 'sublinhado', 'riscado', 'maiusculas', 'cor', 'realce', 'tamanho', 'fonte', 'posicao', 'dica'] as const;

/** Acrescenta texto ao parágrafo, no último trecho se a formatação for a mesma. */
export function acrescentar(itens: Paragrafo['itens'], t: Trecho): void {
  const ultimo = itens.at(-1);
  if (ultimo && 'texto' in ultimo && CHAVES_ESTILO.every((k) => ultimo[k] === t[k])) ultimo.texto += t.texto;
  else itens.push(t);
}

export const temConteudo = (blocos: Bloco[]): boolean =>
  blocos.some((b) => (b.tipo === 'p' ? b.itens.some((i) => 'imagem' in i || i.texto.trim()) : b.tipo === 'tabela' ? b.linhas.some((l) => l.some((c) => temConteudo(c.blocos))) : b.tipo === 'caixa' && temConteudo(b.blocos)));

/** O tipo pelos primeiros bytes (não pelo nome): só os que o navegador desenha, sem SVG. */
export function tipoDaImagem(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
  if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
  return null;
}

/** As imagens de dentro do arquivo, com teto por imagem e no total. A mesma imagem (logotipo, fundo) é lida uma vez. */
export function leitorDeImagens(zip: Zip): DocumentoTexto['imagem'] {
  const prontas = new Map<string, Promise<Blob | null>>();
  let lidos = 0;
  const ler = async (nome: string): Promise<Blob | null> => {
    if (!zip.tem(nome) || lidos > MAX_IMAGENS) return null;
    const { bytes, cortado } = await zip.bytes(nome, MAX_IMAGEM);
    lidos += bytes.length;
    const tipo = cortado ? null : tipoDaImagem(bytes);
    return tipo ? new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo }) : null;
  };
  return (nome) => {
    let p = prontas.get(nome);
    if (!p) prontas.set(nome, (p = ler(nome)));
    return p;
  };
}
