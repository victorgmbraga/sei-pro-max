import type { AcoesOferecidas } from './acoes';

/**
 * O que o painel da direita mostra de um processo. São formas pequenas e só de leitura, montadas pelos adaptadores
 * a partir do que o SEI entrega (árvore e histórico, lidos pelo `sei-nucleo`) ou dos dados fictícios da demonstração.
 *
 * Links: são SEMPRE os que o próprio SEI entregou (assinados, com `infra_hash`). O SEI Pro Max nunca monta nem
 * concatena link assinado: o SEI desloga o usuário diante de "link sem assinatura" ou "hash inválido".
 */

export type NivelAcesso = 'publico' | 'restrito' | 'sigiloso';

export interface DocumentoProcesso {
  /** id_documento interno. */
  id: string;
  /** Número SEI (ex.: "0103947"). */
  numero: string;
  titulo: string;
  /** Pasta da árvore (processos grandes), quando houver. */
  pasta: string | null;
  /** pdf, interno, imagem, video, planilha... */
  formato: string;
  externo: boolean;
  nivel: NivelAcesso;
  assinado: boolean;
  assinaturas: string[];
  cancelado: boolean;
  unidadeGeradora?: string;
  /** Conteúdo do documento, como o SEI o exibe no quadro da árvore (`documento_visualizar` ou `documento_download_anexo`). */
  linkConteudo?: string;
  /** Arquivo que o SEI só entrega para baixar (planilha, vídeo, .zip): o link que ele põe no texto do documento. */
  linkAnexo?: string;
  /** Tamanho do anexo em bytes, como o SEI informa. */
  tamanhoAnexo?: number;
}

export interface ProcessoRelacionadoResumo {
  protocolo: string;
  tipo: string;
  descricao?: string;
  /** Link assinado do SEI (abre na interface original). */
  link?: string;
}

export interface DetalheProcesso {
  id: string;
  protocolo: string;
  tipo: string;
  nivel: NivelAcesso;
  hipotese?: string;
  /** Marcadores como a árvore os descreve. */
  marcadores: string[];
  documentos: DocumentoProcesso[];
  relacionados: ProcessoRelacionadoResumo[];
  /** Rótulos das ações que o SEI oferece ao usuário neste processo (barra da árvore). Só informativo. */
  acoesDisponiveis: string[];
  /** Ações do SEI Pro Max que o SEI oferece neste processo (pelos links e botões da árvore). Sigiloso: nenhuma. */
  acoes: AcoesOferecidas;
  /**
   * A árvore oferece "Gerar PDF" do processo inteiro (Entrega 3 · A). `false`: o modo "Selecionar para PDF" não
   * aparece. Ausente (demonstração ou fonte que não sabe): vale o que a fonte diz (`gerarPdf`).
   */
  pdf?: boolean;
  /** O histórico pode ser consultado (a árvore oferece o link). */
  temHistorico: boolean;
}

export interface AndamentoProcesso {
  /** "dd/mm/aaaa hh:mm", como o SEI exibe. */
  data: string;
  dataISO?: string;
  unidade: string;
  unidadeNome?: string;
  usuario: string;
  usuarioNome?: string;
  descricao: string;
  /** Linha marcada pelo SEI como "aberto na unidade". */
  aberto?: boolean;
}

/**
 * Dados do processo como a tela "Consultar/Alterar Processo" do SEI os mostra. Só leitura nesta fase.
 * Vêm de UMA requisição ao link que a árvore já aberta oferece (`procedimento_alterar`, ou `procedimento_consultar`
 * quando o processo não está aberto na unidade). Processo sigiloso não é lido.
 */
export interface DadosProcesso {
  tipo: string;
  especificacao: string;
  assuntos: string[];
  interessados: string[];
  /** Observações desta unidade. */
  observacoes: string;
  /** Observações das outras unidades, quando a tela as mostra. */
  observacoesOutras: Array<{ unidade: string; observacao: string }>;
  nivel: NivelAcesso;
  hipotese?: string;
  /** Data de autuação, "dd/mm/aaaa", quando a tela informa. */
  autuacao?: string;
  /** O SEI deixa alterar (processo aberto na unidade). Informativo nesta fase. */
  editavel: boolean;
}

/** Como exibir o conteúdo de um documento no leitor integrado. */
export type ConteudoDocumento =
  /**
   * Página do SEI (mesma origem) num quadro. `sandbox` desliga scripts (documento HTML gerado no SEI). `escurecivel`:
   * documento HTML gerado no SEI, que acompanha o tema escuro do workspace (`ui/documentoEscuro.ts`).
   * `pdf`: mostrado pelo leitor do navegador, com ou sem a barra dele (`ui/leitorPdf.ts`).
   */
  | { tipo: 'quadro'; url: string; sandbox: boolean; escurecivel?: boolean; pdf?: boolean }
  /** HTML já higienizado (só na demonstração). Vai num quadro `sandbox` sem scripts. */
  | { tipo: 'html'; html: string }
  /**
   * Anexo .xlsx, .ods, .docx, .odt, .pptx ou .odp, lido no navegador (`dominio/ooxml`) e desenhado pela
   * interface.
   * `automatico: false`: o SEI não diz que é um desses; só baixa se a pessoa pedir. `url`: abrir ou baixar pelo SEI.
   */
  | { tipo: 'anexo'; automatico: boolean; url?: string }
  /** Não há visualização segura no painel: oferece abrir/baixar pelo SEI. */
  | { tipo: 'indisponivel'; motivo: string; url?: string };
