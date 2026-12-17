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
import { ErroPlanilha } from './erro';
import { codigoDoFormato, formatar } from './formato';
import { percorrerXml } from './xml';
import { abrirZip, type Zip } from './zip';

export const MAX_LINHAS = 5000;
export const MAX_COLUNAS = 200;
const MB = 1024 * 1024;
/** Teto por parte descompactada: o da aba corta (mostra o começo); o das demais recusa. */
const MAX_ABA = 64 * MB;
const MAX_PARTE = 32 * MB;
const MAX_MESCLAS = 20_000;
/** Largura padrão do Excel, em caracteres. */
const LARGURA_PADRAO = 8.43;

export type Alinhamento = 'esquerda' | 'centro' | 'direita';

export interface Celula {
  texto: string;
  alinhar: Alinhamento;
  /** Número, data: não quebra linha. */
  numero?: boolean;
  negrito?: boolean;
  italico?: boolean;
  quebrar?: boolean;
  /** `#rrggbb`, já validada. */
  fundo?: string;
  /** Sem o `=`. Só informativa. */
  formula?: string;
  /** Mescla (ou texto que avança sobre as vizinhas vazias, como no Excel): quantas colunas e linhas VISÍVEIS ocupa. */
  colunas?: number;
  linhas?: number;
}

export interface Linha {
  /** Número da linha no Excel (as ocultas fazem salto). */
  n: number;
  /** Uma posição por coluna de `Aba.colunas`; `null`: vazia; `undefined`: coberta por uma mescla (não desenhar). */
  celulas: Array<Celula | null | undefined>;
}

export interface Coluna {
  letra: string;
  /** Em caracteres. */
  largura: number;
}

export interface Aba {
  colunas: Coluna[];
  linhas: Linha[];
  /** Há linhas depois das lidas (`MAX_LINHAS`), ou a aba é grande demais para ler inteira. */
  linhasCortadas: boolean;
  colunasCortadas: boolean;
  linhasOcultas: number;
  colunasOcultas: number;
  /** A aba tem imagem ou gráfico, que o leitor não mostra. */
  temDesenho: boolean;
}

export interface Planilha {
  /** Nomes das abas visíveis, na ordem do arquivo. */
  abas: string[];
  abasOcultas: number;
  lerAba(i: number): Promise<Aba>;
}

// Endereços ------------------------------------------------------------------------------------------------------------

/** 1 -> "A", 27 -> "AA". */
export function letraDaColuna(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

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

const maiorLinha = (t: string): number => t.split('\n').reduce((m, l) => Math.max(m, l.length), 0);

function montarAba(xml: string, cortado: boolean, ctx: Contexto): Aba {
  const porLinha = new Map<number, Map<number, Celula>>();
  const linhasOcultas = new Set<number>();
  const faixas: Array<{ de: number; ate: number; largura: number; oculta: boolean }> = [];
  const mesclas: Array<{ c1: number; l1: number; c2: number; l2: number }> = [];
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

  // Extensão: até a última linha e a última coluna com texto (fundo pintado até o fim da folha não conta).
  let ultimaLinha = 0;
  let ultimaColuna = 0;
  for (const [l, cs] of porLinha)
    for (const [c, x] of cs)
      if (x.texto) {
        ultimaLinha = Math.max(ultimaLinha, l);
        ultimaColuna = Math.max(ultimaColuna, c);
      }

  const largurasDoArquivo = new Map<number, number>();
  const colunasOcultas = new Set<number>();
  for (const f of faixas)
    for (let c = Math.max(1, f.de); c <= Math.min(f.ate, ultimaColuna); c += 1) {
      if (f.oculta) colunasOcultas.add(c);
      else if (f.largura) largurasDoArquivo.set(c, f.largura);
    }
  const indices: number[] = [];
  for (let c = 1; c <= ultimaColuna; c += 1) if (!colunasOcultas.has(c)) indices.push(c);
  const visiveis: number[] = [];
  for (let l = 1; l <= ultimaLinha; l += 1) if (!linhasOcultas.has(l)) visiveis.push(l);

  // Mesclas, só na parte que aparece. O total de células cobertas não passa do tamanho da própria grade.
  const cobertas = new Set<number>();
  const chave = (l: number, c: number) => l * 1000 + c;
  for (const m of mesclas) {
    const origem = porLinha.get(m.l1)?.get(m.c1);
    if (m.l1 > ultimaLinha || m.c1 > ultimaColuna || m.c2 < m.c1 || m.l2 < m.l1) continue;
    if (linhasOcultas.has(m.l1) || colunasOcultas.has(m.c1) || cobertas.has(chave(m.l1, m.c1))) continue;
    const cs: number[] = [];
    for (let c = m.c1; c <= Math.min(m.c2, ultimaColuna); c += 1) if (!colunasOcultas.has(c)) cs.push(c);
    const ls: number[] = [];
    for (let l = m.l1; l <= Math.min(m.l2, ultimaLinha); l += 1) if (!linhasOcultas.has(l)) ls.push(l);
    // Mescla por cima de outra (arquivo malfeito): fica a primeira.
    if (ls.some((l) => cs.some((c) => cobertas.has(chave(l, c))))) continue;
    for (const l of ls) for (const c of cs) if (l !== m.l1 || c !== m.c1) cobertas.add(chave(l, c));
    if (cs.length < 2 && ls.length < 2) continue;
    const alvo: Celula = origem ?? { texto: '', alinhar: 'esquerda' };
    alvo.colunas = cs.length;
    alvo.linhas = ls.length;
    let l = porLinha.get(m.l1);
    if (!l) porLinha.set(m.l1, (l = new Map()));
    l.set(m.c1, alvo);
  }

  const colunas: Coluna[] = indices.map((c) => {
    const doArquivo = largurasDoArquivo.get(c);
    let largura = doArquivo ?? padrao;
    for (const l of visiveis) {
      const x = porLinha.get(l)?.get(c);
      if (!x?.texto || x.colunas) continue;
      // Número sempre cabe (o Excel mostraria ####). Texto só alarga coluna sem largura escolhida, e até um limite.
      if (x.numero) largura = Math.max(largura, x.texto.length + 1);
      else if (doArquivo === undefined) largura = Math.max(largura, Math.min(40, maiorLinha(x.texto) + 1));
    }
    return { letra: letraDaColuna(c), largura: Math.min(largura, 90) };
  });

  const linhas: Linha[] = visiveis.map((n) => {
    const l = porLinha.get(n);
    const celulas: Linha['celulas'] = indices.map((c) => (cobertas.has(chave(n, c)) ? undefined : (l?.get(c) ?? null)));
    // Texto maior que a coluna avança sobre as vizinhas vazias, como no Excel (título em A1, por exemplo).
    for (let i = 0; i < celulas.length; i += 1) {
      const x = celulas[i];
      if (!x?.texto || x.numero || x.quebrar || x.colunas || x.alinhar !== 'esquerda') continue;
      let cabe = colunas[i]!.largura;
      let k = i + 1;
      while (cabe < x.texto.length + 1 && k < celulas.length && celulas[k] === null) cabe += colunas[k++]!.largura;
      if (k === i + 1) continue;
      for (let j = i + 1; j < k; j += 1) celulas[j] = undefined;
      celulas[i] = { ...x, colunas: k - i };
    }
    return { n, celulas };
  });

  return {
    colunas,
    linhas,
    linhasCortadas,
    colunasCortadas,
    linhasOcultas: [...linhasOcultas].filter((l) => l <= ultimaLinha).length,
    colunasOcultas: colunasOcultas.size,
    temDesenho,
  };
}

// Pasta de trabalho ----------------------------------------------------------------------------------------------------

/** `Target` de uma relação -> nome da parte no zip (relativo à pasta `pasta`, ou absoluto com `/`). */
function parte(pasta: string, alvo: string): string {
  if (alvo.startsWith('/')) return alvo.slice(1);
  const r = pasta.split('/').filter(Boolean);
  for (const p of alvo.split('/')) {
    if (p === '..') r.pop();
    else if (p && p !== '.') r.push(p);
  }
  return r.join('/');
}

interface Relacao {
  id: string;
  tipo: string;
  alvo: string;
}

async function ler(zip: Zip, nome: string): Promise<string> {
  const { texto, cortado } = await zip.texto(nome, MAX_PARTE);
  if (cortado) throw new ErroPlanilha('A planilha é grande demais para abrir no painel. Baixe-a pelo SEI.');
  return texto;
}

async function relacoes(zip: Zip, nome: string): Promise<Relacao[]> {
  const barra = nome.lastIndexOf('/');
  const pasta = nome.slice(0, barra + 1);
  const arquivo = `${pasta}_rels/${nome.slice(barra + 1)}.rels`;
  if (!zip.tem(arquivo)) return [];
  const r: Relacao[] = [];
  percorrerXml(await ler(zip, arquivo), {
    abre(n, a) {
      if (n === 'Relationship' && a.TargetMode !== 'External') r.push({ id: a.Id ?? '', tipo: (a.Type ?? '').split('/').at(-1)!, alvo: parte(pasta, a.Target ?? '') });
    },
  });
  return r;
}

/** Arquivo que não é .xlsx: diz o que parece ser, para a pessoa saber o que fazer. */
function recusar(bytes: Uint8Array, zip?: Zip): ErroPlanilha {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return new ErroPlanilha('O arquivo está no formato antigo do Excel (.xls) ou protegido por senha. O painel só abre .xlsx: baixe-o pelo SEI.');
  if (zip?.tem('xl/workbook.bin')) return new ErroPlanilha('O arquivo está no formato binário do Excel (.xlsb). O painel só abre .xlsx: baixe-o pelo SEI.');
  if (zip?.tem('content.xml')) return new ErroPlanilha('O arquivo está no formato do LibreOffice (.ods ou .odt). O painel só abre .xlsx: baixe-o pelo SEI.');
  return new ErroPlanilha('Este arquivo não é uma planilha .xlsx. Baixe-o pelo SEI para abrir.');
}

export async function abrirPlanilha(bytes: Uint8Array): Promise<Planilha> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw recusar(bytes);
  const zip = abrirZip(bytes);
  const principal = (await relacoes(zip, '')).find((r) => r.tipo === 'officeDocument')?.alvo ?? 'xl/workbook.xml';
  // Um .docx também é um zip com "officeDocument": a planilha é a que tem abas.
  if (!zip.tem(principal) || !/\.xml$/i.test(principal)) throw recusar(bytes, zip);

  const abas: Array<{ nome: string; id: string }> = [];
  let abasOcultas = 0;
  let data1904 = false;
  let pasta = false;
  percorrerXml(await ler(zip, principal), {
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
  const rels = await relacoes(zip, principal);
  const alvo = new Map(rels.filter((r) => r.tipo === 'worksheet' && zip.tem(r.alvo)).map((r) => [r.id, r.alvo]));
  // Folha só de gráfico (`chartsheet`) não tem células.
  const comCelulas = abas.filter((a) => alvo.has(a.id));
  if (!comCelulas.length) throw recusar(bytes, zip);

  const opcional = async (tipo: string): Promise<string> => {
    const r = rels.find((x) => x.tipo === tipo && zip.tem(x.alvo));
    return r ? ler(zip, r.alvo) : '';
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
      if (!a) throw new ErroPlanilha('Esta aba não existe na planilha.');
      const ctx = await (contexto ??= carregarContexto());
      const { texto, cortado } = await zip.texto(alvo.get(a.id)!, MAX_ABA);
      return montarAba(texto, cortado, ctx);
    },
  };
}
