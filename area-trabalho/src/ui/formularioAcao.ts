/**
 * Formulários das ações do processo: valores iniciais (a partir da linha da caixa), validação local e montagem da
 * `AcaoProcesso`. Funções puras, sem DOM. A validação daqui só evita pedir uma prévia que não faz sentido (campo
 * obrigatório vazio, limite de tamanho); quem decide de verdade é o SEI, na prévia.
 */
import type { DetalheProcesso } from '../dominio/detalhe';
import type { AcaoProcesso, ListaOpcoesAcao, OpcaoAcao, TipoAcao } from '../dominio/acoes';
import type { Processo } from '../dominio/processos';
import { normalizarTexto } from '../../../sei-comum/src/texto';
import { documentoInicial, montarIncluirDocumento, type ValoresDocumento } from './formularioDocumento'; // Entrega 3 · B

/** Limites de tamanho do contrato (`dominio/acoes.ts`). */
export const LIMITE = { anotacao: 500, andamento: 4000, observacao: 500, marcador: 250 } as const;

/** Ordem no menu: primeiro o que só organiza a unidade; depois o que deixa registro ou tira o processo da caixa. */
// Entrega 3 · B: "Incluir documento" primeiro, como na barra do processo do SEI.
export const ORDEM_ACOES: readonly TipoAcao[] = ['incluirDocumento', 'anotacao', 'atribuir', 'marcador', 'acompanhamento', 'andamento', 'enviar', 'concluir', 'reabrir'];
/** A partir destas, o menu põe um separador (ações com registro permanente ou que tiram o processo da unidade). */
export const ACOES_DE_REGISTRO: ReadonlySet<TipoAcao> = new Set(['andamento', 'enviar', 'concluir', 'reabrir']);

/** Ações que o SEI oferece neste processo, na ordem do menu. Sigiloso ou sem árvore lida: nenhuma. */
export function acoesDoProcesso(p: Processo, d: DetalheProcesso | undefined): TipoAcao[] {
  if (p.sigiloso || !d) return [];
  return ORDEM_ACOES.filter((t) => d.acoes[t]);
}

/** Lista de apoio que o formulário precisa (carregada ao abrir o diálogo). */
export function listaDaAcao(tipo: TipoAcao): ListaOpcoesAcao | null {
  if (tipo === 'atribuir') return 'usuarios';
  if (tipo === 'marcador') return 'marcadores';
  if (tipo === 'acompanhamento') return 'grupos_acompanhamento';
  return null;
}

/** Valor do seletor de grupo que mantém o grupo atual (o adaptador não mexe no grupo). */
export const MANTER_GRUPO = '__manter';

export type Programacao = 'nao' | 'data' | 'dias';

export interface ValoresAcao {
  /** Anotação ou andamento. */
  texto: string;
  prioridade: boolean;
  /** Remover a anotação (anotação) ou a atribuição (atribuir). */
  remover: boolean;
  usuarioId: string;
  marcadorId: string;
  marcadorTexto: string;
  /** '' = sem grupo; `MANTER_GRUPO` = não mexer; senão, id do grupo. */
  grupoId: string;
  observacao: string;
  /** Siglas das unidades, como digitadas. */
  unidades: string;
  manterAberto: boolean;
  removerAnotacao: boolean;
  enviarEmail: boolean;
  /** Retorno programado (enviar) ou reabertura programada (concluir). */
  programar: Programacao;
  /** "aaaa-mm-dd" (campo de data do navegador). */
  data: string;
  dias: string;
  // Entrega 3 · B
  /** Incluir documento (`formularioDocumento.ts`). */
  documento: ValoresDocumento;
}

export function valoresIniciais(p: Processo): ValoresAcao {
  return {
    texto: '',
    prioridade: false,
    remover: false,
    usuarioId: '',
    marcadorId: '',
    marcadorTexto: '',
    grupoId: p.acompanhamentoEspecial ? MANTER_GRUPO : '',
    observacao: '',
    unidades: '',
    manterAberto: false,
    removerAnotacao: false,
    enviarEmail: false,
    programar: 'nao',
    data: '',
    dias: '',
    documento: documentoInicial(), // Entrega 3 · B
  };
}

/** Valores iniciais de uma ação: a anotação vem preenchida com a da linha. */
export function valoresDaAcao(tipo: TipoAcao, p: Processo): ValoresAcao {
  const v = valoresIniciais(p);
  if (tipo === 'anotacao' && p.anotacao) return { ...v, texto: p.anotacao.texto, prioridade: p.anotacao.prioridade };
  return v;
}

/** Siglas separadas por vírgula, ponto e vírgula, espaço ou quebra de linha; sem repetição, em maiúsculas. */
export function separarSiglas(texto: string): string[] {
  return [...new Set(texto.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean))];
}

/** "aaaa-mm-dd" → "dd/mm/aaaa" (o formato que o SEI usa). */
export function dataBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Usuário da lista que corresponde à atribuição atual da linha (pela sigla, como o SEI mostra "sigla - Nome"). */
export function usuarioAtual(p: Processo, usuarios: readonly OpcaoAcao[]): OpcaoAcao | undefined {
  const sigla = p.atribuicao?.sigla.trim().toLowerCase();
  if (!sigla) return undefined;
  return usuarios.find((u) => (u.nome.split(' - ')[0] ?? '').trim().toLowerCase() === sigla);
}

/** Opção da lista de marcadores com o mesmo nome (sem acento e caixa). */
export function opcaoDoMarcador(nome: string, marcadores: readonly OpcaoAcao[]): OpcaoAcao | undefined {
  const n = normalizarTexto(nome);
  return marcadores.find((m) => normalizarTexto(m.nome) === n);
}

/** Opção do grupo atual da linha, quando a lista o tem. */
export function grupoAtual(p: Processo, grupos: readonly OpcaoAcao[]): OpcaoAcao | undefined {
  return p.acompanhamentoGrupo ? opcaoDoMarcador(p.acompanhamentoGrupo, grupos) : undefined;
}

export type Montagem = { acao: AcaoProcesso } | { erro: string; campo: string };

function programado(v: ValoresAcao, oQue: string): { valor?: string } | { erro: string; campo: string } {
  if (v.programar === 'data') {
    const d = dataBr(v.data);
    return d ? { valor: d } : { erro: `${oQue}: escolha a data.`, campo: 'data' };
  }
  if (v.programar === 'dias') {
    const n = v.dias.trim();
    if (!/^\d{1,3}$/.test(n) || Number(n) < 1 || Number(n) > 365) return { erro: `${oQue}: informe de 1 a 365 dias.`, campo: 'dias' };
    return { valor: String(Number(n)) };
  }
  return {};
}

/** Monta a ação a partir do formulário. Erro: a mensagem e o campo (`name`) a focar. Nada é enviado aqui. */
export function montarAcao(tipo: TipoAcao, v: ValoresAcao, opcoes: Partial<Record<ListaOpcoesAcao, readonly OpcaoAcao[]>>): Montagem {
  switch (tipo) {
    case 'anotacao': {
      if (v.remover) return { acao: { tipo, texto: '', prioridade: false } };
      const texto = v.texto.trim();
      if (!texto) return { erro: 'Escreva a anotação ou marque “Remover anotação”.', campo: 'texto' };
      if (texto.length > LIMITE.anotacao) return { erro: `A anotação passa de ${LIMITE.anotacao} caracteres.`, campo: 'texto' };
      return { acao: { tipo, texto, prioridade: v.prioridade } };
    }
    case 'andamento': {
      const texto = v.texto.trim();
      if (!texto) return { erro: 'Escreva o texto do andamento.', campo: 'texto' };
      if (texto.length > LIMITE.andamento) return { erro: `O andamento passa de ${LIMITE.andamento} caracteres.`, campo: 'texto' };
      return { acao: { tipo, texto } };
    }
    case 'atribuir': {
      if (v.remover) return { acao: { tipo, usuario: null } };
      const usuario = opcoes.usuarios?.find((u) => u.id === v.usuarioId);
      if (!usuario) return { erro: 'Escolha a pessoa da unidade ou marque “Remover atribuição”.', campo: 'usuario' };
      return { acao: { tipo, usuario } };
    }
    case 'marcador': {
      const marcador = opcoes.marcadores?.find((m) => m.id === v.marcadorId);
      if (!marcador) return { erro: 'Escolha o marcador.', campo: 'marcador' };
      const texto = v.marcadorTexto.trim();
      if (texto.length > LIMITE.marcador) return { erro: `O texto do marcador passa de ${LIMITE.marcador} caracteres.`, campo: 'marcadorTexto' };
      return { acao: { tipo, marcador, texto } };
    }
    case 'acompanhamento': {
      const observacao = v.observacao.trim();
      if (observacao.length > LIMITE.observacao) return { erro: `A observação passa de ${LIMITE.observacao} caracteres.`, campo: 'observacao' };
      const base = observacao ? { observacao } : {};
      if (v.grupoId === MANTER_GRUPO) return { acao: { tipo, ...base } };
      if (!v.grupoId) return { acao: { tipo, grupo: null, ...base } };
      const grupo = opcoes.grupos_acompanhamento?.find((g) => g.id === v.grupoId);
      if (!grupo) return { erro: 'Escolha o grupo de acompanhamento.', campo: 'grupo' };
      return { acao: { tipo, grupo, ...base } };
    }
    case 'enviar': {
      const unidades = separarSiglas(v.unidades);
      if (!unidades.length) return { erro: 'Informe a sigla de ao menos uma unidade de destino.', campo: 'unidades' };
      const r = programado(v, 'Retorno programado');
      if ('erro' in r) return r;
      return {
        acao: { tipo, unidades, manterAberto: v.manterAberto, removerAnotacao: v.removerAnotacao, enviarEmail: v.enviarEmail, ...(r.valor ? { retornoEm: r.valor } : {}) },
      };
    }
    case 'concluir': {
      const r = programado(v, 'Reabertura programada');
      if ('erro' in r) return r;
      return { acao: { tipo, ...(r.valor ? { reabrirEm: r.valor } : {}) } };
    }
    case 'reabrir':
      return { acao: { tipo } };
    // Entrega 3 · B
    case 'incluirDocumento':
      return montarIncluirDocumento(v.documento, opcoes);
  }
}

/** Aviso das ações de impacto (`acaoDeImpacto`): o que acontece de irreversível ou fora desta unidade. */
export function avisoDeImpacto(a: AcaoProcesso): string | null {
  if (a.tipo === 'andamento') return 'O andamento fica registrado no histórico do processo e não pode ser apagado depois.';
  if (a.tipo === 'concluir') return 'O processo será concluído e sairá da caixa desta unidade. Para voltar, será preciso reabri-lo.';
  if (a.tipo === 'enviar' && !a.manterAberto) return 'O processo sairá da caixa desta unidade. Para mantê-lo aqui também, marque “Manter aberto nesta unidade”.';
  return null;
}

/** Aviso de impacto já no formulário, antes da prévia (mesmo critério de `acaoDeImpacto`). */
export function avisoDoFormulario(tipo: TipoAcao, v: Pick<ValoresAcao, 'manterAberto'>): string | null {
  if (tipo === 'andamento') return avisoDeImpacto({ tipo, texto: '' });
  if (tipo === 'concluir') return avisoDeImpacto({ tipo });
  if (tipo === 'enviar') return avisoDeImpacto({ tipo, unidades: [], manterAberto: v.manterAberto, removerAnotacao: false, enviarEmail: false });
  return null;
}
