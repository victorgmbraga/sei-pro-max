/**
 * Leitura de planilha .ods (OpenDocument, do LibreOffice) para o leitor do painel: só leitura, sem DOM, sem rede, sem
 * biblioteca. O arquivo guarda, junto do valor, o texto como aparecia na tela (`text:p`): é ele que sai aqui, sem
 * refazer o formato. Fórmula não é calculada, macro não é lida e endereço externo não é buscado.
 */
import { filho } from './arvore';
import { ErroArquivo } from './erro';
import { numeroGeral } from './formato';
import { LARGURA_PADRAO, MAX_COLUNAS, MAX_LINHAS, MAX_MESCLAS, montarGrade, type Aba, type Alinhamento, type Celula, type GradeLida, type Planilha } from './grade';
import { espacos, fundoOdf, juntarBrancos, lerEstilosOdf, medida, negritoOdf, vezes, type EstilosOdf } from './odf';
import type { Pacote } from './pacote';
import { decodificar, percorrerXml } from './xml';

const ALINHAR: Record<string, Alinhamento> = { start: 'esquerda', left: 'esquerda', justify: 'esquerda', center: 'centro', end: 'direita', right: 'direita' };

type EstiloCelula = Pick<Celula, 'negrito' | 'italico' | 'quebrar' | 'fundo'> & { alinhar?: Alinhamento };

function estiloDeCelula(estilos: EstilosOdf): (nome: string) => EstiloCelula {
  const prontos = new Map<string, EstiloCelula>();
  return (nome) => {
    let r = prontos.get(nome);
    if (r) return r;
    r = {};
    let alinhar: Alinhamento | undefined;
    let peloValor = false;
    const padrao = estilos.padrao('table-cell');
    for (const no of [...(padrao ? [padrao] : []), ...estilos.cadeia('table-cell', nome).map((e) => e.no)]) {
      const t = filho(no, 'text-properties')?.a;
      const c = filho(no, 'table-cell-properties')?.a;
      const p = filho(no, 'paragraph-properties')?.a;
      if (t?.['font-weight']) r.negrito = negritoOdf(t['font-weight']);
      if (t?.['font-style']) r.italico = t['font-style'] !== 'normal';
      if (c?.['background-color']) r.fundo = fundoOdf(c['background-color']);
      // A quebra dita no estilo padrão não vale: o LibreOffice a grava em planilha vinda do Excel e ele mesmo a ignora.
      if (c?.['wrap-option'] && no !== padrao) r.quebrar = c['wrap-option'] === 'wrap';
      if (c?.['text-align-source']) peloValor = c['text-align-source'] === 'value-type';
      if (p?.['text-align']) alinhar = ALINHAR[p['text-align']];
    }
    if (alinhar && !peloValor) r.alinhar = alinhar;
    prontos.set(nome, r);
    return r;
  };
}

/** `of:=SUM([.A1:.B2])` -> `SUM(A1:B2)`. */
const formulaLegivel = (f: string): string => f.replace(/^\w+:(?==)/, '').replace(/^=/, '').replace(/\[([^\]]*)\]/g, (_, r: string) => r.replace(/(^|:)\./g, '$1'));

/** Valor sem o texto que aparecia na tela: o LibreOffice sempre grava os dois, outros programas nem sempre. */
function textoDoValor(a: Record<string, string>): string {
  switch (a['value-type']) {
    case 'float':
    case 'currency':
    case 'percentage': {
      const n = Number(a.value);
      if (!a.value || !Number.isFinite(n)) return '';
      return a['value-type'] === 'percentage' ? `${numeroGeral(Number((n * 100).toPrecision(12)))}%` : numeroGeral(n);
    }
    case 'date': {
      const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(a['date-value'] ?? '');
      return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] && m[4] !== '00:00' ? ` ${m[4]}` : ''}` : (a['date-value'] ?? '');
    }
    case 'time': {
      const m = /^PT(\d+)H(\d+)M(\d+)/.exec(a['time-value'] ?? '');
      return m ? m.slice(1).map((x) => x.padStart(2, '0')).join(':') : (a['time-value'] ?? '');
    }
    case 'boolean':
      return a['boolean-value'] === 'true' ? 'VERDADEIRO' : 'FALSO';
    default:
      return a['string-value'] ?? '';
  }
}

const NUMERICOS = new Set(['float', 'currency', 'percentage', 'date', 'time']);

function celulaDe(a: Record<string, string>, escrito: string, e: EstiloCelula): Celula | null {
  const tipo = a['value-type'] ?? '';
  const erro = a['calcext:value-type'] === 'error';
  const numero = NUMERICOS.has(tipo) && !erro;
  let texto = escrito || textoDoValor(a);
  if (!texto && a.formula && !tipo) texto = `=${formulaLegivel(a.formula)}`;
  if (!texto && !e.fundo) return null;
  return {
    texto,
    alinhar: e.alinhar ?? (numero ? 'direita' : tipo === 'boolean' || erro ? 'centro' : 'esquerda'),
    ...(numero ? { numero } : {}),
    ...(e.negrito ? { negrito: true } : {}),
    ...(e.italico ? { italico: true } : {}),
    ...(e.quebrar || texto.includes('\n') ? { quebrar: true } : {}),
    ...(e.fundo ? { fundo: e.fundo } : {}),
    ...(a.formula ? { formula: formulaLegivel(a.formula) } : {}),
  };
}

/** Desenhos, dentro de uma célula ou soltos sobre a folha. */
const DESENHOS = new Set(['shapes', 'frame', 'custom-shape', 'g', 'line', 'rect', 'ellipse', 'circle', 'polyline', 'polygon', 'regular-polygon', 'path', 'connector', 'caption', 'control', 'measure']);
/** Dentro da aba, mas fora do texto das células. */
const FORA = new Set([...DESENHOS, 'annotation', 'forms', 'table-source', 'scenario', 'named-expressions', 'conditional-formats', 'sparkline-groups', 'detective']);
const oculta = (a: Record<string, string>): boolean => a.visibility === 'collapse' || a.visibility === 'filter';

interface Contexto {
  celula: (nome: string) => EstiloCelula;
  /** Em caracteres; 0: o arquivo não diz. */
  largura: (nome: string | undefined) => number;
}

function montarAba(xml: string, cortado: boolean, ctx: Contexto): Aba {
  const porLinha: GradeLida['porLinha'] = new Map();
  const linhasOcultas = new Set<number>();
  const faixas: GradeLida['faixas'] = [];
  const mesclas: GradeLida['mesclas'] = [];
  let linhasCortadas = cortado;
  let colunasCortadas = false;
  let temDesenho = false;
  let passou = false;

  const estiloDaColuna: string[] = [];
  let ultimaFaixa = 0;

  let linha = 1;
  let repetir = 1;
  let estiloDaLinha = '';
  let celulas = new Map<number, Celula>();
  let daLinha: Array<{ c: number; colunas: number; linhas: number }> = [];
  let temTexto = false;
  /** Linhas só com fundo: entram se depois delas houver alguma com texto (a folha pintada vai até a linha 1.048.576). */
  let pendentes: Array<{ de: number; ate: number; celulas: Map<number, Celula> }> = [];

  let coluna = 1;
  let celula: Record<string, string> | null = null;
  let texto = '';
  let paragrafos = 0;
  let emParagrafo = 0;
  let aposEspaco = true;
  let fora = 0;

  const guardar = (de: number, ate: number, cs: Map<number, Celula>) => {
    for (let l = de; l <= Math.min(ate, MAX_LINHAS); l += 1) porLinha.set(l, new Map(cs));
  };
  const fecharCelula = (a: Record<string, string>) => {
    const n = vezes(a['number-columns-repeated']);
    const de = coluna;
    coluna += n;
    if (de > MAX_COLUNAS) {
      if (texto || a['value-type']) colunasCortadas = temTexto = true;
      return;
    }
    const ate = Math.min(de + n - 1, MAX_COLUNAS);
    const colunas = vezes(a['number-columns-spanned']);
    const linhas = vezes(a['number-rows-spanned']);
    if (colunas > 1 || linhas > 1) daLinha.push({ c: de, colunas, linhas });
    const proprio = a['style-name'] || estiloDaLinha;
    for (let c = de; c <= ate; c += 1) {
      const x = celulaDe(a, texto, ctx.celula(proprio || (estiloDaColuna[c] ?? '')));
      if (!x) continue;
      celulas.set(c, x);
      if (x.texto) temTexto = true;
    }
    if (de + n - 1 > MAX_COLUNAS && celulas.get(ate)?.texto) colunasCortadas = true;
  };
  const fecharLinha = () => {
    const ate = linha + repetir - 1;
    if (temTexto && linha > MAX_LINHAS) {
      linhasCortadas = passou = true;
      return;
    }
    if (temTexto) {
      for (const p of pendentes) guardar(p.de, p.ate, p.celulas);
      pendentes = [];
      guardar(linha, ate, celulas);
      if (ate > MAX_LINHAS) linhasCortadas = true;
    } else if (celulas.size && linha <= MAX_LINHAS) pendentes.push({ de: linha, ate, celulas });
    for (const m of daLinha)
      for (let l = linha; l <= Math.min(ate, MAX_LINHAS) && mesclas.length < MAX_MESCLAS; l += 1) mesclas.push({ c1: m.c, l1: l, c2: m.c + m.colunas - 1, l2: l + m.linhas - 1 });
    linha = ate + 1;
  };

  percorrerXml(xml, {
    abre(nome, a) {
      if (fora || FORA.has(nome)) {
        fora += 1;
        if (DESENHOS.has(nome)) temDesenho = true;
        return;
      }
      switch (nome) {
        case 'table-column': {
          const n = vezes(a['number-columns-repeated']);
          const de = ultimaFaixa + 1;
          ultimaFaixa += n;
          faixas.push({ de, ate: ultimaFaixa, largura: ctx.largura(a['style-name']), oculta: oculta(a) });
          for (let c = de; c <= Math.min(ultimaFaixa, MAX_COLUNAS); c += 1) estiloDaColuna[c] = a['default-cell-style-name'] ?? '';
          break;
        }
        case 'table-row':
          repetir = vezes(a['number-rows-repeated']);
          estiloDaLinha = a['default-cell-style-name'] ?? '';
          celulas = new Map();
          daLinha = [];
          temTexto = false;
          coluna = 1;
          if (oculta(a)) for (let l = linha; l < linha + repetir && l <= MAX_LINHAS; l += 1) linhasOcultas.add(l);
          break;
        case 'table-cell':
          celula = a;
          texto = '';
          paragrafos = emParagrafo = 0;
          break;
        case 'covered-table-cell':
          coluna += vezes(a['number-columns-repeated']);
          break;
        case 'p':
        case 'h':
          if (!celula) break;
          if (paragrafos) texto += '\n';
          paragrafos += 1;
          emParagrafo += 1;
          aposEspaco = true;
          break;
        case 's':
        case 'tab':
        case 'line-break':
          if (!celula || !emParagrafo) break;
          texto += nome === 's' ? espacos(a.c) : nome === 'tab' ? ' ' : '\n';
          aposEspaco = nome === 'line-break';
          break;
      }
    },
    fecha(nome) {
      if (fora) {
        fora -= 1;
        return;
      }
      if (nome === 'p' || nome === 'h') emParagrafo = Math.max(0, emParagrafo - 1);
      else if (nome === 'table-cell' && celula) {
        fecharCelula(celula);
        celula = null;
      } else if (nome === 'table-row') fecharLinha();
    },
    texto(t) {
      if (fora || !celula || !emParagrafo) return;
      const s = juntarBrancos(t, aposEspaco);
      if (!s) return;
      texto += s;
      aposEspaco = s.endsWith(' ');
    },
    parar: () => passou,
  });
  // Desenhos soltos vêm antes das linhas (`table:shapes`); os presos a células que não foram lidas ficam sem aviso.
  return montarGrade({ porLinha, linhasOcultas, faixas, mesclas, padrao: LARGURA_PADRAO, linhasCortadas, colunasCortadas, temDesenho });
}

const atributo = (marca: string, nome: string): string => decodificar(new RegExp(`\\s${nome}="([^"]*)"|\\s${nome}='([^']*)'`).exec(marca)?.slice(1).find((x) => x !== undefined) ?? '');

/** Onde começa e termina cada aba: procura direta, porque varrer a planilha inteira só para isso custaria caro. */
function localizarAbas(xml: string): Array<{ nome: string; estilo: string; de: number; ate: number }> {
  const r: Array<{ nome: string; estilo: string; de: number; ate: number }> = [];
  let nivel = 0;
  for (const m of xml.matchAll(/<table:table(?=[\s>])(?:"[^"]*"|'[^']*'|[^"'>])*>|<\/table:table>/g)) {
    if (m[0].startsWith('</')) {
      nivel -= 1;
      if (nivel === 0) r.at(-1)!.ate = m.index;
      nivel = Math.max(0, nivel);
    } else if (!m[0].endsWith('/>')) {
      if (nivel === 0) r.push({ nome: atributo(m[0], 'table:name'), estilo: atributo(m[0], 'table:style-name'), de: m.index + m[0].length, ate: -1 });
      nivel += 1;
    }
  }
  return r;
}

export async function lerPlanilhaOdf(pacote: Pacote): Promise<Planilha> {
  const { xml } = pacote;
  const estilos = await lerEstilosOdf(pacote);
  const visivel = (estilo: string): boolean =>
    estilos.cadeia('table', estilo).reduce((v, e) => {
      const d = filho(e.no, 'table-properties')?.a['table:display'];
      return d === undefined ? v : d !== 'false';
    }, true);
  // Cópia guardada de planilha externa, para as fórmulas que apontam para ela: não é aba deste arquivo.
  const todas = localizarAbas(xml).filter((a) => !/^'[^']*'#/.test(a.nome));
  const abas = todas.filter((a) => visivel(a.estilo));
  if (!abas.length) throw new ErroArquivo('A planilha não tem nenhuma aba com células. Baixe-a pelo SEI para abrir.');
  const ctx: Contexto = {
    celula: estiloDeCelula(estilos),
    largura(nome) {
      const px = estilos.cadeia('table-column', nome).reduce<number | undefined>((v, e) => medida(filho(e.no, 'table-column-properties')?.a['column-width']) ?? v, undefined);
      // A interface desenha cada coluna com 7 px por caractere mais 12 de respiro.
      return px ? Math.max(1, (px - 12) / 7) : 0;
    },
  };
  return {
    abas: abas.map((a) => a.nome),
    abasOcultas: todas.length - abas.length,
    async lerAba(i) {
      const { de, ate } = abas[i]!;
      return ate < 0 ? montarAba(xml.slice(de), true, ctx) : montarAba(xml.slice(de, ate), false, ctx);
    },
  };
}
