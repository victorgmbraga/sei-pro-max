/**
 * Histórico também para o processo aberto na interface original do SEI (tela `procedimento_trabalhar`).
 *
 * O content script roda só no quadro de topo. Nessa tela, a árvore do processo está no quadro `#ifrArvore`, da mesma
 * origem: é desse quadro que o painel tira o link da árvore quando abre um processo (`abrirArvore` do `sei-nucleo`,
 * validado num SEI 5.0.4). A cada carga do quadro, o que ele já mostra é lido com o mesmo `lerArvore` do painel, e a
 * visita é gravada como a do painel (`criarArmazemHistorico`).
 *
 * - Nenhuma requisição: só o DOM que o SEI já carregou no quadro.
 * - Sigiloso não entra: a árvore traz o nível, e `registrar` recusa.
 * - Só com o usuário identificado e a preferência "Registrar os processos que abro" ligada, lida a cada gravação (vale
 *   o que foi mudado em outra aba).
 * - Quadro de outra origem, ou que não seja a árvore de um processo: ignorado.
 */
import { lerArvore, type Arvore } from '../../../sei-nucleo/src/dominio/arvore';
import type { Pagina } from '../../../sei-nucleo/src/sessao/http';
import { paginaDe } from '../../../sei-nucleo/src/sessao/pagina';
import type { ArmazemHistorico, ProcessoAberto } from '../persistencia/historico';
import { linkMesmaOrigem } from '../seguranca/urls';

const acaoDe = (url: string): string | null => {
  try {
    return new URL(url).searchParams.get('acao');
  } catch {
    return null;
  }
};

/** A tela de um processo na interface original (árvore à esquerda, conteúdo à direita). */
export const naTelaDoProcesso = (url: string): boolean => acaoDe(url) === 'procedimento_trabalhar';

/** O processo que a árvore mostra, ou `null` quando a página não é a árvore de um processo. Não faz requisição. */
export function processoDaArvore(pagina: Pagina): ProcessoAberto | null {
  if (acaoDe(pagina.url) !== 'procedimento_visualizar') return null;
  let arv: Arvore;
  try {
    arv = lerArvore(pagina);
  } catch {
    return null;
  }
  if (!arv.idProcedimento || !arv.protocolo) return null;
  return {
    id: arv.idProcedimento,
    protocolo: arv.protocolo,
    ...(arv.tipo ? { tipo: arv.tipo } : {}),
    sigiloso: arv.nivel === 'sigiloso',
    nivel: arv.nivel,
  };
}

/** Grava a visita ao processo da árvore. Devolve `false` quando não gravou (sem usuário, desligado, sigiloso...). */
export async function gravarVisitaDaArvore(pagina: Pagina, historico: ArmazemHistorico, ligado: () => Promise<boolean>): Promise<boolean> {
  if (!historico.disponivel) return false;
  const p = processoDaArvore(pagina);
  if (!p || p.sigiloso || !(await ligado())) return false;
  return historico.registrar(p);
}

/**
 * Chama `aoLer` com a árvore do quadro `#ifrArvore` a cada carga dele (e logo, se ela já estiver carregada). Só quadro
 * da mesma origem da tela. Devolve a função que para de observar.
 */
export function observarArvore(doc: Document, urlTela: string, aoLer: (p: Pagina) => void): () => void {
  const ifr = doc.querySelector<HTMLIFrameElement>('iframe#ifrArvore');
  if (!ifr) return () => {};
  const ler = () => {
    let d: Document | null = null;
    let url: string | undefined;
    try {
      d = ifr.contentDocument;
      url = ifr.contentWindow?.location.href;
    } catch {
      return; // outra origem
    }
    if (!d || !url || !linkMesmaOrigem(url, urlTela) || acaoDe(url) !== 'procedimento_visualizar') return;
    aoLer(paginaDe(d, url));
  };
  ifr.addEventListener('load', ler);
  if (ifr.contentDocument?.readyState === 'complete') ler();
  return () => ifr.removeEventListener('load', ler);
}
