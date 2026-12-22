/**
 * Atalhos de teclado configuráveis (Fase 2 · A): registro de comandos, validação de tecla e resolução tecla → comando.
 * Puro: quem age é `App.tsx` (um tratamento por comando) e quem configura é `ui/workspace/Atalhos.tsx`.
 *
 * COMO ACRESCENTAR UM COMANDO
 * 1. Um item em `COMANDOS` (id, descrição, tecla padrão livre, `daLista` se a tecla age sobre a lista).
 * 2. O tratamento em `App.tsx` (objeto `acoesDosAtalhos`): o tipo `Record<IdComando, ...>` acusa no `npm run tipos`
 *    o comando sem tratamento. A ajuda (`?`), as Configurações e a paleta passam a mostrá-lo sozinhas.
 * A tecla padrão não pode repetir a de outro comando (teste "padrões não colidem" em `tests/unit/atalhos.test.ts`).
 *
 * Regras da tecla: uma tecla imprimível SEM Ctrl, Alt ou ⌘ (letra, dígito ou sinal; Shift vale para produzir o sinal,
 * como `?`). Letras sem caixa: `A` e `a` são a mesma tecla. Esc, Tab, Enter, espaço e setas são reservadas, assim como
 * as combinações fixas Ctrl/⌘+K (paleta) e Alt+Shift+M (sair), que não são configuráveis.
 */

export interface DefinicaoComando {
  id: string;
  /** Texto da ajuda e das Configurações. */
  descricao: string;
  /** Tecla de fábrica (já normalizada). */
  padrao: string;
  /** Tecla que age sobre a lista: não age na tela cheia do processo (a lista fica escondida). */
  daLista: boolean;
}

export const COMANDOS = [
  { id: 'buscar', descricao: 'Filtrar a lista', padrao: '/', daLista: true },
  { id: 'proximo', descricao: 'Próximo processo', padrao: 'j', daLista: true },
  { id: 'anterior', descricao: 'Processo anterior', padrao: 'k', daLista: true },
  { id: 'abrir', descricao: 'Abrir o processo em foco', padrao: 'o', daLista: true },
  { id: 'selecionar', descricao: 'Selecionar o processo em foco', padrao: 'x', daLista: true },
  { id: 'documentoAnterior', descricao: 'Documento anterior', padrao: '[', daLista: false },
  { id: 'documentoProximo', descricao: 'Próximo documento', padrao: ']', daLista: false },
  { id: 'telaCheia', descricao: 'Tela cheia do processo aberto (entrar e sair)', padrao: 'f', daLista: false },
  { id: 'acoes', descricao: 'Ações do processo aberto (anotação, atribuir, enviar…), sempre com prévia antes de gravar', padrao: 'a', daLista: false },
  { id: 'modoTabela', descricao: 'Modo tabela', padrao: '1', daLista: true },
  { id: 'modoCompacta', descricao: 'Modo lista compacta', padrao: '2', daLista: true },
  { id: 'modoQuadro', descricao: 'Modo quadro', padrao: '3', daLista: true },
  { id: 'ajuda', descricao: 'Atalhos de teclado (esta ajuda)', padrao: '?', daLista: false },
  { id: 'favoritar', descricao: 'Favoritar ou remover dos favoritos (processo aberto ou em foco)', padrao: 's', daLista: false },
  { id: 'nota', descricao: 'Nota local do processo (aberto ou em foco)', padrao: 'n', daLista: false },
  // Entrega 3: só abrem o formulário ou o modo de seleção; gravar ou gerar continua sendo um clique.
  { id: 'incluirDocumento', descricao: 'Incluir documento no processo aberto (formulário; nada grava sem prévia e confirmação)', padrao: 'i', daLista: false },
  { id: 'pdf', descricao: 'Selecionar documentos do processo aberto para PDF (gerar é um clique)', padrao: 'p', daLista: false },
] as const satisfies readonly DefinicaoComando[];

export type IdComando = (typeof COMANDOS)[number]['id'];

/** Escolhas do usuário: só os comandos com tecla diferente da padrão. */
export type EscolhasAtalhos = Partial<Record<IdComando, string>>;

/** Teclas que nunca são atalho configurável (nomes de `KeyboardEvent.key`). */
export const TECLAS_RESERVADAS: readonly string[] = ['Escape', 'Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** Rótulo das combinações fixas (para a ajuda). */
export const ATALHOS_FIXOS = { paleta: ['Ctrl', 'K'], sair: ['Alt', 'Shift', 'M'] } as const;

const IDS = new Set<string>(COMANDOS.map((c) => c.id));
export const ehComando = (id: string): id is IdComando => IDS.has(id);
export const definicaoComando = (id: IdComando): DefinicaoComando => COMANDOS.find((c) => c.id === id)!;

/** Letra vira minúscula; os demais caracteres ficam como estão. */
export const normalizarTecla = (tecla: string): string => (/^\p{L}$/u.test(tecla) ? tecla.toLowerCase() : tecla);

/** Um caractere imprimível (letra, dígito ou sinal), sem espaço nem controle. */
const IMPRIMIVEL = /^[\p{L}\p{N}\p{P}\p{S}]$/u;

export type MotivoRecusa = 'modificador' | 'reservada' | 'invalida' | 'conflito';

export interface TeclaPressionada {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

/** Valida uma tecla capturada (sem olhar conflito). Devolve a tecla normalizada ou o motivo da recusa. */
export function validarTecla(e: TeclaPressionada): { tecla: string } | { motivo: MotivoRecusa } {
  if (TECLAS_RESERVADAS.includes(e.key)) return { motivo: 'reservada' };
  if (e.ctrlKey || e.metaKey || e.altKey) return { motivo: 'modificador' };
  if (!IMPRIMIVEL.test(e.key)) return { motivo: 'invalida' };
  return { tecla: normalizarTecla(e.key) };
}

export const teclaValida = (tecla: unknown): tecla is string =>
  typeof tecla === 'string' && tecla === normalizarTecla(tecla) && 'tecla' in validarTecla({ key: tecla });

/** Tecla efetiva de cada comando (escolha do usuário ou padrão). Supõe escolhas já normalizadas. */
export function teclasEfetivas(escolhas: EscolhasAtalhos): Record<IdComando, string> {
  const saida = {} as Record<IdComando, string>;
  for (const c of COMANDOS) saida[c.id] = escolhas[c.id] ?? c.padrao;
  return saida;
}

/**
 * Normaliza as escolhas gravadas: comando desconhecido sai; tecla inválida ou reservada volta ao padrão; tecla
 * repetida entre comandos volta ao padrão nos comandos alterados (até não sobrar repetição). Guarda só o que difere
 * do padrão.
 */
export function normalizarAtalhos(bruto: unknown): EscolhasAtalhos {
  const escolhas: EscolhasAtalhos = {};
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return escolhas;
  for (const [id, tecla] of Object.entries(bruto as Record<string, unknown>)) {
    if (!ehComando(id) || typeof tecla !== 'string') continue;
    const t = normalizarTecla(tecla);
    if (teclaValida(t) && t !== definicaoComando(id).padrao) escolhas[id] = t;
  }
  // Repetição: os comandos ALTERADOS que dividem tecla com outro voltam ao padrão; repete até estabilizar
  // (voltar ao padrão pode colidir com outra escolha). Termina: a cada volta pelo menos uma escolha sai.
  for (;;) {
    const efetivas = teclasEfetivas(escolhas);
    const usos = new Map<string, IdComando[]>();
    for (const c of COMANDOS) usos.set(efetivas[c.id], [...(usos.get(efetivas[c.id]) ?? []), c.id]);
    let mudou = false;
    for (const ids of usos.values()) {
      if (ids.length < 2) continue;
      for (const id of ids) {
        if (escolhas[id] !== undefined) {
          delete escolhas[id];
          mudou = true;
        }
      }
    }
    if (!mudou) return escolhas;
  }
}

/** Mapa tecla → comando, para o despacho do teclado. */
export function mapaDeTeclas(escolhas: EscolhasAtalhos): ReadonlyMap<string, IdComando> {
  const efetivas = teclasEfetivas(escolhas);
  return new Map(COMANDOS.map((c) => [efetivas[c.id], c.id] as const));
}

/** O comando de uma tecla pressionada (sem modificador), ou `null`. */
export function comandoDaTecla(mapa: ReadonlyMap<string, IdComando>, e: TeclaPressionada): IdComando | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  return mapa.get(normalizarTecla(e.key)) ?? null;
}

/**
 * Tenta trocar a tecla de um comando. Recusa tecla inválida, reservada ou já usada por outro comando (devolve qual).
 * Escolher a tecla padrão remove a escolha.
 */
export function trocarTecla(
  escolhas: EscolhasAtalhos,
  id: IdComando,
  e: TeclaPressionada,
): { escolhas: EscolhasAtalhos } | { motivo: MotivoRecusa; outro?: IdComando } {
  const v = validarTecla(e);
  if ('motivo' in v) return v;
  const efetivas = teclasEfetivas(escolhas);
  const outro = COMANDOS.find((c) => c.id !== id && efetivas[c.id] === v.tecla);
  if (outro) return { motivo: 'conflito', outro: outro.id };
  const novas: EscolhasAtalhos = { ...escolhas };
  if (v.tecla === definicaoComando(id).padrao) delete novas[id];
  else novas[id] = v.tecla;
  return { escolhas: novas };
}

/** Rótulo para mostrar a tecla (`Kbd`): letra em maiúscula, como no teclado. */
export const rotuloTecla = (tecla: string): string => (/^\p{L}$/u.test(tecla) ? tecla.toUpperCase() : tecla);

/** Ctrl+K (⌘K): abre e fecha a paleta. Fixo, vale em qualquer lugar do workspace. */
export const ehTeclaDaPaleta = (e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'key'>): boolean =>
  (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k';
