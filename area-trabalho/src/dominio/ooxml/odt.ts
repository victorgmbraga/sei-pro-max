/**
 * Leitura de documento .odt (OpenDocument, do LibreOffice) para o leitor do painel: só leitura, sem DOM, sem rede, sem
 * biblioteca. Sai o mesmo `DocumentoTexto` do .docx, com as mesmas regras: texto corrido (não a paginação do programa),
 * alterações controladas como aceitas, comentário só avisado, e nada do arquivo vira HTML, link ou script.
 */
import { achar, arvore, filho, TEXTO, type No } from './arvore';
import { ErroArquivo } from './erro';
import { corOdf, espacos, fundoOdf, juntarBrancos, lerEstilosOdf, medida, negritoOdf, porcento, vezes, type EstiloOdf, type EstilosOdf } from './odf';
import type { Pacote } from './pacote';
import type { Zip } from './zip';
import { acrescentar, contador, entre, leitorDeImagens, marcaDeLista, temConteudo, type AlinhamentoTexto, type Bloco, type CelulaTexto, type DocumentoTexto, type EstiloTexto, type Imagem, type Paragrafo, type TabelaTexto } from './texto';

// Propriedades ---------------------------------------------------------------------------------------------------------

export type PropsTexto = EstiloTexto & { oculto?: boolean };
export type PropsParagrafo = Pick<Paragrafo, 'alinhar' | 'esquerda' | 'direita' | 'primeira' | 'antes' | 'depois' | 'entrelinha' | 'fundo'>;

const TAMANHO_PADRAO = 16;
const tamanhoValido = (px: number): number => Math.round(entre(px, 6, 128) * 10) / 10;

function fonteDe(a: Record<string, string>, estilos: EstilosOdf): string | undefined {
  const familia = estilos.definicao('font-face', a['font-name'])?.a['font-family'] ?? a['fo:font-family'] ?? a['font-name'] ?? '';
  const nome = familia.split(',')[0]!.trim().replace(/^['"]|['"]$/g, '');
  return /^[\p{L}\d -]{1,60}$/u.test(nome) ? nome : undefined;
}

/** `base` com o que `tp` (`style:text-properties`) diz por cima. */
export function comTexto(base: PropsTexto, tp: No | undefined, estilos: EstilosOdf): PropsTexto {
  if (!tp) return base;
  const r: PropsTexto = { ...base };
  const { a } = tp;
  if (a['font-weight']) r.negrito = negritoOdf(a['font-weight']);
  if (a['font-style']) r.italico = a['font-style'] !== 'normal';
  if (a['text-underline-style']) r.sublinhado = a['text-underline-style'] !== 'none';
  const riscado = a['text-line-through-style'] ?? a['text-line-through-type'];
  if (riscado) r.riscado = riscado !== 'none';
  if (a['text-transform'] || a['font-variant']) r.maiusculas = a['text-transform'] === 'uppercase' || a['font-variant'] === 'small-caps';
  if (a['text:display']) r.oculto = a['text:display'] === 'none';
  if (a['use-window-font-color'] === 'true') r.cor = undefined;
  else if (a['fo:color']) r.cor = corOdf(a['fo:color']);
  if (a['background-color']) r.realce = fundoOdf(a['background-color']);
  if (a['font-size']) {
    const parte = porcento(a['font-size']);
    const px = parte === undefined ? medida(a['font-size']) : (base.tamanho ?? TAMANHO_PADRAO) * parte;
    if (px) r.tamanho = tamanhoValido(px);
  }
  if (a['font-name'] || a['fo:font-family']) r.fonte = fonteDe(a, estilos) ?? r.fonte;
  if (a['text-position']) {
    const p = a['text-position'].trim().split(/\s+/)[0]!;
    const altura = parseFloat(p);
    r.posicao = p === 'super' || altura > 0 ? 'sup' : p === 'sub' || altura < 0 ? 'sub' : undefined;
  }
  return r;
}

const ALINHAR: Record<string, AlinhamentoTexto> = { start: 'esquerda', left: 'esquerda', center: 'centro', end: 'direita', right: 'direita', justify: 'justificado' };

function recuos(a: Record<string, string> | undefined): PropsParagrafo {
  const r: PropsParagrafo = {};
  const esquerda = medida(a?.['margin-left'] ?? a?.['fo:margin']);
  const direita = medida(a?.['margin-right'] ?? a?.['fo:margin']);
  const primeira = medida(a?.['text-indent']);
  if (esquerda !== undefined) r.esquerda = entre(esquerda, 0, 600);
  if (direita !== undefined) r.direita = entre(direita, 0, 600);
  if (primeira !== undefined) r.primeira = entre(primeira, -300, 300);
  return r;
}

export function propsParagrafo(no: No | undefined): PropsParagrafo {
  const a = filho(no, 'paragraph-properties')?.a;
  if (!a) return {};
  const r = recuos(a);
  if (ALINHAR[a['text-align'] ?? '']) r.alinhar = ALINHAR[a['text-align']!];
  const antes = medida(a['margin-top'] ?? a['fo:margin']);
  const depois = medida(a['margin-bottom'] ?? a['fo:margin']);
  if (antes !== undefined) r.antes = entre(antes, 0, 120);
  if (depois !== undefined) r.depois = entre(depois, 0, 120);
  const entrelinha = porcento(a['line-height']);
  if (entrelinha) r.entrelinha = entre(entrelinha, 0.8, 3);
  if (a['background-color']) r.fundo = fundoOdf(a['background-color']);
  return r;
}

interface EstiloParagrafo {
  p: PropsParagrafo;
  /** O que vale mais que o recuo da lista: dito pelo estilo que traz a lista, pelos que herdam dele ou à mão. */
  sobreLista: PropsParagrafo;
  r: PropsTexto;
  /** Estilo de lista. Vazio: o estilo dispensa a numeração de título. */
  lista?: string;
  titulo?: number;
  quebraAntes: boolean;
  quebraDepois: boolean;
}

function estiloDeParagrafo(estilos: EstilosOdf): (nome: string | undefined) => EstiloParagrafo {
  const prontos = new Map<string, EstiloParagrafo>();
  return (nome = '') => {
    let e = prontos.get(nome);
    if (e) return e;
    e = { p: {}, sobreLista: {}, r: {}, quebraAntes: false, quebraDepois: false };
    let aposLista = false;
    for (const { no, automatico } of estilos.cadeia('paragraph', nome)) {
      const p = propsParagrafo(no);
      const lista = no.a['list-style-name'];
      if (lista !== undefined) {
        e.lista = lista;
        e.sobreLista = {};
        aposLista = true;
      }
      Object.assign(e.p, p);
      if (aposLista || automatico) Object.assign(e.sobreLista, p);
      e.r = comTexto(e.r, filho(no, 'text-properties'), estilos);
      // Nem todo arquivo diz o nível; o nome interno dos títulos é o mesmo em qualquer idioma.
      const nivel = Number(no.a['default-outline-level'] || /^Heading(?:_20_| )([1-9])$/.exec(no.a['style:name'] ?? '')?.[1] || 0);
      if (nivel >= 1) e.titulo = Math.min(9, nivel);
      const a = filho(no, 'paragraph-properties')?.a;
      if (a?.['break-before']) e.quebraAntes = a['break-before'] === 'page';
      if (a?.['break-after']) e.quebraDepois = a['break-after'] === 'page';
      if (no.a['master-page-name']) e.quebraAntes = true;
    }
    prontos.set(nome, e);
    return e;
  };
}

// Listas ---------------------------------------------------------------------------------------------------------------

interface Nivel {
  /** `undefined`: marcador, não número. */
  formato?: string;
  marca: string;
  /** "%1%.%2%)", nas versões novas do LibreOffice. */
  molde: string;
  prefixo: string;
  sufixo: string;
  /** Quantos níveis aparecem no número ("1.2.3" = 3). */
  mostrar: number;
  inicio: number;
  recuo: PropsParagrafo;
  /** Modo antigo: o recuo da lista soma ao do parágrafo, em vez de tomar o lugar dele. */
  soma?: boolean;
  /** Do marcador: fração da letra do parágrafo e cor. */
  tamanho?: number;
  cor?: string;
}

const FORMATOS: Record<string, string> = { '1': 'decimal', a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman', I: 'upperRoman', '': 'none' };
const MAX_NIVEL = 9;

const doMarcador = (a: Record<string, string> | undefined): Pick<Nivel, 'tamanho' | 'cor'> => {
  const tamanho = porcento(a?.['font-size']);
  const cor = a?.['use-window-font-color'] === 'true' ? undefined : corOdf(a?.['fo:color']);
  return { ...(tamanho ? { tamanho } : {}), ...(cor ? { cor } : {}) };
};

/** Serve para `text:list-style` e para `text:outline-style` (numeração dos títulos). */
export function lerNiveis(no: No | undefined): Map<number, Nivel> {
  const r = new Map<number, Nivel>();
  for (const f of no?.filhos ?? []) {
    if (!/^(list-level-style-(number|bullet|image)|outline-level-style)$/.test(f.nome)) continue;
    const props = filho(f, 'list-level-properties');
    const rotulo = filho(props, 'list-level-label-alignment');
    let recuo = recuos(rotulo?.a);
    if (!rotulo && props) {
      // Modo antigo: espaço antes do número e largura mínima dele.
      const largura = medida(props.a['min-label-width']) ?? 0;
      recuo = { esquerda: entre((medida(props.a['space-before']) ?? 0) + largura, 0, 600), primeira: -entre(largura, 0, 300) };
    }
    const numerado = f.nome === 'list-level-style-number' || f.nome === 'outline-level-style';
    const molde = f.a['num-list-format'] ?? '';
    r.set(vezes(f.a.level) - 1, {
      ...(numerado ? { formato: FORMATOS[f.a['num-format'] ?? ''] ?? 'decimal' } : {}),
      marca: marcaDeLista(f.a['bullet-char'] ?? ''),
      molde: /%\d+%/.test(molde) ? molde : '',
      prefixo: f.a['num-prefix'] ?? '',
      sufixo: f.a['num-suffix'] ?? '',
      mostrar: vezes(f.a['display-levels']),
      inicio: f.a['start-value'] === undefined ? 1 : Number(f.a['start-value']) || 0,
      recuo,
      ...(!rotulo && props ? { soma: true } : {}),
      ...doMarcador(filho(f, 'text-properties')?.a),
    });
  }
  return r;
}

type Contagem = Array<number | undefined>;

function marcador(niveis: Map<number, Nivel>, nivel: number, c: Contagem, inicio: number | undefined): string {
  const def = niveis.get(nivel);
  if (!def) return '';
  c[nivel] = inicio ?? (c[nivel] === undefined ? def.inicio : c[nivel]! + 1);
  c.length = nivel + 1;
  if (def.formato === undefined) {
    c.length = nivel;
    return def.marca;
  }
  if (def.formato === 'none') return def.prefixo + def.sufixo;
  const numero = (i: number): string => {
    const l = niveis.get(i);
    return l?.formato === undefined ? '' : contador(c[i] ?? (c[i] = l.inicio), l.formato);
  };
  if (def.molde) return def.molde.replace(/%(\d+)%/g, (_, n: string) => numero(Number(n) - 1));
  const partes: string[] = [];
  for (let i = Math.max(0, nivel - def.mostrar + 1); i <= nivel; i += 1) partes.push(numero(i));
  return def.prefixo + partes.filter(Boolean).join('.') + def.sufixo;
}

/** A lista em que o parágrafo está. */
interface NaLista {
  estilo?: string;
  nivel: number;
  contagem: Contagem;
  /** Só o primeiro parágrafo do item leva o marcador. */
  marcar: boolean;
  inicio?: number;
}

// Corpo ----------------------------------------------------------------------------------------------------------------

/** No slide, a letra e o parágrafo partem da forma, e cada parágrafo diz a própria letra. */
export interface BaseDoSlide {
  texto: (nivel: number) => PropsTexto;
  paragrafo: (nivel: number) => PropsParagrafo;
  /** Lista que a forma traz, para quando `text:list` não diz qual. */
  lista?: No;
  pagina: string;
  titulo: boolean;
}

export interface Contexto {
  estilos: EstilosOdf;
  paragrafo: (nome: string | undefined) => EstiloParagrafo;
  niveis: (nome: string) => Map<number, Nivel>;
  tem: (imagem: string) => boolean;
  /** Última contagem de cada estilo de lista e de cada lista com identificador, para as que continuam outra. */
  contagens: Map<string, Contagem>;
  titulos: Contagem;
  /** `null`: dentro da própria nota, ou no cabeçalho. */
  notas: DocumentoTexto['notas'] | null;
  marcas: { alteracoes: boolean; comentarios: boolean };
  slide?: BaseDoSlide;
}

/** Elementos que não são texto do documento. */
const IGNORAR = new Set([
  TEXTO, 'tracked-changes', 'forms', 'sequence-decls', 'variable-decls', 'user-field-decls', 'dde-connection-decls', 'alphabetical-index-auto-mark-file', 'number', 'script', 'event-listeners', 'title', 'desc',
  'hidden-text', 'ruby-text', 'note-citation', 'control', 'object', 'object-ole', 'image-map', 'contour-polygon', 'contour-path', 'glue-point', 'enhanced-geometry', 'soft-page-break', 'bibliography-configuration',
]);
const DESENHOS = new Set(['frame', 'custom-shape', 'g', 'a', 'rect', 'ellipse', 'circle', 'line', 'polyline', 'polygon', 'regular-polygon', 'path', 'connector', 'caption', 'measure']);
/** `text:a` (link) e `draw:a` (desenho com link) têm o mesmo nome sem prefixo: só o segundo tem desenho dentro. */
const ehDesenho = (no: No): boolean => DESENHOS.has(no.nome) && (no.nome !== 'a' || no.filhos.some((f) => f.nome === 'frame'));
const escondido = (no: No): boolean => no.a['text:display'] === 'none';

export function imagemDe(frame: No, ctx: Contexto): Imagem | null {
  // Várias versões da mesma imagem (o SVG e o PNG dele): fica a primeira que o navegador mostra. Imagem que está fora do
  // arquivo não entra: buscá-la seria uma requisição para fora.
  const partes = frame.filhos.filter((f) => f.nome === 'image').map((f) => (f.a['xlink:href'] ?? '').replace(/^\.\//, '')).filter(ctx.tem);
  const imagem = partes.find((p) => /\.(png|jpe?g|gif|bmp|webp)$/i.test(p)) ?? partes[0];
  if (!imagem) return null;
  const lado = (v: string | undefined) => Math.round(entre(medida(v) ?? 0, 0, 4000));
  const textoDe = (nome: string) => filho(frame, nome)?.filhos.map((f) => f.texto).join('').trim();
  return { imagem, largura: lado(frame.a['svg:width']), altura: lado(frame.a['svg:height']), alt: textoDe('desc') || textoDe('title') || '' };
}

/** Imagens vão na linha; caixas de texto e formas com texto, depois do parágrafo. */
function lerDesenho(no: No, ctx: Contexto, itens: Paragrafo['itens'], depois: Bloco[]): void {
  if (no.nome === 'g' || no.nome === 'a') {
    for (const f of no.filhos) if (DESENHOS.has(f.nome)) lerDesenho(f, ctx, itens, depois);
    return;
  }
  const caixa = no.nome === 'frame' ? filho(no, 'text-box') : no;
  if (caixa) {
    const blocos = lerBlocos(caixa, ctx);
    if (temConteudo(blocos)) depois.push({ tipo: 'caixa', blocos });
    return;
  }
  const imagem = imagemDe(no, ctx);
  if (imagem) itens.push(imagem);
}

function lerParagrafo(p: No, ctx: Contexto, lista?: NaLista): Bloco[] {
  const estilo = ctx.paragrafo(p.a['text:style-name']);
  const { slide } = ctx;
  const titulo = slide ? (slide.titulo ? 1 : undefined) : p.nome === 'h' ? Math.min(MAX_NIVEL, vezes(p.a['outline-level'])) : estilo.titulo;

  let marca = '';
  let recuo: PropsParagrafo = {};
  let def: Nivel | undefined;
  if (lista) {
    const nome = lista.estilo || estilo.lista;
    if (nome || slide?.lista) {
      const niveis = nome ? ctx.niveis(nome) : lerNiveis(slide!.lista);
      def = niveis.get(lista.nivel);
      recuo = niveis.get(lista.nivel)?.recuo ?? {};
      if (lista.marcar) marca = marcador(niveis, lista.nivel, lista.contagem, lista.inicio);
      // Sem número, o deslocamento da primeira linha (o lugar dele) não existe.
      else recuo = { ...recuo, primeira: 0 };
    }
  } else if (!slide && p.nome === 'h' && estilo.lista !== '' && p.a['is-list-header'] !== 'true') {
    const nome = estilo.lista || 'Outline';
    const niveis = ctx.niveis(nome);
    def = niveis.get(titulo! - 1);
    if (def) {
      recuo = def.recuo;
      const inicio = p.a['restart-numbering'] === 'true' ? (p.a['start-value'] === undefined ? def.inicio : Number(p.a['start-value']) || 0) : undefined;
      marca = marcador(niveis, titulo! - 1, ctx.titulos, inicio);
    }
  }
  const doSlide = slide?.paragrafo(lista?.nivel ?? 0);
  const visual: PropsParagrafo = { ...(doSlide ?? propsParagrafo(ctx.estilos.padrao('paragraph'))), ...estilo.p, ...(def?.soma ? {} : recuo), ...estilo.sobreLista };
  if (def?.soma) {
    visual.esquerda = entre((visual.esquerda ?? 0) + (recuo.esquerda ?? 0), 0, 600);
    visual.primeira = entre((visual.primeira ?? 0) + (recuo.primeira ?? 0), -300, 300);
  }

  const itens: Paragrafo['itens'] = [];
  const depois: Bloco[] = [];
  let aposEspaco = true;
  const escrever = (texto: string, e: PropsTexto, dica?: string) => {
    if (!texto || e.oculto) return;
    const { oculto: _o, ...limpo } = e;
    acrescentar(itens, { ...limpo, texto, ...(dica ? { dica } : {}) });
    aposEspaco = false;
  };
  const trechoDe = (e: PropsTexto, nome: string | undefined): PropsTexto => ctx.estilos.cadeia('text', nome).reduce((r, { no }: EstiloOdf) => comTexto(r, filho(no, 'text-properties'), ctx.estilos), e);
  const emLinha = (no: No, e: PropsTexto, dica?: string) => {
    for (const f of no.filhos) {
      switch (f.nome) {
        case TEXTO: {
          const t = juntarBrancos(f.texto, aposEspaco);
          if (!t || e.oculto) break;
          escrever(t, e, dica);
          aposEspaco = t.endsWith(' ');
          break;
        }
        case 's': escrever(espacos(f.a.c), e, dica); break;
        case 'tab': escrever('\t', e, dica); break;
        case 'line-break':
          escrever('\n', e, dica);
          aposEspaco = true;
          break;
        case 'span': emLinha(f, trechoDe(e, f.a['text:style-name']), dica); break;
        // O painel não pagina: o número guardado estaria errado.
        case 'page-number':
        case 'page-count': escrever((f.nome === 'page-number' && slide?.pagina) || '…', e, dica); break;
        case 'note': {
          const corpo = filho(f, 'note-body');
          if (!ctx.notas || !corpo) break;
          const nota: DocumentoTexto['notas'][number] = { n: ctx.notas.length + 1, blocos: [] };
          ctx.notas.push(nota);
          nota.blocos = lerBlocos(corpo, { ...ctx, notas: null });
          escrever(String(nota.n), { ...e, posicao: 'sup' });
          break;
        }
        case 'annotation': ctx.marcas.comentarios = true; break;
        case 'change':
        case 'change-start': ctx.marcas.alteracoes = true; break;
        default:
          if (ehDesenho(f)) {
            const antes = itens.length;
            lerDesenho(f, ctx, itens, depois);
            if (itens.length > antes) aposEspaco = false;
          } else if (f.nome === 'a') emLinha(f, trechoDe(e, f.a['text:style-name'] || 'Internet_20_link'), f.a['xlink:href'] || dica);
          else if (!IGNORAR.has(f.nome) && !escondido(f)) emLinha(f, e, dica);
      }
    }
  };
  const daForma = slide?.texto(lista?.nivel ?? 0);
  emLinha(p, daForma ? ctx.estilos.cadeia('paragraph', p.a['text:style-name']).reduce((r, { no }) => comTexto(r, filho(no, 'text-properties'), ctx.estilos), daForma) : estilo.r);

  const bloco: Paragrafo = { tipo: 'p', ...visual, ...(titulo ? { titulo } : {}), ...(marca ? { marcador: marca } : {}), itens };
  if (slide && daForma) {
    const { oculto: _o, posicao: _p, realce: _r, sublinhado: _s, riscado: _t, ...letra } = { ...daForma, ...estilo.r };
    const primeiro = itens.find((i) => 'texto' in i && i.texto.trim());
    bloco.estilo = { ...letra, ...(primeiro && 'texto' in primeiro ? { tamanho: primeiro.tamanho, cor: primeiro.cor, fonte: primeiro.fonte } : {}) };
    if (marca && (def?.tamanho || def?.cor)) bloco.estiloMarcador = { ...(def.cor ? { cor: def.cor } : {}), ...(def.tamanho && bloco.estilo.tamanho ? { tamanho: tamanhoValido(bloco.estilo.tamanho * def.tamanho) } : {}) };
    // Marcador sem texto não aparece no slide.
    if (!itens.length) delete bloco.marcador;
  }
  const quebra = { tipo: 'quebra' } as const;
  // Parágrafo que só existe para segurar a caixa de texto: sem linha em branco.
  const soSuporte = !itens.length && !marca && depois.length > 0;
  return [...(estilo.quebraAntes ? [quebra] : []), ...(soSuporte ? [] : [bloco]), ...depois, ...(estilo.quebraDepois ? [quebra] : [])];
}

function lerLista(no: No, ctx: Contexto, blocos: Bloco[], pai?: NaLista): void {
  const estilo = no.a['text:style-name'] || pai?.estilo;
  const nivel = pai ? Math.min(MAX_NIVEL, pai.nivel + 1) : 0;
  let contagem = pai?.contagem;
  if (!contagem) {
    const seguida = no.a['continue-list'] ? ctx.contagens.get(`#${no.a['continue-list']}`) : no.a['continue-numbering'] === 'true' ? ctx.contagens.get(estilo ?? '') : undefined;
    // No Impress a contagem segue na mesma caixa, ainda que cada parágrafo venha numa lista separada.
    contagem = seguida ?? (ctx.slide && ctx.contagens.get('#caixa')) ?? (estilo === 'Outline' ? ctx.titulos : []);
  }
  ctx.contagens.set(estilo ?? '', contagem);
  if (ctx.slide) ctx.contagens.set('#caixa', contagem);
  if (no.a['xml:id']) ctx.contagens.set(`#${no.a['xml:id']}`, contagem);
  for (const item of no.filhos) {
    if (item.nome !== 'list-item' && item.nome !== 'list-header') continue;
    const l: NaLista = { ...(estilo ? { estilo } : {}), nivel, contagem, marcar: item.nome === 'list-item', ...(item.a['start-value'] === undefined ? {} : { inicio: Number(item.a['start-value']) || 0 }) };
    for (const f of item.filhos) {
      if (f.nome === 'list') lerLista(f, ctx, blocos, l);
      else if (f.nome === 'p' || f.nome === 'h') {
        for (const b of lerParagrafo(f, ctx, l)) blocos.push(b);
        l.marcar = false;
      } else lerBloco(f, ctx, blocos);
    }
  }
}

const MAX_COLUNAS_TABELA = 60;
const MAX_REPETICOES = 200;

function lerTabela(t: No, ctx: Contexto): TabelaTexto {
  const { estilos } = ctx;
  const atributo = (familia: string, nome: string | undefined, grupo: string, chave: string): string | undefined =>
    estilos.cadeia(familia, nome).reduce<string | undefined>((v, e) => filho(e.no, grupo)?.a[chave] ?? v, undefined);
  const dentro = (no: No, nome: string, grupos: RegExp): No[] => no.filhos.flatMap((f) => (f.nome === nome ? [f] : grupos.test(f.nome) ? dentro(f, nome, grupos) : []));

  const grade: number[] = [];
  for (const c of dentro(t, 'table-column', /^table-(columns|header-columns|column-group)$/)) {
    const nome = c.a['table:style-name'];
    const largura = medida(atributo('table-column', nome, 'table-column-properties', 'column-width')) ?? (parseFloat(atributo('table-column', nome, 'table-column-properties', 'rel-column-width') ?? '') || 0);
    for (let i = vezes(c.a['number-columns-repeated']); i > 0 && grade.length < MAX_COLUNAS_TABELA; i -= 1) grade.push(largura);
  }
  const soma = grade.every((g) => g > 0) ? grade.reduce((s, g) => s + g, 0) : 0;

  let bordas = false;
  const fundoDaTabela = fundoOdf(atributo('table', t.a['table:style-name'], 'table-properties', 'background-color'));
  const linhas: CelulaTexto[][] = [];
  for (const tr of dentro(t, 'table-row', /^table-(rows|header-rows|row-group)$/)) {
    const fundoDaLinha = fundoOdf(atributo('table-row', tr.a['table:style-name'], 'table-row-properties', 'background-color')) ?? fundoDaTabela;
    const linha: CelulaTexto[] = [];
    for (const tc of tr.filhos) {
      if (tc.nome !== 'table-cell') continue; // as cobertas por mescla já estão contadas em quem as cobre
      const nome = tc.a['table:style-name'] || tr.a['default-cell-style-name'];
      for (const lado of ['border', 'border-top', 'border-bottom', 'border-left', 'border-right']) {
        const b = atributo('table-cell', nome, 'table-cell-properties', `fo:${lado}`);
        if (b && b !== 'none' && !/(^|\s)(none|hidden)(\s|$)/.test(b)) bordas = true;
      }
      const fundo = fundoOdf(atributo('table-cell', nome, 'table-cell-properties', 'background-color')) ?? fundoDaLinha;
      const celula: CelulaTexto = { colunas: Math.min(MAX_COLUNAS_TABELA, vezes(tc.a['number-columns-spanned'])), linhas: Math.min(1000, vezes(tc.a['number-rows-spanned'])), ...(fundo ? { fundo } : {}), blocos: lerBlocos(tc, ctx) };
      for (let i = vezes(tc.a['number-columns-repeated']); i > 0 && linha.length < MAX_COLUNAS_TABELA; i -= 1) linha.push(celula);
    }
    for (let i = Math.min(MAX_REPETICOES, vezes(tr.a['number-rows-repeated'])); i > 0; i -= 1) linhas.push(linha);
  }
  return { tipo: 'tabela', bordas, larguras: soma > 0 ? grade.map((g) => g / soma) : [], linhas };
}

function lerBloco(f: No, ctx: Contexto, blocos: Bloco[]): void {
  // `*-source`: o modelo com que o índice foi gerado, não o índice.
  if (IGNORAR.has(f.nome) || f.nome.endsWith('-source') || escondido(f)) return;
  if (f.nome === 'p' || f.nome === 'h') {
    ctx.contagens.delete('#caixa');
    for (const b of lerParagrafo(f, ctx)) blocos.push(b);
  } else if (f.nome === 'list') lerLista(f, ctx, blocos);
  else if (f.nome === 'table') {
    const estilo = ctx.estilos.cadeia('table', f.a['table:style-name']);
    if (estilo.some((e) => e.no.a['master-page-name'] || filho(e.no, 'table-properties')?.a['break-before'] === 'page')) blocos.push({ tipo: 'quebra' });
    blocos.push(lerTabela(f, ctx));
  } else if (f.nome === 'annotation') ctx.marcas.comentarios = true;
  else if (ehDesenho(f)) {
    // Preso à página, não a um parágrafo.
    const itens: Paragrafo['itens'] = [];
    const depois: Bloco[] = [];
    lerDesenho(f, ctx, itens, depois);
    if (itens.length) blocos.push({ tipo: 'p', itens });
    blocos.push(...depois);
  } else for (const x of f.filhos) lerBloco(x, ctx, blocos);
}

export function lerBlocos(no: No, ctx: Contexto): Bloco[] {
  const blocos: Bloco[] = [];
  for (const f of no.filhos) lerBloco(f, ctx, blocos);
  return blocos;
}

export function novoContexto(estilos: EstilosOdf, zip: Zip): Contexto {
  const prontos = new Map<string, Map<number, Nivel>>();
  return {
    estilos,
    paragrafo: estiloDeParagrafo(estilos),
    niveis(nome) {
      let n = prontos.get(nome);
      if (!n) prontos.set(nome, (n = lerNiveis(estilos.definicao('list-style', nome) ?? estilos.definicao('outline-style', nome))));
      return n;
    },
    tem: (imagem) => zip.tem(imagem),
    contagens: new Map(),
    titulos: [],
    notas: null,
    marcas: { alteracoes: false, comentarios: false },
  };
}

export async function lerDocumentoOdf(pacote: Pacote): Promise<DocumentoTexto> {
  const { zip, xml } = pacote;
  const { raiz, cortado } = arvore(xml, true);
  const corpo = filho(filho(raiz, 'body'), 'text');
  if (!corpo) throw new ErroArquivo('O documento está incompleto ou corrompido. Baixe-o pelo SEI para conferir.');
  const estilos = await lerEstilosOdf(pacote);

  const contextoCom = (e: EstilosOdf) => novoContexto(e, zip);
  const notas: DocumentoTexto['notas'] = [];
  const ctx: Contexto = { ...contextoCom(estilos), notas };
  const blocos = lerBlocos(corpo, ctx);
  // A primeira página não é uma quebra.
  while (blocos[0]?.tipo === 'quebra') blocos.shift();

  // Página do começo do documento: medidas, cabeçalho e rodapé (o timbre do órgão costuma estar ali).
  const primeiro = achar({ ...corpo, filhos: corpo.filhos.filter((f) => !IGNORAR.has(f.nome)) }, ['p', 'h', 'table'])[0];
  const mestre = estilos.cadeia(primeiro?.nome === 'table' ? 'table' : 'paragraph', primeiro?.a[primeiro.nome === 'table' ? 'table:style-name' : 'text:style-name']).reduce((v, e) => e.no.a['master-page-name'] || v, 'Standard');
  const pagina = estilos.definicao('master-page', mestre) ?? filho(filho(estilos.raiz, 'master-styles'), 'master-page');
  const daPagina = estilos.daPagina();
  const ctxPagina: Contexto = { ...contextoCom(daPagina), marcas: ctx.marcas };
  const ponta = (nome: 'header' | 'footer'): Bloco[] => {
    for (const n of [filho(pagina, `${nome}-first`), filho(pagina, nome)]) {
      if (!n || n.a['style:display'] === 'false') continue;
      const b = lerBlocos(n, ctxPagina).filter((x) => x.tipo !== 'quebra');
      if (temConteudo(b)) return b;
    }
    return [];
  };
  const cabecalho = ponta('header');
  const rodape = ponta('footer');
  const medidas = filho(daPagina.definicao('page-layout', pagina?.a['page-layout-name']), 'page-layout-properties')?.a;

  const { oculto: _o, ...base } = comTexto({}, filho(estilos.padrao('paragraph'), 'text-properties'), estilos);
  return {
    largura: entre(medida(medidas?.['page-width']) ?? 794, 400, 1600),
    margem: entre(medida(medidas?.['margin-left'] ?? medidas?.['fo:margin']) ?? 96, 0, 200),
    base,
    cabecalho,
    blocos,
    notas,
    rodape,
    cortado: cortado || pacote.cortado,
    temAlteracoes: ctx.marcas.alteracoes,
    temComentarios: ctx.marcas.comentarios,
    imagem: leitorDeImagens(zip),
  };
}
