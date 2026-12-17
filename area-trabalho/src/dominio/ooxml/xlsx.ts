/**
 * Leitura de planilha .xlsx (Office Open XML) para o leitor do painel: só leitura, sem DOM, sem rede, sem biblioteca.
 *
 * Mostra o que a pessoa veria nas células: o valor guardado no arquivo (as fórmulas NÃO são recalculadas), com o
 * formato de número, negrito, itálico, alinhamento, cor de fundo, mesclagem e largura das colunas. Nada do arquivo é
 * executado nem vira HTML: macro, conexão externa, imagem, gráfico e link ficam de fora.
 *
 * Arquivo vem de terceiros: tudo tem teto (bytes descompactados, linhas, colunas, células mescladas), e cada aba só é
 * lida quando a pessoa a abre.
 */
import { ErroArquivo } from './erro';
import { codigoDoFormato, formatar } from './formato';
import { LARGURA_PADRAO, MAX_COLUNAS, MAX_LINHAS, MAX_MESCLAS, montarGrade, type Aba, type Alinhamento, type Celula, type GradeLida, type Planilha } from './grade';
import { lerParte, MB, relacoes, type Pacote } from './pacote';
import { percorrerXml } from './xml';

/** Teto da aba descompactada: passou, mostra só o começo. */
const MAX_ABA = 64 * MB;
// Endereços ------------------------------------------------------------------------------------------------------------

/** "AB12" -> { c: 28, l: 12 }. */
function endereco(ref: string | undefined): { c: number; l: number } | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d{1,7})$/.exec(ref ?? '');
  if (!m) return null;
  let c = 0;
  for (const x of m[1]!) c = c * 26 + x.charCodeAt(0) - 64;
  return { c, l: Number(m[2]) };
}

// Estilos --------------------------------------------------------------------------------------------------------------

interface Estilo {
  formato: string;
  negrito: boolean;
  italico: boolean;
  fundo?: string;
  alinhar?: Alinhamento;
  quebrar: boolean;
}

const ligado = (a: Record<string, string>): boolean => a.val === undefined || a.val === '1' || a.val === 'true';

/** Clareia (`tint` > 0) ou escurece uma cor do tema. O Excel faz em HSL; por canal dá o mesmo resultado a olho nu. */
function comTinta(hex: string, tinta: number): string {
  if (!tinta) return hex;
  const t = Math.max(-1, Math.min(1, tinta));
  return hex.replace(/../g, (h) => {
    const v = parseInt(h, 16);
    return Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t).toString(16).padStart(2, '0');
  });
}

function corDe(a: Record<string, string>, tema: string[]): string | undefined {
  const rgb = /^(?:[0-9a-f]{2})?([0-9a-f]{6})$/i.exec(a.rgb ?? '')?.[1] ?? (a.theme ? tema[Number(a.theme)] : undefined);
  return rgb ? `#${comTinta(rgb.toLowerCase(), Number(a.tint) || 0)}` : undefined;
}

/** As cores do tema na ordem do atributo `theme` (claro e escuro trocados em relação ao arquivo do tema). */
function lerTema(xml: string): string[] {
  const cores: string[] = [];
  let dentro = false;
  let acabou = false;
  percorrerXml(xml, {
    abre(nome, a) {
      if (nome === 'clrScheme') dentro = true;
      else if (dentro && (nome === 'srgbClr' || nome === 'sysClr')) cores.push(/^[0-9a-f]{6}$/i.exec(a.lastClr ?? a.val ?? '')?.[0] ?? '');
    },
    fecha(nome) {
      if (nome === 'clrScheme') acabou = true;
    },
    parar: () => acabou,
  });
  const [dk1 = '', lt1 = '', dk2 = '', lt2 = '', ...resto] = cores;
  return [lt1, dk1, lt2, dk2, ...resto];
}

function lerEstilos(xml: string, tema: string[]): Estilo[] {
  const proprios = new Map<number, string>();
  const fontes: Array<{ negrito: boolean; italico: boolean }> = [];
  const fundos: Array<string | undefined> = [];
  const estilos: Estilo[] = [];
  // `fonts`, `fills` e `cellXfs` são filhos diretos; `dxfs` repete os mesmos nomes por dentro e não interessa.
  let secao = '';
  let solido = false;
  percorrerXml(xml, {
    abre(nome, a) {
      if (['numFmts', 'fonts', 'fills', 'cellXfs', 'cellStyleXfs', 'dxfs', 'borders'].includes(nome)) secao = nome;
      else if (secao === 'numFmts' && nome === 'numFmt') proprios.set(Number(a.numFmtId), a.formatCode ?? '');
      else if (secao === 'fonts') {
        if (nome === 'font') fontes.push({ negrito: false, italico: false });
        else if (nome === 'b') fontes.at(-1)!.negrito = ligado(a);
        else if (nome === 'i') fontes.at(-1)!.italico = ligado(a);
      } else if (secao === 'fills') {
        if (nome === 'fill') fundos.push(undefined);
        else if (nome === 'patternFill') solido = a.patternType === 'solid';
        else if (nome === 'fgColor' && solido) fundos[fundos.length - 1] = corDe(a, tema);
      } else if (secao === 'cellXfs') {
        if (nome === 'xf') {
          const fonte = fontes[Number(a.fontId)];
          const fundo = fundos[Number(a.fillId)];
          estilos.push({
            formato: codigoDoFormato(Number(a.numFmtId) || 0, proprios),
            negrito: !!fonte?.negrito,
            italico: !!fonte?.italico,
            quebrar: false,
            // Fundo branco é o papel: no tema escuro, a célula fica como as outras.
            ...(fundo && fundo !== '#ffffff' ? { fundo } : {}),
          });
        } else if (nome === 'alignment' && estilos.length) {
          const e = estilos.at(-1)!;
          const h = a.horizontal;
          if (h === 'center' || h === 'centerContinuous') e.alinhar = 'centro';
          else if (h === 'right') e.alinhar = 'direita';
          else if (h === 'left') e.alinhar = 'esquerda';
          e.quebrar = a.wrapText === '1' || a.wrapText === 'true';
        }
      }
    },
    fecha(nome) {
      if (nome === secao) secao = '';
    },
  });
  return estilos;
}

// Textos ---------------------------------------------------------------------------------------------------------------

/** Caractere de controle que o Excel escreve como `_x000D_`. */
const semEscapes = (t: string): string => (t.includes('_x') ? t.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))) : t).replace(/\r\n?/g, '\n');

function lerTextos(xml: string): string[] {
  const textos: string[] = [];
  let atual = '';
  let emT = false;
  let fonetico = false; // leitura em japonês (`rPh`): não é o texto da célula
  percorrerXml(xml, {
    abre(nome) {
      if (nome === 'si') atual = '';
      else if (nome === 'rPh') fonetico = true;
      else if (nome === 't') emT = true;
    },
    fecha(nome) {
      if (nome === 't') emT = false;
      else if (nome === 'rPh') fonetico = false;
      else if (nome === 'si') textos.push(semEscapes(atual));
    },
    texto(t) {
      if (emT && !fonetico) atual += t;
    },
  });
  return textos;
}

// Aba ------------------------------------------------------------------------------------------------------------------

interface Contexto {
  textos: string[];
  estilos: Estilo[];
  data1904: boolean;
}

function celulaDe(a: Record<string, string>, valor: string, interno: string, formula: string, ctx: Contexto): Celula | null {
  const e = ctx.estilos[Number(a.s) || 0];
  let texto = '';
  let numero = false;
  let padrao: Alinhamento = 'esquerda';
  switch (a.t) {
    case 's':
      texto = valor ? (ctx.textos[Number(valor)] ?? '') : '';
      break;
    case 'inlineStr':
      texto = semEscapes(interno);
      break;
    case 'str':
      texto = semEscapes(valor);
      break;
    case 'b':
      texto = valor === '1' ? 'VERDADEIRO' : valor === '0' ? 'FALSO' : '';
      padrao = 'centro';
      break;
    case 'e':
      texto = valor;
      padrao = 'centro';
      break;
    case 'd': {
      const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(valor);
      texto = m ? `${m[3]}/${m[2]}/${m[1]}${m[4] && m[4] !== '00:00' ? ` ${m[4]}` : ''}` : valor;
      numero = true;
      padrao = 'direita';
      break;
    }
    default: {
      const n = Number(valor);
      if (valor.trim() && Number.isFinite(n)) {
        texto = formatar(n, e?.formato ?? '', ctx.data1904);
        numero = true;
        padrao = 'direita';
      } else texto = valor;
    }
  }
  // Fórmula que o programa de origem não calculou: mostra a fórmula em vez de uma célula vazia.
  if (!texto && formula && !valor) texto = `=${formula}`;
  if (!texto && !e?.fundo) return null;
  return {
    texto,
    alinhar: e?.alinhar ?? padrao,
    ...(numero ? { numero } : {}),
    ...(e?.negrito ? { negrito: true } : {}),
    ...(e?.italico ? { italico: true } : {}),
    ...(e?.quebrar || texto.includes('\n') ? { quebrar: true } : {}),
    ...(e?.fundo ? { fundo: e.fundo } : {}),
    ...(formula ? { formula } : {}),
  };
}

function montarAba(xml: string, cortado: boolean, ctx: Contexto): Aba {
  const porLinha: GradeLida['porLinha'] = new Map();
  const linhasOcultas = new Set<number>();
  const faixas: GradeLida['faixas'] = [];
  const mesclas: GradeLida['mesclas'] = [];
  let padrao = LARGURA_PADRAO;
  let linhasCortadas = cortado;
  let colunasCortadas = false;
  let temDesenho = false;
  let passou = false;

  let linha = 0;
  let coluna = 0;
  let celula: Record<string, string> | null = null;
  let valor = '';
  let interno = '';
  let formula = '';
  let em = '';
  let fonetico = false;

  const visitante = {
    abre(nome: string, a: Record<string, string>) {
      if (nome === 'c') {
        const r = endereco(a.r);
        coluna = r ? r.c : coluna + 1;
        celula = a;
        valor = interno = formula = '';
      } else if (nome === 'v' || nome === 't' || nome === 'f') em = nome;
      else if (nome === 'rPh') fonetico = true;
      else if (nome === 'row') {
        linha = Number(a.r) || linha + 1;
        coluna = 0;
        if (linha > MAX_LINHAS) passou = true;
        else if (a.hidden === '1' || a.hidden === 'true') linhasOcultas.add(linha);
      } else if (nome === 'col') {
        faixas.push({ de: Number(a.min) || 0, ate: Number(a.max) || 0, largura: Number(a.width) || 0, oculta: a.hidden === '1' || a.hidden === 'true' });
      } else if (nome === 'sheetFormatPr') padrao = Number(a.defaultColWidth) || LARGURA_PADRAO;
      else if (nome === 'mergeCell' && mesclas.length < MAX_MESCLAS) {
        const [p, u] = (a.ref ?? '').split(':').map(endereco);
        if (p && u) mesclas.push({ c1: p.c, l1: p.l, c2: u.c, l2: u.l });
      } else if (nome === 'drawing' || nome === 'picture' || nome === 'legacyDrawingHF') temDesenho = true;
    },
    fecha(nome: string) {
      if (nome === em) em = '';
      else if (nome === 'rPh') fonetico = false;
      else if (nome === 'c' && celula) {
        const feita = celulaDe(celula, valor, interno, formula, ctx);
        celula = null;
        if (!feita) return;
        if (coluna > MAX_COLUNAS) {
          if (feita.texto) colunasCortadas = true;
          return;
        }
        let l = porLinha.get(linha);
        if (!l) porLinha.set(linha, (l = new Map()));
        l.set(coluna, feita);
      }
    },
    texto(t: string) {
      if (!celula) return;
      if (em === 'v') valor += t;
      else if (em === 'f') formula += t;
      else if (em === 't' && !fonetico) interno += t;
    },
    parar: () => passou,
  };
  percorrerXml(xml, visitante);
  if (passou) {
    // As linhas que faltam não são lidas, mas o que vem depois delas (mesclas, desenhos) sim.
    linhasCortadas = true;
    passou = false;
    const resto = xml.lastIndexOf('sheetData>');
    if (resto > 0) percorrerXml(xml, visitante, resto + 'sheetData>'.length);
  }

  return montarGrade({ porLinha, linhasOcultas, faixas, mesclas, padrao, linhasCortadas, colunasCortadas, temDesenho });
}

// Pasta de trabalho ----------------------------------------------------------------------------------------------------

export async function lerPlanilha({ zip, principal, xml }: Pacote): Promise<Planilha> {
  const abas: Array<{ nome: string; id: string }> = [];
  let abasOcultas = 0;
  let data1904 = false;
  let pasta = false;
  percorrerXml(xml, {
    abre(n, a) {
      if (n === 'workbook') pasta = true;
      else if (n === 'workbookPr') data1904 = a.date1904 === '1' || a.date1904 === 'true';
      else if (pasta && n === 'sheet') {
        if (a.state === 'hidden' || a.state === 'veryHidden') abasOcultas += 1;
        else abas.push({ nome: a.name ?? '', id: a['r:id'] ?? a.id ?? '' });
      }
    },
    parar: () => abas.length + abasOcultas > 1000,
  });
  const rels = (await relacoes(zip, principal)).filter((r) => !r.externa);
  const alvo = new Map(rels.filter((r) => r.tipo === 'worksheet' && zip.tem(r.alvo)).map((r) => [r.id, r.alvo]));
  // Folha só de gráfico (`chartsheet`) não tem células.
  const comCelulas = abas.filter((a) => alvo.has(a.id));
  if (!comCelulas.length) throw new ErroArquivo('A planilha não tem nenhuma aba com células. Baixe-a pelo SEI para abrir.');

  const opcional = async (tipo: string): Promise<string> => {
    const r = rels.find((x) => x.tipo === tipo && zip.tem(x.alvo));
    return r ? lerParte(zip, r.alvo) : '';
  };
  let contexto: Promise<Contexto> | null = null;
  const carregarContexto = async (): Promise<Contexto> => {
    const tema = lerTema(await opcional('theme'));
    return { textos: lerTextos(await opcional('sharedStrings')), estilos: lerEstilos(await opcional('styles'), tema), data1904 };
  };

  return {
    abas: comCelulas.map((a) => a.nome),
    abasOcultas,
    async lerAba(i) {
      const a = comCelulas[i];
      if (!a) throw new ErroArquivo('Esta aba não existe na planilha.');
      const ctx = await (contexto ??= carregarContexto());
      const { texto, cortado } = await zip.texto(alvo.get(a.id)!, MAX_ABA);
      return montarAba(texto, cortado, ctx);
    },
  };
}
