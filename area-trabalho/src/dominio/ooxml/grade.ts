/**
 * A grade de uma aba, comum a .xlsx e .ods: os tipos que a interface desenha e a montagem a partir das células lidas
 * (extensão, linhas e colunas ocultas, mesclas, larguras, texto que avança sobre as vizinhas vazias).
 */

export const MAX_LINHAS = 5000;
export const MAX_COLUNAS = 200;
export const MAX_MESCLAS = 20_000;
/** Largura padrão do Excel, em caracteres. */
export const LARGURA_PADRAO = 8.43;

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

/** 1 -> "A", 27 -> "AA". */
export function letraDaColuna(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

const maiorLinha = (t: string): number => t.split('\n').reduce((m, l) => Math.max(m, l.length), 0);

/** O que o leitor de cada formato junta de uma aba. Linhas e colunas contam de 1. */
export interface GradeLida {
  porLinha: Map<number, Map<number, Celula>>;
  linhasOcultas: Set<number>;
  /** `largura` 0: o arquivo não diz. */
  faixas: Array<{ de: number; ate: number; largura: number; oculta: boolean }>;
  mesclas: Array<{ c1: number; l1: number; c2: number; l2: number }>;
  /** Largura das colunas sem faixa. */
  padrao: number;
  linhasCortadas: boolean;
  colunasCortadas: boolean;
  temDesenho: boolean;
}

export function montarGrade({ porLinha, linhasOcultas, faixas, mesclas, padrao, linhasCortadas, colunasCortadas, temDesenho }: GradeLida): Aba {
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
