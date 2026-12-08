/**
 * Adaptador do SEI real: roda no content script da aba do SEI e usa a sessão do usuário (mesma origem, cookies do
 * próprio navegador). Não tem credencial, token nem servidor próprio.
 *
 * Reaproveita, sem alterar:
 *  - `grade-controle`: leitura das tabelas do Controle de Processos (`lerTabelas`) e carga das páginas seguintes
 *    (`carregarRestante` + `criarFonteSei`, que sempre devolve a sessão à página 0);
 *  - `sei-nucleo`: árvore do processo (`abrirArvore`), histórico (`andamentosDaArvore`), pesquisa rápida
 *    (`Sei.localizar`), links do menu (`linkDoMenu`) e o contexto (`lerContexto`).
 *
 * Diferenças entre versões (3.x, 4.0, 4.1, 5.x) ficam dentro desses leitores, que já as tratam e têm provas com
 * telas reais. Aqui não há seletor novo do SEI.
 */
import type { Area } from '../../../../sei-comum/src/armazenamento/area';
import { carregarRestante, criarFonteSei as criarPaginacao } from '../../../../grade-controle/src/paginas/carregar';
import { lerTabelas } from '../../../../grade-controle/src/leitura/tabela';
import { abrirArvore, type Arvore } from '../../../../sei-nucleo/src/dominio/arvore';
import { andamentosDaArvore } from '../../../../sei-nucleo/src/dominio/historico';
import { consultarDaArvore } from '../../../../sei-nucleo/src/dominio/processo';
import { linkDoMenu } from '../../../../sei-nucleo/src/links/links';
import { lerContexto, Sei } from '../../../../sei-nucleo/src/sei';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { paginaDe } from '../../../../sei-nucleo/src/sessao/pagina';
import type { Pagina } from '../../../../sei-nucleo/src/sessao/http';
import type { ItemExterno, OrigemExterna } from '../../dominio/externos';
import { processoExterno } from '../../dominio/externos';
import type { LeituraTabela, Processo } from '../../dominio/processos';
import { linkMesmaOrigem } from '../../seguranca/urls';
import type { ContextoSessao, DestinoNativo, FonteDados, ResultadoLista, SondasPagina } from '../fonte';
import { lerFavoritos, lerHistorico } from './externos';
import { andamentoDe, conteudoDe, dadosDe, detalheDe } from './mapear';
import { criarCacheLimitado, criarLimitador } from './cache';

const ACAO_DO_DESTINO: Record<Exclude<DestinoNativo, 'trocarUnidade'>, string> = {
  controle: 'procedimento_controlar',
  pesquisa: 'protocolo_pesquisar',
  blocosAssinatura: 'bloco_assinatura_listar',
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

export interface DependenciasFonteSei {
  doc: Document;
  url: string;
  /** chrome.storage.local, para ler (só ler) Favoritos e Histórico do SEI Pro. */
  armazenamento?: Area;
}

export function criarFonteSei(dep: DependenciasFonteSei): FonteDados {
  const viva = (): Pagina => paginaDe(dep.doc, dep.url);
  const sei = new Sei(dep.url, viva);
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

  function linkNativo(destino: DestinoNativo): string | undefined {
    if (destino === 'trocarUnidade') return undefined;
    try {
      return linkMesmaOrigem(linkDoMenu(viva(), ACAO_DO_DESTINO[destino]), dep.url);
    } catch {
      return undefined;
    }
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

    linkProcesso: (p) => linkMesmaOrigem(p.link, dep.url),

    linkNativo,

    sondas: () => sondarPagina(dep.doc, linkNativo),

    async externos(qual: OrigemExterna): Promise<ItemExterno[]> {
      if (!dep.armazenamento) return [];
      const c = { host: contexto.host, login: contexto.usuario.login, unidade: { id: contexto.unidade.id, sigla: contexto.unidade.sigla } };
      return qual === 'favoritos' ? lerFavoritos(dep.armazenamento, c) : lerHistorico(dep.armazenamento, c);
    },

    // PROVISÓRIO (Entrega 2): o adaptador do SEI implementa com o `sei-nucleo`.
    async executarAcao(p) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
      throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Ações do processo ainda não disponíveis no SEI Pro Max.');
    },

    async opcoesAcao() {
      throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Ações do processo ainda não disponíveis no SEI Pro Max.');
    },

    async localizar(referencia, sinal) {
      const loc = await limitar(() => sei.localizar(referencia, { sinal }));
      const arv = await limitar(() => sei.arvore(referencia, { sinal }));
      const processo = processoExterno({
        id: loc.idProcedimento,
        protocolo: arv.protocolo,
        tipo: arv.tipo,
        sigiloso: arv.nivel === 'sigiloso',
      });
      arvores.gravar(processo.id, arv);
      return { processo, ...(loc.idDocumento ? { idDocumento: loc.idDocumento } : {}) };
    },
  };
}
