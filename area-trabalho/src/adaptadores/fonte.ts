/**
 * Contrato entre a interface e a origem dos dados.
 *
 * Duas implementações: `sei/fonteSei.ts` (a aba do SEI, com a sessão do usuário, via `sei-nucleo` e `grade-controle`)
 * e `demo/fonteDemo.ts` (dados fictícios, sem rede). A interface só conhece este contrato, o que mantém a UI testável
 * sem SEI e isola as diferenças entre versões do SEI dentro do adaptador.
 *
 * Leitura e, desde a Entrega 2, as ações do processo (`executarAcao`), sempre em duas etapas: prévia sem envio e
 * gravação só depois da confirmação explícita do usuário (ver `dominio/acoes.ts`). Assinatura continua só na interface
 * original.
 */
import type { AcaoProcesso, ListaOpcoesAcao, OpcaoAcao, ResultadoAcao } from '../dominio/acoes';
import type { Bloco, ItensDoBloco, ListaBlocos, TipoBloco } from '../dominio/blocos';
import type { AndamentoProcesso, ConteudoDocumento, DadosProcesso, DetalheProcesso, DocumentoProcesso } from '../dominio/detalhe';
import type { ItemExterno, ListaExterna, OrigemExterna } from '../dominio/externos';
import type { Processo } from '../dominio/processos';
import type { PdfGerado } from '../dominio/pdf'; // Entrega 3 · A

/** Maior anexo que o painel lê (bytes). Acima disso, só baixando pelo SEI. */
export const MAX_ANEXO = 25 * 1024 * 1024;

export interface ContextoSessao {
  /** Host do SEI (isola preferências por instância). */
  host: string;
  /** "4.1.5", "5.0.4"... ou "" quando a tela não informa. */
  versao: string;
  maior: number;
  unidade: { id: string; sigla: string; nome: string };
  usuario: { nome: string; login: string };
  /** Demonstração com dados fictícios. */
  demo: boolean;
}

export interface ProgressoCarga {
  carregados: number;
  /** Total que o SEI informa (soma de Recebidos e Gerados). */
  total: number;
}

export interface ResultadoLista {
  processos: Processo[];
  /** Cobriu tudo o que o SEI disse existir. */
  completo: boolean;
  /** Mensagem para o usuário quando a carga parou antes do fim. */
  aviso?: string;
}

/**
 * O que o adaptador vê na tela do SEI, para o diagnóstico. Só presença de estruturas e contagens: nunca texto,
 * número de processo, nome, unidade ou endereço.
 */
export interface SondasPagina {
  /** Estrutura da tela (seletores que os leitores já usam) -> presente na página. */
  estruturas: Record<string, boolean>;
  /** Contagens lidas da tela (linhas das tabelas, totais e tamanho de página dos `caption`). */
  contagens: Record<string, number>;
  /** "resumida" ou "detalhada" (visão do Controle), quando a tela informa. */
  visaoControle?: string;
  /** Destinos do menu do SEI que a tela oferece. */
  linksMenu: Record<string, boolean>;
}

/** Itens do menu do SEI que o SEI Pro Max sabe abrir na interface original (links assinados do próprio menu). */
export type DestinoNativo = 'controle' | 'pesquisa' | 'blocosAssinatura' | 'blocosReuniao' | 'blocosInternos' | 'acompanhamento' | 'trocarUnidade';

/** Item do menu do SEI de cada tipo de bloco. */
export const DESTINO_DO_BLOCO: Readonly<Record<TipoBloco, DestinoNativo>> = { assinatura: 'blocosAssinatura', reuniao: 'blocosReuniao', interno: 'blocosInternos' };

export interface FonteDados {
  contexto(): ContextoSessao;
  /**
   * Processos da caixa da unidade (Recebidos e Gerados). `aoParcial` recebe cada lote assim que chega, para a
   * lista aparecer antes do fim da carga.
   */
  listarProcessos(o: { sinal?: AbortSignal; aoParcial?: (lote: Processo[]) => void; aoProgresso?: (p: ProgressoCarga) => void }): Promise<ResultadoLista>;
  /**
   * Abre o processo (árvore). ATENÇÃO: no SEI real isto é o mesmo que o usuário clicar no processo — o SEI registra a
   * visualização. Só deve ser chamado por ação explícita do usuário.
   */
  detalhe(p: Processo, sinal?: AbortSignal): Promise<DetalheProcesso>;
  /**
   * Dados do processo (tipo, especificação, assuntos, interessados, observações, nível, autuação). No SEI real usa a
   * árvore já aberta pelo `detalhe` (ou a abre, como ele: só por ação explícita do usuário) e faz um GET da tela
   * "Consultar/Alterar Processo". Sigiloso: rejeita com `SEI_SIGILOSO`, sem requisição.
   */
  dados(p: Processo, sinal?: AbortSignal): Promise<DadosProcesso>;
  /** Histórico (andamentos) do processo, do mais recente para o mais antigo. */
  andamentos(p: Processo, sinal?: AbortSignal): Promise<{ total: number; itens: AndamentoProcesso[] }>;
  /** Como mostrar o documento no leitor integrado. */
  conteudo(d: DocumentoProcesso): ConteudoDocumento;
  /**
   * Os bytes de um documento que `conteudo(d)` diz ser `planilha`. No SEI real: um GET do link de download que a árvore
   * entregou, o mesmo do clique em "aqui" na tela do SEI. Só quando a pessoa abre o documento. Nada é guardado.
   */
  baixarAnexo(d: DocumentoProcesso, sinal?: AbortSignal): Promise<Uint8Array>;
  // Fase 2 · C
  /**
   * Trecho de TEXTO do documento (até ~500 caracteres), para o cartão de prévia. Só documento gerado no SEI (HTML):
   * lê pelo MESMO link que o leitor usa (`conteudo(d)`, entregue pelo SEI), um por vez, sem guardar nada. Só é
   * chamado com a preferência "Prévia do conteúdo" ligada. Ausente: a prévia mostra só os metadados.
   */
  trecho?(d: DocumentoProcesso, sinal?: AbortSignal): Promise<string>;
  /** Link (assinado pelo SEI) que abre o processo na interface original. */
  linkProcesso(p: Processo): string | undefined;
  /** Link do menu do SEI para um destino nativo, quando a tela o oferece. */
  linkNativo(destino: DestinoNativo): string | undefined;
  /** Favoritos ou Histórico (formato dos módulos do SEI Pro; vazio quando não há dados). */
  externos(qual: Exclude<OrigemExterna, 'monitorados'>): Promise<ItemExterno[]>;
  /**
   * Processos no acompanhamento especial da unidade. No SEI real: um GET no link "Acompanhamento Especial" do menu (a
   * mesma tela que o usuário abriria), depois as demais páginas pelo POST do formulário dela (o do clique em "próxima
   * página"), duas por vez, e por fim o POST da página em que o SEI estava. `aoParcial` recebe a lista a cada página;
   * `sinal` interrompe. `total` diz quantos acompanhamentos o SEI informa. Só em memória. Sem o link no menu: rejeita
   * com `SEI_ACAO_INDISPONIVEL`.
   */
  acompanhamentos(sinal?: AbortSignal, aoParcial?: (l: ListaExterna) => void): Promise<ListaExterna>;
  /**
   * Blocos da unidade (de assinatura, de reunião ou internos), só leitura. No SEI real: um GET no link do menu
   * (Blocos → Assinatura, Reunião ou Internos), depois as demais páginas pelo POST do formulário dela, como no
   * acompanhamento (com o filtro de estado que a tela do SEI guarda), e por fim o POST da página em que o SEI estava.
   * Nenhuma linha marcada, nenhuma ação. Sem o link no menu: rejeita com `SEI_ACAO_INDISPONIVEL`.
   */
  blocos(tipo: TipoBloco, sinal?: AbortSignal, aoParcial?: (l: ListaBlocos) => void): Promise<ListaBlocos>;
  /**
   * Itens de um bloco (documentos no de assinatura, processos nos outros), só leitura. No SEI real: um GET do link do
   * número do bloco que a lista entregou (o mesmo do clique na tela do SEI); só por ação explícita do usuário. Sem o
   * link: `SEI_ACAO_INDISPONIVEL`.
   */
  itensDoBloco(tipo: TipoBloco, bloco: Bloco, sinal?: AbortSignal): Promise<ItensDoBloco>;
  // Fase 2 · B
  /**
   * Favorita (`favoritar: true`) ou desfavorita o processo no módulo Favoritos do SEI Pro, com o código do próprio
   * módulo. Usa só os dados da linha (nenhuma requisição ao SEI). Devolve o estado final. Ausente: a fonte não
   * favorita (a interface esconde a estrela).
   */
  alternarFavorito?(p: Processo, favoritar: boolean): Promise<boolean>;
  /** Avisa quando os favoritos mudam por fora (outra aba, módulo Favoritos). Devolve a função que para de ouvir. */
  aoMudarFavoritos?(cb: () => void): () => void;
  /**
   * Localiza processo ou documento pelo número, pela pesquisa rápida do SEI (o mesmo caminho do usuário, que respeita
   * as permissões dele). Como `detalhe`, abre o processo no SEI: só por ação explícita do usuário.
   */
  localizar(referencia: string, sinal?: AbortSignal): Promise<{ processo: Processo; idDocumento?: string }>;
  /** Sondas da tela atual para o diagnóstico (só presença e contagens). */
  sondas(): SondasPagina;
  /**
   * Executa uma ação no processo. `aplicar: false` é a PRÉVIA: lê a tela do SEI e devolve o "antes → depois" sem
   * enviar nada (nenhum POST de gravação). `aplicar: true` grava; só depois da confirmação explícita do usuário sobre
   * uma prévia. Sigiloso: rejeita com `SEI_SIGILOSO`, sem requisição. Ação que o SEI não oferece (processo fechado na
   * unidade, sem permissão): rejeita com `SEI_ACAO_INDISPONIVEL`.
   */
  executarAcao(p: Processo, acao: AcaoProcesso, o: { aplicar: boolean; sinal?: AbortSignal }): Promise<ResultadoAcao>;
  /** Opções de uma lista de apoio (usuários da unidade, marcadores, grupos), lidas dos formulários deste processo. */
  opcoesAcao(p: Processo, lista: ListaOpcoesAcao, sinal?: AbortSignal): Promise<OpcaoAcao[]>;
  // Entrega 3 · A
  /**
   * Gera o PDF só com os documentos `idsDocumentos` (na ordem pedida) e devolve o link do arquivo, o nome proposto e
   * os ids que ficaram de fora. No SEI real é a tela "Gerar Arquivo PDF do Processo" (um POST que não altera o
   * processo), só por clique explícito do usuário. Sigiloso: rejeita com `SEI_SIGILOSO`, sem requisição. O link vem do
   * SEI (validado com `linkMesmaOrigem`) e não é guardado em lugar nenhum. Ausente: a interface não oferece o recurso.
   */
  gerarPdf?(p: Processo, idsDocumentos: string[], sinal?: AbortSignal): Promise<PdfGerado>;
}
