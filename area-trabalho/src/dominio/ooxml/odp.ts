/**
 * Leitura de apresentação .odp (OpenDocument, do LibreOffice) para o leitor do painel: só leitura, sem DOM, sem rede, sem
 * biblioteca. Sai a mesma `Apresentacao` do .pptx, com as mesmas regras. O texto de cada forma é lido por `odt.ts`.
 */
import { arvore, filho, type No } from './arvore';
import { ErroArquivo } from './erro';
import { corOdf, lerEstilosOdf, medida, porcento, vezes, type EstilosOdf } from './odf';
import { comTexto, imagemDe, lerBlocos, novoContexto, propsParagrafo, type BaseDoSlide, type Contexto, type PropsParagrafo, type PropsTexto } from './odt';
import type { Pacote } from './pacote';
import { tituloDe } from './pptx';
import {
  formaPronta, margensNaForma, MAX_ELEMENTOS, MAX_SLIDES, poligono, pontaDeSeta, pontasDaLinha,
  type Apresentacao, type CaixaDeTexto, type CelulaDoSlide, type Elemento, type Forma, type Lugar, type Preenchimento, type Slide, type TabelaDoSlide, type Traco,
} from './slides';
import { entre, leitorDeImagens, temConteudo, type Bloco } from './texto';

type Atributos = Record<string, string>;

/** Tudo o que a cadeia de estilos diz num grupo de propriedades, o mais próximo por último. */
function propriedades(nos: No[], grupo: string): Atributos {
  return Object.assign({}, ...nos.map((no) => filho(no, grupo)?.a ?? {})) as Atributos;
}

// Preenchimento e traço ------------------------------------------------------------------------------------------------

function fundoDe(a: Atributos, estilos: EstilosOdf, tem: (n: string) => boolean): Preenchimento | undefined {
  const cor = corOdf(a['fill-color']);
  const opacidade = porcento(a['draw:opacity']);
  const transparencia = opacidade !== undefined && opacidade < 1 ? { opacidade } : {};
  if (opacidade === 0) return undefined;
  switch (a['draw:fill']) {
    case 'none':
      return undefined;
    case 'gradient': {
      const g = estilos.definicao('gradient', a['fill-gradient-name']);
      const [de, ate] = [corOdf(g?.a['start-color']), corOdf(g?.a['end-color'])];
      if (!de || !ate) return cor ? { cor, ...transparencia } : undefined;
      // No ODF, 0 vai de baixo para cima no giro anti-horário, em décimos de grau nos arquivos antigos.
      const v = g!.a.angle ?? '0';
      const graus = /deg$/.test(v) ? parseFloat(v) : (Number(v) || 0) / 10;
      const eixo = g!.a['draw:style'] === 'axial';
      const paradas = eixo ? [{ cor: ate, em: 0 }, { cor: de, em: 0.5 }, { cor: ate, em: 1 }] : [{ cor: de, em: 0 }, { cor: ate, em: 1 }];
      return { cor: de, gradiente: { angulo: (((90 - graus) % 360) + 360) % 360, paradas }, ...transparencia };
    }
    case 'bitmap': {
      const imagem = (estilos.definicao('fill-image', a['fill-image-name'])?.a['xlink:href'] ?? '').replace(/^\.\//, '');
      return tem(imagem) ? { imagem } : undefined;
    }
    case 'hatch':
      return a['fill-hatch-solid'] === 'true' && cor ? { cor, ...transparencia } : undefined;
    default:
      return cor ? { cor, ...transparencia } : undefined;
  }
}

function tracoDe(a: Atributos): Traco | undefined {
  const tipo = a['draw:stroke'] ?? 'none';
  const cor = corOdf(a['stroke-color']);
  if (tipo === 'none' || !cor) return undefined;
  return { cor, largura: entre(medida(a['stroke-width']) || 1, 0.5, 60), ...(tipo === 'dash' ? { tracejado: true } : {}) };
}

// Lugar e forma --------------------------------------------------------------------------------------------------------

function lugarDe(no: No): Lugar {
  const largura = Math.max(0, medida(no.a['svg:width']) ?? 0);
  const altura = Math.max(0, medida(no.a['svg:height']) ?? 0);
  let x = medida(no.a['svg:x']) ?? 0;
  let y = medida(no.a['svg:y']) ?? 0;
  let giro = 0;
  const t = no.a['draw:transform'];
  if (t) {
    const rad = Number(/rotate\s*\(\s*(-?[\d.eE+-]+)\s*\)/.exec(t)?.[1] ?? 0) || 0;
    const m = /translate\s*\(\s*(\S+?)[\s,]+(\S+?)\s*\)/.exec(t);
    // O giro é em torno da origem, no sentido anti-horário, e depois a forma é levada ao lugar; aqui, em torno do centro.
    const [cx, cy] = [x + largura / 2, y + altura / 2];
    x = cx * Math.cos(rad) + cy * Math.sin(rad) + (medida(m?.[1]) ?? 0) - largura / 2;
    y = -cx * Math.sin(rad) + cy * Math.cos(rad) + (medida(m?.[2]) ?? 0) - altura / 2;
    giro = (-rad * 180) / Math.PI;
  }
  const geo = filho(no, 'enhanced-geometry')?.a;
  return { x, y, largura, altura, giro, espelhoH: geo?.['mirror-horizontal'] === 'true', espelhoV: geo?.['mirror-vertical'] === 'true' };
}

/** Nomes próprios do LibreOffice para formas que o DrawingML também tem. */
const NOMES: Record<string, string> = {
  rectangle: 'rect', 'round-rectangle': 'roundRect', ellipse: 'ellipse', 'isosceles-triangle': 'triangle', 'right-triangle': 'rtTriangle', diamond: 'diamond', parallelogram: 'parallelogram', trapezoid: 'trapezoid',
  hexagon: 'hexagon', octagon: 'octagon', pentagon: 'pentagon', star5: 'star5', star4: 'star4', smiley: 'smileyFace', cross: 'plus', can: 'can', 'pentagon-right': 'homePlate', chevron: 'chevron', cloud: 'cloud',
  'right-arrow': 'rightArrow', 'left-arrow': 'leftArrow', 'up-arrow': 'upArrow', 'down-arrow': 'downArrow', 'left-right-arrow': 'leftRightArrow', 'left-bracket': 'leftBracket', 'right-bracket': 'rightBracket',
  'left-brace': 'leftBrace', 'right-brace': 'rightBrace', 'round-rectangular-callout': 'wedgeRoundRectCallout', 'flowchart-process': 'rect', 'flowchart-alternate-process': 'flowChartAlternateProcess',
  'flowchart-decision': 'flowChartDecision', 'flowchart-data': 'flowChartInputOutput', 'flowchart-terminator': 'flowChartTerminator', 'flowchart-connector': 'flowChartConnector', 'flowchart-preparation': 'flowChartPreparation',
  'flowchart-magnetic-disk': 'flowChartMagneticDisk', 'flowchart-extract': 'flowChartExtract', 'flowchart-merge': 'flowChartMerge',
};

/** `viewBox` de `svg:viewBox`, se servir. */
function quadro(v: string | undefined): Forma['caixa'] | undefined {
  const q = (v ?? '').trim().split(/[\s,]+/).map(Number);
  return q.length === 4 && q.every(Number.isFinite) && q[2]! > 0 && q[3]! > 0 ? (q as Forma['caixa']) : undefined;
}
/** Caminho só com letras de comando do SVG e números: é a única coisa que chega à tela. */
const caminhoLimpo = (d: string | undefined): string | undefined => (d && d.length < 500_000 && /^\s*[Mm][MmLlHhVvCcSsQqTtAaZz\d\s,.eE+-]*$/.test(d) ? d : undefined);

function formaPropria(no: No, l: Lugar): Forma {
  const geo = filho(no, 'enhanced-geometry');
  const tipo = (geo?.a['draw:type'] ?? '').replace(/^ooxml-/, '');
  const nome = NOMES[tipo] ?? tipo;
  // Desenho livre: serve se for só de retas e curvas, sem as fórmulas do arquivo.
  const livre = (geo?.a['enhanced-path'] ?? '').replace(/[NFS]/g, ' ').trim();
  const caixa = quadro(geo?.a['svg:viewBox']);
  if (/^(non-primitive|mso-spt0|)$/.test(tipo) && caixa && /^M[MLCZ\d\s.-]*$/.test(livre)) return { d: livre, caixa };
  const ajustes = (geo?.a.modifiers ?? '').trim().split(/\s+/).filter(Boolean).map(Number);
  // Só as formas vindas do PowerPoint medem os ajustes como ele; nas outras vale o padrão.
  return formaPronta(nome, l.largura, l.altura, /^ooxml-/.test(geo?.a['draw:type'] ?? '') ? ajustes : []);
}

/** Linha entre dois pontos: a caixa sai deles. */
function linha(no: No, pagina: { largura: number; altura: number }): { lugar: Lugar; forma: Forma } {
  const [x1, y1, x2, y2] = ['svg:x1', 'svg:y1', 'svg:x2', 'svg:y2'].map((k) => medida(no.a[k]) ?? 0) as [number, number, number, number];
  const reta = { giro: 0, espelhoH: false, espelhoV: false };
  // Conector com curva ou joelho: o caminho vem em centésimos de milímetro da página.
  const d = no.nome === 'connector' && (no.a['draw:type'] ?? 'standard') !== 'line' ? caminhoLimpo(no.a['svg:d']) : undefined;
  if (d) return { lugar: { x: 0, y: 0, ...pagina, ...reta }, forma: { d, caixa: [0, 0, (pagina.largura * 2540) / 96, (pagina.altura * 2540) / 96], aberta: true } };
  const [x, y] = [Math.min(x1, x2), Math.min(y1, y2)];
  const [largura, altura] = [Math.abs(x2 - x1), Math.abs(y2 - y1)];
  return { lugar: { x, y, largura, altura, ...reta }, forma: { d: poligono([[x1 - x, y1 - y], [x2 - x, y2 - y]], false), caixa: [0, 0, largura, altura], aberta: true } };
}

function pontos(no: No, l: Lugar, fechar: boolean): Forma | undefined {
  const ps = (no.a['draw:points'] ?? '').trim().split(/\s+/).map((p) => p.split(',').map(Number) as [number, number]);
  const caixa = quadro(no.a['svg:viewBox']) ?? [0, 0, l.largura, l.altura];
  return ps.length > 1 && ps.every((p) => p.length === 2 && p.every(Number.isFinite)) ? { d: poligono(ps, fechar), caixa, ...(fechar ? {} : { aberta: true }) } : undefined;
}

// Texto ----------------------------------------------------------------------------------------------------------------

const VERTICAL: Record<string, CaixaDeTexto['vertical']> = { top: 'topo', middle: 'meio', bottom: 'base', justify: 'topo' };
const margens = (a: Atributos, padrao: [number, number]): CaixaDeTexto['margens'] => {
  const m = (lado: string, p: number) => entre(medida(a[`padding-${lado}`] ?? a['fo:padding']) ?? p, 0, 1000);
  return [m('top', padrao[0]), m('right', padrao[1]), m('bottom', padrao[0]), m('left', padrao[1])];
};
const semQuebras = (bs: Bloco[]): Bloco[] => bs.filter((b) => b.tipo !== 'quebra');

interface DoSlide {
  ctx: Contexto;
  pagina: { largura: number; altura: number };
  numero: number;
  /** Textos do rodapé e da data, que moram fora da forma. */
  rodape: string;
  data: string;
}

/** A letra e o parágrafo de que o texto da forma parte. `nos`: a cadeia de estilos da forma. */
function baseDe(nos: (nivel: number) => No[], s: DoSlide, titulo: boolean): BaseDoSlide {
  const { estilos } = s.ctx;
  const letras = new Map<number, PropsTexto>();
  const paragrafos = new Map<number, PropsParagrafo>();
  const lembrar = <T>(m: Map<number, T>, n: number, fazer: () => T): T => {
    let v = m.get(n);
    if (v === undefined) m.set(n, (v = fazer()));
    return v;
  };
  // Lista desenhada dentro do estilo da forma.
  const lista = nos(0).reduce<No | undefined>((v, no) => filho(filho(no, 'graphic-properties'), 'list-style') ?? v, undefined);
  return {
    texto: (n) => lembrar(letras, n, () => nos(n).reduce<PropsTexto>((r, no) => comTexto(r, filho(no, 'text-properties'), estilos), {})),
    paragrafo: (n) => lembrar(paragrafos, n, () => Object.assign({}, ...nos(n).map(propsParagrafo)) as PropsParagrafo),
    ...(lista ? { lista } : {}),
    pagina: String(s.numero),
    titulo,
  };
}

const CAMPOS = new Set(['footer', 'date-time', 'header']);
/** O texto do rodapé e da data entra no lugar do campo. */
function comCampos(no: No, s: DoSlide): No {
  if (!no.filhos.length) return no;
  return {
    ...no,
    filhos: no.filhos.map((f) => (CAMPOS.has(f.nome) ? { nome: 'span', a: {}, texto: '', filhos: [{ nome: '#texto', a: {}, filhos: [], texto: f.nome === 'footer' ? s.rodape : f.nome === 'date-time' ? s.data : '' }] } : comCampos(f, s))),
  };
}

function lerTabela(t: No, s: DoSlide, daForma: No[]): TabelaDoSlide {
  const { estilos } = s.ctx;
  const dentro = (no: No, nome: string): No[] => no.filhos.flatMap((f) => (f.nome === nome ? [f] : /^table-(columns|header-columns|column-group|rows|header-rows|row-group)$/.test(f.nome) ? dentro(f, nome) : []));
  const cadeia = (familia: string, nome: string | undefined) => estilos.cadeia(familia, nome).map((e) => e.no);
  const larguras: number[] = [];
  for (const c of dentro(t, 'table-column')) {
    const w = medida(propriedades(cadeia('table-column', c.a['table:style-name']), 'table-column-properties')['column-width']) ?? 0;
    for (let i = vezes(c.a['number-columns-repeated']); i > 0 && larguras.length < 200; i -= 1) larguras.push(w);
  }
  const linhas: TabelaDoSlide['linhas'] = [];
  for (const tr of dentro(t, 'table-row').slice(0, 1000)) {
    const celulas: CelulaDoSlide[] = [];
    for (const tc of tr.filhos) {
      if (tc.nome !== 'table-cell' || celulas.length >= 200) continue;
      const nos = cadeia('table-cell', tc.a['table:style-name'] || tr.a['default-cell-style-name']);
      const g = { ...propriedades(nos, 'table-cell-properties'), ...propriedades(nos, 'graphic-properties') };
      const b = { ...g, ...propriedades(nos, 'paragraph-properties') };
      const fundo = g['draw:fill'] ? fundoDe(g, estilos, s.ctx.tem)?.cor : corOdf(g['background-color']);
      const borda = (lado: string): Traco | undefined => {
        const m = /^(\S+)\s+(\S+)\s+(#[0-9a-f]{6})$/i.exec(b[`border-${lado}`] ?? b['fo:border'] ?? '');
        return m && m[2] !== 'none' && m[2] !== 'hidden' ? { cor: m[3]!.toLowerCase(), largura: entre(medida(m[1]) ?? 1, 0.5, 60) } : undefined;
      };
      celulas.push({
        colunas: Math.min(200, vezes(tc.a['number-columns-spanned'])),
        linhas: Math.min(1000, vezes(tc.a['number-rows-spanned'])),
        ...(fundo ? { fundo } : {}),
        bordas: [borda('top'), borda('right'), borda('bottom'), borda('left')],
        vertical: VERTICAL[g['textarea-vertical-align'] ?? g['vertical-align'] ?? ''] ?? 'topo',
        blocos: semQuebras(lerBlocos(tc, { ...s.ctx, slide: baseDe(() => [...daForma, ...nos], s, false) })),
      });
    }
    linhas.push({ altura: medida(propriedades(cadeia('table-row', tr.a['table:style-name']), 'table-row-properties')['row-height']) ?? 0, celulas });
  }
  return { larguras, linhas };
}

// Slide ----------------------------------------------------------------------------------------------------------------

/** Marcadores de lugar do mestre que são só modelo. */
const MODELOS = new Set(['title', 'outline', 'subtitle', 'text', 'graphic', 'object', 'chart', 'table', 'orgchart', 'page', 'notes', 'handout']);

function lerForma(no: No, s: DoSlide, saida: Elemento[]): void {
  const { ctx } = s;
  const classe = no.a['presentation:class'] ?? '';
  const familia = no.a['presentation:style-name'] ? 'presentation' : 'graphic';
  const nomeDoEstilo = no.a['presentation:style-name'] ?? no.a['draw:style-name'];
  const cadeia = ctx.estilos.cadeia(familia, nomeDoEstilo);
  const padrao = ctx.estilos.padrao('graphic');
  const nos = [...(padrao ? [padrao] : []), ...cadeia.map((e) => e.no)];
  // Cada nível da estrutura de tópicos tem o próprio estilo, "Mestre-outline2", "Mestre-outline3"...
  const raizDosNiveis = classe === 'outline' ? cadeia.find((e) => /-outline1$/.test(e.no.a['style:name'] ?? ''))?.no.a['style:name']!.slice(0, -1) : undefined;
  const doNivel = (n: number): No[] =>
    n && raizDosNiveis ? [...(padrao ? [padrao] : []), ...ctx.estilos.cadeia('presentation', `${raizDosNiveis}${Math.min(9, n + 1)}`).map((e) => e.no), ...cadeia.filter((e) => e.automatico).map((e) => e.no)] : nos;
  const g = propriedades(nos, 'graphic-properties');
  // O estilo de parágrafo da forma vale para todo o texto dela.
  const doTexto = ctx.estilos.cadeia('paragraph', no.a['draw:text-style-name']).map((e) => e.no);
  const slide = baseDe((n) => [...doNivel(n), ...doTexto], s, classe === 'title');

  const ehLinha = no.nome === 'line' || no.nome === 'connector' || no.nome === 'measure';
  const daLinha = ehLinha ? linha(no, s.pagina) : undefined;
  const lugar = daLinha?.lugar ?? lugarDe(no);

  const tabela = filho(no, 'table');
  if (tabela) {
    saida.push({ tipo: 'tabela', ...lugar, tabela: lerTabela(tabela, s, nos) });
    return;
  }
  const caixa = filho(no, 'text-box');
  if (no.nome === 'frame' && !caixa) {
    const imagem = imagemDe(no, ctx);
    const objeto = filho(no, 'object') ?? filho(no, 'object-ole') ?? filho(no, 'plugin');
    // A prévia de um objeto costuma estar num formato que o navegador não mostra.
    if (imagem && (!objeto || /\.(png|jpe?g|gif|bmp|webp)$/i.test(imagem.imagem))) {
      const corte = /rect\(([^)]*)\)/.exec(g['fo:clip'] ?? '')?.[1]?.split(/[\s,]+/).some((v) => (medida(v) ?? 0) > 0.5);
      saida.push({ tipo: 'imagem', ...lugar, imagem: imagem.imagem, alt: imagem.alt, ...(corte ? { cobrir: true } : {}) });
    } else if (objeto) saida.push({ tipo: 'ausente', ...lugar, nome: objeto.nome === 'plugin' ? 'Vídeo ou som' : 'Gráfico ou objeto' });
    return;
  }

  const forma =
    daLinha?.forma ??
    (no.nome === 'custom-shape'
      ? formaPropria(no, lugar)
      : no.nome === 'ellipse' || no.nome === 'circle'
        ? formaPronta('ellipse', lugar.largura, lugar.altura)
        : no.nome === 'polygon' || no.nome === 'polyline'
          ? pontos(no, lugar, no.nome === 'polygon')
          : no.nome === 'path' && caminhoLimpo(no.a['svg:d'])
            ? { d: no.a['svg:d']!, caixa: quadro(no.a['svg:viewBox']) ?? ([0, 0, lugar.largura, lugar.altura] as Forma['caixa']), ...(/z\s*$/i.test(no.a['svg:d']!) ? {} : { aberta: true }) }
            : formaPronta(medida(no.a['corner-radius']) ? 'roundRect' : 'rect', lugar.largura, lugar.altura, medida(no.a['corner-radius']) ? [(medida(no.a['corner-radius'])! / Math.max(1, Math.min(lugar.largura, lugar.altura))) * 100_000] : []));
  const fundo = forma?.aberta ? undefined : fundoDe(g, ctx.estilos, ctx.tem);
  const traco = tracoDe(g);
  if (forma?.aberta && traco) {
    const [inicio, fim] = [!!g['marker-start'], !!g['marker-end']];
    // O caminho do conector está em outra escala, e só a linha reta tem os pontos à mão.
    const pontas = forma.caixa[2] === lugar.largura ? pontasDaLinha(forma.d, traco.largura, inicio, fim) : pontasDoConector(no, forma, traco, inicio, fim, lugar);
    if (pontas) forma.pontas = pontas;
  }

  let texto: CaixaDeTexto | undefined;
  const blocos = semQuebras(lerBlocos(comCampos(caixa ?? { ...no, filhos: no.filhos.filter((f) => f.nome === 'p' || f.nome === 'list' || f.nome === 'h') }, s), { ...ctx, contagens: new Map(), slide }));
  if (blocos[0]?.tipo === 'p') delete blocos[0].antes; // o espaço antes do primeiro parágrafo não conta
  if (temConteudo(blocos)) {
    const colunas = entre(Number(filho(filho(nos.at(-1), 'graphic-properties'), 'columns')?.a['column-count']) || 1, 1, 16);
    const modo = g['loext:writing-mode'] ?? propriedades(nos, 'paragraph-properties')['writing-mode'] ?? g['writing-mode'] ?? '';
    const encolher = g['draw:fit-to-size'] === 'shrink-to-fit' || g['style:shrink-to-fit'] === 'true';
    texto = {
      blocos,
      vertical: VERTICAL[g['textarea-vertical-align'] ?? ''] ?? 'topo',
      margens: margensNaForma(margens(g, [4.8, 9.6]), forma, lugar),
      ...(g['textarea-horizontal-align'] === 'center' ? { centrado: true } : {}),
      ...(g['wrap-option'] === 'no-wrap' && no.nome !== 'frame' ? { semQuebra: true } : {}),
      ...(encolher ? { encolher: true } : {}),
      ...(colunas > 1 ? { colunas } : {}),
      ...(modo.startsWith('bt') ? { deitado: 'sobe' as const } : modo.startsWith('tb') ? { deitado: 'desce' as const } : {}),
    };
  }
  if (!texto && !fundo && !traco) return;
  saida.push({ tipo: 'forma', ...lugar, ...(forma ? { forma } : {}), ...(fundo ? { fundo } : {}), ...(traco ? { traco } : {}), ...(texto ? { texto } : {}) });
}

/** Pontas do conector com joelho: chegam na direção do trecho mais longo entre os dois extremos. */
function pontasDoConector(no: No, forma: Forma, traco: Traco, inicio: boolean, fim: boolean, l: Lugar): string {
  const e = forma.caixa[2] / l.largura;
  const [x1, y1, x2, y2] = ['svg:x1', 'svg:y1', 'svg:x2', 'svg:y2'].map((k) => (medida(no.a[k]) ?? 0) * e) as [number, number, number, number];
  const deitado = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
  const t = (4 + traco.largura * 3) * e;
  const s = (a: number, b: number) => Math.sign(b - a) * t;
  // `pontaDeSeta` limita o tamanho ao do segmento, que aqui já é o da seta.
  const ponta = (xa: number, ya: number, xb: number, yb: number) => pontaDeSeta(deitado ? xb - s(xa, xb) : xb, deitado ? yb : yb - s(ya, yb), xb, yb, t);
  return (inicio ? ponta(x2, y2, x1, y1) : '') + (fim ? ponta(x1, y1, x2, y2) : '');
}

const FORMAS = new Set(['frame', 'custom-shape', 'rect', 'ellipse', 'circle', 'line', 'polyline', 'polygon', 'regular-polygon', 'path', 'connector', 'caption', 'measure']);

function lerElementos(no: No, s: DoSlide, saida: Elemento[], aceita: (f: No) => boolean = () => true): void {
  for (const f of no.filhos) {
    if (saida.length >= MAX_ELEMENTOS) return;
    if (f.nome === 'g' || f.nome === 'a') lerElementos(f, s, saida, aceita);
    else if (FORMAS.has(f.nome) && f.a['presentation:placeholder'] !== 'true' && aceita(f)) lerForma(f, s, saida);
  }
}

export async function lerApresentacaoOdf(pacote: Pacote): Promise<Apresentacao> {
  const { zip, xml } = pacote;
  const { raiz, cortado } = arvore(xml, true);
  const corpo = filho(filho(raiz, 'body'), 'presentation');
  const estilos = await lerEstilosOdf(pacote);
  const daPagina = estilos.daPagina();
  const propsDaPagina = (e: EstilosOdf, no: No | undefined) => propriedades(e.cadeia('drawing-page', no?.a['draw:style-name']).map((x) => x.no), 'drawing-page-properties');

  const paginas = (corpo?.filhos ?? []).filter((f) => f.nome === 'page');
  if (!corpo || !paginas.length) throw new ErroArquivo('A apresentação não tem nenhum slide. Baixe-a pelo SEI para conferir.');
  const slides = paginas.slice(0, MAX_SLIDES).map((no, i) => ({ no, n: i + 1, props: propsDaPagina(estilos, no) })).filter((p) => p.props['presentation:visibility'] !== 'hidden');
  if (!slides.length) throw new ErroArquivo('Todos os slides da apresentação estão ocultos. Baixe-a pelo SEI para ver.');

  const mestreDe = (no: No) => estilos.definicao('master-page', no.a['master-page-name']);
  const medidas = filho(daPagina.definicao('page-layout', mestreDe(slides[0]!.no)?.a['page-layout-name']), 'page-layout-properties')?.a;
  const pagina = { largura: entre(medida(medidas?.['page-width']) ?? 960, 50, 10_000), altura: entre(medida(medidas?.['page-height']) ?? 720, 50, 10_000) };
  const declarado = (tipo: string, nome: string | undefined): string => (nome ? (corpo.filhos.find((f) => f.nome === tipo && f.a['presentation:name'] === nome)?.filhos.map((f) => f.texto).join('') ?? '') : '');
  const imagem = leitorDeImagens(zip);

  return {
    ...pagina,
    slides: slides.map((s) => s.n),
    ocultos: Math.min(paginas.length, MAX_SLIDES) - slides.length,
    cortada: cortado || pacote.cortado || paginas.length > MAX_SLIDES,
    async lerSlide(i): Promise<Slide> {
      const { no, n, props } = slides[i]!;
      const mestre = mestreDe(no);
      const dados = { pagina, numero: n, rodape: declarado('footer-decl', no.a['use-footer-name']), data: declarado('date-time-decl', no.a['use-date-time-name']) };
      const doSlide: DoSlide = { ctx: novoContexto(estilos, zip), ...dados };
      const doMestre: DoSlide = { ctx: novoContexto(daPagina, zip), ...dados };

      const elementos: Elemento[] = [];
      const mostra = (o: string) => props[`presentation:display-${o}`] === 'true';
      if (mestre && props['background-objects-visible'] !== 'false')
        lerElementos(mestre, doMestre, elementos, (f) => {
          const c = f.a['presentation:class'];
          return !c || (!MODELOS.has(c) && mostra(c));
        });
      const dosModelos = elementos.length;
      lerElementos(no, doSlide, elementos);

      const fundo = (a: Atributos, e: EstilosOdf) => (a['draw:fill'] ? { f: fundoDe(a, e, (x) => zip.tem(x)) } : undefined);
      const nomeDoMestre = mestre?.a['style:name'];
      const escolhido =
        fundo(props, estilos) ??
        (props['background-visible'] === 'false' ? undefined : (fundo(propsDaPagina(daPagina, mestre), daPagina) ?? fundo(propriedades(daPagina.cadeia('presentation', `${nomeDoMestre}-background`).map((x) => x.no), 'graphic-properties'), daPagina)));

      const notas = filho(no, 'notes')?.filhos.find((f) => f.a['presentation:class'] === 'notes' && f.a['presentation:placeholder'] !== 'true');
      const anotacoes = notas ? semQuebras(lerBlocos(filho(notas, 'text-box') ?? notas, novoContexto(estilos, zip))) : [];
      return {
        titulo: tituloDe(elementos.slice(dosModelos)),
        ...(escolhido?.f ? { fundo: escolhido.f } : {}),
        elementos,
        anotacoes: temConteudo(anotacoes) ? anotacoes : [],
        temComentarios: doSlide.ctx.marcas.comentarios || no.filhos.some((f) => f.nome === 'annotation'),
      };
    },
    imagem,
  };
}
