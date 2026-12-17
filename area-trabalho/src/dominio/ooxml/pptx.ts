/**
 * Leitura de apresentação .pptx (Office Open XML) para o leitor do painel: só leitura, sem DOM, sem rede, sem biblioteca.
 *
 * Cada slide sai como uma lista de elementos no lugar em que estão: formas, textos, imagens e tabelas, com o que herdam do
 * leiaute, do mestre e do tema. NÃO há animação, transição, som, vídeo nem sombra; gráfico fica só com o lugar marcado.
 * Um slide só é lido quando vai aparecer. Nada do arquivo vira HTML, link ou script.
 */
import { achar, arvore, filho, type No } from './arvore';
import { ErroArquivo } from './erro';
import { lerParte, relacoes, type Pacote, type Relacao } from './pacote';
import {
  formaPronta, margensNaForma, MAX_ELEMENTOS, MAX_SLIDES, pontasDaLinha,
  type Apresentacao, type CaixaDeTexto, type CelulaDoSlide, type Elemento, type Forma, type Lugar, type Preenchimento, type Slide, type TabelaDoSlide, type Traco,
} from './slides';
import { acrescentar, contador, entre, leitorDeImagens, marcaDeLista, temConteudo, type AlinhamentoTexto, type Bloco, type EstiloTexto, type Paragrafo } from './texto';

const ligado = (v: string | undefined): boolean => v === '1' || v === 'true' || v === 'on';
/** EMU -> px. */
const px = (v: string | number | undefined): number => Math.round(((Number(v) || 0) / 9525) * 100) / 100;

// Cores ----------------------------------------------------------------------------------------------------------------

interface Cor {
  cor: string;
  opacidade: number;
}

const PRONTAS: Record<string, string> = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', gray: '808080', grey: '808080', orange: 'ffa500', purple: '800080',
  cyan: '00ffff', magenta: 'ff00ff', navy: '000080', teal: '008080', maroon: '800000', lime: '00ff00', silver: 'c0c0c0', ltGray: 'd3d3d3', dkGray: 'a9a9a9',
};
const CORES = ['srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr', 'hslClr'];

const hex = (rgb: number[]): string => `#${rgb.map((c) => Math.round(entre(c, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
const rgbDe = (h: string): number[] => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gama = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function paraHsl([r, g, b]: number[]): number[] {
  const max = Math.max(r!, g!, b!);
  const min = Math.min(r!, g!, b!);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g! - b!) / d + 6) % 6 : max === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
}
function deHsl([h, s, l]: number[]): number[] {
  const a = s! * Math.min(l!, 1 - l!);
  return [0, 8, 4].map((k) => {
    const x = (k + h! * 12) % 12;
    return l! - a * Math.max(-1, Math.min(x - 3, 9 - x, 1));
  });
}

interface Tema {
  cores: Map<string, string>;
  titulo: string;
  corpo: string;
  fundos: No[];
  fundosDaPagina: No[];
  tracos: No[];
}

/** O que muda de slide para slide: tema, troca de cores (`clrMap`) e relações da parte em que o elemento está. */
interface Contexto {
  tema: Tema;
  troca: Record<string, string>;
  rels: Map<string, Relacao>;
  /** A cor que substitui `phClr` nos preenchimentos do tema. */
  cor?: Cor;
  mapa: (l: Lugar) => Lugar;
  numero: number;
}

/** A cor que está dentro de `no` (`a:solidFill`, `a:fgClr`, `a:fillRef`...). */
function corDe(no: No | undefined, ctx: Contexto): Cor | undefined {
  const c = no?.filhos.find((f) => CORES.includes(f.nome));
  if (!c) return undefined;
  let opacidade = 1;
  let base: string | undefined;
  if (c.nome === 'schemeClr') {
    if (c.a.val === 'phClr') {
      base = ctx.cor?.cor.slice(1);
      opacidade = ctx.cor?.opacidade ?? 1;
    } else base = ctx.tema.cores.get(ctx.troca[c.a.val ?? ''] ?? c.a.val ?? '');
  } else if (c.nome === 'sysClr') base = c.a.lastClr;
  else if (c.nome === 'prstClr') base = PRONTAS[c.a.val ?? ''];
  else if (c.nome === 'srgbClr') base = c.a.val;
  let rgb: number[];
  if (c.nome === 'scrgbClr') rgb = [c.a.r, c.a.g, c.a.b].map((v) => gama(entre((Number(v) || 0) / 100_000, 0, 1)));
  else if (c.nome === 'hslClr') rgb = deHsl([((Number(c.a.hue) || 0) / 21_600_000) % 1, entre((Number(c.a.sat) || 0) / 100_000, 0, 1), entre((Number(c.a.lum) || 0) / 100_000, 0, 1)]);
  else if (/^[0-9a-f]{6}$/i.test(base ?? '')) rgb = rgbDe(base!);
  else return undefined;
  for (const m of c.filhos) {
    const v = (Number(m.a.val) || 0) / 100_000;
    if (m.nome === 'alpha') opacidade = entre(v, 0, 1);
    else if (m.nome === 'tint') rgb = rgb.map((x) => gama(linear(x) * v + 1 - v));
    else if (m.nome === 'shade') rgb = rgb.map((x) => gama(linear(x) * v));
    else if (m.nome === 'lumMod' || m.nome === 'lumOff' || m.nome === 'satMod') {
      const [h, s, l] = paraHsl(rgb) as [number, number, number];
      rgb = deHsl(m.nome === 'satMod' ? [h, entre(s * v, 0, 1), l] : [h, s, entre(m.nome === 'lumMod' ? l * v : l + v, 0, 1)]);
    }
  }
  return { cor: hex(rgb), opacidade };
}

const FUNDOS = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'];

const solido = (c: Cor | undefined): Preenchimento | undefined => (c && c.opacidade > 0 ? { cor: c.cor, ...(c.opacidade < 1 ? { opacidade: c.opacidade } : {}) } : undefined);

function imagemDe(blip: No | undefined, ctx: Contexto): string | undefined {
  const rel = ctx.rels.get(blip?.a['r:embed'] ?? '');
  return rel && !rel.externa ? rel.alvo : undefined; // imagem vinculada de fora não é buscada
}

/** O preenchimento que está dentro de `no`. `null`: o arquivo diz que não há. `undefined`: não diz. */
function fundoDe(no: No | undefined, ctx: Contexto): Preenchimento | null | undefined {
  const f = no?.filhos.find((x) => FUNDOS.includes(x.nome));
  return f && preenchimento(f, ctx);
}

function preenchimento(f: No, ctx: Contexto): Preenchimento | null | undefined {
  switch (f.nome) {
    case 'solidFill':
      return solido(corDe(f, ctx)) ?? null;
    case 'gradFill': {
      const paradas = (filho(f, 'gsLst')?.filhos ?? [])
        .flatMap((g) => {
          const c = corDe(g, ctx);
          return c ? [{ cor: c.cor, em: entre((Number(g.a.pos) || 0) / 100_000, 0, 1), opacidade: c.opacidade }] : [];
        })
        .slice(0, 20)
        .sort((a, b) => a.em - b.em);
      if (!paradas.length) return null;
      const opacidade = Math.max(...paradas.map((p) => p.opacidade));
      return { cor: paradas[0]!.cor, gradiente: { angulo: (Number(filho(f, 'lin')?.a.ang) || 0) / 60_000, paradas: paradas.map(({ cor, em }) => ({ cor, em })) }, ...(opacidade < 1 ? { opacidade } : {}) };
    }
    case 'pattFill':
      return solido(corDe(filho(f, 'bgClr'), ctx) ?? corDe(filho(f, 'fgClr'), ctx)) ?? null;
    case 'blipFill': {
      const imagem = imagemDe(filho(f, 'blip'), ctx);
      return imagem ? { imagem } : null;
    }
    default:
      return f.nome === 'grpFill' ? undefined : null;
  }
}

/** `a:ln`. `null`: sem traço. */
function tracoDe(ln: No | undefined, ctx: Contexto): Traco | null | undefined {
  if (!ln) return undefined;
  if (filho(ln, 'noFill')) return null;
  const c = corDe(filho(ln, 'solidFill'), ctx) ?? corDe(filho(filho(ln, 'gradFill'), 'gsLst')?.filhos[0], ctx);
  if (!c) return undefined;
  const traco = filho(ln, 'prstDash')?.a.val;
  return { cor: c.cor, largura: entre(px(ln.a.w ?? 9525), 0.5, 60), ...(traco && traco !== 'solid' ? { tracejado: true } : {}) };
}

// Texto ----------------------------------------------------------------------------------------------------------------

type Marcador = { tipo: 'nenhum' } | { tipo: 'sinal'; sinal: string } | { tipo: 'numero'; formato: string; inicio: number };
type Props = Pick<Paragrafo, 'alinhar' | 'esquerda' | 'direita' | 'primeira'> & {
  marcador?: Marcador;
  corMarcador?: string;
  /** Fração da letra. */
  tamanhoMarcador?: number;
  entrelinha?: number;
  /** Px, ou fração da letra. */
  antes?: { px: number } | { vezes: number };
  depois?: { px: number } | { vezes: number };
  r: EstiloTexto;
};

const ALINHAR: Record<string, AlinhamentoTexto> = { l: 'esquerda', ctr: 'centro', r: 'direita', just: 'justificado', justLow: 'justificado', dist: 'justificado' };

function letraDe(rPr: No | undefined, ctx: Contexto): EstiloTexto {
  const r: EstiloTexto = {};
  if (!rPr) return r;
  const { a } = rPr;
  if (a.b !== undefined) r.negrito = ligado(a.b);
  if (a.i !== undefined) r.italico = ligado(a.i);
  if (a.u !== undefined) r.sublinhado = a.u !== 'none';
  if (a.strike !== undefined) r.riscado = a.strike !== 'noStrike';
  if (a.cap !== undefined) r.maiusculas = a.cap !== 'none';
  if (Number(a.baseline)) r.posicao = Number(a.baseline) > 0 ? 'sup' : 'sub';
  if (Number(a.sz) > 0) r.tamanho = tamanho((Number(a.sz) / 100) * (96 / 72));
  const c = corDe(filho(rPr, 'solidFill'), ctx) ?? corDe(filho(filho(rPr, 'gradFill'), 'gsLst')?.filhos[0], ctx);
  if (c) r.cor = c.cor;
  const realce = corDe(filho(rPr, 'highlight'), ctx);
  if (realce) r.realce = realce.cor;
  const fonte = filho(rPr, 'latin')?.a.typeface ?? '';
  const nome = fonte.startsWith('+mj') ? ctx.tema.titulo : fonte.startsWith('+mn') ? ctx.tema.corpo : fonte;
  if (/^[\p{L}\d -]{1,60}$/u.test(nome)) r.fonte = nome;
  return r;
}
const tamanho = (v: number): number => Math.round(entre(v, 1, 1000) * 10) / 10;

function espaco(no: No | undefined): Props['antes'] {
  const pct = filho(no, 'spcPct');
  if (pct) return { vezes: entre((parseFloat(pct.a.val ?? '') || 0) / 100_000, 0, 5) };
  const pts = filho(no, 'spcPts');
  return pts ? { px: entre(((Number(pts.a.val) || 0) / 100) * (96 / 72), 0, 400) } : undefined;
}

/** `a:pPr` ou `a:lvl1pPr`. */
function propsDe(pPr: No | undefined, ctx: Contexto): Props {
  const p: Props = { r: letraDe(filho(pPr, 'defRPr'), ctx) };
  if (!pPr) return p;
  const { a } = pPr;
  if (a.marL !== undefined) p.esquerda = entre(px(a.marL), 0, 2000);
  if (a.marR !== undefined) p.direita = entre(px(a.marR), 0, 2000);
  if (a.indent !== undefined) p.primeira = entre(px(a.indent), -2000, 2000);
  if (ALINHAR[a.algn ?? '']) p.alinhar = ALINHAR[a.algn!];
  for (const f of pPr.filhos) {
    switch (f.nome) {
      case 'lnSpc': {
        const e = espaco(f);
        if (e && 'vezes' in e) p.entrelinha = e.vezes;
        break;
      }
      case 'spcBef': p.antes = espaco(f); break;
      case 'spcAft': p.depois = espaco(f); break;
      case 'buNone': p.marcador = { tipo: 'nenhum' }; break;
      case 'buBlip': p.marcador = { tipo: 'sinal', sinal: '•' }; break;
      case 'buChar': {
        const simbolo = /wingdings|symbol|webdings/i.test(filho(pPr, 'buFont')?.a.typeface ?? '');
        p.marcador = { tipo: 'sinal', sinal: simbolo ? (SIMBOLOS[f.a.char ?? ''] ?? '•') : marcaDeLista(f.a.char ?? '') };
        break;
      }
      case 'buAutoNum': p.marcador = { tipo: 'numero', formato: f.a.type ?? '', inicio: Number(f.a.startAt) || 1 }; break;
      case 'buClr': p.corMarcador = corDe(f, ctx)?.cor; break;
      case 'buSzPct': p.tamanhoMarcador = entre((parseFloat(f.a.val ?? '') || 100_000) / 100_000, 0.25, 4); break;
    }
  }
  return p;
}

/** Letras que viram marcador nas fontes Wingdings. */
const SIMBOLOS: Record<string, string> = { '§': '▪', 'Ø': '➢', 'ü': '✓', v: '❖', q: '❑', l: '●', n: '■', u: '◆', o: '□', '•': '•', 'à': '→' };

function juntar(...camadas: Array<Props | undefined>): Props {
  let r: EstiloTexto = {};
  const t: Props = { r };
  for (const c of camadas) {
    if (!c) continue;
    Object.assign(t, c);
    r = { ...r, ...c.r };
  }
  return { ...t, r };
}

/** Estilos por nível: `[0]` é o primeiro. */
type Niveis = Props[];
const niveisDe = (no: No | undefined, ctx: Contexto): Niveis =>
  no ? Array.from({ length: 9 }, (_, i) => juntar(filho(no, 'defPPr') && propsDe(filho(no, 'defPPr'), ctx), filho(no, `lvl${i + 1}pPr`) && propsDe(filho(no, `lvl${i + 1}pPr`), ctx))) : [];

const NUMEROS: Record<string, string> = { arabic: 'decimal', alphaLc: 'lowerLetter', alphaUc: 'upperLetter', romanLc: 'lowerRoman', romanUc: 'upperRoman' };
function numerar(formato: string, v: number): string {
  const m = /^(arabic|alphaLc|alphaUc|romanLc|romanUc)(Period|ParenR|ParenBoth|Plain|Minus)?/.exec(formato);
  const s = contador(v, NUMEROS[m?.[1] ?? 'arabic']!);
  return { ParenR: `${s})`, ParenBoth: `(${s})`, Plain: s, Minus: `${s} -` }[m?.[2] ?? ''] ?? `${s}.`;
}

interface Reducao {
  letra: number;
  linha: number;
}

/** Os parágrafos de `a:txBody`. `camadas`: do estilo mais geral ao mais próximo. */
function lerTexto(corpo: No, camadas: Niveis[], ctx: Contexto, reducao: Reducao = { letra: 1, linha: 0 }, titulo = false): Bloco[] {
  const proprios = niveisDe(filho(corpo, 'lstStyle'), ctx);
  const blocos: Bloco[] = [];
  const contagem: Array<{ formato: string; n: number } | undefined> = [];
  const reduzir = (e: EstiloTexto): EstiloTexto => (e.tamanho ? { ...e, tamanho: tamanho(e.tamanho * reducao.letra) } : e);
  for (const p of corpo.filhos) {
    if (p.nome !== 'p') continue;
    const pPr = filho(p, 'pPr');
    const nivel = entre(Number(pPr?.a.lvl) || 0, 0, 8);
    const e = juntar(...camadas.map((c) => c[nivel]), proprios[nivel], propsDe(pPr, ctx));
    const itens: Paragrafo['itens'] = [];
    let primeiro: EstiloTexto | undefined;
    for (const f of p.filhos) {
      if (f.nome !== 'r' && f.nome !== 'br' && f.nome !== 'fld') continue;
      const rPr = filho(f, 'rPr');
      const link = ctx.rels.get(filho(rPr, 'hlinkClick')?.a['r:id'] ?? '');
      const doLink: EstiloTexto = link?.externa ? { sublinhado: true, ...corDoLink(ctx) } : {};
      const letra = reduzir({ ...e.r, ...letraDe(rPr, ctx), ...doLink });
      // O número do slide vem do lugar dele, não do que ficou guardado.
      const texto = f.nome === 'br' ? '\n' : f.nome === 'fld' && f.a.type === 'slidenum' ? String(ctx.numero) : (filho(f, 't')?.texto ?? '');
      if (!texto) continue;
      if (f.nome !== 'br') primeiro ??= letra;
      acrescentar(itens, { ...letra, texto: texto.replace(/\v/g, '\n'), ...(link?.externa ? { dica: link.alvo } : {}) });
    }
    const estilo = primeiro ?? reduzir({ ...e.r, ...letraDe(filho(p, 'endParaRPr'), ctx) });
    const letra = estilo.tamanho ?? 24;
    const emPx = (x: Props['antes']): number | undefined => (x ? Math.round(('px' in x ? x.px * reducao.letra : x.vezes * letra * 1.2) * 10) / 10 : undefined);

    let marcador = '';
    const m = itens.length ? e.marcador : undefined;
    if (m?.tipo === 'numero') {
      const c = contagem[nivel];
      const n = c?.formato === m.formato ? c.n + 1 : m.inicio;
      contagem[nivel] = { formato: m.formato, n };
      contagem.length = nivel + 1;
      marcador = numerar(m.formato, n);
    } else if (itens.length) contagem.length = nivel; // outro tipo de parágrafo no mesmo nível recomeça a contagem
    if (m?.tipo === 'sinal') marcador = m.sinal;
    const { posicao: _p, realce: _r, sublinhado: _s, riscado: _t, ...doParagrafo } = estilo;
    const antes = emPx(e.antes);
    const depois = emPx(e.depois);
    const estiloMarcador: EstiloTexto = { ...(e.corMarcador ? { cor: e.corMarcador } : {}), ...(e.tamanhoMarcador ? { tamanho: tamanho(letra * e.tamanhoMarcador) } : {}) };
    blocos.push({
      tipo: 'p',
      ...(titulo && itens.length ? { titulo: 1 } : {}),
      ...(marcador ? { marcador, ...(Object.keys(estiloMarcador).length ? { estiloMarcador } : {}) } : {}),
      ...(e.alinhar ? { alinhar: e.alinhar } : {}),
      ...(e.esquerda ? { esquerda: e.esquerda } : {}),
      ...(e.direita ? { direita: e.direita } : {}),
      // Sem marcador, o deslocamento da primeira linha (o lugar dele) vale como está no arquivo.
      ...(e.primeira ? { primeira: e.primeira } : {}),
      ...(antes && blocos.length ? { antes } : {}),
      ...(depois ? { depois } : {}),
      entrelinha: entre((e.entrelinha ?? 1) - reducao.linha, 0.5, 5),
      estilo: doParagrafo,
      itens,
    });
  }
  return blocos;
}

const corDoLink = (ctx: Contexto): EstiloTexto => {
  const c = ctx.tema.cores.get(ctx.troca.hlink ?? 'hlink');
  return /^[0-9a-f]{6}$/i.test(c ?? '') ? { cor: `#${c!.toLowerCase()}` } : {};
};

// Lugar e forma --------------------------------------------------------------------------------------------------------

function lugarDe(xfrm: No | undefined): Lugar | undefined {
  const off = filho(xfrm, 'off');
  const ext = filho(xfrm, 'ext');
  if (!off || !ext) return undefined;
  return { x: px(off.a.x), y: px(off.a.y), largura: Math.max(0, px(ext.a.cx)), altura: Math.max(0, px(ext.a.cy)), giro: ((Number(xfrm!.a.rot) || 0) / 60_000) % 360, espelhoH: ligado(xfrm!.a.flipH), espelhoV: ligado(xfrm!.a.flipV) };
}

/** Do espaço interno do grupo para o de fora. */
function mapaDoGrupo(xfrm: No | undefined, fora: Contexto['mapa']): Contexto['mapa'] {
  const g = lugarDe(xfrm);
  const ch = filho(xfrm, 'chExt');
  const co = filho(xfrm, 'chOff');
  if (!g || !ch || !co) return fora;
  const [cw, calt] = [px(ch.a.cx), px(ch.a.cy)];
  const [ex, ey] = [cw ? g.largura / cw : 1, calt ? g.altura / calt : 1];
  const [gx, gy] = [g.x + g.largura / 2, g.y + g.altura / 2];
  const rad = (g.giro * Math.PI) / 180;
  return (l) => {
    const largura = l.largura * ex;
    const altura = l.altura * ey;
    let dx = g.x + (l.x - px(co.a.x)) * ex + largura / 2 - gx;
    let dy = g.y + (l.y - px(co.a.y)) * ey + altura / 2 - gy;
    if (g.espelhoH) dx = -dx;
    if (g.espelhoV) dy = -dy;
    const espelhado = g.espelhoH !== g.espelhoV;
    const cx = gx + dx * Math.cos(rad) - dy * Math.sin(rad);
    const cy = gy + dx * Math.sin(rad) + dy * Math.cos(rad);
    return fora({ x: cx - largura / 2, y: cy - altura / 2, largura, altura, giro: (espelhado ? -l.giro : l.giro) + g.giro, espelhoH: l.espelhoH !== g.espelhoH, espelhoV: l.espelhoV !== g.espelhoV });
  };
}

/** Desenho livre (`a:custGeom`). Caminho que usa fórmulas do arquivo não é calculado: `undefined`. */
function formaLivre(cust: No, w: number, h: number): Forma | undefined {
  const caminhos = (filho(cust, 'pathLst')?.filhos ?? []).filter((c) => c.nome === 'path');
  let d = '';
  let aberta = true;
  for (const c of caminhos) {
    const ex = Number(c.a.w) ? w / Number(c.a.w) : 1 / 9525;
    const ey = Number(c.a.h) ? h / Number(c.a.h) : 1 / 9525;
    for (const x of c.filhos) {
      const v = x.filhos.filter((q) => q.nome === 'pt').map((q) => [Number(q.a.x) * ex, Number(q.a.y) * ey] as const);
      if (v.some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b))) return undefined;
      const comando = { moveTo: 'M', lnTo: 'L', cubicBezTo: 'C', quadBezTo: 'Q' }[x.nome];
      if (comando) d += comando + v.map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join(' ');
      else if (x.nome === 'close') {
        d += 'Z';
        aberta = false;
      } else if (x.nome === 'arcTo') return undefined;
      if (d.length > 500_000) return undefined;
    }
  }
  return d.startsWith('M') ? { d, caixa: [0, 0, w, h], ...(aberta ? { aberta } : {}) } : undefined;
}

function formaDe(spPr: No | undefined, l: Lugar): Forma {
  const cust = filho(spPr, 'custGeom');
  const livre = cust && formaLivre(cust, l.largura, l.altura);
  if (livre) return livre;
  const prst = filho(spPr, 'prstGeom');
  const ajustes = (filho(prst, 'avLst')?.filhos ?? []).map((g) => Number(/^val (-?\d+)$/.exec(g.a.fmla ?? '')?.[1] ?? NaN));
  return formaPronta(prst?.a.prst ?? 'rect', l.largura, l.altura, ajustes);
}

// Marcadores de lugar --------------------------------------------------------------------------------------------------

interface Marcado {
  tipo: string;
  idx: string | undefined;
  no: No;
}

const phDe = (sp: No): No | undefined => achar(sp, ['ph', 'txBody', 'spPr'])[0]?.nome === 'ph' ? achar(sp, ['ph'])[0] : undefined;
const familia = (tipo: string): string => (tipo === 'ctrTitle' || tipo === 'title' ? 'title' : ['dt', 'ftr', 'sldNum', 'hdr'].includes(tipo) ? tipo : 'body');

function marcados(raiz: No | undefined): Marcado[] {
  return achar(raiz ?? { nome: '', a: {}, filhos: [], texto: '' }, ['sp', 'pic', 'graphicFrame']).flatMap((no) => {
    const ph = phDe(no);
    return ph ? [{ tipo: ph.a.type ?? 'obj', idx: ph.a.idx, no }] : [];
  });
}

/** De quem o marcador herda: no leiaute pelo número (ou pelo tipo), no mestre pelo tipo. */
function herdados(ph: No, leiaute: Marcado[], mestre: Marcado[]): { tipo: string; pais: No[] } {
  const tipo = ph.a.type ?? 'obj';
  const doLeiaute = (ph.a.idx !== undefined ? leiaute.find((m) => m.idx === ph.a.idx && familia(m.tipo) === familia(ph.a.type ?? m.tipo)) : undefined) ?? leiaute.find((m) => (ph.a.idx === undefined || familia(tipo) !== 'body') && familia(m.tipo) === familia(tipo));
  const final = ph.a.type ?? doLeiaute?.tipo ?? tipo;
  const doMestre = mestre.find((m) => familia(m.tipo) === familia(final));
  return { tipo: final, pais: [doMestre?.no, doLeiaute?.no].filter((x) => x !== undefined) };
}

// Tabela ---------------------------------------------------------------------------------------------------------------

interface ParteDaTabela {
  fundo?: string;
  letra: EstiloTexto;
  borda?: Traco;
}
type EstiloTabela = Map<string, ParteDaTabela>;

/** "Estilo Médio 2 – Ênfase 1", o padrão do PowerPoint: o arquivo nem sempre traz a definição. */
const ESTILO_PADRAO = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';

function lerEstilosDeTabela(xml: string, ctx: Contexto): (id: string) => EstiloTabela {
  const raiz = xml ? arvore(xml).raiz : undefined;
  return (id) => {
    const r: EstiloTabela = new Map();
    const no = raiz?.filhos.find((s) => s.nome === 'tblStyle' && s.a.styleId === id);
    if (!no) {
      if (id !== ESTILO_PADRAO) return r;
      const c = (val: string, tint?: number) => corDe({ nome: '', a: {}, texto: '', filhos: [{ nome: 'schemeClr', a: { val }, texto: '', filhos: tint ? [{ nome: 'tint', a: { val: String(tint) }, filhos: [], texto: '' }] : [] }] }, ctx)?.cor;
      const borda = { cor: c('lt1') ?? '#ffffff', largura: 1.33 };
      r.set('wholeTbl', { fundo: c('accent1', 20_000), letra: { cor: c('dk1') }, borda });
      r.set('band1H', { fundo: c('accent1', 40_000), letra: {} });
      r.set('firstRow', { fundo: c('accent1'), letra: { cor: c('lt1'), negrito: true } });
      return r;
    }
    for (const p of no.filhos) {
      const tc = filho(p, 'tcStyle');
      const tx = filho(p, 'tcTxStyle');
      const cor = corDe(tx, ctx)?.cor;
      const borda = achar(filho(tc, 'tcBdr') ?? p, ['ln'])[0];
      const fundo = fundoDe(filho(tc, 'fill'), ctx)?.cor;
      const traco = tracoDe(borda, ctx);
      r.set(p.nome, { ...(fundo ? { fundo } : {}), letra: { ...(cor ? { cor } : {}), ...(tx?.a.b === 'on' ? { negrito: true } : {}), ...(tx?.a.i === 'on' ? { italico: true } : {}) }, ...(traco ? { borda: traco } : {}) });
    }
    return r;
  };
}

const ANCORA: Record<string, CaixaDeTexto['vertical']> = { t: 'topo', ctr: 'meio', b: 'base' };

function lerTabela(tbl: No, camadas: Niveis[], estilos: (id: string) => EstiloTabela, ctx: Contexto): TabelaDoSlide {
  const tblPr = filho(tbl, 'tblPr');
  const estilo = estilos((filho(tblPr, 'tableStyleId')?.texto ?? '').trim());
  const larguras = (filho(tbl, 'tblGrid')?.filhos ?? []).filter((g) => g.nome === 'gridCol').map((g) => px(g.a.w)).slice(0, 200);
  const trs = tbl.filhos.filter((f) => f.nome === 'tr').slice(0, 1000);
  const tem = (nome: string) => ligado(tblPr?.a[nome]);
  const linhas = trs.map((tr, i) => {
    const celulas: CelulaDoSlide[] = [];
    tr.filhos.filter((f) => f.nome === 'tc').forEach((tc, k, todas) => {
      if (ligado(tc.a.hMerge) || ligado(tc.a.vMerge)) return;
      const faixa = i - (tem('firstRow') ? 1 : 0);
      // Da parte mais geral à mais específica.
      const partes = ['wholeTbl', tem('bandRow') && faixa >= 0 && (faixa % 2 ? 'band2H' : 'band1H'), tem('lastCol') && k === todas.length - 1 && 'lastCol', tem('firstCol') && k === 0 && 'firstCol', tem('lastRow') && i === trs.length - 1 && 'lastRow', tem('firstRow') && i === 0 && 'firstRow']
        .flatMap((p) => (p && estilo.get(p) ? [estilo.get(p)!] : []));
      const tcPr = filho(tc, 'tcPr');
      const proprio = fundoDe(tcPr, ctx);
      const fundo = proprio === undefined ? partes.reduce<string | undefined>((f, p) => p.fundo ?? f, undefined) : proprio?.cor;
      const geral = partes.reduce<Traco | undefined>((b, p) => p.borda ?? b, undefined);
      const lado = (nome: string): Traco | undefined => {
        const t = tracoDe(filho(tcPr, nome), ctx);
        return t === undefined ? geral : (t ?? undefined);
      };
      const letra: Niveis = Array.from({ length: 9 }, () => ({ r: Object.assign({}, ...partes.map((p) => p.letra)) as EstiloTexto }));
      const corpo = filho(tc, 'txBody');
      celulas.push({
        colunas: entre(Number(tc.a.gridSpan) || 1, 1, 200),
        linhas: entre(Number(tc.a.rowSpan) || 1, 1, 1000),
        ...(fundo ? { fundo } : {}),
        bordas: [lado('lnT'), lado('lnR'), lado('lnB'), lado('lnL')],
        vertical: ANCORA[tcPr?.a.anchor ?? ''] ?? 'topo',
        blocos: corpo ? lerTexto(corpo, [...camadas, letra], ctx) : [],
      });
    });
    return { altura: px(tr.a.h), celulas };
  });
  return { larguras, linhas };
}

// Slide ----------------------------------------------------------------------------------------------------------------

interface Folha {
  raiz: No;
  ctx: Contexto;
}

interface Heranca {
  /** Estilos de texto do mestre, por família. */
  titulo: Niveis;
  corpo: Niveis;
  outros: Niveis;
  geral: Niveis;
  leiaute: Marcado[];
  mestre: Marcado[];
  tabelas: (id: string) => EstiloTabela;
  /** Desenho pronto de cada SmartArt, pelo identificador dos dados dele no slide. */
  diagramas: Map<string, Folha>;
}

/** O que o tema dá à forma pelo `p:style`. */
function doEstilo(sp: No, ctx: Contexto): { fundo?: Preenchimento; traco?: Traco; letra: EstiloTexto } {
  const st = filho(sp, 'style');
  const r: ReturnType<typeof doEstilo> = { letra: {} };
  if (!st) return r;
  const fillRef = filho(st, 'fillRef');
  const i = Number(fillRef?.a.idx) || 0;
  const fundo = i ? (i > 1000 ? ctx.tema.fundosDaPagina[i - 1001] : ctx.tema.fundos[i - 1]) : undefined;
  if (fundo) r.fundo = preenchimento(fundo, { ...ctx, cor: corDe(fillRef, ctx) }) ?? undefined;
  const lnRef = filho(st, 'lnRef');
  const ln = ctx.tema.tracos[(Number(lnRef?.a.idx) || 0) - 1];
  if (ln) r.traco = tracoDe(ln, { ...ctx, cor: corDe(lnRef, ctx) }) ?? undefined;
  const cor = corDe(filho(st, 'fontRef'), ctx);
  if (cor) r.letra.cor = cor.cor;
  return r;
}

/** `fundoDoGrupo`: o que `a:grpFill` repete. */
function lerForma(sp: No, ctx: Contexto, h: Heranca, fundoDoGrupo: Preenchimento | undefined): Elemento | null {
  const ph = phDe(sp);
  const { tipo, pais } = ph ? herdados(ph, h.leiaute, h.mestre) : { tipo: '', pais: [] as No[] };
  const cadeia = [...pais, sp];
  const ultimo = <T,>(ler: (no: No) => T | undefined): T | undefined => cadeia.reduce<T | undefined>((v, no) => ler(no) ?? v, undefined);
  const lugar = ultimo((no) => lugarDe(filho(filho(no, 'spPr'), 'xfrm')));
  if (!lugar) return null;
  const spPr = filho(sp, 'spPr');
  const tema = doEstilo(sp, ctx);

  const doArquivo = ultimo((no) => {
    const f = filho(filho(no, 'spPr'), 'grpFill') ? (fundoDoGrupo ?? null) : fundoDe(filho(no, 'spPr'), ctx);
    return f === undefined ? undefined : { f };
  });
  const ln = ultimo((no) => filho(filho(no, 'spPr'), 'ln'));
  const tracoProprio = tracoDe(ln, ctx);
  const geometria = ultimo((no) => {
    const p = filho(no, 'spPr');
    return filho(p, 'prstGeom') || filho(p, 'custGeom') ? p : undefined;
  });
  const forma = formaDe(geometria ?? spPr, lugar);
  const fundo = forma.aberta ? undefined : doArquivo ? (doArquivo.f ?? undefined) : tema.fundo;
  // `a:ln` só com a largura ou as pontas: a cor vem do tema.
  const traco = tracoProprio === undefined ? tema.traco && { ...tema.traco, ...(ln?.a.w ? { largura: entre(px(ln.a.w), 0.5, 60) } : {}) } : (tracoProprio ?? undefined);
  if (forma.aberta && traco) {
    const ponta = (nome: string) => !!filho(ln, nome) && (filho(ln, nome)!.a.type ?? 'none') !== 'none';
    const pontas = pontasDaLinha(forma.d, traco.largura, ponta('headEnd'), ponta('tailEnd'));
    if (pontas) forma.pontas = pontas;
  }

  let texto: CaixaDeTexto | undefined;
  const corpo = filho(sp, 'txBody');
  if (corpo) {
    const corpos = cadeia.flatMap((no) => filho(filho(no, 'txBody'), 'bodyPr') ?? []);
    const atributo = (n: string): string | undefined => corpos.reduce<string | undefined>((v, b) => b.a[n] ?? v, undefined);
    const ajuste = corpos.reduce<No | undefined>((v, b) => b.filhos.find((f) => ['normAutofit', 'noAutofit', 'spAutoFit'].includes(f.nome)) ?? v, undefined);
    const fam = familia(tipo);
    const doMestre = !ph ? h.outros : fam === 'title' ? h.titulo : fam === 'body' ? h.corpo : h.outros;
    const letra: Niveis = Array.from({ length: 9 }, () => ({ r: tema.letra }));
    const porcento = (v: string | undefined, padrao: number) => (v === undefined ? padrao : (parseFloat(v) || 0) / (v.includes('%') ? 100 : 100_000));
    const normal = ajuste?.nome === 'normAutofit' ? ajuste : undefined;
    const blocos = lerTexto(corpo, [h.geral, doMestre, letra, ...pais.map((p) => niveisDe(filho(filho(p, 'txBody'), 'lstStyle'), ctx))], ctx, { letra: entre(porcento(normal?.a.fontScale, 1), 0.1, 1), linha: entre(porcento(normal?.a.lnSpcReduction, 0), 0, 0.9) }, fam === 'title' && !!ph);
    const margem = (n: string, padrao: number) => (atributo(n) === undefined ? padrao : entre(px(atributo(n)), 0, 1000));
    const vert = atributo('vert') ?? 'horz';
    const colunas = entre(Number(atributo('numCol')) || 1, 1, 16);
    if (temConteudo(blocos))
      texto = {
        blocos,
        vertical: ANCORA[atributo('anchor') ?? ''] ?? 'topo',
        margens: margensNaForma([margem('tIns', 4.8), margem('rIns', 9.6), margem('bIns', 4.8), margem('lIns', 9.6)], forma, ctx.mapa(lugar)),
        ...(ligado(atributo('anchorCtr')) ? { centrado: true } : {}),
        ...(atributo('wrap') === 'none' ? { semQuebra: true } : {}),
        ...(normal ? { encolher: true } : {}),
        ...(colunas > 1 ? { colunas } : {}),
        ...(vert === 'vert270' ? { deitado: 'sobe' as const } : vert === 'horz' ? {} : { deitado: 'desce' as const }),
      };
  }
  // Marcador de lugar que ninguém preencheu não aparece na apresentação.
  if (!texto && !fundo && !traco) return null;
  return { tipo: 'forma', ...ctx.mapa(lugar), forma, ...(fundo ? { fundo } : {}), ...(traco ? { traco } : {}), ...(texto ? { texto } : {}) };
}

function lerImagem(pic: No, ctx: Contexto, h: Heranca): Elemento | null {
  const ph = phDe(pic);
  const lugar = [pic, ...(ph ? herdados(ph, h.leiaute, h.mestre).pais.reverse() : [])].map((no) => lugarDe(filho(filho(no, 'spPr'), 'xfrm'))).find((x) => x);
  if (!lugar) return null;
  const blip = filho(pic, 'blipFill');
  const imagem = imagemDe(filho(blip, 'blip'), ctx);
  if (!imagem) return null;
  const dados = achar(pic, ['cNvPr'])[0];
  const src = filho(blip, 'srcRect')?.a;
  const corte = (v: string | undefined) => entre((parseFloat(v ?? '') || 0) / 100_000, 0, 0.95);
  const recorte: [number, number, number, number] = [corte(src?.t), corte(src?.r), corte(src?.b), corte(src?.l)];
  const vale = recorte.some((x) => x > 0) && recorte[0] + recorte[2] < 1 && recorte[1] + recorte[3] < 1;
  return { tipo: 'imagem', ...ctx.mapa(lugar), imagem, alt: dados?.a.descr || dados?.a.title || '', ...(vale ? { recorte } : {}) };
}

function lerQuadro(q: No, ctx: Contexto, h: Heranca, saida: Elemento[]): void {
  const lugar = lugarDe(filho(q, 'xfrm'));
  const dados = filho(filho(q, 'graphic'), 'graphicData');
  if (!lugar || !dados) return;
  const tbl = filho(dados, 'tbl');
  const ids = achar(dados, ['relIds'])[0];
  const diagrama = ids && h.diagramas.get(ids.a['r:dm'] ?? '');
  const pic = achar(dados, ['pic'])[0];
  if (tbl) saida.push({ tipo: 'tabela', ...ctx.mapa(lugar), tabela: lerTabela(tbl, [h.geral, h.outros], h.tabelas, ctx) });
  else if (diagrama) {
    const mapa: Contexto['mapa'] = (l) => ctx.mapa({ ...l, x: l.x + lugar.x, y: l.y + lugar.y });
    lerElementos(filho(diagrama.raiz, 'spTree'), { ...diagrama.ctx, mapa }, h, saida);
  } else {
    // Objeto incorporado (planilha, equação): a imagem que o programa guardou dele.
    const imagem = pic && lerImagem(pic, ctx, h);
    if (imagem) saida.push({ ...imagem, ...ctx.mapa(lugar) });
    else saida.push({ tipo: 'ausente', ...ctx.mapa(lugar), nome: /chart/i.test(dados.a.uri ?? '') ? 'Gráfico' : /diagram/i.test(dados.a.uri ?? '') ? 'Diagrama' : 'Objeto' });
  }
}

/** `soFixos`: no mestre e no leiaute, os marcadores de lugar são modelo, não conteúdo. */
function lerElementos(no: No | undefined, ctx: Contexto, h: Heranca, saida: Elemento[], soFixos = false, fundoDoGrupo?: Preenchimento): void {
  for (const f of no?.filhos ?? []) {
    if (saida.length >= MAX_ELEMENTOS) return;
    if (ligado(achar(f, ['cNvPr'])[0]?.a.hidden)) continue;
    if (soFixos && f.nome !== 'grpSp' && phDe(f)) continue;
    if (f.nome === 'sp' || f.nome === 'cxnSp') {
      const e = lerForma(f, ctx, h, fundoDoGrupo);
      if (e) saida.push(e);
    } else if (f.nome === 'pic') {
      const e = lerImagem(f, ctx, h);
      if (e) saida.push(e);
    } else if (f.nome === 'graphicFrame') lerQuadro(f, ctx, h, saida);
    else if (f.nome === 'grpSp') {
      const pr = filho(f, 'grpSpPr');
      lerElementos(f, { ...ctx, mapa: mapaDoGrupo(filho(pr, 'xfrm'), ctx.mapa) }, h, saida, soFixos, fundoDe(pr, ctx) ?? fundoDoGrupo);
    } else if (f.nome === 'AlternateContent') {
      // A versão para programas que não conhecem o recurso costuma ser uma imagem dele.
      const reserva = filho(f, 'Fallback');
      lerElementos(reserva?.filhos.length ? reserva : filho(f, 'Choice'), ctx, h, saida, soFixos, fundoDoGrupo);
    }
  }
}

function fundoDaPagina(raiz: No, ctx: Contexto): Preenchimento | null | undefined {
  const bg = filho(filho(raiz, 'cSld'), 'bg');
  const pr = filho(bg, 'bgPr');
  if (pr) return fundoDe(pr, ctx);
  const ref = filho(bg, 'bgRef');
  if (!ref) return undefined;
  const cor = corDe(ref, ctx);
  const i = Number(ref.a.idx) || 0;
  const f = i > 1000 ? ctx.tema.fundosDaPagina[i - 1001] : ctx.tema.fundos[i - 1];
  return f ? preenchimento(f, { ...ctx, cor }) : solido(cor);
}

function lerTema(xml: string): Tema {
  const raiz = filho(xml ? arvore(xml).raiz : undefined, 'themeElements');
  const cores = new Map<string, string>();
  for (const c of filho(raiz, 'clrScheme')?.filhos ?? []) {
    const v = c.filhos[0];
    cores.set(c.nome, v?.a.lastClr ?? v?.a.val ?? '');
  }
  const fontes = filho(raiz, 'fontScheme');
  const fonte = (nome: string) => filho(filho(fontes, nome), 'latin')?.a.typeface ?? '';
  const formatos = filho(raiz, 'fmtScheme');
  const lista = (nome: string) => filho(formatos, nome)?.filhos ?? [];
  return { cores, titulo: fonte('majorFont'), corpo: fonte('minorFont'), fundos: lista('fillStyleLst'), fundosDaPagina: lista('bgFillStyleLst'), tracos: lista('lnStyleLst') };
}

const TROCA = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };

export async function lerApresentacao({ zip, principal, xml }: Pacote): Promise<Apresentacao> {
  const raiz = arvore(xml).raiz;
  const rels = new Map((await relacoes(zip, principal)).map((r) => [r.id, r]));
  const partes = (filho(raiz, 'sldIdLst')?.filhos ?? []).flatMap((s) => {
    const r = rels.get(s.a['r:id'] ?? '');
    return r && !r.externa && zip.tem(r.alvo) ? [r.alvo] : [];
  });
  if (!partes.length) throw new ErroArquivo('A apresentação não tem nenhum slide. Baixe-a pelo SEI para conferir.');

  const folhas = new Map<string, Promise<{ raiz: No; rels: Relacao[] }>>();
  const abrir = async (nome: string) => ({ raiz: arvore(await lerParte(zip, nome)).raiz, rels: await relacoes(zip, nome) });
  /** Mestre, leiaute e tema servem a vários slides. */
  const guardada = (nome: string) => {
    let f = folhas.get(nome);
    if (!f) folhas.set(nome, (f = abrir(nome)));
    return f;
  };
  const temas = new Map<string, Promise<Tema>>();
  const temaDe = (nome: string | undefined): Promise<Tema> => {
    let t = temas.get(nome ?? '');
    if (!t) temas.set(nome ?? '', (t = (async () => lerTema(nome ? await lerParte(zip, nome) : ''))()));
    return t;
  };
  const alvo = (rs: Relacao[], tipo: string): string | undefined => rs.find((r) => r.tipo === tipo && !r.externa && zip.tem(r.alvo))?.alvo;

  // Só os slides visíveis entram na lista, mas `show="0"` está dentro de cada um.
  const slides: Array<{ n: number; parte: string }> = [];
  let ocultos = 0;
  for (const [i, parte] of partes.slice(0, MAX_SLIDES).entries()) {
    const { texto } = await zip.texto(parte, 16_384);
    const abertura = /<(?:\w+:)?sld\s[^>]*>/.exec(texto)?.[0] ?? '';
    if (/\sshow\s*=\s*["'](0|false)["']/.test(abertura)) ocultos += 1;
    else slides.push({ n: i + 1, parte });
  }
  if (!slides.length) throw new ErroArquivo('Todos os slides da apresentação estão ocultos. Baixe-a pelo SEI para ver.');

  const estilosDeTabela = [...rels.values()].find((r) => r.tipo === 'tableStyles' && zip.tem(r.alvo))?.alvo;
  const tamanhoDaPagina = filho(raiz, 'sldSz')?.a;

  return {
    largura: entre(px(tamanhoDaPagina?.cx) || 960, 50, 10_000),
    altura: entre(px(tamanhoDaPagina?.cy) || 720, 50, 10_000),
    slides: slides.map((s) => s.n),
    ocultos,
    cortada: partes.length > MAX_SLIDES,
    async lerSlide(i): Promise<Slide> {
      const { n, parte } = slides[i]!;
      const slide = await abrir(parte);
      const nomeLeiaute = alvo(slide.rels, 'slideLayout');
      const leiaute = nomeLeiaute ? await guardada(nomeLeiaute) : undefined;
      const nomeMestre = leiaute && alvo(leiaute.rels, 'slideMaster');
      const mestre = nomeMestre ? await guardada(nomeMestre) : undefined;
      const tema = await temaDe(mestre && alvo(mestre.rels, 'theme'));
      let troca: Record<string, string> = { ...TROCA, ...filho(mestre?.raiz, 'clrMap')?.a };
      const contexto = (f: { raiz: No; rels: Relacao[] }): Contexto => {
        const outra = filho(filho(f.raiz, 'clrMapOvr'), 'overrideClrMapping')?.a;
        if (outra) troca = { ...troca, ...outra };
        return { tema, troca, rels: new Map(f.rels.map((r) => [r.id, r])), mapa: (l) => l, numero: n };
      };
      const ctxMestre = mestre && contexto(mestre);
      const ctxLeiaute = leiaute && contexto(leiaute);
      const ctx = contexto(slide);

      const txStyles = filho(mestre?.raiz, 'txStyles');
      const arvoreDe = (r: No | undefined) => filho(filho(r, 'cSld'), 'spTree');
      const diagramas: Heranca['diagramas'] = new Map();
      for (const r of slide.rels.filter((x) => x.tipo === 'diagramData' && !x.externa && zip.tem(x.alvo))) {
        const id = achar((await abrir(r.alvo)).raiz, ['dataModelExt'])[0]?.a.relId;
        const d = slide.rels.find((x) => x.id === id && !x.externa && zip.tem(x.alvo));
        if (!d) continue;
        const f = await abrir(d.alvo);
        diagramas.set(r.id, { raiz: f.raiz, ctx: { ...ctx, rels: new Map(f.rels.map((x) => [x.id, x])) } });
      }
      const h: Heranca = {
        // As cores dos estilos do mestre seguem a troca de cores do próprio slide.
        titulo: niveisDe(filho(txStyles, 'titleStyle'), ctx),
        corpo: niveisDe(filho(txStyles, 'bodyStyle'), ctx),
        outros: niveisDe(filho(txStyles, 'otherStyle'), ctx),
        geral: niveisDe(filho(raiz, 'defaultTextStyle'), ctx),
        leiaute: marcados(arvoreDe(leiaute?.raiz)),
        mestre: marcados(arvoreDe(mestre?.raiz)),
        tabelas: lerEstilosDeTabela(estilosDeTabela ? await lerParte(zip, estilosDeTabela) : '', ctx),
        diagramas,
      };

      const elementos: Elemento[] = [];
      const mostra = (r: No | undefined) => !['0', 'false'].includes(r?.a.showMasterSp ?? '1');
      if (mostra(slide.raiz)) {
        if (mestre && mostra(leiaute?.raiz)) lerElementos(arvoreDe(mestre.raiz), ctxMestre!, h, elementos, true);
        if (leiaute) lerElementos(arvoreDe(leiaute.raiz), ctxLeiaute!, h, elementos, true);
      }
      const dosModelos = elementos.length;
      lerElementos(arvoreDe(slide.raiz), ctx, h, elementos);

      const fundo = fundoDaPagina(slide.raiz, ctx) ?? (leiaute && fundoDaPagina(leiaute.raiz, ctxLeiaute!)) ?? (mestre && fundoDaPagina(mestre.raiz, ctxMestre!));

      let anotacoes: Bloco[] = [];
      const notas = alvo(slide.rels, 'notesSlide');
      if (notas) {
        const f = await abrir(notas);
        const ctxNotas: Contexto = { ...ctx, rels: new Map(f.rels.map((r) => [r.id, r])) };
        const corpo = marcados(arvoreDe(f.raiz)).find((m) => m.tipo === 'body');
        const blocos = corpo ? lerTexto(filho(corpo.no, 'txBody') ?? corpo.no, [], ctxNotas) : [];
        if (temConteudo(blocos)) anotacoes = blocos;
      }
      return { titulo: tituloDe(elementos.slice(dosModelos)), ...(fundo ? { fundo } : {}), elementos, anotacoes, temComentarios: slide.rels.some((r) => r.tipo === 'comments') };
    },
    imagem: leitorDeImagens(zip),
  };
}

/** O texto do título do slide, numa linha. */
export function tituloDe(elementos: Elemento[]): string {
  for (const e of elementos) {
    if (e.tipo !== 'forma') continue;
    const t = (e.texto?.blocos ?? []).flatMap((b) => (b.tipo === 'p' && b.titulo ? b.itens.map((i) => ('texto' in i ? i.texto : '')) : [])).join('');
    if (t.trim()) return t.replace(/\s+/g, ' ').trim();
  }
  return '';
}
