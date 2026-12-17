/** A apresentação que a interface desenha, comum a .pptx e .odp, e o contorno das formas prontas que os dois têm. */
import { entre, type Bloco, type DocumentoTexto } from './texto';

/** Cores sempre `#rrggbb`, já validadas. */
export interface Preenchimento {
  cor?: string;
  /** 0 a 1. */
  opacidade?: number;
  /** `angulo` em graus: 0 vai da esquerda para a direita, 90 de cima para baixo. */
  gradiente?: { angulo: number; paradas: Array<{ cor: string; em: number }> };
  imagem?: string;
}

export interface Traco {
  cor: string;
  largura: number;
  tracejado?: boolean;
}

/** Contorno em `d` de SVG, feito só de letras de comando e números. `caixa`: o `viewBox`. */
export interface Forma {
  d: string;
  caixa: [number, number, number, number];
  /** Linha: não tem miolo para pintar. */
  aberta?: boolean;
  /** Pontas de seta, pintadas com a cor do traço. */
  pontas?: string;
  /** Onde o texto cabe dentro da forma: o que falta de cada lado, em px (cima, direita, baixo, esquerda). */
  area?: [number, number, number, number];
}

export interface CaixaDeTexto {
  blocos: Bloco[];
  vertical: 'topo' | 'meio' | 'base';
  /** Em px: cima, direita, baixo, esquerda. */
  margens: [number, number, number, number];
  semQuebra?: boolean;
  /** O bloco de texto fica no meio da largura, seja qual for o alinhamento dos parágrafos. */
  centrado?: boolean;
  /** O programa de origem diminui a letra para o texto caber. */
  encolher?: boolean;
  colunas?: number;
  /** Texto deitado: lido de cima para baixo ou de baixo para cima. */
  deitado?: 'desce' | 'sobe';
}

export interface CelulaDoSlide {
  colunas: number;
  linhas: number;
  fundo?: string;
  /** Cima, direita, baixo, esquerda. */
  bordas: [Traco?, Traco?, Traco?, Traco?];
  vertical: CaixaDeTexto['vertical'];
  blocos: Bloco[];
}

export interface TabelaDoSlide {
  larguras: number[];
  linhas: Array<{ altura: number; celulas: CelulaDoSlide[] }>;
}

/** Medidas em px da página do slide. */
export interface Lugar {
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Em graus, no sentido do relógio, em torno do centro. */
  giro: number;
  /** Espelha a forma ou a imagem, não o texto. */
  espelhoH: boolean;
  espelhoV: boolean;
}

export type Elemento = Lugar &
  (
    | { tipo: 'forma'; forma?: Forma; fundo?: Preenchimento; traco?: Traco; texto?: CaixaDeTexto }
    /** `recorte`: fração cortada de cada lado (cima, direita, baixo, esquerda). `cobrir`: recorte que o painel só aproxima. */
    | { tipo: 'imagem'; imagem: string; alt: string; recorte?: [number, number, number, number]; cobrir?: boolean }
    | { tipo: 'tabela'; tabela: TabelaDoSlide }
    /** O que o painel não desenha: fica o lugar, com o nome. */
    | { tipo: 'ausente'; nome: string }
  );

export interface Slide {
  titulo: string;
  fundo?: Preenchimento;
  elementos: Elemento[];
  anotacoes: Bloco[];
  temComentarios: boolean;
}

export interface Apresentacao {
  /** Da página, em px. */
  largura: number;
  altura: number;
  /** Número de cada slide visível (os ocultos fazem salto). */
  slides: number[];
  ocultos: number;
  /** Há slides além do teto. */
  cortada: boolean;
  /** `i`: posição em `slides`. */
  lerSlide(i: number): Promise<Slide>;
  imagem: DocumentoTexto['imagem'];
}

export const MAX_SLIDES = 1000;
/** Teto de elementos por slide. */
export const MAX_ELEMENTOS = 3000;

// Formas prontas -------------------------------------------------------------------------------------------------------

const n = (x: number): string => String(Math.round(x * 100) / 100);
type Ponto = [number, number];
export const poligono = (pontos: Ponto[], fechar = true): string => `M${pontos.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${fechar ? 'Z' : ''}`;

const elipse = (w: number, h: number): string => `M0 ${n(h / 2)}A${n(w / 2)} ${n(h / 2)} 0 0 1 ${n(w)} ${n(h / 2)}A${n(w / 2)} ${n(h / 2)} 0 0 1 0 ${n(h / 2)}Z`;
const arredondado = (w: number, h: number, raio: number): string => {
  const r = entre(raio, 0, Math.min(w, h) / 2);
  const a = `A${n(r)} ${n(r)} 0 0 1`;
  return `M0 ${n(r)}${a} ${n(r)} 0H${n(w - r)}${a} ${n(w)} ${n(r)}V${n(h - r)}${a} ${n(w - r)} ${n(h)}H${n(r)}${a} 0 ${n(h - r)}Z`;
};
/** Vértices sobre a elipse da caixa, a partir do alto; `dentro`: raio dos vértices intermediários (estrela). */
function estrela(w: number, h: number, pontas: number, dentro?: number): string {
  const total = dentro === undefined ? pontas : pontas * 2;
  return poligono(
    Array.from({ length: total }, (_, i): Ponto => {
      const a = (2 * Math.PI * i) / total - Math.PI / 2;
      const r = dentro !== undefined && i % 2 ? dentro : 1;
      return [w / 2 + (w / 2) * r * Math.cos(a), h / 2 + (h / 2) * r * Math.sin(a)];
    }),
  );
}

/**
 * Contorno de uma forma com nome (os do DrawingML, que o LibreOffice também usa). `ajustes`: em 1/100000, na ordem do
 * arquivo; sem eles, os do programa de origem. Forma que não está aqui sai como retângulo.
 */
export function formaPronta(nome: string, w: number, h: number, ajustes: number[] = []): Forma {
  const menor = Math.min(w, h);
  const aj = (i: number, padrao: number): number => entre((Number.isFinite(ajustes[i]) ? ajustes[i]! : padrao) / 100_000, 0, 1);
  const caixa: Forma['caixa'] = [0, 0, w, h];
  const f = (d: string, v = 0, l = 0): Forma => ({ d, caixa, ...(v || l ? { area: [v, l, v, l] } : {}) });
  const aberta = (d: string): Forma => ({ d, caixa, aberta: true });
  const seta = (horizontal: boolean, volta: boolean): Forma => {
    const [c, l] = horizontal ? [w, h] : [h, w];
    const meio = (l * aj(0, 50_000)) / 2;
    const x = c - Math.min(c, menor * aj(1, 50_000));
    const pontos: Ponto[] = [[0, l / 2 - meio], [x, l / 2 - meio], [x, 0], [c, l / 2], [x, l], [x, l / 2 + meio], [0, l / 2 + meio]];
    const sobra = l / 2 - meio;
    return f(poligono(pontos.map(([a, b]): Ponto => (horizontal ? [volta ? w - a : a, b] : [b, volta ? h - a : a]))), horizontal ? sobra : 0, horizontal ? 0 : sobra);
  };
  switch (nome) {
    case 'ellipse':
    case 'flowChartConnector':
    case 'cloud':
      return f(elipse(w, h), h * 0.1464, w * 0.1464);
    case 'smileyFace': {
      const olho = (x: number) => `M${n(w * (x - 0.055))} ${n(h * 0.35)}a${n(w * 0.055)} ${n(h * 0.055)} 0 1 0 ${n(w * 0.11)} 0a${n(w * 0.055)} ${n(h * 0.055)} 0 1 0 ${n(-w * 0.11)} 0Z`;
      return f(`${elipse(w, h)}${olho(0.35)}${olho(0.65)}M${n(w * 0.23)} ${n(h * 0.72)}Q${n(w / 2)} ${n(h * 0.92)} ${n(w * 0.77)} ${n(h * 0.72)}Q${n(w / 2)} ${n(h * 0.86)} ${n(w * 0.23)} ${n(h * 0.72)}Z`, h * 0.1464, w * 0.1464);
    }
    case 'roundRect':
    case 'flowChartAlternateProcess':
    case 'wedgeRoundRectCallout': {
      const r = menor * Math.min(0.5, nome === 'roundRect' ? aj(0, 16_667) : 0.16667);
      return f(arredondado(w, h, r), r * 0.29289, r * 0.29289);
    }
    case 'flowChartTerminator':
      return f(arredondado(w, h, menor / 2));
    case 'triangle':
    case 'flowChartExtract':
      return { ...f(poligono([[w * aj(0, 50_000), 0], [w, h], [0, h]])), area: [h / 2, w / 4, 0, w / 4] };
    case 'flowChartMerge':
      return f(poligono([[0, 0], [w, 0], [w / 2, h]]));
    case 'rtTriangle':
      return f(poligono([[0, 0], [w, h], [0, h]]));
    case 'diamond':
    case 'flowChartDecision':
      return f(poligono([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]), h / 4, w / 4);
    case 'parallelogram':
    case 'flowChartInputOutput': {
      const x = nome === 'parallelogram' ? Math.min(w, menor * aj(0, 25_000)) : w / 5;
      return f(poligono([[x, 0], [w, 0], [w - x, h], [0, h]]), 0, x / 2);
    }
    case 'trapezoid': {
      const x = Math.min(w / 2, menor * aj(0, 25_000));
      return f(poligono([[x, 0], [w - x, 0], [w, h], [0, h]]));
    }
    case 'hexagon':
    case 'flowChartPreparation': {
      const x = nome === 'hexagon' ? Math.min(w / 2, menor * aj(0, 25_000)) : w / 5;
      return f(poligono([[0, h / 2], [x, 0], [w - x, 0], [w, h / 2], [w - x, h], [x, h]]), h * 0.1, x / 2);
    }
    case 'octagon': {
      const x = Math.min(menor / 2, menor * aj(0, 29_289));
      return f(poligono([[0, x], [x, 0], [w - x, 0], [w, x], [w, h - x], [w - x, h], [x, h], [0, h - x]]));
    }
    case 'pentagon':
      return f(estrela(w, h, 5));
    case 'star4':
      return f(estrela(w, h, 4, 0.35));
    case 'star5':
      return f(estrela(w, h, 5, 0.38), h * 0.38, w * 0.31);
    case 'homePlate':
    case 'chevron': {
      const x = Math.min(w, menor * aj(0, 50_000));
      const c = nome === 'chevron';
      return { ...f(poligono([[0, 0], [w - x, 0], [w, h / 2], [w - x, h], [0, h], ...(c ? ([[x, h / 2]] as Ponto[]) : [])])), area: [0, c ? x : x / 2, 0, c ? x : 0] };
    }
    case 'plus': {
      const x = Math.min(menor / 2, menor * aj(0, 25_000));
      return f(poligono([[0, x], [x, x], [x, 0], [w - x, 0], [w - x, x], [w, x], [w, h - x], [w - x, h - x], [w - x, h], [x, h], [x, h - x], [0, h - x]]));
    }
    case 'rightArrow':
      return seta(true, false);
    case 'leftArrow':
      return seta(true, true);
    case 'downArrow':
      return seta(false, false);
    case 'upArrow':
      return seta(false, true);
    case 'leftRightArrow': {
      const meio = (h * aj(0, 50_000)) / 2;
      const x = Math.min(w / 2, menor * aj(1, 50_000));
      return f(poligono([[0, h / 2], [x, 0], [x, h / 2 - meio], [w - x, h / 2 - meio], [w - x, 0], [w, h / 2], [w - x, h], [w - x, h / 2 + meio], [x, h / 2 + meio], [x, h]]));
    }
    case 'can':
    case 'flowChartMagneticDisk': {
      const r = h / 8;
      const a = `A${n(w / 2)} ${n(r)} 0 0`;
      return f(`M0 ${n(r)}${a} 1 ${n(w)} ${n(r)}V${n(h - r)}${a} 1 0 ${n(h - r)}ZM0 ${n(r)}${a} 0 ${n(w)} ${n(r)}${a} 0 0 ${n(r)}Z`);
    }
    case 'line':
    case 'straightConnector1':
      return aberta(`M0 0L${n(w)} ${n(h)}`);
    case 'bentConnector2':
      return aberta(`M0 0H${n(w)}V${n(h)}`);
    case 'bentConnector3':
    case 'bentConnector4':
    case 'bentConnector5': {
      // O joelho pode ficar fora da caixa.
      const x = w * entre((Number.isFinite(ajustes[0]) ? ajustes[0]! : 50_000) / 100_000, -5, 5);
      return aberta(`M0 0H${n(x)}V${n(h)}H${n(w)}`);
    }
    case 'curvedConnector2':
      return aberta(`M0 0Q${n(w)} 0 ${n(w)} ${n(h)}`);
    case 'curvedConnector3':
    case 'curvedConnector4':
    case 'curvedConnector5':
      return aberta(`M0 0C${n(w / 2)} 0 ${n(w / 2)} ${n(h)} ${n(w)} ${n(h)}`);
    case 'leftBracket':
      return aberta(`M${n(w)} 0Q0 0 0 ${n(Math.min(h / 2, w))}V${n(h - Math.min(h / 2, w))}Q0 ${n(h)} ${n(w)} ${n(h)}`);
    case 'rightBracket':
      return aberta(`M0 0Q${n(w)} 0 ${n(w)} ${n(Math.min(h / 2, w))}V${n(h - Math.min(h / 2, w))}Q${n(w)} ${n(h)} 0 ${n(h)}`);
    case 'leftBrace':
    case 'rightBrace': {
      const r = Math.min(h / 4, w / 2);
      const x = (v: number) => n(nome === 'leftBrace' ? v : w - v);
      return aberta(`M${x(w)} 0Q${x(w / 2)} 0 ${x(w / 2)} ${n(r)}V${n(h / 2 - r)}Q${x(w / 2)} ${n(h / 2)} ${x(0)} ${n(h / 2)}Q${x(w / 2)} ${n(h / 2)} ${x(w / 2)} ${n(h / 2 + r)}V${n(h - r)}Q${x(w / 2)} ${n(h)} ${x(w)} ${n(h)}`);
    }
    default:
      return f(poligono([[0, 0], [w, 0], [w, h], [0, h]]));
  }
}

/** Triângulo na ponta de uma linha que chega em (x2, y2) vindo de (x1, y1). */
export function pontaDeSeta(x1: number, y1: number, x2: number, y2: number, traco: number): string {
  const c = Math.hypot(x2 - x1, y2 - y1);
  if (!c) return '';
  const t = Math.min(c, 4 + traco * 3);
  const [ux, uy] = [(x2 - x1) / c, (y2 - y1) / c];
  const [bx, by] = [x2 - ux * t, y2 - uy * t];
  return poligono([[x2, y2], [bx - (uy * t) / 2, by + (ux * t) / 2], [bx + (uy * t) / 2, by - (ux * t) / 2]]);
}

/** Primeiro e último trechos retos de um caminho feito de M, L, H, V, C e Q (é o que `formaPronta` gera para linhas). */
export function pontasDaLinha(d: string, traco: number, inicio: boolean, fim: boolean): string {
  const p: Ponto[] = [];
  for (const [, c, resto] of d.matchAll(/([MLHVCQ])([^MLHVCQZ]*)/g)) {
    const v = (resto!.match(/-?[\d.]+/g) ?? []).map(Number);
    const [x, y] = p.at(-1) ?? [0, 0];
    if (c === 'H') p.push([v[0]!, y]);
    else if (c === 'V') p.push([x, v[0]!]);
    else for (let i = 0; i + 1 < v.length; i += 2) p.push([v[i]!, v[i + 1]!]);
  }
  const s = p.filter((q, i) => !i || q[0] !== p[i - 1]![0] || q[1] !== p[i - 1]![1]);
  if (s.length < 2) return '';
  const [a, b, y, z] = [s[0]!, s[1]!, s.at(-2)!, s.at(-1)!];
  return (inicio ? pontaDeSeta(...b, ...a, traco) : '') + (fim ? pontaDeSeta(...y, ...z, traco) : '');
}

/** As margens do texto somadas à área que a forma deixa para ele, se ainda sobrar lugar. */
export function margensNaForma(m: CaixaDeTexto['margens'], forma: Forma | undefined, l: Lugar): CaixaDeTexto['margens'] {
  if (!forma?.area) return m;
  const { area, caixa } = forma;
  // Num grupo redimensionado, a forma estica junto: a área vem nas medidas do desenho.
  const [ex, ey] = [l.largura / (caixa[2] || 1), l.altura / (caixa[3] || 1)];
  const r = m.map((v, i) => v + area[i]! * (i % 2 ? ex : ey)) as CaixaDeTexto['margens'];
  return r[0] + r[2] < l.altura && r[1] + r[3] < l.largura ? r : m;
}
