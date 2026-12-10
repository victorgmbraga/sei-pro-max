/**
 * Roteiro de teste no SEI 5 real ([docs/ROTEIRO-SEI5.md](../../../docs/ROTEIRO-SEI5.md)) dentro das Configurações:
 * quem testa marca cada passo como certo, errado ou não feito, e o "Copiar diagnóstico" leva as marcações.
 *
 * - Só o número do passo e a marcação: nada do processo, da unidade ou do que a tela disse.
 * - Ficam nas preferências (por SEI e usuário, neste navegador) e sobrevivem a "Restaurar preferências".
 * - Blocos e títulos são os do documento; `tests/unit/roteiro.test.ts` confere que os dois não se separaram.
 */

export type MarcaPasso = 'certo' | 'errado' | 'naoFiz';
/** Número do passo (como texto: "1".."17") → marcação. */
export type MarcasRoteiro = Readonly<Record<string, MarcaPasso>>;

export interface PassoRoteiro {
  n: number;
  titulo: string;
  /** O que fazer e o que conferir, numa frase (o documento tem os detalhes). */
  confira: string;
}

export interface BlocoRoteiro {
  id: 'A' | 'B' | 'C' | 'D' | 'E';
  titulo: string;
  passos: readonly PassoRoteiro[];
}

export const ROTULO_MARCA: Record<MarcaPasso, string> = { certo: 'Certo', errado: 'Errado', naoFiz: 'Não fiz' };
const MARCAS: readonly MarcaPasso[] = ['certo', 'errado', 'naoFiz'];

export const ROTEIRO: readonly BlocoRoteiro[] = [
  {
    id: 'A',
    titulo: 'só leitura',
    passos: [
      {
        n: 1,
        titulo: 'Lista e novos',
        confira: 'Feche e abra a página depois de alguns minutos. Diagnóstico: “Idade: registros N, visita anterior sim” e “Usuário identificado: sim; unidade identificada: sim”.',
      },
      {
        n: 2,
        titulo: 'Processo aberto',
        confira: 'Passe por Documentos, Tramitações e Detalhes. Com o processo aberto, o diagnóstico traz em “Ações oferecidas pela árvore” as ações que o SEI oferece a você.',
      },
      {
        n: 3,
        titulo: 'Favoritos e histórico',
        confira: 'Estrela no processo: ele aparece na visão Favoritos; tire a estrela. Na visão Histórico, o processo aberto está no alto, também depois de recarregar. Na interface original, abra outro processo e volte ao SEI Pro Max: ele também está no Histórico.',
      },
      { n: 4, titulo: 'Nota local', confira: 'Escreva uma nota (tecla N), salve e recarregue a página: a nota volta. Depois apague.' },
      {
        n: 5,
        titulo: 'Prévia do documento',
        confira: 'Ligue “Prévia do conteúdo ao passar o mouse” e pare o mouse sobre um documento HTML: aparece um trecho. Desligue de novo.',
      },
      { n: 6, titulo: 'Troca de unidade', confira: 'Troque de unidade e volte: a lista é a da outra unidade, e os novos contam à parte.' },
      {
        n: 7,
        titulo: 'Sessão expirada',
        confira: 'Saia do SEI em outra aba e abra um processo aqui: aparece “Sua sessão do SEI terminou…”. Um documento do processo já aberto mostra “Sessão do SEI encerrada”, não a tela de login. Diagnóstico: “Sessão expirada: sim”.',
      },
    ],
  },
  {
    id: 'B',
    titulo: 'gera arquivo, não altera o processo',
    passos: [
      {
        n: 8,
        titulo: 'PDF',
        confira: '“Selecionar para PDF” (tecla P), marque dois ou três documentos (um externo), gere e baixe. Diagnóstico: “PDF do processo: pronto 1”.',
      },
    ],
  },
  {
    id: 'C',
    titulo: 'escrita que se desfaz (no processo de teste)',
    passos: [
      {
        n: 9,
        titulo: 'Marcador',
        confira: 'Adicione um marcador com texto (a linha mostra a cor certa) e retire. Diagnóstico: “marcadores pronto N (com cor N)”.',
      },
      { n: 10, titulo: 'Atribuir', confira: 'Atribua o processo a você e depois remova a atribuição.' },
      { n: 11, titulo: 'Acompanhamento especial', confira: 'Inclua o processo num grupo; depois, já acompanhado, abra a ação de novo e mude o grupo. “Acompanhamento especial” na navegação lista aqui todos os processos (o último da tela do SEI também), com grupo e observação; a tela do SEI depois abre na página em que estava.' },
      {
        n: 12,
        titulo: 'Quadro',
        confira: 'Modo quadro (tecla 3), colunas por Marcador: arraste o cartão e o diálogo abre preenchido, do processo certo. Esc. Repita pelo teclado (Shift+F10).',
      },
    ],
  },
  {
    id: 'D',
    titulo: 'deixa registro no processo',
    passos: [
      {
        n: 13,
        titulo: 'Incluir documento',
        confira: 'Um documento público e depois um restrito com hipótese legal; confira na aba Documentos e exclua-os pela interface original.',
      },
      { n: 14, titulo: 'Atualizar andamento', confira: 'Registre um andamento curto.' },
    ],
  },
  {
    id: 'E',
    titulo: 'tira o processo da unidade (por último)',
    passos: [
      {
        n: 15,
        titulo: 'Candidatas do envio',
        confira: 'Enviar com só o começo de uma sigla: aparecem botões com as unidades. Escolha uma e não confirme (Esc). Diagnóstico: “Candidatas do envio: 1 vez(es)”.',
      },
      { n: 16, titulo: 'Enviar', confira: 'Só para uma unidade de teste, ou com “Manter aberto nesta unidade” marcado.' },
      { n: 17, titulo: 'Concluir e reabrir', confira: 'Conclua o processo de teste e reabra-o pelo SEI Pro Max (Ações → Reabrir processo).' },
    ],
  },
];

export const PASSOS: readonly PassoRoteiro[] = ROTEIRO.flatMap((b) => b.passos);
const NUMEROS = new Set(PASSOS.map((p) => String(p.n)));

/** Valor lido do armazenamento → só passos que existem e marcações conhecidas. */
export function normalizarMarcas(bruto: unknown): MarcasRoteiro {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return {};
  const r: Record<string, MarcaPasso> = {};
  for (const [k, v] of Object.entries(bruto as Record<string, unknown>)) if (NUMEROS.has(k) && MARCAS.includes(v as MarcaPasso)) r[k] = v as MarcaPasso;
  return r;
}

/** "1–3, 5" a partir de números em ordem. */
function faixas(ns: readonly number[]): string {
  const partes: string[] = [];
  for (let i = 0; i < ns.length; ) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j]! + 1) j += 1;
    partes.push(j > i ? `${ns[i]}–${ns[j]}` : String(ns[i]));
    i = j + 1;
  }
  return partes.join(', ');
}

/** Linha do diagnóstico, ou `null` sem nenhuma marcação. Ex.: "certo 1–2, 4; errado 3; não fiz —; sem marca 5–17". */
export function linhaRoteiro(marcas: MarcasRoteiro): string | null {
  const m = normalizarMarcas(marcas);
  if (!Object.keys(m).length) return null;
  const com = (x: MarcaPasso | undefined) => PASSOS.filter((p) => m[String(p.n)] === x).map((p) => p.n);
  return `certo ${faixas(com('certo')) || '—'}; errado ${faixas(com('errado')) || '—'}; não fiz ${faixas(com('naoFiz')) || '—'}; sem marca ${faixas(com(undefined)) || '—'}`;
}
