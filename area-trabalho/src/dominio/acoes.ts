/**
 * Ações do processo (escrita no SEI), Entrega 2.
 *
 * Toda ação passa por DUAS etapas, sempre nesta ordem e sempre por ação explícita do usuário:
 *  1. prévia (`aplicar: false`): o adaptador abre a tela do SEI, lê o estado atual e devolve o "antes → depois" SEM
 *     enviar nada;
 *  2. gravação (`aplicar: true`): só depois que o usuário viu a prévia e clicou em confirmar.
 * Os dois caminhos são a MESMA função do `sei-nucleo` (ver `sei-nucleo/src/dominio/escrita.ts`): a prévia mostrada é
 * o que será gravado. Processo sigiloso: nenhuma ação (o adaptador rejeita com `SEI_SIGILOSO`, sem requisição).
 * Assinatura não é ação daqui: continua só na interface original.
 */
import type { MarcadorLinha, Processo } from './processos';

export type TipoAcao =
  | 'anotacao'
  | 'andamento'
  | 'atribuir'
  | 'acompanhamento'
  | 'marcador'
  | 'enviar'
  | 'concluir'
  | 'reabrir'
  // Entrega 3 · B
  | 'incluirDocumento';

/** Uma opção de lista do SEI (usuário da unidade, marcador, grupo de acompanhamento), como o formulário a mostra. */
export interface OpcaoAcao {
  id: string;
  /** Texto da opção no SEI (usuário: "sigla - Nome"). */
  nome: string;
  // Entrega 3 · C
  /** Marcadores: cor do ícone, como na grade (`marcador_azul_marinho.svg` → `azul_marinho`). */
  cor?: string;
}

/** Listas de apoio dos formulários, lidas de um processo aberto na unidade. */
export type ListaOpcoesAcao =
  | 'usuarios'
  | 'marcadores'
  | 'grupos_acompanhamento'
  // Entrega 3 · B: tipos de documento que a unidade pode gerar no processo e hipóteses legais (documento restrito).
  | 'tipos_documento'
  | 'hipoteses_legais';

export type AcaoProcesso =
  /** Define a anotação da unidade; texto vazio remove (e a prioridade cai junto). Até 500 caracteres. */
  | { tipo: 'anotacao'; texto: string; prioridade: boolean }
  /** Registra um andamento ("Atualizar Andamento"). Não se desfaz: fica no histórico do processo. Até 4000 caracteres. */
  | { tipo: 'andamento'; texto: string }
  /** Atribui a um usuário da unidade (opção da lista `usuarios`); `null` remove a atribuição. */
  | { tipo: 'atribuir'; usuario: OpcaoAcao | null }
  /** Inclui ou altera o acompanhamento especial. `grupo: null` = sem grupo; ausente = não mexe. Observação até 500. */
  | { tipo: 'acompanhamento'; grupo?: OpcaoAcao | null; observacao?: string }
  /** Adiciona (ou muda o texto de) um marcador da unidade, ou o remove. Texto até 250 caracteres. */
  | { tipo: 'marcador'; marcador: OpcaoAcao; texto?: string; remover?: boolean }
  /**
   * Envia (tramita) para uma ou mais unidades, pela sigla. Unidade ambígua ou inexistente é erro na prévia, com as
   * candidatas: quem escolhe é o usuário. `retornoEm`: "dd/mm/aaaa" ou número de dias.
   */
  | { tipo: 'enviar'; unidades: string[]; manterAberto: boolean; removerAnotacao: boolean; enviarEmail: boolean; retornoEm?: string }
  /** Conclui na unidade. `reabrirEm`: "dd/mm/aaaa" ou número de dias (reabertura programada). */
  | { tipo: 'concluir'; reabrirEm?: string }
  /** Reabre na unidade um processo concluído. */
  | { tipo: 'reabrir' }
  // Entrega 3 · B
  /**
   * Inclui um documento interno (gerado no SEI) no processo, sem texto (ou com o texto de um documento modelo, pelo nº
   * SEI). O texto em si continua no editor do SEI. `tipoDocumento`: opção da lista `tipos_documento` (o id é exato: id
   * fora da lista da unidade é recusado). Restrito exige `hipotese` (opção da lista `hipoteses_legais`). Limites:
   * descrição 250, número e nome na árvore 50 (como a tela do SEI). Texto padrão fica de fora: no SEI 4.1 ele é um
   * autocompletar sem captura.
   */
  | IncluirDocumento;

// Entrega 3 · B
export interface IncluirDocumento {
  tipo: 'incluirDocumento';
  tipoDocumento: OpcaoAcao;
  descricao?: string;
  nomeArvore?: string;
  numero?: string;
  nivel: 'publico' | 'restrito';
  hipotese?: OpcaoAcao;
  /** Nº SEI de um documento cujo texto vira o texto inicial. */
  documentoModelo?: string;
}

// Entrega 3 · B
/** Limites de tamanho do documento novo (os da tela "Cadastrar Documento" do SEI; descrição como no `sei-nucleo`). */
export const LIMITE_DOCUMENTO = { descricao: 250, nomeArvore: 50, numero: 50 } as const;

export interface MudancaAcao {
  campo: string;
  antes: string;
  depois: string;
}

/** O que o SEI devolveu (prévia ou gravação). Vem do `ResultadoEscrita` do `sei-nucleo`, sem `dados`. */
export interface ResultadoAcao {
  /** Protocolo do processo. */
  alvo: string;
  /** Campo a campo, o que muda. Vazio: nada a fazer (a interface não deixa confirmar). */
  mudancas: MudancaAcao[];
  aplicado: boolean;
  /** Frase curta para o usuário. */
  resumo: string;
}

/** Que ações o SEI oferece neste processo ao usuário (botões da barra do processo na árvore). */
export type AcoesOferecidas = Readonly<Partial<Record<TipoAcao, boolean>>>;

export const ROTULO_ACAO: Record<TipoAcao, string> = {
  anotacao: 'Anotação',
  andamento: 'Atualizar andamento',
  atribuir: 'Atribuir',
  acompanhamento: 'Acompanhamento especial',
  marcador: 'Marcador',
  enviar: 'Enviar processo',
  concluir: 'Concluir processo',
  reabrir: 'Reabrir processo',
  incluirDocumento: 'Incluir documento', // Entrega 3 · B
};

/**
 * Ações que tiram o processo da unidade ou deixam registro permanente: a confirmação avisa com mais ênfase.
 * Incluir documento não é de impacto: documento ainda não assinado pode ser excluído no SEI.
 */
export function acaoDeImpacto(a: AcaoProcesso): boolean {
  return a.tipo === 'concluir' || a.tipo === 'andamento' || (a.tipo === 'enviar' && !a.manterAberto);
}

/**
 * Como a linha da caixa fica depois de uma ação GRAVADA, sem reler a caixa inteira do SEI.
 * - `{ processo }`: linha atualizada;
 * - `{ saiDaCaixa: true }`: o processo deixou de estar aberto na unidade (enviado sem manter aberto, concluído);
 * - `{ recarregar: true }`: não dá para saber a linha (reaberto): a caixa precisa ser lida de novo;
 * - `{}`: a linha não muda (andamento).
 * É só a vista local: o SEI é a fonte da verdade, e a próxima carga da caixa substitui tudo.
 */
export function efeitoNaLinha(
  p: Processo,
  a: AcaoProcesso,
  eu: { login: string },
): { processo?: Processo; saiDaCaixa?: true; recarregar?: true } {
  switch (a.tipo) {
    case 'anotacao': {
      const texto = a.texto.slice(0, 500);
      if (!texto) {
        const { anotacao: _, ...sem } = p;
        return { processo: sem };
      }
      return { processo: { ...p, anotacao: { texto, autor: p.anotacao?.autor || eu.login, prioridade: a.prioridade } } };
    }
    case 'andamento':
      return {};
    case 'atribuir': {
      if (!a.usuario) {
        const { atribuicao: _, ...sem } = p;
        return { processo: sem };
      }
      const [sigla, ...resto] = a.usuario.nome.split(' - ');
      return { processo: { ...p, atribuicao: { sigla: (sigla ?? '').trim(), nome: resto.join(' - ').trim() } } };
    }
    case 'acompanhamento': {
      const grupo = a.grupo === undefined ? p.acompanhamentoGrupo : a.grupo?.nome;
      const { acompanhamentoGrupo: _, ...sem } = p;
      return { processo: { ...sem, acompanhamentoEspecial: true, ...(grupo ? { acompanhamentoGrupo: grupo } : {}) } };
    }
    case 'marcador': {
      const mesmo = (m: MarcadorLinha) => m.nome.trim().toLowerCase() === a.marcador.nome.trim().toLowerCase();
      if (a.remover) return { processo: { ...p, marcadores: p.marcadores.filter((m) => !mesmo(m)) } };
      const atual = p.marcadores.find(mesmo);
      const texto = (a.texto ?? atual?.texto ?? '').slice(0, 250);
      const novo: MarcadorLinha = { nome: a.marcador.nome, cor: a.marcador.cor || atual?.cor || '', texto }; // cor da opção: Entrega 3 · C
      return { processo: { ...p, marcadores: atual ? p.marcadores.map((m) => (mesmo(m) ? novo : m)) : [...p.marcadores, novo] } };
    }
    case 'enviar': {
      if (!a.manterAberto) return { saiDaCaixa: true };
      if (!a.removerAnotacao) return {};
      const { anotacao: _, ...sem } = p;
      return { processo: sem };
    }
    case 'concluir':
      return { saiDaCaixa: true };
    case 'reabrir':
      return { recarregar: true };
    // Entrega 3 · B: o documento novo aparece na árvore (relida pelo painel); a linha da caixa não muda.
    case 'incluirDocumento':
      return {};
  }
}

// Entrega 3 · B
/**
 * Erro de GRAVAÇÃO em que se sabe que nada chegou a ser gravado (ex.: a escolha do tipo falhou antes do POST do
 * cadastro, ou o SEI recusou o cadastro com mensagem de validação). Marca o próprio erro, sem mudar código nem texto.
 * Sem a marca, um erro de gravação é tratado como "o SEI pode ter gravado: confira antes de repetir".
 */
const semGravacao = new WeakSet<object>();

export function marcarNadaGravado<T>(e: T): T {
  if (e && typeof e === 'object') semGravacao.add(e);
  return e;
}

export function nadaGravado(e: unknown): boolean {
  return !!e && typeof e === 'object' && semGravacao.has(e);
}
