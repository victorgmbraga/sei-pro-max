/**
 * Adaptador do SEI real: roda no content script da aba do SEI e usa a sessão do usuário (mesma origem, cookies do
 * próprio navegador). Não tem credencial, token nem servidor próprio.
 *
 * Reaproveita, sem alterar:
 *  - `grade-controle`: leitura das tabelas do Controle de Processos (`lerTabelas`) e carga das páginas seguintes
 *    (`carregarRestante` + `criarFonteSei`, que sempre devolve a sessão à página 0);
 *  - `sei-nucleo`: árvore do processo (`abrirArvore`), histórico (`andamentosDaArvore`), pesquisa rápida
 *    (`Sei.localizar`), links do menu (`linkDoMenu`), o contexto (`lerContexto`) e, desde a Entrega 2, as escritas do
 *    processo (`definirAnotacao`, `registrarAndamento`, `atribuirProcesso`, `definirAcompanhamento`, `definirMarcador`,
 *    `enviarProcesso`, `concluirProcesso`, `reabrirProcesso`) e as listas dos formulários (`listarOpcoes`).
 *
 * Diferenças entre versões (3.x, 4.0, 4.1, 5.x) ficam dentro desses leitores, que já as tratam e têm provas com
 * telas reais. Aqui não há seletor novo do SEI.
 */
import type { Area } from '../../../../sei-comum/src/armazenamento/area';
import { carregarRestante, criarFonteSei as criarPaginacao } from '../../../../grade-controle/src/paginas/carregar';
import { lerTabelas } from '../../../../grade-controle/src/leitura/tabela';
import { abrirArvore, type Arvore } from '../../../../sei-nucleo/src/dominio/arvore';
import { atribuirProcesso, definirAcompanhamento, definirAnotacao, definirMarcador, registrarAndamento } from '../../../../sei-nucleo/src/dominio/acoesProcesso';
import type { OpcoesEscrita, ResultadoEscrita } from '../../../../sei-nucleo/src/dominio/escrita';
import { andamentosDaArvore } from '../../../../sei-nucleo/src/dominio/historico';
import { listarOpcoes } from '../../../../sei-nucleo/src/dominio/opcoes';
import { lerOpcoesAcompanhamento } from '../../../../sei-nucleo/src/dominio/painelProcesso';
import { concluirProcesso, consultarDaArvore, reabrirProcesso } from '../../../../sei-nucleo/src/dominio/processo';
import { enviarProcesso } from '../../../../sei-nucleo/src/dominio/tramitacao';
import { Formulario } from '../../../../sei-nucleo/src/formulario/formulario';
import { linkDoMenu } from '../../../../sei-nucleo/src/links/links';
import { lerContexto, Sei } from '../../../../sei-nucleo/src/sei';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { paginaDe } from '../../../../sei-nucleo/src/sessao/pagina';
import type { OpcoesHttp, Pagina } from '../../../../sei-nucleo/src/sessao/http';
import { ROTULO_ACAO, type AcaoProcesso, type ResultadoAcao } from '../../dominio/acoes';
import type { ItemExterno, OrigemExterna } from '../../dominio/externos';
import { processoExterno } from '../../dominio/externos';
import type { LeituraTabela, Processo } from '../../dominio/processos';
import { fetchSoDaOrigem, linkMesmaOrigem } from '../../seguranca/urls';
import { DESTINO_DO_BLOCO, MAX_ANEXO, type ContextoSessao, type DestinoNativo, type FonteDados, type ResultadoLista, type SondasPagina } from '../fonte';
import { lerFavoritos, lerHistorico } from './externos';
import { lerAcompanhamentos, lerTodasAsPaginas } from './acompanhamento';
import { lerItensDoBloco, lerListaDeBlocos, lerTodosOsBlocos } from './blocos';
import type { PaginaLida } from './paginas';
import { TIPOS_BLOCO } from '../../dominio/blocos';
import { baixarAnexoDoSei } from './anexos';
import { criarFavoritador } from './favoritar'; // Fase 2 · B
import { andamentoDe, conteudoDe, dadosDe, detalheDe } from './mapear';
import { criarCacheLimitado, criarLimitador } from './cache';
import { incluirDocumentoNoSei } from './incluirDocumento'; // Entrega 3 · B
import { extrairTrecho, temTrecho } from '../../dominio/trecho'; // Fase 2 · C
// Entrega 3 · C
import { lerOpcoesMarcador } from '../../../../sei-nucleo/src/dominio/painelProcesso';
import type { OpcaoAcao } from '../../dominio/acoes';
import { candidatasDoNucleo, comCandidatas } from '../../dominio/candidatas';
import { opcoesDeMarcador } from './marcadores';
import { gerarPdfNoSei } from './pdf'; // Entrega 3 · A

const ACAO_DO_DESTINO: Record<Exclude<DestinoNativo, 'trocarUnidade'>, string> = {
  controle: 'procedimento_controlar',
  pesquisa: 'protocolo_pesquisar',
  blocosAssinatura: 'bloco_assinatura_listar',
  blocosReuniao: 'bloco_reuniao_listar',
  blocosInternos: 'bloco_interno_listar',
  acompanhamento: 'acompanhamento_listar',
};

/** Estruturas da tela que os leitores (grade-controle, sei-nucleo e este adaptador) já procuram. Nenhum seletor novo. */
const ESTRUTURAS = [
  '#frmProcedimentoControlar',
  '#divInfraAreaTabela',
  '#tblProcessosRecebidos',
  '#tblProcessosGerados',
  '#tblProcessosDetalhado',
  '#frmProtocoloPesquisaRapida',
  '#lnkInfraUnidade',
  '#selInfraUnidades',
] as const;

export function sondarPagina(doc: Document, linkDoDestino: (d: Exclude<DestinoNativo, 'trocarUnidade'>) => string | undefined): SondasPagina {
  const estruturas: Record<string, boolean> = {};
  for (const sel of ESTRUTURAS) estruturas[sel] = !!doc.querySelector(sel);
  const contagens: Record<string, number> = {};
  for (const id of ['tblProcessosRecebidos', 'tblProcessosGerados', 'tblProcessosDetalhado']) {
    contagens[`linhas ${id}`] = doc.getElementById(id)?.querySelectorAll('tr[id^="P"]').length ?? 0;
  }
  let visaoControle: string | undefined;
  if (estruturas['#frmProcedimentoControlar']) {
    try {
      const l = lerTabelas(doc);
      contagens['lidos na tela'] = l.processos.length;
      contagens['total recebidos (caption)'] = l.totais.recebidos;
      contagens['total gerados (caption)'] = l.totais.gerados;
      contagens['por página recebidos'] = l.porPagina.recebidos;
      contagens['por página gerados'] = l.porPagina.gerados;
      visaoControle = l.visao;
    } catch {
      contagens['falha ao ler a tela'] = 1;
    }
  }
  const linksMenu: Record<string, boolean> = {};
  for (const d of Object.keys(ACAO_DO_DESTINO) as Array<keyof typeof ACAO_DO_DESTINO>) linksMenu[d] = !!linkDoDestino(d);
  return { estruturas, contagens, linksMenu, ...(visaoControle ? { visaoControle } : {}) };
}

/**
 * O `Sei` do núcleo, com uma diferença: durante uma ação do painel, a árvore do processo da ação é aberta pelo link
 * assinado que a própria linha da caixa trouxe (o mesmo do `detalhe`), e não pela pesquisa rápida. As funções de
 * escrita do núcleo pedem a árvore por `sei.arvore(protocolo)`; sem isto, cada prévia faria um POST de pesquisa.
 * Fora de uma ação, e para processo sem link, vale o comportamento do núcleo.
 */
class SeiDoPainel extends Sei {
  private readonly emAcao = new Map<string, { abrir: (o: OpcoesHttp & { forcar?: boolean }) => Promise<Arvore>; n: number }>();

  override arvore(referencia: string, op: OpcoesHttp & { forcar?: boolean } = {}): Promise<Arvore> {
    const r = this.emAcao.get(referencia.trim());
    return r ? r.abrir(op) : super.arvore(referencia, op);
  }

  /** A árvore como o núcleo a abriria (pesquisa rápida), sem passar pelo desvio acima. */
  arvoreDoNucleo(referencia: string, op: OpcoesHttp & { forcar?: boolean } = {}): Promise<Arvore> {
    return super.arvore(referencia, op);
  }

  async durante<T>(protocolo: string, abrir: (o: OpcoesHttp & { forcar?: boolean }) => Promise<Arvore>, fn: () => Promise<T>): Promise<T> {
    const chave = protocolo.trim();
    const atual = this.emAcao.get(chave);
    this.emAcao.set(chave, { abrir, n: (atual?.n ?? 0) + 1 });
    try {
      return await fn();
    } finally {
      const r = this.emAcao.get(chave);
      if (r && r.n > 1) r.n -= 1;
      else this.emAcao.delete(chave);
    }
  }
}

const recusaSigiloso = () => new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original do SEI, que aplica as regras de credencial de acesso.');

/** Uma ação do painel na função de escrita do núcleo correspondente. `referencia` é o protocolo. */
function escritaDoNucleo(sei: Sei, referencia: string, a: AcaoProcesso, op: OpcoesEscrita): Promise<ResultadoEscrita> {
  switch (a.tipo) {
    case 'anotacao':
      return definirAnotacao(sei, referencia, { texto: a.texto, prioridade: a.prioridade }, op);
    case 'andamento':
      return registrarAndamento(sei, referencia, a.texto, op);
    case 'atribuir':
      // O núcleo casa primeiro pelo valor da opção (id do usuário); `null` remove.
      return atribuirProcesso(sei, referencia, a.usuario?.id ?? null, op);
    case 'acompanhamento':
      // Grupo: ausente = não mexe; null = sem grupo (o núcleo entende texto vazio como "nenhum"); senão o id da opção.
      return definirAcompanhamento(
        sei,
        referencia,
        {
          ...(a.grupo === undefined ? {} : { grupo: a.grupo?.id ?? '' }),
          ...(a.observacao === undefined ? {} : { observacao: a.observacao }),
        },
        op,
      );
    case 'marcador':
      // Pelo NOME: é como o núcleo reconhece o marcador que o processo já tem (texto a alterar ou remoção).
      return definirMarcador(
        sei,
        referencia,
        { marcador: a.marcador.nome, ...(a.texto === undefined ? {} : { texto: a.texto }), ...(a.remover ? { remover: true } : {}) },
        op,
      );
    case 'enviar':
      return enviarProcesso(
        sei,
        referencia,
        {
          unidades: a.unidades,
          manterAberto: a.manterAberto,
          removerAnotacao: a.removerAnotacao,
          enviarEmail: a.enviarEmail,
          ...(a.retornoEm ? { retornoEm: a.retornoEm } : {}),
        },
        op,
      );
    case 'concluir':
      return concluirProcesso(sei, referencia, a.reabrirEm ? { reabrirEm: a.reabrirEm } : {}, op);
    case 'reabrir':
      return reabrirProcesso(sei, referencia, op);
    // Entrega 3 · B
    case 'incluirDocumento':
      return incluirDocumentoNoSei(sei, referencia, a, op);
  }
}

// Fase 2 · B
function favoritarNoSei(area: Area, contexto: ContextoSessao): Pick<FonteDados, 'alternarFavorito' | 'aoMudarFavoritos'> {
  const f = criarFavoritador(area, { host: contexto.host, login: contexto.usuario.login, unidade: { id: contexto.unidade.id, sigla: contexto.unidade.sigla } });
  return { alternarFavorito: (p, favoritar) => f.alternar(p, favoritar), aoMudarFavoritos: (cb) => f.aoMudar(cb) };
}

export interface DependenciasFonteSei {
  doc: Document;
  url: string;
  /** chrome.storage.local: ler Favoritos e Histórico (formato dos módulos do SEI Pro) e, desde a Fase 2, favoritar. */
  armazenamento?: Area;
}

export function criarFonteSei(dep: DependenciasFonteSei): FonteDados {
  const viva = (): Pagina => paginaDe(dep.doc, dep.url);
  const buscar = fetchSoDaOrigem(dep.url);
  const sei = new SeiDoPainel(dep.url, viva, { fetch: buscar });
  const ctx = lerContexto(viva());
  const contexto: ContextoSessao = {
    host: ctx.host,
    versao: ctx.versao,
    maior: ctx.maior,
    unidade: ctx.unidade,
    usuario: { nome: ctx.usuario.nome, login: ctx.usuario.login },
    demo: false,
  };
  // Árvores abertas há pouco (o histórico reaproveita a do detalhe): no máximo 20, por 60 s. Só em memória.
  const arvores = criarCacheLimitado<Arvore>(20, 60_000);
  // No máximo 2 leituras de processo ao mesmo tempo: o SEI é um servidor compartilhado.
  const limitar = criarLimitador(2);
  // Uma escrita por vez nesta aba (prévia ou gravação), sempre dentro do limitador de leituras acima.
  const escrever = criarLimitador(1);
  // Fase 2 · C: um trecho de prévia por vez (além do limitador de leituras).
  const umTrecho = criarLimitador(1);
  let primeiraCarga = true;

  const naTelaDoControle = (): boolean => new URL(dep.url).searchParams.get('acao') === 'procedimento_controlar' && !!dep.doc.querySelector('#frmProcedimentoControlar');

  async function arvoreDe(p: Processo, sinal?: AbortSignal): Promise<Arvore> {
    const emCache = arvores.obter(p.id);
    if (emCache) return emCache;
    const arv = await limitar(async () => {
      const link = linkMesmaOrigem(p.link, dep.url);
      // Na caixa: o link assinado da própria linha. Fora dela (favorito, histórico): a pesquisa rápida do SEI.
      return link ? abrirArvore(sei.http, link, { sinal }) : sei.arvore(p.protocolo, { sinal });
    });
    arvores.gravar(p.id, arv);
    return arv;
  }

  /**
   * A árvore para uma ação no processo `p`, já dentro do limitador: cache (a do detalhe), salvo quando o núcleo pede
   * a árvore fresca (`forcar`, antes de enviar/concluir/reabrir e para conferir depois). Árvore sigilosa é recusada
   * aqui também (a lista pode não ter marcado o sigilo), antes de qualquer formulário.
   */
  function abrirParaAcao(p: Processo) {
    return async (op: OpcoesHttp & { forcar?: boolean }): Promise<Arvore> => {
      let arv = op.forcar ? undefined : arvores.obter(p.id);
      if (!arv) {
        const link = linkMesmaOrigem(p.link, dep.url);
        arv = link ? await abrirArvore(sei.http, link, { sinal: op.sinal }) : await sei.arvoreDoNucleo(p.protocolo, { sinal: op.sinal, forcar: !!op.forcar });
        arvores.gravar(p.id, arv);
      }
      if (arv.nivel === 'sigiloso') throw recusaSigiloso();
      return arv;
    };
  }

  function linkNativo(destino: DestinoNativo): string | undefined {
    if (destino === 'trocarUnidade') return undefined;
    try {
      return linkMesmaOrigem(linkDoMenu(viva(), ACAO_DO_DESTINO[destino]), dep.url);
    } catch {
      return undefined;
    }
  }

  /** Lê uma tela de lista paginada do SEI (GET do link do menu + POSTs de paginação do formulário). */
  async function lerTelaPaginada<L, R>(o: {
    destino: Exclude<DestinoNativo, 'trocarUnidade'>;
    semLink: string;
    formulario: string;
    operacao: string;
    ler: (doc: Document, url: string) => PaginaLida<L>;
    juntar: (args: {
      primeira: PaginaLida<L>;
      pedir: (n: number) => Promise<PaginaLida<L>>;
      restaurar: (n: number) => Promise<unknown>;
      aoParcial?: (r: R) => void;
      sinal?: AbortSignal;
    }) => Promise<R>;
    sinal?: AbortSignal;
    aoParcial?: (r: R) => void;
  }): Promise<R> {
    const link = linkNativo(o.destino);
    if (!link) throw new ErroSei('SEI_ACAO_INDISPONIVEL', o.semLink);
    const tela = await limitar(() => sei.http.obter(link, { sinal: o.sinal }));
    const postar = (n: number, s?: AbortSignal) =>
      limitar(() =>
        Formulario.de(tela, o.formulario, sei.http)
          .definir({ hdnInfraPaginaAtual: String(n), hdnInfraItemId: '', hdnInfraItensSelecionados: '' })
          .enviar({ sinal: s, operacao: o.operacao }),
      );
    return o.juntar({
      primeira: o.ler(tela.doc, tela.url),
      pedir: async (n) => {
        const p = await postar(n, o.sinal);
        return o.ler(p.doc, p.url);
      },
      restaurar: (n) => postar(n),
      ...(o.aoParcial ? { aoParcial: o.aoParcial } : {}),
      ...(o.sinal ? { sinal: o.sinal } : {}),
    });
  }

  return {
    contexto: () => contexto,

    async listarProcessos(o): Promise<ResultadoLista> {
      let inicial: LeituraTabela;
      let pagina: Pagina;
      if (primeiraCarga && naTelaDoControle()) {
        // A tela que o usuário já tem aberta: nenhuma requisição para a primeira página.
        pagina = viva();
        inicial = lerTabelas(dep.doc);
      } else {
        pagina = await sei.http.obter(sei.linkMenu('procedimento_controlar'), { sinal: o.sinal, aceitarValidacao: true });
        inicial = lerTabelas(pagina.doc, { naPaginaAtual: false });
      }
      primeiraCarga = false;
      if (!pagina.doc.querySelector('#tblProcessosRecebidos, #tblProcessosGerados, #tblProcessosDetalhado') && !inicial.processos.length) {
        if (pagina.doc.querySelector('#divInfraAreaTabela, #frmProcedimentoControlar')) {
          return { processos: [], completo: true };
        }
        throw new ErroSei('SEI_VERSAO_NAO_SUPORTADA', 'A tela do Controle de Processos não trouxe a lista no formato esperado.');
      }
      const total = inicial.totais.recebidos + inicial.totais.gerados;
      o.aoParcial?.(inicial.processos);
      o.aoProgresso?.({ carregados: inicial.processos.length, total });
      if (inicial.processos.length >= total) return { processos: inicial.processos, completo: true };

      const paginacao = criarPaginacao(sei.http, pagina, inicial.visao);
      let carregados = inicial.processos.length;
      // Aba fechada no meio da carga: devolve a sessão do SEI à página 0 (pedido keepalive), como a grade-controle.
      const aoSair = () => paginacao.restaurarAoSair?.();
      const janela = dep.doc.defaultView;
      janela?.addEventListener('pagehide', aoSair);
      let r: Awaited<ReturnType<typeof carregarRestante>>;
      try {
        r = await carregarRestante(inicial, paginacao, {
          sinal: o.sinal,
          aoPagina: (novos) => {
            carregados += novos.length;
            o.aoParcial?.(novos);
            o.aoProgresso?.({ carregados, total });
          },
        });
      } finally {
        janela?.removeEventListener('pagehide', aoSair);
      }
      const processos = [...inicial.processos, ...r.processos];
      // Incompleta sem erro: teto de páginas, ou o SEI parou de entregar páginas novas. Diz quanto foi lido, sem adivinhar o motivo.
      const aviso = r.erro
        ? 'A carga parou antes do fim. Os processos que faltam continuam na interface original.'
        : `Foram lidos ${processos.length} dos ${total} processos que o SEI informa. Os demais continuam na interface original.`;
      return { processos, completo: r.completo, ...(r.completo ? {} : { aviso }) };
    },

    async detalhe(p, sinal) {
      if (p.sigiloso) {
        throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: abra-o na interface original do SEI, que aplica as regras de credencial de acesso.');
      }
      return detalheDe(await arvoreDe(p, sinal), dep.url);
    },

    async dados(p, sinal) {
      const sigiloso = () => new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: consulte os dados na interface original.');
      if (p.sigiloso) throw sigiloso();
      // A mesma árvore do detalhe (em cache quando o painel já a abriu): nada de abrir o processo de novo.
      const arv = await arvoreDe(p, sinal);
      // A lista pode não marcar o sigilo (ex.: processo vindo do histórico): a árvore decide antes de pedir o formulário.
      if (arv.nivel === 'sigiloso') throw sigiloso();
      // Um GET no link `procedimento_alterar` (ou `procedimento_consultar`) que a própria árvore oferece. Sem link:
      // o sei-nucleo rejeita com SEI_ACAO_INDISPONIVEL.
      const meta = await limitar(() => consultarDaArvore(sei.http, arv, { sinal }));
      if (meta.nivel === 'sigiloso') throw sigiloso();
      return dadosDe(meta);
    },

    async andamentos(p, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: consulte o histórico na interface original.');
      const arv = await arvoreDe(p, sinal);
      const r = await limitar(() => andamentosDaArvore(sei, arv, { tipo: 'resumido', limite: 200, sinal }));
      return { total: r.total, itens: r.andamentos.map(andamentoDe) };
    },

    conteudo: (d) => conteudoDe(d),

    async baixarAnexo(d, sinal) {
      const c = conteudoDe(d);
      const link = c.tipo === 'planilha' ? linkMesmaOrigem(c.url, dep.url) : undefined;
      if (!link) throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'O SEI não oferece o arquivo deste documento.');
      return limitar(() => baixarAnexoDoSei(buscar, link, MAX_ANEXO, sinal));
    },

    // Fase 2 · C: trecho para o cartão de prévia. O MESMO link que o leitor põe no quadro (entregue pelo SEI e
    // validado), um GET por vez, e só o texto sai daqui. Nada fica guardado no adaptador.
    async trecho(d, sinal) {
      const c = conteudoDe(d);
      const link = c.tipo === 'quadro' && temTrecho(d, c) ? linkMesmaOrigem(c.url, dep.url) : undefined;
      if (!link) throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Este documento não tem prévia de conteúdo.');
      const pagina = await umTrecho(() => limitar(() => sei.http.obter(link, { sinal })));
      if (!/<(html|body|p|div)\b/i.test(pagina.html)) throw new ErroSei('SEI_RESPOSTA_INESPERADA', 'O documento não veio em HTML.');
      return extrairTrecho(pagina.html);
    },

    linkProcesso: (p) => linkMesmaOrigem(p.link, dep.url),

    linkNativo,

    sondas: () => sondarPagina(dep.doc, linkNativo),

    // Acompanhamento Especial e Blocos: GET do link do menu + POSTs de paginação pelo formulário da tela.
    acompanhamentos: (sinal, aoParcial) =>
      lerTelaPaginada({
        destino: 'acompanhamento',
        semLink: 'Esta tela do SEI não oferece o link do Acompanhamento Especial no menu.',
        formulario: '#frmAcompanhamentoLista',
        operacao: 'ler o Acompanhamento Especial',
        ler: lerAcompanhamentos,
        juntar: lerTodasAsPaginas,
        ...(sinal ? { sinal } : {}),
        ...(aoParcial ? { aoParcial } : {}),
      }),

    blocos: (tipo, sinal, aoParcial) =>
      lerTelaPaginada({
        destino: DESTINO_DO_BLOCO[tipo] as Exclude<DestinoNativo, 'trocarUnidade'>,
        semLink: `Esta tela do SEI não oferece o link dos ${TIPOS_BLOCO[tipo].menu} no menu.`,
        formulario: '#frmBlocoLista',
        operacao: `ler os ${TIPOS_BLOCO[tipo].menu}`,
        ler: lerListaDeBlocos,
        juntar: lerTodosOsBlocos,
        ...(sinal ? { sinal } : {}),
        ...(aoParcial ? { aoParcial } : {}),
      }),

    // Itens do bloco: o link do número que a lista do SEI entregou (validado de novo aqui), um GET.
    async itensDoBloco(tipo, bloco, sinal) {
      const link = linkMesmaOrigem(bloco.link, dep.url);
      if (!link || new URL(link).searchParams.get('acao') !== 'rel_bloco_protocolo_listar') {
        throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'A lista do SEI não trouxe o link deste bloco.');
      }
      const tela = await limitar(() => sei.http.obter(link, { sinal }));
      return lerItensDoBloco(tela.doc, tela.url, tipo);
    },

    async externos(qual: Exclude<OrigemExterna, 'monitorados'>): Promise<ItemExterno[]> {
      if (!dep.armazenamento) return [];
      const c = { host: contexto.host, login: contexto.usuario.login, unidade: { id: contexto.unidade.id, sigla: contexto.unidade.sigla } };
      return qual === 'favoritos' ? lerFavoritos(dep.armazenamento, c) : lerHistorico(dep.armazenamento, c);
    },

    // Fase 2 · B: favoritar/desfavoritar no armazenamento do módulo Favoritos (sem requisição ao SEI).
    ...(dep.armazenamento ? favoritarNoSei(dep.armazenamento, contexto) : {}),

    async executarAcao(p, acao, o): Promise<ResultadoAcao> {
      // Primeira barreira: nenhuma requisição para processo que a lista marca como sigiloso. A segunda é a árvore
      // (`abrirParaAcao` e as próprias funções do núcleo).
      if (p.sigiloso) throw recusaSigiloso();
      const op: OpcoesEscrita = { aplicar: o.aplicar === true, ...(o.sinal ? { sinal: o.sinal } : {}) };
      try {
        const r = await escrever(() => limitar(() => sei.durante(p.protocolo, abrirParaAcao(p), () => escritaDoNucleo(sei, p.protocolo, acao, op))));
        // Algumas prévias do núcleo vêm no passado ("Andamento registrado em X."): na prévia, nada foi gravado.
        const resumo = !op.aplicar && r.mudancas.length && !/^Vai /.test(r.resumo) ? `Ao confirmar: ${ROTULO_ACAO[acao.tipo].toLowerCase()} em ${r.alvo}.` : r.resumo;
        // Só o que o contrato pede: `dados` (extras do núcleo) fica de fora.
        return { alvo: r.alvo, mudancas: r.mudancas.map((m) => ({ campo: m.campo, antes: m.antes, depois: m.depois })), aplicado: r.aplicado, resumo };
      } catch (e) {
        // Entrega 3 · C: sigla ambígua ou inexistente no envio leva as candidatas do núcleo, estruturadas.
        const candidatas = acao.tipo === 'enviar' ? candidatasDoNucleo(e) : undefined;
        throw candidatas ? comCandidatas(e, candidatas) : e;
      } finally {
        // Depois de uma gravação (deu certo ou não), a árvore guardada pode estar velha: o detalhe relido vem do SEI.
        if (op.aplicar) {
          arvores.invalidar(p.id);
          sei.invalidar(p.id);
        }
      }
    },

    async opcoesAcao(p, lista, sinal) {
      if (p.sigiloso) throw recusaSigiloso();
      const itens = await limitar(() =>
        sei.durante(p.protocolo, abrirParaAcao(p), async () => {
          // Entrega 3 · B: tipos de documento sem o "Externo" (id -1): incluir documento cria só documento interno.
          if (lista === 'tipos_documento') return (await listarOpcoes(sei, lista, p.protocolo, { sinal })).filter((t) => t.id !== '-1');
          // Entrega 3 · C: marcadores pela leitura do núcleo que mantém o ícone (de onde sai a cor).
          if (lista === 'marcadores') return opcoesDeMarcador(await lerOpcoesMarcador(sei.http, await sei.arvore(p.protocolo, { sinal }), { sinal }));
          if (lista !== 'grupos_acompanhamento') return listarOpcoes(sei, lista, p.protocolo, { sinal });
          // Processo que já tem acompanhamento: o SEI mostra a LISTA, não o formulário (`listarOpcoes` não segue).
          // `lerOpcoesAcompanhamento` segue o link "Alterar"/"Cadastrar" da própria tela: só GETs.
          const arv = await sei.arvore(p.protocolo, { sinal });
          return (await lerOpcoesAcompanhamento(sei.http, arv, { sinal })).grupos.map((g) => ({ id: g.valor, nome: g.texto }));
        }),
      );
      return itens.map((i: OpcaoAcao): OpcaoAcao => ({ id: i.id, nome: i.nome, ...(i.cor ? { cor: i.cor } : {}) })); // cor: Entrega 3 · C
    },

    // Entrega 3 · A: PDF dos documentos escolhidos. Sigiloso recusado antes de qualquer requisição; a árvore vem pelo
    // link da linha (como nas ações), e o POST de geração passa pela fila de formulários desta aba (um por vez).
    async gerarPdf(p, idsDocumentos, sinal) {
      if (p.sigiloso) throw recusaSigiloso();
      return escrever(() => limitar(() => sei.durante(p.protocolo, abrirParaAcao(p), () => gerarPdfNoSei(sei, p.protocolo, idsDocumentos, dep.url, sinal))));
    },

    async localizar(referencia, sinal) {
      const loc = await limitar(() => sei.localizar(referencia, { sinal }));
      const arv = await limitar(() => sei.arvore(referencia, { sinal }));
      const link = linkMesmaOrigem(loc.linkProcesso, dep.url);
      const processo = processoExterno({
        id: loc.idProcedimento,
        protocolo: arv.protocolo,
        tipo: arv.tipo,
        sigiloso: arv.nivel === 'sigiloso',
        ...(link ? { link } : {}),
      });
      arvores.gravar(processo.id, arv);
      return { processo, ...(loc.idDocumento ? { idDocumento: loc.idDocumento } : {}) };
    },
  };
}
