/**
 * Leitura de documento .docx (Office Open XML) para o leitor do painel: só leitura, sem DOM, sem rede, sem biblioteca.
 *
 * Sai uma lista de blocos (parágrafos, tabelas, quebras de página) com o texto e a formatação que importam para ler:
 * títulos, listas numeradas, alinhamento, recuos, negrito e afins, cores, tabelas, imagens, notas, e o cabeçalho e o
 * rodapé da primeira seção. NÃO é a paginação do Word: o texto corre na largura do painel. Alterações controladas
 * aparecem como aceitas; comentários, só o aviso de que existem.
 *
 * Nada do arquivo vira HTML, link ou script: quem desenha é a interface, a partir destes dados já validados.
 */
import { ErroArquivo } from './erro';
import { lerParte, MB, relacoes, type Pacote, type Relacao } from './pacote';
import { percorrerXml } from './xml';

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

// Árvore ---------------------------------------------------------------------------------------------------------------

const MAX_NOS = 1_500_000;
const MAX_NIVEIS = 150;
const MAX_IMAGEM = 15 * MB;
const MAX_IMAGENS = 80 * MB;

interface No {
  nome: string;
  a: Record<string, string>;
  filhos: No[];
  texto: string;
}

function arvore(xml: string): { raiz: No; cortado: boolean } {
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
      if (no.nome === 't' || no.nome === 'instrText') no.texto += t;
    },
    parar: () => total >= MAX_NOS,
  });
  return { raiz: raiz.filhos[0] ?? raiz, cortado: total >= MAX_NOS };
}

const filho = (no: No | undefined, nome: string): No | undefined => no?.filhos.find((f) => f.nome === nome);
const val = (no: No | undefined, nome: string): string | undefined => filho(no, nome)?.a.val;
const desligado = (v: string | undefined): boolean => v === '0' || v === 'false' || v === 'off' || v === 'none';

/** Todos os descendentes com um dos nomes, sem entrar neles. */
function achar(no: No, nomes: readonly string[], saida: No[] = []): No[] {
  for (const f of no.filhos) {
    if (nomes.includes(f.nome)) saida.push(f);
    else achar(f, nomes, saida);
  }
  return saida;
}

// Propriedades ---------------------------------------------------------------------------------------------------------

/** Vigésimos de ponto -> px. */
const px = (v: string | undefined): number | undefined => {
  const n = Number(v);
  return v === undefined || !Number.isFinite(n) ? undefined : Math.round((n / 15) * 10) / 10;
};
const entre = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n));
const cor = (v: string | undefined): string | undefined => (/^[0-9a-f]{6}$/i.test(v ?? '') ? `#${v!.toLowerCase()}` : undefined);

const REALCES: Record<string, string> = {
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080',
  darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000',
};

type PropsTexto = EstiloTexto & { oculto?: boolean };
type PropsParagrafo = Pick<Paragrafo, 'titulo' | 'alinhar' | 'esquerda' | 'direita' | 'primeira' | 'antes' | 'depois' | 'entrelinha' | 'fundo'> & {
  num?: { id?: string; nivel?: number };
  quebraAntes?: boolean;
};

function propsTexto(rPr: No | undefined): PropsTexto {
  const r: PropsTexto = {};
  for (const f of rPr?.filhos ?? []) {
    const v = f.a.val;
    switch (f.nome) {
      case 'b': r.negrito = !desligado(v); break;
      case 'i': r.italico = !desligado(v); break;
      case 'u': r.sublinhado = !desligado(v); break;
      case 'strike':
      case 'dstrike': r.riscado = !desligado(v); break;
      case 'caps':
      case 'smallCaps': r.maiusculas = !desligado(v); break;
      case 'vanish': r.oculto = !desligado(v); break;
      case 'color': r.cor = cor(v); break;
      case 'highlight': r.realce = REALCES[v ?? '']; break;
      case 'shd': r.realce = fundoDe(f); break;
      case 'sz': {
        const n = Number(v); // meios-pontos
        if (n > 0) r.tamanho = Math.round(entre(n / 2, 5, 96) * (96 / 72) * 10) / 10;
        break;
      }
      case 'rFonts': {
        const n = f.a.ascii ?? f.a.hAnsi;
        if (n && /^[\p{L}\d -]{1,60}$/u.test(n)) r.fonte = n;
        break;
      }
      case 'vertAlign': r.posicao = v === 'superscript' ? 'sup' : v === 'subscript' ? 'sub' : undefined; break;
    }
  }
  return r;
}

function fundoDe(shd: No | undefined): string | undefined {
  const c = cor(shd?.a.fill);
  return c === '#ffffff' ? undefined : c;
}

const ALINHAR: Record<string, AlinhamentoTexto> = { left: 'esquerda', start: 'esquerda', center: 'centro', right: 'direita', end: 'direita', both: 'justificado', distribute: 'justificado' };

function recuos(ind: No | undefined): PropsParagrafo {
  const r: PropsParagrafo = {};
  if (!ind) return r;
  const { a } = ind;
  const esquerda = px(a.left ?? a.start);
  const direita = px(a.right ?? a.end);
  const primeira = a.hanging !== undefined ? -(px(a.hanging) ?? 0) : px(a.firstLine);
  if (esquerda !== undefined) r.esquerda = entre(esquerda, 0, 600);
  if (direita !== undefined) r.direita = entre(direita, 0, 600);
  if (primeira !== undefined) r.primeira = entre(primeira, -300, 300);
  return r;
}

function propsParagrafo(pPr: No | undefined): PropsParagrafo {
  const r: PropsParagrafo = { ...recuos(filho(pPr, 'ind')) };
  for (const f of pPr?.filhos ?? []) {
    switch (f.nome) {
      case 'jc': if (ALINHAR[f.a.val ?? '']) r.alinhar = ALINHAR[f.a.val!]; break;
      case 'outlineLvl': {
        const n = Number(f.a.val);
        r.titulo = n >= 0 && n < 9 ? n + 1 : undefined;
        break;
      }
      case 'pageBreakBefore': r.quebraAntes = !desligado(f.a.val); break;
      case 'shd': r.fundo = fundoDe(f); break;
      case 'numPr': {
        const id = val(f, 'numId');
        const nivel = val(f, 'ilvl');
        r.num = { ...(id === undefined ? {} : { id }), ...(nivel === undefined ? {} : { nivel: entre(Number(nivel) || 0, 0, 8) }) };
        break;
      }
      case 'spacing': {
        const antes = px(f.a.before);
        const depois = px(f.a.after);
        if (antes !== undefined) r.antes = entre(antes, 0, 120);
        if (depois !== undefined) r.depois = entre(depois, 0, 120);
        if (Number(f.a.line) > 0 && (f.a.lineRule ?? 'auto') === 'auto') r.entrelinha = entre(Number(f.a.line) / 240, 0.8, 3);
        break;
      }
    }
  }
  return r;
}

interface Estilo {
  p: PropsParagrafo;
  r: PropsTexto;
  bordas?: boolean;
}

interface Estilos {
  padrao: Estilo;
  /** Parágrafo sem estilo. */
  normal: string;
  de(id: string | undefined): Estilo;
}

const temBorda = (no: No | undefined): boolean => !!no?.filhos.some((b) => !!b.a.val && b.a.val !== 'nil' && b.a.val !== 'none');

function lerEstilos(xml: string): Estilos {
  const raiz = arvore(xml).raiz;
  const defs = filho(raiz, 'docDefaults');
  const padrao: Estilo = { p: propsParagrafo(filho(filho(defs, 'pPrDefault'), 'pPr')), r: propsTexto(filho(filho(defs, 'rPrDefault'), 'rPr')) };
  const nos = new Map<string, No>();
  let normal = '';
  for (const s of raiz.filhos) {
    if (s.nome !== 'style') continue;
    nos.set(s.a.styleId ?? '', s);
    if (s.a.type === 'paragraph' && s.a.default && !desligado(s.a.default)) normal = s.a.styleId ?? '';
  }
  const prontos = new Map<string, Estilo>();
  const de = (id: string | undefined, vistos: string[] = []): Estilo => {
    const s = nos.get(id ?? '');
    // Estilo que se baseia em si mesmo (arquivo malfeito) ou cadeia longa demais: para aí.
    if (!s || vistos.includes(id!) || vistos.length > 50) return { p: {}, r: {} };
    let pronto = prontos.get(id!);
    if (!pronto) {
      const base = de(val(s, 'basedOn'), [...vistos, id!]);
      const tbl = filho(filho(s, 'tblPr'), 'tblBorders');
      const bordas = tbl ? temBorda(tbl) : base.bordas;
      // Os títulos do Word têm nome interno fixo, em inglês em qualquer idioma, e nem sempre trazem o nível.
      const titulo = /^heading ([1-9])$/i.exec(val(s, 'name') ?? '')?.[1];
      pronto = { p: { ...base.p, ...(titulo ? { titulo: Number(titulo) } : {}), ...propsParagrafo(filho(s, 'pPr')) }, r: { ...base.r, ...propsTexto(filho(s, 'rPr')) }, ...(bordas === undefined ? {} : { bordas }) };
      prontos.set(id!, pronto);
    }
    return pronto;
  };
  return { padrao, normal, de: (id) => de(id) };
}

// Listas ---------------------------------------------------------------------------------------------------------------

interface Nivel {
  formato: string;
  texto: string;
  inicio: number;
  recuo: PropsParagrafo;
}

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

interface Numeracao {
  /** Avança a contagem e devolve o marcador do parágrafo. */
  proximo(id: string, nivel: number): { marcador: string; recuo: PropsParagrafo } | null;
}

function lerNumeracao(xml: string): Numeracao {
  const raiz = arvore(xml).raiz;
  const lerNivel = (l: No): Nivel => ({ formato: val(l, 'numFmt') ?? 'decimal', texto: val(l, 'lvlText') ?? '', inicio: Number(val(l, 'start') ?? 1) || 0, recuo: recuos(filho(filho(l, 'pPr'), 'ind')) });
  const abstratos = new Map<string, Map<number, Nivel>>();
  const listas = new Map<string, { abstrato: string; niveis: Map<number, Nivel>; reinicios: Map<number, number> }>();
  for (const n of raiz.filhos) {
    if (n.nome === 'abstractNum') abstratos.set(n.a.abstractNumId ?? '', new Map(n.filhos.filter((f) => f.nome === 'lvl').map((l) => [Number(l.a.ilvl) || 0, lerNivel(l)])));
    else if (n.nome === 'num') {
      const abstrato = val(n, 'abstractNumId') ?? '';
      const niveis = new Map(abstratos.get(abstrato));
      const reinicios = new Map<number, number>();
      for (const o of n.filhos.filter((f) => f.nome === 'lvlOverride')) {
        const i = Number(o.a.ilvl) || 0;
        const l = filho(o, 'lvl');
        if (l) niveis.set(i, lerNivel(l));
        const inicio = val(o, 'startOverride');
        if (inicio !== undefined) reinicios.set(i, Number(inicio) || 0);
      }
      listas.set(n.a.numId ?? '', { abstrato, niveis, reinicios });
    }
  }
  // Listas com a mesma definição continuam a contagem uma da outra, salvo `startOverride`.
  const contagens = new Map<string, Array<number | undefined>>();
  return {
    proximo(id, nivel) {
      const lista = listas.get(id);
      const def = lista?.niveis.get(nivel);
      if (!lista || !def) return null;
      let c = contagens.get(lista.abstrato);
      if (!c) contagens.set(lista.abstrato, (c = []));
      const reinicio = lista.reinicios.get(nivel);
      if (reinicio !== undefined) {
        c[nivel] = reinicio;
        lista.reinicios.delete(nivel);
      } else c[nivel] = c[nivel] === undefined ? def.inicio : c[nivel]! + 1;
      c.length = nivel + 1;
      if (def.formato === 'bullet') return { marcador: /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(def.texto) && def.texto !== 'o' ? def.texto : def.texto === 'o' ? '◦' : '•', recuo: def.recuo };
      const marcador = def.texto.replace(/%(\d)/g, (_, d: string) => {
        const i = Number(d) - 1;
        const l = lista.niveis.get(i);
        return l ? contador(c[i] ?? (c[i] = l.inicio), l.formato) : '';
      });
      return { marcador, recuo: def.recuo };
    },
  };
}

// Corpo ----------------------------------------------------------------------------------------------------------------

/** Símbolos das fontes Wingdings e Symbol mais usados em documento (caixas de marcar, setas). */
const SIMBOLOS: Record<string, string> = { F0FE: '☒', F0A8: '☐', F06F: '☐', F0FD: '☒', F0FC: '✓', F0FB: '✗', F0E0: '→', F0B7: '•', F0A7: '▪', F0D8: '➢' };
/** Elementos que não são texto do documento final. */
const IGNORAR = new Set(['pPr', 'rPr', 'del', 'moveFrom', 'sdtPr', 'sdtEndPr', 'tblPr', 'tblGrid', 'trPr', 'tcPr', 'sectPr', 'proofErr', 'bookmarkStart', 'bookmarkEnd', 'fldData']);
const SO_PAGINA = /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i;

interface Contexto {
  estilos: Estilos;
  numeracao: Numeracao | null;
  rels: Map<string, Relacao>;
  /** Campos abertos (`fldChar`): o código não aparece, só o resultado. */
  campos: Array<{ codigo: string; resultado: boolean; escrito: boolean }>;
  /** Número da nota, na ordem em que aparece. `null`: dentro da própria nota. */
  nota: ((tipo: 'footnote' | 'endnote', id: string) => number) | null;
  marcas: { alteracoes: boolean; comentarios: boolean };
}

function imagensDe(no: No, ctx: Contexto): Imagem[] {
  return achar(no, ['blip', 'imagedata']).flatMap((b) => {
    const rel = ctx.rels.get(b.a['r:embed'] ?? b.a.embed ?? b.a['r:id'] ?? b.a.id ?? '');
    if (!rel || rel.externa) return []; // imagem que está fora do arquivo: buscá-la seria uma requisição para fora
    const ext = achar(no, ['extent'])[0];
    const estilo = achar(no, ['shape'])[0]?.a.style ?? '';
    const pt = (n: string) => Number(new RegExp(`(?:^|;)\\s*${n}:([\\d.]+)pt`).exec(estilo)?.[1] ?? 0) * (96 / 72);
    const lado = (emu: string | undefined, vml: number) => Math.round(entre((Number(emu) || 0) / 9525 || vml, 0, 4000));
    const doc = achar(no, ['docPr'])[0];
    return [{ imagem: rel.alvo, largura: lado(ext?.a.cx, pt('width')), altura: lado(ext?.a.cy, pt('height')), alt: doc?.a.descr || doc?.a.title || '' }];
  });
}

const CHAVES_ESTILO = ['negrito', 'italico', 'sublinhado', 'riscado', 'maiusculas', 'cor', 'realce', 'tamanho', 'fonte', 'posicao', 'dica'] as const;
const mesmoEstilo = (a: Trecho, b: Trecho): boolean => CHAVES_ESTILO.every((k) => a[k] === b[k]);

function lerParagrafo(p: No, ctx: Contexto): Bloco[] {
  const pPr = filho(p, 'pPr');
  const estilo = ctx.estilos.de(val(pPr, 'pStyle') ?? ctx.estilos.normal);
  const direto = propsParagrafo(pPr);
  const num = { ...estilo.p.num, ...direto.num };
  const lista = num.id && num.id !== '0' ? (ctx.numeracao?.proximo(num.id, num.nivel ?? 0) ?? null) : null;
  const doNivel = lista?.recuo ?? {};
  // O recuo da lista vale mais que o do estilo, salvo se é o próprio estilo que traz a lista.
  const props = { ...ctx.estilos.padrao.p, ...(direto.num ? { ...estilo.p, ...doNivel } : { ...doNivel, ...estilo.p }), ...direto };
  const { num: _n, quebraAntes, ...visual } = props;

  const itens: Paragrafo['itens'] = [];
  const depois: Bloco[] = [];
  const escrever = (texto: string, e: PropsTexto, dica?: string) => {
    if (!texto || e.oculto) return;
    const { oculto: _o, ...limpo } = e;
    const t: Trecho = { ...limpo, texto, ...(dica ? { dica } : {}) };
    const ultimo = itens.at(-1);
    if (ultimo && 'texto' in ultimo && mesmoEstilo(ultimo, t)) ultimo.texto += texto;
    else itens.push(t);
  };
  const desenho = (no: No) => {
    itens.push(...imagensDe({ ...no, filhos: semCaixas(no) }, ctx));
    for (const c of achar(no, ['txbxContent'])) {
      const blocos = lerBlocos(c, ctx);
      if (blocos.length) depois.push({ tipo: 'caixa', blocos });
    }
  };
  const trechoDe = (r: No, dica?: string) => {
    const rPr = filho(r, 'rPr');
    const e = { ...estilo.r, ...ctx.estilos.de(val(rPr, 'rStyle')).r, ...propsTexto(rPr) };
    const conteudo = (no: No) => {
      for (const f of no.filhos) {
        const campo = ctx.campos.at(-1);
        if (f.nome === 'fldChar') {
          if (f.a.fldCharType === 'begin') ctx.campos.push({ codigo: '', resultado: false, escrito: false });
          else if (f.a.fldCharType === 'separate' && campo) campo.resultado = true;
          else if (f.a.fldCharType === 'end') {
            // Campo que o programa de origem não chegou a calcular (sem resultado guardado).
            if (campo && !campo.escrito && SO_PAGINA.test(campo.codigo)) escrever('…', e, dica);
            ctx.campos.pop();
          }
          continue;
        }
        if (f.nome === 'instrText') {
          if (campo) campo.codigo += f.texto;
          continue;
        }
        if (campo && !campo.resultado) continue;
        // Número de página: o painel não pagina, e o valor guardado estaria errado.
        if (campo && SO_PAGINA.test(campo.codigo)) {
          if (f.nome === 't' && !campo.escrito) escrever('…', e, dica);
          if (f.nome === 't') campo.escrito = true;
          continue;
        }
        switch (f.nome) {
          case 't': escrever(f.a['xml:space'] === 'preserve' ? f.texto : f.texto.trim(), e, dica); break;
          case 'tab':
          case 'ptab': escrever('\t', e, dica); break;
          case 'cr': escrever('\n', e, dica); break;
          case 'br':
            if (f.a.type === 'page') depois.push({ tipo: 'quebra' });
            else if (f.a.type !== 'column') escrever('\n', e, dica);
            break;
          case 'noBreakHyphen': escrever('\u2011', e, dica); break;
          case 'softHyphen': escrever('\u00ad', e, dica); break;
          case 'sym': escrever(SIMBOLOS[(f.a.char ?? '').toUpperCase()] ?? '▯', { ...e, fonte: undefined }, dica); break;
          case 'footnoteReference':
          case 'endnoteReference':
            if (ctx.nota) escrever(String(ctx.nota(f.nome === 'footnoteReference' ? 'footnote' : 'endnote', f.a.id ?? '')), { ...e, posicao: 'sup' }); break;
          case 'commentReference': ctx.marcas.comentarios = true; break;
          case 'drawing':
          case 'pict':
          case 'object': desenho(f); break;
          case 'AlternateContent': {
            const escolha = f.filhos.find((x) => x.nome === 'Choice' && achar(x, ['txbxContent', 'blip', 't']).length) ?? filho(f, 'Fallback');
            if (escolha) conteudo(escolha);
            break;
          }
        }
      }
    };
    conteudo(r);
  };
  const emLinha = (no: No, dica?: string) => {
    for (const f of no.filhos) {
      if (f.nome === 'r') trechoDe(f, dica);
      else if (f.nome === 'fldSimple' && SO_PAGINA.test(f.a.instr ?? '')) escrever('…', estilo.r, dica);
      else if (f.nome === 'hyperlink') {
        const rel = ctx.rels.get(f.a['r:id'] ?? '');
        emLinha(f, rel?.externa ? rel.alvo : dica);
      } else {
        if (f.nome === 'del' || f.nome === 'ins' || f.nome === 'moveFrom' || f.nome === 'moveTo') ctx.marcas.alteracoes = true;
        if (!IGNORAR.has(f.nome)) emLinha(f, dica);
      }
    }
  };
  emLinha(p);

  const bloco: Paragrafo = { tipo: 'p', ...visual, ...(lista?.marcador ? { marcador: lista.marcador } : {}), itens };
  // Parágrafo que só existe para a quebra de página ou para a caixa de texto: sem linha em branco.
  const soSuporte = !itens.length && depois.length > 0;
  return [...(quebraAntes ? [{ tipo: 'quebra' } as const] : []), ...(soSuporte ? [] : [bloco]), ...depois];
}

/** Filhos do desenho sem o conteúdo das caixas de texto (as imagens de dentro delas saem com os blocos delas). */
const semCaixas = (no: No): No[] => no.filhos.filter((f) => f.nome !== 'txbxContent').map((f) => (f.filhos.length ? { ...f, filhos: semCaixas(f) } : f));

function lerTabela(t: No, ctx: Contexto): TabelaTexto {
  const tblPr = filho(t, 'tblPr');
  const proprias = filho(tblPr, 'tblBorders');
  let bordas = proprias ? temBorda(proprias) : (ctx.estilos.de(val(tblPr, 'tblStyle')).bordas ?? false);
  const grade = (filho(t, 'tblGrid')?.filhos ?? []).filter((g) => g.nome === 'gridCol').map((g) => Math.max(0, Number(g.a.w) || 0));
  const soma = grade.reduce((s, g) => s + g, 0);
  const linhas: CelulaTexto[][] = [];
  /** Coluna -> célula mesclada na vertical que ainda cresce. */
  const abertas = new Map<number, CelulaTexto>();
  const comoLinhas = (no: No): No[] => no.filhos.flatMap((f) => (f.nome === 'tr' ? [f] : f.nome === 'del' || IGNORAR.has(f.nome) ? [] : f.nome === 'tc' ? [] : comoLinhas(f)));
  const comoCelulas = (no: No): No[] => no.filhos.flatMap((f) => (f.nome === 'tc' ? [f] : IGNORAR.has(f.nome) ? [] : comoCelulas(f)));
  for (const tr of comoLinhas(t)) {
    const trPr = filho(tr, 'trPr');
    if (filho(trPr, 'del')) {
      ctx.marcas.alteracoes = true;
      continue;
    }
    const linha: CelulaTexto[] = [];
    let coluna = entre(Number(val(trPr, 'gridBefore')) || 0, 0, 60);
    if (coluna) linha.push({ colunas: coluna, linhas: 1, blocos: [] });
    for (const tc of comoCelulas(tr)) {
      const tcPr = filho(tc, 'tcPr');
      const colunas = entre(Number(val(tcPr, 'gridSpan')) || 1, 1, 60);
      const mescla = filho(tcPr, 'vMerge');
      if (temBorda(filho(tcPr, 'tcBorders'))) bordas = true;
      const acima = abertas.get(coluna);
      if (mescla && mescla.a.val !== 'restart' && acima) {
        acima.linhas += 1;
        coluna += colunas;
        continue;
      }
      const fundo = fundoDe(filho(tcPr, 'shd'));
      const celula: CelulaTexto = { colunas, linhas: 1, ...(fundo ? { fundo } : {}), blocos: lerBlocos(tc, ctx) };
      for (let c = coluna; c < coluna + colunas; c += 1) abertas.delete(c);
      if (mescla) abertas.set(coluna, celula);
      linha.push(celula);
      coluna += colunas;
    }
    linhas.push(linha);
  }
  return { tipo: 'tabela', bordas, larguras: soma > 0 ? grade.map((g) => g / soma) : [], linhas };
}

function lerBlocos(no: No, ctx: Contexto): Bloco[] {
  const blocos: Bloco[] = [];
  for (const f of no.filhos) {
    if (f.nome === 'p') for (const b of lerParagrafo(f, ctx)) blocos.push(b);
    else if (f.nome === 'tbl') blocos.push(lerTabela(f, ctx));
    else if (f.nome === 'AlternateContent') for (const b of lerBlocos(filho(f, 'Choice') ?? f, ctx)) blocos.push(b);
    else if (!IGNORAR.has(f.nome)) for (const b of lerBlocos(f, ctx)) blocos.push(b);
  }
  return blocos;
}

const temConteudo = (blocos: Bloco[]): boolean =>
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

export async function lerDocumento({ zip, principal, xml }: Pacote): Promise<DocumentoTexto> {
  const { raiz, cortado } = arvore(xml);
  const corpo = filho(raiz, 'body');
  if (!corpo) throw new ErroArquivo('O documento está incompleto ou corrompido. Baixe-o pelo SEI para conferir.');
  const rels = await relacoes(zip, principal);
  const opcional = async (tipo: string): Promise<string> => {
    const r = rels.find((x) => x.tipo === tipo && !x.externa && zip.tem(x.alvo));
    return r ? lerParte(zip, r.alvo) : '';
  };
  const estilos = lerEstilos(await opcional('styles'));
  const numeracao = lerNumeracao(await opcional('numbering'));
  const marcas = { alteracoes: false, comentarios: false };
  const referidas = new Map<string, number>();
  const ctx: Contexto = {
    estilos,
    numeracao,
    rels: new Map(rels.map((r) => [r.id, r])),
    campos: [],
    nota(tipo, id) {
      const k = `${tipo}:${id}`;
      if (!referidas.has(k)) referidas.set(k, referidas.size + 1);
      return referidas.get(k)!;
    },
    marcas,
  };
  const blocos = lerBlocos(corpo, ctx);

  const doutraParte = async (nome: string): Promise<{ raiz: No; ctx: Contexto }> => ({
    raiz: arvore(await lerParte(zip, nome)).raiz,
    ctx: { ...ctx, campos: [], nota: null, rels: new Map((await relacoes(zip, nome)).map((r) => [r.id, r])) },
  });

  // Cabeçalho e rodapé da primeira seção (o timbre do órgão costuma estar ali).
  const secao = achar(corpo, ['sectPr'])[0];
  const pontaDaPagina = async (nome: 'headerReference' | 'footerReference'): Promise<Bloco[]> => {
    const refs = secao?.filhos.filter((f) => f.nome === nome) ?? [];
    const primeira = filho(secao, 'titlePg') && !desligado(val(secao, 'titlePg')) ? refs.find((r) => r.a['type'] === 'first') : undefined;
    const ref = primeira ?? refs.find((r) => r.a.type === 'default');
    const alvo = ctx.rels.get(ref?.a['r:id'] ?? '');
    if (!alvo || alvo.externa || !zip.tem(alvo.alvo)) return [];
    const p = await doutraParte(alvo.alvo);
    const b = lerBlocos(p.raiz, p.ctx);
    return temConteudo(b) ? b : [];
  };
  const cabecalho = await pontaDaPagina('headerReference');
  const rodape = await pontaDaPagina('footerReference');

  const notas: DocumentoTexto['notas'] = [];
  for (const tipo of ['footnote', 'endnote'] as const) {
    const r = rels.find((x) => x.tipo === `${tipo}s` && !x.externa && zip.tem(x.alvo));
    if (!r || ![...referidas.keys()].some((k) => k.startsWith(tipo))) continue;
    const p = await doutraParte(r.alvo);
    for (const n of p.raiz.filhos) {
      const numero = referidas.get(`${tipo}:${n.a.id ?? ''}`);
      if (n.nome === tipo && numero) notas.push({ n: numero, blocos: lerBlocos(n, p.ctx) });
    }
  }
  notas.sort((a, b) => a.n - b.n);

  let lidos = 0;
  const { oculto: _o, ...base } = { ...estilos.padrao.r };
  return {
    largura: entre(px(filho(secao, 'pgSz')?.a.w) ?? 794, 400, 1600),
    margem: entre(px(filho(secao, 'pgMar')?.a.left) ?? 96, 0, 200),
    base,
    cabecalho,
    blocos,
    notas,
    rodape,
    cortado,
    temAlteracoes: marcas.alteracoes,
    temComentarios: marcas.comentarios,
    async imagem(nome) {
      if (!zip.tem(nome) || lidos > MAX_IMAGENS) return null;
      const { bytes, cortado: grande } = await zip.bytes(nome, MAX_IMAGEM);
      lidos += bytes.length;
      const tipo = grande ? null : tipoDaImagem(bytes);
      return tipo ? new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo }) : null;
    },
  };
}
