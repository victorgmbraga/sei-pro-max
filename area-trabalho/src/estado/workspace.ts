/**
 * Estado e ações do workspace. A interface só lê o estado (`useStore`) e chama as ações daqui; toda conversa com o
 * SEI passa pela `FonteDados`. Regras que valem aqui:
 *
 * - abrir um processo (árvore) só por ação explícita do usuário (`abrir`), nunca por foco de teclado ou passagem do
 *   mouse: no SEI real isso registra a visualização, como clicar no processo;
 * - detalhe e histórico ficam em memória por pouco tempo (`VALIDADE_MS`) e no máximo `MAX_ABAS` processos abertos;
 * - cada carga pode ser cancelada (trocar de processo cancela a leitura que ficou para trás);
 * - nada de dado processual vai para armazenamento persistente: só as preferências de tela, por escolha explícita do
 *   usuário as notas locais (Fase 2 · B; ver `estado/locais.ts`) e, com a preferência ligada, o Histórico dos processos
 *   abertos (número, tipo, nível, especificação da linha e quando; ver `persistencia/historico.ts`);
 * - ação no processo (escrita): uma por vez, sempre prévia (`preverAcao`) e depois confirmação explícita
 *   (`confirmarAcao`) sobre ESSA prévia; a gravação em curso não é cancelada nem substituída.
 */
import { hojeISO } from '../../../sei-comum/src/datas/dias';
import type { FonteDados, ContextoSessao } from '../adaptadores/fonte';
import { candidatasDoErro, type CandidatasUnidade } from '../dominio/candidatas'; // Entrega 3 · C
import { efeitoNaLinha, nadaGravado, type AcaoProcesso, type ListaOpcoesAcao, type OpcaoAcao, type ResultadoAcao } from '../dominio/acoes';
import type { AndamentoProcesso, DadosProcesso, DetalheProcesso } from '../dominio/detalhe';
import { combinarComCaixa, processoExterno, type ItemExterno, type ListaExterna, type OrigemExterna } from '../dominio/externos';
import type { Bloco, ItemDoBloco, ItensDoBloco, ListaBlocos, TipoBloco } from '../dominio/blocos';
import { alternarOrdem, type AgruparPor, type CampoOrdem, type CriterioOrdem, type Ctx, type Processo } from '../dominio/processos';
import { alternarTermo, type LinhaLista } from '../dominio/consulta';
import { definicaoDe, type IdVisao } from '../dominio/visoes';
import { comFiltrosDaBusca, comVisao, estadoDaVisao, visaoLembravel } from '../dominio/filtrosVisao'; // Fase 2 · A
import { LIMITES, preferenciasPadrao, type ArmazemPreferencias, type ColunaTabela, type Preferencias } from '../persistencia/preferencias';
import { ErroSei } from '../../../sei-nucleo/src/sessao/erros';
import { codigoDoErro, mensagemParaUsuario, registrarFalha, sessaoExpirada } from '../seguranca/registro';
import { contarAcao, contarCamposDados, contarCandidatas, contarLeitura } from '../diagnostico/contadores';
import { criarStore, type Store } from './store';
// Fase 2 · B
import { areaMemoria } from '../../../sei-comum/src/armazenamento/area';
import { criarArmazemNotas, type ArmazemNotas, type NotaLocal } from '../persistencia/notas';
import { criarLocais, type AcoesLocais } from './locais';
import type { ArmazemBackup } from '../persistencia/backup';
import { criarControleBackup, type ControleBackup } from './backup';
// Fase 2 · C
import { criarNovidades, type ControleNovidades, type ResumoNovidades } from './novidades';
import { criarPrevias, type ControlePrevias } from './previa';
import type { ArmazemIdade } from '../persistencia/idade';
import { criarControlePdf, type ControlePdf } from './pdf'; // Entrega 3 · A
import type { ArmazemHistorico } from '../persistencia/historico';

export const VALIDADE_MS = 2 * 60_000;
export const MAX_ABAS = 8;

export interface Remoto<T> {
  estado: 'carregando' | 'pronto' | 'erro';
  dados?: T;
  erro?: string;
  codigo?: string;
  quando?: number;
}

/**
 * Lista paginada lida do SEI (acompanhamento especial ou blocos): `lendo` enquanto chegam as demais páginas
 * (os `dados` já valem); no fim, `lidos` < `total` diz que ficou incompleta e `motivo`, por quê.
 */
export type RemotoPaginado<T> = Remoto<T> & { total?: number; lidos?: number; lendo?: boolean; motivo?: 'falha' | 'limite' };

export interface EstadoCarga {
  estado: 'ocioso' | 'carregando' | 'pronto' | 'erro';
  carregados: number;
  total: number;
  completo: boolean;
  aviso?: string;
  erro?: string;
}

export type AbaPainel = 'documentos' | 'tramitacoes' | 'detalhes';

export interface Aviso {
  id: number;
  texto: string;
  tom: 'info' | 'ok' | 'erro';
}

/**
 * Uma ação no processo, da prévia ao resultado.
 * - `previa`: lendo a tela do SEI (cancelável);
 * - `revisar`: a prévia chegou; o usuário confirma ou desiste;
 * - `gravando`: enviada ao SEI; não se cancela;
 * - `feito`: o SEI confirmou;
 * - `erro`: falhou na prévia (nada foi enviado) ou na gravação (o SEI pode ter gravado: conferir antes de repetir).
 */
export interface EstadoAcao {
  /** id do processo. */
  id: string;
  acao: AcaoProcesso;
  fase: 'previa' | 'revisar' | 'gravando' | 'feito' | 'erro';
  previa?: ResultadoAcao;
  resultado?: ResultadoAcao;
  etapaErro?: 'previa' | 'gravacao';
  erro?: string;
  codigo?: string;
  // Entrega 3 · B
  /** Erro de gravação em que o adaptador sabe que nada foi gravado (`nadaGravado`): não manda conferir no SEI. */
  nadaGravado?: true;
  // Entrega 3 · C
  /** Envio com sigla ambígua ou inexistente (erro na prévia): o termo e as unidades candidatas, para escolher. */
  candidatas?: CandidatasUnidade;
}

export interface EstadoWorkspace {
  contexto: ContextoSessao;
  prefs: Preferencias;
  prefsCarregadas: boolean;
  carga: EstadoCarga;
  sessaoExpirada: boolean;
  /** A caixa da unidade (Recebidos + Gerados). */
  processos: Processo[];
  /** Processos conhecidos por id: a caixa e os que vieram de favoritos, histórico ou da pesquisa. */
  porId: ReadonlyMap<string, Processo>;
  /** Ids que não estão na caixa (vieram de favoritos, histórico ou pesquisa). */
  foraDaCaixa: ReadonlySet<string>;
  visao: IdVisao;
  busca: string;
  ordem: CriterioOrdem[];
  agrupar: AgruparPor;
  recolhidos: ReadonlySet<string>;
  selecao: ReadonlySet<string>;
  ancora: string | null;
  foco: string | null;
  abas: string[];
  aberto: string | null;
  abaPainel: AbaPainel;
  detalhes: Readonly<Record<string, Remoto<DetalheProcesso>>>;
  andamentos: Readonly<Record<string, Remoto<{ total: number; itens: AndamentoProcesso[] }>>>;
  /** Dados do processo (Consultar/Alterar Processo), por processo aberto em aba. */
  dados: Readonly<Record<string, Remoto<DadosProcesso>>>;
  /** Documento escolhido no leitor, por processo. */
  documento: Readonly<Record<string, string | null>>;
  /** Tela cheia do processo: o painel ocupa a área da lista e da navegação. */
  leitorMaximizado: boolean;
  externos: Readonly<Partial<Record<OrigemExterna, RemotoPaginado<ItemExterno[]>>>>;
  /** Blocos da unidade (só leitura), por tipo, lidos ao abrir a visão; só em memória nesta aba. */
  blocos: Readonly<Partial<Record<TipoBloco, RemotoPaginado<Bloco[]>>>>;
  /** Itens de cada bloco aberto na lista (chave `tipo:id`), lidos só quando a pessoa abre o bloco. */
  itensBloco: Readonly<Record<string, Remoto<ItensDoBloco>>>;
  localizando: Remoto<null> | null;
  /** A ação no processo em curso (uma por vez nesta aba). */
  acao: EstadoAcao | null;
  /** Listas de apoio das ações (usuários, marcadores, grupos da unidade), só em memória nesta aba. */
  opcoesAcao: Readonly<Partial<Record<ListaOpcoesAcao, Remoto<OpcaoAcao[]>>>>;
  paletaAberta: boolean;
  ajudaAberta: boolean;
  aviso: Aviso | null;
  // Fase 2 · B
  /** Notas locais (só neste navegador), por id do processo. */
  notas: ReadonlyMap<string, NotaLocal>;
  notasCarregadas: boolean;
  /** `false`: sem usuário identificado, as notas locais ficam desligadas (`NOTAS_SEM_USUARIO`). */
  notasDisponiveis: boolean;
  /** Ids dos processos favoritos (módulo Favoritos do SEI Pro). */
  favoritos: ReadonlySet<string>;
  /** Ids com favoritar/desfavoritar em curso. */
  favoritando: ReadonlySet<string>;
  /** Processo cuja nota local deve receber o foco (paleta "Nota local do processo"). */
  focarNota: string | null;
  // Fase 2 · C
  /** "Novos desde a última visita": só o resumo (sem ids). */
  novidades: ResumoNovidades;
  /** Histórico dos processos abertos: `disponivel` só com usuário identificado; `registros` quando já contados. */
  historicoLocal: { disponivel: boolean; registros: number | null };
}

export interface OpcoesWorkspace {
  /** Sai para a interface original (opcionalmente navegando para um link do SEI). */
  sairParaOriginal(link?: string): void;
  /** Troca de unidade pelo mecanismo nativo do SEI. */
  trocarUnidade?(): void;
  copiar?(texto: string): Promise<void>;
  agora?: () => number;
  hoje?: () => string;
  /** Fase 2 · B: notas locais. Sem ele, as notas valem só enquanto a aba estiver aberta. */
  notas?: ArmazemNotas;
  // Fase 2 · C
  /** Onde guardar quando cada processo foi visto (por instância, usuário e unidade). Ausente: recurso desligado. */
  idade?: ArmazemIdade | null;
  /** Histórico dos processos abertos no painel (por instância e usuário; os da interface original, `conteudo/historicoOriginal.ts`). Ausente ou indisponível: não registra. */
  historico?: ArmazemHistorico | null;
  /** Backup das notas, favoritos e preferências em arquivo. Ausente: recurso desligado. */
  backup?: ArmazemBackup | null;
}

export interface Workspace {
  store: Store<EstadoWorkspace>;
  fonte: FonteDados;
  ctx(): Ctx;
  iniciar(): Promise<void>;
  carregar(): Promise<void>;
  definirVisao(id: IdVisao): void;
  definirBusca(busca: string): void;
  alternarFiltro(termo: string): void;
  ordenarPor(campo: CampoOrdem, acrescentar: boolean): void;
  definirAgrupar(a: AgruparPor): void;
  // Fase 2 · A
  /** Esquece o que a visão atual lembra (filtros, ordem e agrupamento) e limpa a busca dela. */
  limparFiltrosDaVisao(): void;
  /** Liga/desliga "lembrar filtros e ordem por visão" (desligado: busca, ordem e agrupamento compartilhados). */
  definirLembrarPorVisao(ligado: boolean): void;
  alternarGrupo(chave: string): void;
  selecionar(id: string, modo: { alternar?: boolean; intervalo?: boolean }, linhas: readonly LinhaLista[]): void;
  selecionarTodos(ids: readonly string[]): void;
  limparSelecao(): void;
  focar(id: string | null): void;
  moverFoco(delta: number, linhas: readonly LinhaLista[]): void;
  /**
   * Mostra o processo no painel. Por padrão substitui o processo aberto (clicar em vários processos não acumula
   * abas); `novaAba` o acrescenta às abas internas (botão "Abrir em abas" da seleção). Se já está em aba, só a ativa.
   */
  abrir(id: string, o?: { aba?: AbaPainel; novaAba?: boolean }): void;
  fecharAba(id: string): void;
  fecharPainel(): void;
  definirAbaPainel(a: AbaPainel): void;
  recarregarDetalhe(id: string): void;
  carregarAndamentos(id: string, forcar?: boolean): void;
  /** Dados do processo; só por ação explícita do usuário (abre a árvore no SEI se ainda não estiver aberta). */
  carregarDados(id: string, forcar?: boolean): void;
  abrirDocumento(idProcesso: string, idDocumento: string | null): void;
  documentoVizinho(delta: number): void;
  alternarLeitorMaximizado(): void;
  localizar(referencia: string): Promise<void>;
  /** Pede a prévia de uma ação (nada é gravado). Ignorado enquanto outra ação está sendo gravada. */
  preverAcao(id: string, acao: AcaoProcesso): void;
  /** Grava a ação cuja prévia o usuário está vendo. Só na fase `revisar` e com alguma mudança. */
  confirmarAcao(): Promise<void>;
  /** Desiste da ação (cancela a prévia em curso). Não faz nada durante a gravação. */
  cancelarAcao(): void;
  /** Lista de apoio dos formulários de ação, lida de um processo aberto na unidade. */
  carregarOpcoesAcao(lista: ListaOpcoesAcao, idProcesso: string, forcar?: boolean): void;
  carregarExternos(qual: OrigemExterna, forcar?: boolean): void;
  /** Lê os blocos do tipo no SEI (uma leitura por tipo; `forcar` relê). */
  carregarBlocos(tipo: TipoBloco, forcar?: boolean): void;
  /** Lê os itens do bloco pelo link que a lista do SEI entregou (só por ação explícita). */
  carregarItensDoBloco(tipo: TipoBloco, idBloco: string, forcar?: boolean): void;
  /** Abre no painel o processo do item (no documento, se for de um bloco de assinatura). */
  abrirItemDoBloco(item: ItemDoBloco): void;
  mudarPrefs(p: Partial<Preferencias>): void;
  alternarColuna(c: ColunaTabela): void;
  salvarFiltro(nome: string): void;
  aplicarFiltro(id: string): void;
  excluirFiltro(id: string): void;
  restaurarPadroes(): void;
  abrirPaleta(aberta: boolean): void;
  abrirAjuda(aberta: boolean): void;
  avisar(texto: string, tom?: Aviso['tom']): void;
  copiar(texto: string, rotulo: string): void;
  sairParaOriginal(link?: string): void;
  trocarUnidade(): void;
  /** O SEI mostrou a tela de login onde se esperava outra (o leitor): a sessão terminou. Liga o aviso da sessão. */
  sessaoEncerrada(onde: string): void;
  encerrar(): Promise<void>;
  // Fase 2 · B: notas locais e favoritos (ver `estado/locais.ts`).
  salvarNota: AcoesLocais['salvarNota'];
  apagarNota: AcoesLocais['apagarNota'];
  apagarTodasNotas: AcoesLocais['apagarTodasNotas'];
  editarNota: AcoesLocais['editarNota'];
  notaFocada: AcoesLocais['notaFocada'];
  podeFavoritar: AcoesLocais['podeFavoritar'];
  alternarFavorito: AcoesLocais['alternarFavorito'];
  favoritarVarios: AcoesLocais['favoritarVarios'];
  // Fase 2 · C
  /** "Marcar todos como vistos": a referência de "novo" passa a ser agora (gravado). */
  marcarTodosVistos(): void;
  /** Trechos da prévia dos documentos (só com a preferência ligada; só em memória). */
  previas: ControlePrevias;
  /** Apaga o Histórico dos processos abertos deste SEI e usuário (a interface pede confirmação antes). */
  apagarHistorico(): Promise<void>;
  /** Lê de novo as notas locais do armazenamento, sem passar pela memória (o autoteste confere se a nota ficou gravada). */
  relerNotas(): Promise<ReadonlyMap<string, NotaLocal>>;
  // Entrega 3 · A
  /** Modo "Selecionar para PDF" e geração do PDF dos documentos escolhidos (só em memória). */
  pdf: ControlePdf;
  /** Backup das notas, favoritos e preferências num arquivo do computador (só por clique). */
  backup: ControleBackup;
}

const processosDasLinhas = (linhas: readonly LinhaLista[]): string[] =>
  linhas.flatMap((l) => (l.tipo === 'processo' ? [l.processo.id] : []));

export function criarWorkspace(fonte: FonteDados, armazem: ArmazemPreferencias, o: OpcoesWorkspace): Workspace {
  const agora = o.agora ?? (() => Date.now());
  const hoje = o.hoje ?? (() => hojeISO());
  const contexto = fonte.contexto();
  const prefs0 = preferenciasPadrao();
  const store = criarStore<EstadoWorkspace>({
    contexto,
    prefs: prefs0,
    prefsCarregadas: false,
    carga: { estado: 'ocioso', carregados: 0, total: 0, completo: false },
    sessaoExpirada: false,
    processos: [],
    porId: new Map(),
    foraDaCaixa: new Set(),
    visao: prefs0.visaoInicial,
    busca: '',
    ordem: prefs0.ordem,
    agrupar: prefs0.agrupar,
    recolhidos: new Set(),
    selecao: new Set(),
    ancora: null,
    foco: null,
    abas: [],
    aberto: null,
    abaPainel: 'documentos',
    detalhes: {},
    andamentos: {},
    dados: {},
    documento: {},
    leitorMaximizado: false,
    externos: {},
    blocos: {},
    itensBloco: {},
    localizando: null,
    acao: null,
    opcoesAcao: {},
    paletaAberta: false,
    ajudaAberta: false,
    aviso: null,
    // Fase 2 · B
    notas: new Map(),
    notasCarregadas: false,
    notasDisponiveis: true,
    favoritos: new Set(),
    favoritando: new Set(),
    focarNota: null,
    novidades: { ativo: !!o.idade, pronto: false, registros: 0 }, // Fase 2 · C
    historicoLocal: { disponivel: !!o.historico?.disponivel, registros: null },
  });

  let cargaAtual: AbortController | null = null;
  /** Leituras em curso das listas paginadas do SEI (`monitorados`, `bloco:<tipo>`), fora das leituras do painel. */
  const leiturasLista = new Map<string, AbortController>();
  const leituras = new Map<string, AbortController>();
  let avisoSeq = 0;
  let relogioAviso: ReturnType<typeof setTimeout> | null = null;
  // Fase 2 · A: busca inteira (texto livre inclusive) de cada visão de lista, SÓ em memória nesta aba.
  const buscasDaSessao = new Map<IdVisao, string>();
  /** Busca de quando se entrou numa visão sem lista própria (visão geral, pesquisa...): se mudou lá, vai junto. */
  let buscaAoEntrar = '';
  // Fase 2 · C
  const novidades: ControleNovidades = criarNovidades(o.idade ?? null, agora);
  const previas = criarPrevias(fonte, () => store.get().prefs.previaConteudo);
  const pdf = criarControlePdf(fonte, (onde, e) => falhou(onde, e)); // Entrega 3 · A
  const publicarNovidades = () => store.set({ novidades: novidades.resumo() });

  const ctx = (): Ctx => {
    const visitaAnterior = store.get().novidades.visitaAnterior; // Fase 2 · C
    return { hoje: hoje() as Ctx['hoje'], agora: agora(), eu: contexto.usuario.login || undefined, ...(visitaAnterior !== undefined ? { visitaAnterior } : {}) };
  };

  function falhou(onde: string, e: unknown): { erro: string; codigo: string } {
    registrarFalha(onde, e);
    if (sessaoExpirada(e)) store.set({ sessaoExpirada: true });
    return { erro: mensagemParaUsuario(e), codigo: codigoDoErro(e) };
  }

  function cancelarLeitura(chave: string) {
    leituras.get(chave)?.abort();
    leituras.delete(chave);
  }

  function novaLeitura(chave: string): AbortSignal {
    cancelarLeitura(chave);
    const c = new AbortController();
    leituras.set(chave, c);
    return c.signal;
  }

  function mudarPrefs(p: Partial<Preferencias>) {
    const prefs = { ...store.get().prefs, ...p };
    store.set({ prefs });
    armazem.gravar(prefs);
  }

  /** Troca as preferências inteiras. As marcações do roteiro de teste não são preferência: continuam. */
  function trocarPrefs(novas: Preferencias) {
    const p = { ...novas, roteiro: store.get().prefs.roteiro };
    store.set({ prefs: p, ordem: p.ordem, agrupar: p.agrupar });
    armazem.gravar(p);
  }

  // Fase 2 · A: filtros e ordem por visão.
  const lembra = (id: IdVisao): boolean => store.get().prefs.lembrarPorVisao && visaoLembravel(id);

  function gravarFiltrosDaVisao(busca: string) {
    const s = store.get();
    if (!lembra(s.visao)) return;
    const porVisao = comFiltrosDaBusca(s.prefs.porVisao, s.visao, busca);
    if (porVisao !== s.prefs.porVisao) mudarPrefs({ porVisao });
  }

  /** Busca, ordem e agrupamento ao passar da visão `de` para `para` (vazio: fica o que está, como antes). */
  function estadoAoTrocar(de: IdVisao, para: IdVisao): Partial<EstadoWorkspace> {
    const s = store.get();
    if (!s.prefs.lembrarPorVisao) return {};
    if (lembra(de)) buscasDaSessao.set(de, s.busca);
    if (!lembra(para)) {
      buscaAoEntrar = s.busca;
      return {};
    }
    // Digitou na busca fora de uma lista (ex.: na visão geral) e foi para uma lista: a busca vai junto.
    const levar = !lembra(de) && s.busca !== buscaAoEntrar ? s.busca : undefined;
    const e = estadoDaVisao(s.prefs.porVisao, para, s.prefs, levar ?? buscasDaSessao.get(para));
    if (levar !== undefined) queueMicrotask(() => gravarFiltrosDaVisao(levar));
    return { ...e, recolhidos: new Set() };
  }

  function avisar(texto: string, tom: Aviso['tom'] = 'info') {
    avisoSeq += 1;
    store.set({ aviso: { id: avisoSeq, texto, tom } });
    if (relogioAviso) clearTimeout(relogioAviso);
    const id = avisoSeq;
    relogioAviso = setTimeout(() => {
      if (store.get().aviso?.id === id) store.set({ aviso: null });
    }, tom === 'erro' ? 7000 : 3500);
  }

  function juntarPorId(extras: readonly Processo[], fora: ReadonlySet<string>) {
    const s = store.get();
    const porId = new Map(s.porId);
    for (const p of extras) if (!porId.has(p.id) || fora.has(p.id)) porId.set(p.id, p);
    const foraDaCaixa = new Set(s.foraDaCaixa);
    for (const id of fora) foraDaCaixa.add(id);
    store.set({ porId, foraDaCaixa });
  }

  type CampoProcesso = 'detalhes' | 'andamentos' | 'dados';
  type ValorProcesso<K extends CampoProcesso> = EstadoWorkspace[K][string] extends Remoto<infer T> ? T : never;

  function carregarDoProcesso<K extends CampoProcesso>(
    campo: K,
    id: string,
    op: {
      forcar: boolean;
      chave: string;
      onde: string;
      metrica: 'detalhe' | 'tramitacoes' | 'dados';
      manterDados?: boolean;
      ler: (p: Processo, sinal: AbortSignal) => Promise<ValorProcesso<K>>;
      aoLer?: (dados: ValorProcesso<K>) => void;
    },
  ) {
    const s = store.get();
    const p = s.porId.get(id);
    if (!p) return;
    const atual = s[campo][id] as Remoto<ValorProcesso<K>> | undefined;
    if (!op.forcar && atual && (atual.estado === 'carregando' || (atual.estado === 'pronto' && agora() - (atual.quando ?? 0) < VALIDADE_MS))) return;
    const chave = `${op.chave}:${id}`;
    const sinal = novaLeitura(chave);
    const gravar = (r: Remoto<ValorProcesso<K>>) => store.set({ [campo]: { ...store.get()[campo], [id]: r } } as Partial<EstadoWorkspace>);
    gravar({ estado: 'carregando', ...(op.manterDados && atual?.dados ? { dados: atual.dados } : {}) });
    op.ler(p, sinal)
      .then((dados) => {
        if (sinal.aborted) return;
        contarLeitura(op.metrica, 'pronto');
        op.aoLer?.(dados);
        gravar({ estado: 'pronto', dados, quando: agora() });
      })
      .catch((e) => {
        if (sinal.aborted) return;
        const f = falhou(op.onde, e);
        contarLeitura(op.metrica, f.codigo);
        gravar({ estado: 'erro', ...f });
      })
      .finally(() => {
        if (leituras.get(chave)?.signal === sinal) leituras.delete(chave);
      });
  }

  // Histórico dos processos abertos: a visita é gravada quando a árvore é lida, o momento em que o SEI registra a
  // visualização. Só com o que a linha e a árvore já trouxeram (nenhuma requisição a mais); número e tipo da linha, que
  // é o que a lista mostra (e o que os Favoritos gravam), com a árvore quando a linha não os tem.
  const historico = o.historico?.disponivel ? o.historico : null;
  /** A lista da visão Histórico ficou velha: é relida ao entrar de novo nela (a que está na tela não se reordena). */
  let historicoVelho = false;
  function contarHistorico() {
    historico
      ?.contar()
      .then((registros) => store.set({ historicoLocal: { disponivel: true, registros } }))
      .catch((e) => registrarFalha('historico', e));
  }
  function registrarVisita(p: Processo, d: DetalheProcesso) {
    if (!historico || !store.get().prefs.registrarHistorico) return;
    historico
      .registrar({ id: p.id, protocolo: p.protocolo || d.protocolo, tipo: p.tipo || d.tipo, especificacao: p.especificacao, sigiloso: p.sigiloso, nivel: d.nivel })
      .then((gravou) => {
        if (!gravou) return;
        historicoVelho = true;
        contarHistorico();
      })
      .catch((e) => registrarFalha('historico', e));
  }

  const carregarDetalhe = (id: string, forcar = false) =>
    carregarDoProcesso('detalhes', id, {
      forcar,
      chave: 'detalhe',
      onde: 'detalhe',
      metrica: 'detalhe',
      manterDados: true,
      ler: async (p, sinal) => {
        const d = await fonte.detalhe(p, sinal);
        registrarVisita(p, d);
        return d;
      },
    });

  const carregarAndamentos = (id: string, forcar = false) =>
    carregarDoProcesso('andamentos', id, { forcar, chave: 'andamentos', onde: 'andamentos', metrica: 'tramitacoes', ler: (p, sinal) => fonte.andamentos(p, sinal) });

  const carregarDados = (id: string, forcar = false) =>
    carregarDoProcesso('dados', id, { forcar, chave: 'dados', onde: 'dados', metrica: 'dados', manterDados: true, ler: (p, sinal) => fonte.dados(p, sinal), aoLer: contarCamposDados });

  /** Dispara a leitura de uma lista paginada do SEI (`monitorados`, `bloco:<tipo>`), cancelando leitura anterior da mesma chave. */
  function lerListaPaginada<T>(
    chave: string,
    pedir: (sinal: AbortSignal, aoParcial: (p: T) => void) => Promise<T>,
    aoResultado: (valor: T, lendo: boolean) => void,
    aoErro: (e: unknown) => void,
  ) {
    leiturasLista.get(chave)?.abort();
    const controle = new AbortController();
    leiturasLista.set(chave, controle);
    const daVez = () => leiturasLista.get(chave) === controle && !controle.signal.aborted;
    pedir(controle.signal, (parcial) => {
      if (daVez()) aoResultado(parcial, true);
    })
      .then((lista) => {
        if (daVez()) aoResultado(lista, false);
      })
      .catch((e) => {
        if (daVez()) aoErro(e);
      })
      .finally(() => {
        if (leiturasLista.get(chave) === controle) leiturasLista.delete(chave);
      });
  }

  /** Esquece detalhe e histórico de processos que não estão mais em aba nenhuma (cache limitado). */
  function podar(abas: string[]) {
    const s = store.get();
    const manter = new Set(abas);
    const filtrar = <T,>(r: Readonly<Record<string, T>>) => Object.fromEntries(Object.entries(r).filter(([k]) => manter.has(k)));
    for (const chave of [...leituras.keys()]) {
      const id = chave.split(':')[1];
      if (id && !manter.has(id)) cancelarLeitura(chave);
    }
    store.set({ detalhes: filtrar(s.detalhes), andamentos: filtrar(s.andamentos), dados: filtrar(s.dados), documento: filtrar(s.documento) });
    previas.podar(abas); // Fase 2 · C
    pdf.podar(abas); // Entrega 3 · A
    // A prévia de um processo que saiu do painel perde o sentido; a gravação em curso continua até o SEI responder.
    if (s.acao && !manter.has(s.acao.id) && s.acao.fase !== 'gravando') store.set({ acao: null });
  }

  /** Atualiza a vista local da caixa depois de uma ação gravada (o SEI continua sendo a fonte da verdade). */
  function refletirNaLista(id: string, acao: AcaoProcesso) {
    const s = store.get();
    const p = s.porId.get(id);
    if (!p) return;
    const ef = efeitoNaLinha(p, acao, { login: contexto.usuario.login });
    if (ef.recarregar) {
      void ws.carregar();
      return;
    }
    if (ef.saiDaCaixa) {
      if (!s.processos.some((x) => x.id === id)) return;
      const selecao = new Set(s.selecao);
      selecao.delete(id);
      // Continua conhecido (a aba do painel segue aberta), mas fora da caixa.
      store.set({ processos: s.processos.filter((x) => x.id !== id), foraDaCaixa: new Set([...s.foraDaCaixa, id]), selecao });
      return;
    }
    if (ef.processo) {
      const novo = ef.processo;
      const porId = new Map(s.porId);
      porId.set(id, novo);
      store.set({ processos: s.processos.map((x) => (x.id === id ? novo : x)), porId });
    }
  }

  // Fase 2 · B: notas locais e favoritos.
  const armazemNotas = o.notas ?? criarArmazemNotas(areaMemoria(), contexto.host, contexto.usuario.login);
  const locais = criarLocais({
    store,
    fonte,
    notas: armazemNotas,
    avisar,
    falhou,
    abrir: (id, op) => ws.abrir(id, op),
    publicarFavoritos(itens) {
      store.set({ externos: { ...store.get().externos, favoritos: { estado: 'pronto', dados: itens, quando: agora() } } });
      const { processos, foraDaCaixa } = combinarComCaixa(itens, store.get().processos);
      juntarPorId(processos.filter((p) => foraDaCaixa.has(p.id)), foraDaCaixa);
    },
  });

  /** Visão escolhida antes de as preferências carregarem: `iniciar` não a troca pela visão inicial. */
  let visaoEscolhidaCedo: IdVisao | null = null;

  const ws: Workspace = {
    store,
    fonte,
    ctx,
    ...locais.acoes, // Fase 2 · B
    backup: criarControleBackup({ store, armazem: o.backup ?? null, avisar, falhou, aplicarPrefs: trocarPrefs }),

    async iniciar() {
      // Fase 2 · C: a visita abre antes da primeira carga (a carga registra os vistos com o início dela).
      const [prefs] = await Promise.all([armazem.carregar(), novidades.iniciar().catch(() => undefined)]);
      publicarNovidades();
      // A visão que a pessoa escolheu enquanto as preferências carregavam vale mais que a visão inicial.
      const visao = visaoEscolhidaCedo ?? prefs.visaoInicial;
      // Fase 2 · A: a visão já entra com os filtros e a ordem que ela lembra.
      const inicial = prefs.lembrarPorVisao && visaoLembravel(visao) ? estadoDaVisao(prefs.porVisao, visao, prefs) : { ordem: prefs.ordem, agrupar: prefs.agrupar };
      store.set({ prefs, prefsCarregadas: true, visao, ...inicial });
      if (!visaoEscolhidaCedo && definicaoDe(visao).tipo === 'externa') ws.carregarExternos(visao as OrigemExterna);
      const bloco = definicaoDe(visao).bloco;
      if (!visaoEscolhidaCedo && bloco) ws.carregarBlocos(bloco);
      void locais.iniciar(); // Fase 2 · B
      contarHistorico();
      await ws.carregar();
    },

    async carregar() {
      cargaAtual?.abort();
      const controle = new AbortController();
      cargaAtual = controle;
      const recebidos: Processo[] = [];
      store.set({ carga: { estado: 'carregando', carregados: 0, total: 0, completo: false }, sessaoExpirada: false });
      novidades.comecarCarga(); // Fase 2 · C
      const publicar = () => {
        const s = store.get();
        const porId = new Map<string, Processo>();
        for (const [id, p] of s.porId) if (s.foraDaCaixa.has(id)) porId.set(id, p);
        const vistos = new Set<string>();
        const unicos: Processo[] = [];
        for (const p of recebidos) {
          if (vistos.has(p.id)) continue;
          vistos.add(p.id);
          unicos.push(p);
        }
        // Fase 2 · C: `vistoEm` (primeira vez visto na unidade) em cada processo da caixa.
        const processos = novidades.aplicar(unicos);
        for (const p of processos) porId.set(p.id, p);
        const foraDaCaixa = new Set([...s.foraDaCaixa].filter((id) => !vistos.has(id)));
        store.set({ processos, porId, foraDaCaixa });
      };
      try {
        const r = await fonte.listarProcessos({
          sinal: controle.signal,
          aoParcial: (lote) => {
            if (controle.signal.aborted) return;
            recebidos.push(...lote);
            novidades.registrar(lote.map((p) => p.id), false); // Fase 2 · C: parcial nunca poda
            publicar();
          },
          aoProgresso: (pr) => {
            if (controle.signal.aborted) return;
            store.set({ carga: { ...store.get().carga, carregados: pr.carregados, total: pr.total } });
          },
        });
        if (controle.signal.aborted) return;
        recebidos.length = 0;
        recebidos.push(...r.processos);
        // Fase 2 · C: só a carga COMPLETA esquece quem saiu da caixa.
        novidades.registrar(r.processos.map((p) => p.id), r.completo);
        publicarNovidades();
        publicar();
        store.set({
          carga: {
            estado: 'pronto',
            carregados: r.processos.length,
            total: Math.max(store.get().carga.total, r.processos.length),
            completo: r.completo,
            ...(r.aviso ? { aviso: r.aviso } : {}),
          },
        });
      } catch (e) {
        if (controle.signal.aborted) return;
        const { erro } = falhou('carga', e);
        store.set({ carga: { ...store.get().carga, estado: 'erro', erro } });
      } finally {
        if (cargaAtual === controle) cargaAtual = null;
      }
    },

    definirVisao(id) {
      const def = definicaoDe(id);
      // Saindo de uma lista paginada do SEI no meio da leitura: para (o SEI volta à página em que estava) e relê na próxima vez.
      const chaveAtiva = id === 'monitorados' ? 'monitorados' : def.bloco ? `bloco:${def.bloco}` : null;
      for (const [chave, controle] of [...leiturasLista]) {
        if (chave === chaveAtiva) continue;
        controle.abort();
        leiturasLista.delete(chave);
        if (chave === 'monitorados') {
          const { monitorados: _, ...outros } = store.get().externos;
          store.set({ externos: outros });
        } else if (chave.startsWith('bloco:')) {
          const tipo = chave.slice(6) as TipoBloco;
          const { [tipo]: _, ...outros } = store.get().blocos;
          store.set({ blocos: outros });
        }
      }
      if (def.tipo === 'externa') ws.carregarExternos(id as OrigemExterna);
      if (def.bloco) ws.carregarBlocos(def.bloco);
      if (!store.get().prefsCarregadas) visaoEscolhidaCedo = id;
      store.set({ ...estadoAoTrocar(store.get().visao, id), visao: id, selecao: new Set(), ancora: null, foco: null }); // Fase 2 · A
    },

    definirBusca(busca) {
      store.set({ busca, foco: null });
      gravarFiltrosDaVisao(busca); // Fase 2 · A
    },

    alternarFiltro(termo) {
      store.set({ busca: alternarTermo(store.get().busca, termo), foco: null });
      gravarFiltrosDaVisao(store.get().busca); // Fase 2 · A
    },

    ordenarPor(campo, acrescentar) {
      const ordem = alternarOrdem(store.get().ordem, campo, acrescentar);
      store.set({ ordem });
      // Fase 2 · A: na visão que lembra, a ordem é dela; senão, a global (como antes).
      const s = store.get();
      if (lembra(s.visao)) mudarPrefs({ porVisao: comVisao(s.prefs.porVisao, s.visao, { ordem }) });
      else mudarPrefs({ ordem });
    },

    definirAgrupar(agrupar) {
      store.set({ agrupar, recolhidos: new Set() });
      // Fase 2 · A
      const s = store.get();
      if (lembra(s.visao)) mudarPrefs({ porVisao: comVisao(s.prefs.porVisao, s.visao, { agrupar }) });
      else mudarPrefs({ agrupar });
    },

    // Fase 2 · A
    limparFiltrosDaVisao() {
      const s = store.get();
      buscasDaSessao.delete(s.visao);
      const porVisao = { ...s.prefs.porVisao };
      delete porVisao[s.visao];
      store.set({ busca: '', foco: null, ordem: s.prefs.ordem, agrupar: s.prefs.agrupar, recolhidos: new Set() });
      mudarPrefs({ porVisao });
    },

    // Fase 2 · A
    definirLembrarPorVisao(ligado) {
      buscasDaSessao.clear();
      mudarPrefs({ lembrarPorVisao: ligado });
      const s = store.get();
      if (ligado && visaoLembravel(s.visao)) {
        // A busca atual passa a ser a desta visão; ordem e agrupamento, os que ela lembra (ou os globais).
        const e = estadoDaVisao(s.prefs.porVisao, s.visao, s.prefs, s.busca);
        store.set({ ordem: e.ordem, agrupar: e.agrupar });
        gravarFiltrosDaVisao(s.busca);
      } else store.set({ ordem: s.prefs.ordem, agrupar: s.prefs.agrupar });
    },

    alternarGrupo(chave) {
      const recolhidos = new Set(store.get().recolhidos);
      if (recolhidos.has(chave)) recolhidos.delete(chave);
      else recolhidos.add(chave);
      store.set({ recolhidos });
    },

    selecionar(id, modo, linhas) {
      const s = store.get();
      const selecao = new Set(modo.alternar || modo.intervalo ? s.selecao : []);
      if (modo.intervalo && s.ancora) {
        const ids = processosDasLinhas(linhas);
        const a = ids.indexOf(s.ancora);
        const b = ids.indexOf(id);
        if (a >= 0 && b >= 0) {
          for (let i = Math.min(a, b); i <= Math.max(a, b); i += 1) selecao.add(ids[i]!);
          store.set({ selecao, foco: id });
          return;
        }
      }
      if (modo.alternar && selecao.has(id)) selecao.delete(id);
      else selecao.add(id);
      store.set({ selecao, ancora: id, foco: id });
    },

    selecionarTodos(ids) {
      const s = store.get();
      const todos = ids.length > 0 && ids.every((id) => s.selecao.has(id));
      store.set({ selecao: todos ? new Set() : new Set(ids) });
    },

    limparSelecao() {
      store.set({ selecao: new Set(), ancora: null });
    },

    focar(id) {
      store.set({ foco: id });
    },

    moverFoco(delta, linhas) {
      const ids = processosDasLinhas(linhas);
      if (!ids.length) return;
      const atual = store.get().foco;
      const i = atual ? ids.indexOf(atual) : -1;
      const proximo = i < 0 ? (delta > 0 ? 0 : ids.length - 1) : Math.min(ids.length - 1, Math.max(0, i + delta));
      store.set({ foco: ids[proximo]! });
    },

    abrir(id, op = {}) {
      const s = store.get();
      if (!s.porId.has(id)) return;
      const i = s.aberto ? s.abas.indexOf(s.aberto) : -1;
      let abas = s.abas.includes(id) ? s.abas : op.novaAba || i < 0 ? [...s.abas, id] : s.abas.map((a, j) => (j === i ? id : a));
      if (abas.length > MAX_ABAS) abas = abas.filter((a) => a !== abas.find((x) => x !== id)).slice(-MAX_ABAS);
      store.set({ abas, aberto: id, foco: id, ...(op.aba ? { abaPainel: op.aba } : {}) });
      podar(abas);
      carregarDetalhe(id);
      if ((op.aba ?? store.get().abaPainel) === 'tramitacoes') carregarAndamentos(id);
    },

    fecharAba(id) {
      const s = store.get();
      const i = s.abas.indexOf(id);
      if (i < 0) return;
      const abas = s.abas.filter((a) => a !== id);
      const aberto = s.aberto === id ? (abas[Math.min(i, abas.length - 1)] ?? null) : s.aberto;
      store.set({ abas, aberto, leitorMaximizado: aberto ? s.leitorMaximizado : false });
      podar(abas);
      if (aberto) carregarDetalhe(aberto);
    },

    fecharPainel() {
      for (const chave of [...leituras.keys()]) cancelarLeitura(chave);
      store.set({ abas: [], aberto: null, leitorMaximizado: false });
      podar([]);
    },

    definirAbaPainel(abaPainel) {
      store.set({ abaPainel });
      const id = store.get().aberto;
      if (id && abaPainel === 'tramitacoes') carregarAndamentos(id);
    },

    recarregarDetalhe(id) {
      carregarDetalhe(id, true);
      if (store.get().andamentos[id]) carregarAndamentos(id, true);
    },

    carregarAndamentos,
    carregarDados,

    abrirDocumento(idProcesso, idDocumento) {
      // Fechar o documento não sai da tela cheia: ela mostra "Nenhum documento aberto".
      store.set({ documento: { ...store.get().documento, [idProcesso]: idDocumento } });
    },

    documentoVizinho(delta) {
      const s = store.get();
      const id = s.aberto;
      const docs = id ? s.detalhes[id]?.dados?.documentos : undefined;
      if (!id || !docs?.length) return;
      const atual = s.documento[id];
      const i = atual ? docs.findIndex((d) => d.id === atual) : -1;
      const proximo = docs[Math.min(docs.length - 1, Math.max(0, i < 0 ? 0 : i + delta))];
      if (proximo) ws.abrirDocumento(id, proximo.id);
    },

    alternarLeitorMaximizado() {
      store.set({ leitorMaximizado: !store.get().leitorMaximizado });
    },

    async localizar(referencia) {
      const ref = referencia.trim();
      if (!ref) return;
      const sinal = novaLeitura('localizar');
      store.set({ localizando: { estado: 'carregando' } });
      try {
        const { processo, idDocumento } = await fonte.localizar(ref, sinal);
        if (sinal.aborted) return;
        const naCaixa = store.get().processos.find((p) => p.id === processo.id);
        if (!naCaixa) juntarPorId([processo], new Set([processo.id]));
        store.set({ localizando: null, paletaAberta: false });
        ws.abrir(processo.id, { aba: 'documentos' });
        if (idDocumento) ws.abrirDocumento(processo.id, idDocumento);
      } catch (e) {
        if (sinal.aborted) return;
        store.set({ localizando: { estado: 'erro', ...falhou('localizar', e) } });
      }
    },

    preverAcao(id, acao) {
      const s = store.get();
      if (s.acao?.fase === 'gravando') return;
      const p = s.porId.get(id);
      if (!p) return;
      const sinal = novaLeitura(`acao:${id}`);
      const atual: EstadoAcao = { id, acao, fase: 'previa' };
      store.set({ acao: atual });
      fonte
        .executarAcao(p, acao, { aplicar: false, sinal })
        .then((previa) => {
          if (sinal.aborted || store.get().acao !== atual) return;
          contarAcao(acao.tipo, 'previa', 'pronto');
          store.set({ acao: { ...atual, fase: 'revisar', previa } });
        })
        .catch((e) => {
          if (sinal.aborted || store.get().acao !== atual) return;
          const f = falhou('acao-previa', e);
          contarAcao(acao.tipo, 'previa', f.codigo);
          const candidatas = acao.tipo === 'enviar' ? candidatasDoErro(e) : undefined; // Entrega 3 · C
          if (candidatas) contarCandidatas(candidatas.opcoes.length);
          store.set({ acao: { ...atual, fase: 'erro', etapaErro: 'previa', ...f, ...(candidatas ? { candidatas } : {}) } });
        })
        .finally(() => {
          if (leituras.get(`acao:${id}`)?.signal === sinal) leituras.delete(`acao:${id}`);
        });
    },

    async confirmarAcao() {
      const a = store.get().acao;
      if (!a || a.fase !== 'revisar' || !a.previa?.mudancas.length) return;
      const p = store.get().porId.get(a.id);
      if (!p) return;
      const gravando: EstadoAcao = { ...a, fase: 'gravando' };
      store.set({ acao: gravando });
      try {
        // Sem sinal de cancelamento: uma gravação começada vai até a resposta do SEI.
        const resultado = await fonte.executarAcao(p, a.acao, { aplicar: true });
        contarAcao(a.acao.tipo, 'gravacao', 'pronto');
        if (store.get().acao === gravando) store.set({ acao: { ...gravando, fase: 'feito', resultado } });
        avisar(resultado.resumo, 'ok');
        if (resultado.aplicado) refletirNaLista(a.id, a.acao);
        // A lista do acompanhamento especial mudou no SEI: relê agora se está à vista, senão na próxima vez.
        if (resultado.aplicado && a.acao.tipo === 'acompanhamento') {
          if (store.get().visao === 'monitorados') ws.carregarExternos('monitorados', true);
          else {
            const { monitorados: _, ...outros } = store.get().externos;
            store.set({ externos: outros });
          }
        }
      } catch (e) {
        const f = falhou('acao-gravacao', e);
        contarAcao(a.acao.tipo, 'gravacao', f.codigo);
        if (store.get().acao === gravando) store.set({ acao: { ...gravando, fase: 'erro', etapaErro: 'gravacao', ...f, ...(nadaGravado(e) ? { nadaGravado: true as const } : {}) } }); // Entrega 3 · B: nadaGravado
      }
      // Gravou ou não, o que o painel mostra deste processo pode ter mudado: relê o que estava carregado.
      const s = store.get();
      if (s.abas.includes(a.id)) carregarDetalhe(a.id, true);
      if (s.dados[a.id]) carregarDados(a.id, true);
      if (s.andamentos[a.id]) carregarAndamentos(a.id, true);
    },

    cancelarAcao() {
      const a = store.get().acao;
      if (!a || a.fase === 'gravando') return;
      cancelarLeitura(`acao:${a.id}`);
      store.set({ acao: null });
    },

    carregarOpcoesAcao(lista, idProcesso, forcar = false) {
      const s = store.get();
      const p = s.porId.get(idProcesso);
      if (!p) return;
      const atual = s.opcoesAcao[lista];
      if (!forcar && atual && atual.estado !== 'erro') return;
      // A lista é da unidade, não do processo: a chave não leva o id (fechar a aba não a cancela; fechar o painel, sim).
      const sinal = novaLeitura(`opcoes-${lista}`);
      store.set({ opcoesAcao: { ...store.get().opcoesAcao, [lista]: { estado: 'carregando' } } });
      const esquecer = () => {
        const { [lista]: _, ...resto } = store.get().opcoesAcao;
        store.set({ opcoesAcao: resto });
      };
      fonte
        .opcoesAcao(p, lista, sinal)
        .then((itens) => {
          if (sinal.aborted) return esquecer();
          store.set({ opcoesAcao: { ...store.get().opcoesAcao, [lista]: { estado: 'pronto', dados: itens, quando: agora() } } });
        })
        .catch((e) => {
          if (sinal.aborted) return esquecer();
          store.set({ opcoesAcao: { ...store.get().opcoesAcao, [lista]: { estado: 'erro', ...falhou('acao-opcoes', e) } } });
        });
    },

    carregarExternos(qual, forcar = false) {
      if (qual === 'historico' && historicoVelho) {
        historicoVelho = false;
        forcar = true;
      }
      const atual = store.get().externos[qual];
      if (!forcar && atual && atual.estado !== 'erro') return;
      store.set({ externos: { ...store.get().externos, [qual]: { estado: 'carregando' } } });
      const mostrar = ({ itens, total, lidos, motivo }: ListaExterna, lendo: boolean) => {
        store.set({ externos: { ...store.get().externos, [qual]: { estado: 'pronto', dados: itens, quando: agora(), total, lidos, ...(lendo ? { lendo } : {}), ...(motivo ? { motivo } : {}) } } });
        const { processos, foraDaCaixa } = combinarComCaixa(itens, store.get().processos);
        juntarPorId(processos.filter((p) => foraDaCaixa.has(p.id)), foraDaCaixa);
      };
      // Acompanhamento especial: as páginas da tela do SEI, mostradas à medida que chegam; uma leitura por vez, que
      // para ao sair da visão. Favoritos e Histórico: os módulos do SEI Pro.
      if (qual === 'monitorados') {
        lerListaPaginada(
          'monitorados',
          (sinal, aoParcial) => fonte.acompanhamentos(sinal, aoParcial),
          mostrar,
          (e) => store.set({ externos: { ...store.get().externos, [qual]: { estado: 'erro', ...falhou('externos', e) } } }),
        );
        return;
      }
      fonte
        .externos(qual)
        .then((itens) => mostrar({ itens, total: itens.length, lidos: itens.length }, false))
        .catch((e) => {
          store.set({ externos: { ...store.get().externos, [qual]: { estado: 'erro', ...falhou('externos', e) } } });
        });
    },

    carregarBlocos(tipo, forcar = false) {
      const atual = store.get().blocos[tipo];
      if (!forcar && atual && atual.estado !== 'erro') return;
      const definir = (r: RemotoPaginado<Bloco[]>) => store.set({ blocos: { ...store.get().blocos, [tipo]: r } });
      const mostrar = ({ blocos, total, lidos, motivo }: ListaBlocos, lendo: boolean) =>
        definir({ estado: 'pronto', dados: blocos, quando: agora(), total, lidos, ...(lendo ? { lendo } : {}), ...(motivo ? { motivo } : {}) });
      // Relida a lista, os itens lidos antes podem ter mudado (assinados no SEI): leem de novo ao abrir.
      const itensBloco = Object.fromEntries(Object.entries(store.get().itensBloco).filter(([k]) => !k.startsWith(`${tipo}:`)));
      store.set({ blocos: { ...store.get().blocos, [tipo]: { estado: 'carregando' } }, itensBloco });
      lerListaPaginada(
        `bloco:${tipo}`,
        (sinal, aoParcial) => fonte.blocos(tipo, sinal, aoParcial),
        mostrar,
        (e) => definir({ estado: 'erro', ...falhou('blocos', e) }),
      );
    },

    carregarItensDoBloco(tipo, idBloco, forcar = false) {
      const bloco = store.get().blocos[tipo]?.dados?.find((b) => b.id === idBloco);
      if (!bloco) return;
      const chave = `${tipo}:${idBloco}`;
      const atual = store.get().itensBloco[chave];
      if (!forcar && atual && atual.estado !== 'erro') return;
      const sinal = novaLeitura(`bloco:${chave}`);
      const definir = (r: Remoto<ItensDoBloco>) => store.set({ itensBloco: { ...store.get().itensBloco, [chave]: r } });
      definir({ estado: 'carregando' });
      fonte
        .itensDoBloco(tipo, bloco, sinal)
        .then((dados) => {
          if (!sinal.aborted) definir({ estado: 'pronto', dados, quando: agora() });
        })
        .catch((e) => {
          if (!sinal.aborted) definir({ estado: 'erro', ...falhou('bloco-itens', e) });
        });
    },

    abrirItemDoBloco(item) {
      const { processo } = item;
      const naCaixa = store.get().processos.some((p) => p.id === processo.id);
      if (!naCaixa) {
        const p = processoExterno({ id: processo.id, protocolo: processo.protocolo, ...(processo.link ? { link: processo.link } : {}) });
        juntarPorId([p], new Set([p.id]));
      }
      ws.abrir(processo.id, { aba: 'documentos' });
      if (item.documento) ws.abrirDocumento(processo.id, item.documento.id);
    },

    mudarPrefs,

    alternarColuna(c) {
      const atuais = store.get().prefs.colunas;
      const colunas = atuais.includes(c) ? atuais.filter((x) => x !== c) : [...atuais, c];
      mudarPrefs({ colunas: colunas.length ? colunas : atuais });
    },

    salvarFiltro(nome) {
      const s = store.get();
      const limpo = nome.trim().slice(0, LIMITES.nomeFiltro);
      if (!limpo || !s.busca.trim()) return;
      const filtro = { id: `f${agora().toString(36)}`, nome: limpo, visao: s.visao, busca: s.busca.trim() };
      mudarPrefs({ filtrosSalvos: [...s.prefs.filtrosSalvos.filter((f) => f.nome !== limpo), filtro].slice(-LIMITES.filtros) });
      avisar(`Filtro “${limpo}” salvo.`, 'ok');
    },

    aplicarFiltro(id) {
      const f = store.get().prefs.filtrosSalvos.find((x) => x.id === id);
      if (!f) return;
      ws.definirVisao(f.visao);
      ws.definirBusca(f.busca); // Fase 2 · A: passa por definirBusca para a visão lembrar os filtros dele
      store.set({ paletaAberta: false });
    },

    excluirFiltro(id) {
      mudarPrefs({ filtrosSalvos: store.get().prefs.filtrosSalvos.filter((f) => f.id !== id) });
    },

    restaurarPadroes() {
      trocarPrefs(preferenciasPadrao());
      avisar('Preferências restauradas.', 'ok');
    },

    abrirPaleta(paletaAberta) {
      store.set({ paletaAberta, ...(paletaAberta ? { ajudaAberta: false, localizando: null } : {}) });
    },

    abrirAjuda(ajudaAberta) {
      store.set({ ajudaAberta, ...(ajudaAberta ? { paletaAberta: false } : {}) });
    },

    avisar,

    copiar(texto, rotulo) {
      const f = o.copiar ?? ((t: string) => navigator.clipboard.writeText(t));
      // `navigator.clipboard` só existe em página segura (HTTPS): sem ele, a falha vira o aviso, não uma exceção.
      Promise.resolve()
        .then(() => f(texto))
        .then(
          () => avisar(`${rotulo} copiado.`, 'ok'),
          () => avisar('Não foi possível copiar. Selecione o texto e use Ctrl+C.', 'erro'),
        );
    },

    sairParaOriginal(link) {
      o.sairParaOriginal(link);
    },

    trocarUnidade() {
      if (o.trocarUnidade) o.trocarUnidade();
      else avisar('A troca de unidade é feita na interface original do SEI.', 'info');
    },

    sessaoEncerrada(onde) {
      falhou(onde, new ErroSei('SEI_SESSAO_EXPIRADA', 'A sessão do SEI foi encerrada.'));
    },

    async encerrar() {
      cargaAtual?.abort();
      for (const controle of leiturasLista.values()) controle.abort();
      leiturasLista.clear();
      for (const chave of [...leituras.keys()]) cancelarLeitura(chave);
      if (relogioAviso) clearTimeout(relogioAviso);
      locais.encerrar(); // Fase 2 · B
      previas.podar([]); // Fase 2 · C
      pdf.fechar(); // Entrega 3 · A
      await Promise.all([armazem.descarregar(), novidades.descarregar()]);
    },

    // Fase 2 · C
    marcarTodosVistos() {
      if (!store.get().novidades.pronto) return;
      novidades.marcarTodosVistos();
      publicarNovidades();
      avisar('Todos marcados como vistos. Novos daqui em diante contam a partir de agora.', 'ok');
    },
    previas,
    pdf, // Entrega 3 · A

    relerNotas: () => armazemNotas.carregar(),

    async apagarHistorico() {
      if (!historico) return;
      try {
        const n = await historico.apagarTudo();
        historicoVelho = false;
        store.set({ externos: { ...store.get().externos, historico: { estado: 'pronto', dados: [], quando: agora(), total: 0, lidos: 0 } } });
        contarHistorico();
        avisar(n ? `Histórico apagado: ${n === 1 ? '1 processo' : `${n.toLocaleString('pt-BR')} processos`}.` : 'O histórico já estava vazio.', 'ok');
      } catch (e) {
        avisar(`Não foi possível apagar o histórico. ${falhou('historico', e).erro}`, 'erro');
      }
    },
  };
  return ws;
}
