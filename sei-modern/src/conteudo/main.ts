/**
 * Content script do SEI Modern (mundo isolado, `document_end`, só no quadro de topo).
 *
 * - Só age com a opção `seimodern` ligada nas opções do SEI Pro (DESLIGADA por padrão) e numa tela completa do SEI
 *   (com cabeçalho); nunca em janelas de diálogo do SEI.
 * - Ligada, mostra um botão discreto "SEI Modern" e o atalho Alt+Shift+M. O workspace cobre a tela por cima da página
 *   nativa, que continua intacta por baixo (marcada `inert`): alternar é instantâneo, sem recarregar e sem perder a
 *   sessão ou o que estava na tela.
 * - A escolha fica lembrada (localStorage da origem do SEI): ao voltar ao Controle de Processos, o workspace reabre.
 * - Com o módulo SEI Pro instalado no servidor, a extensão cede (mesma regra dos demais módulos TS).
 */
import { areaChrome } from '../../../sei-comum/src/armazenamento/area';
import { opcaoLegadaMarcada } from '../../../sei-comum/src/opcoes/legadas';
import { aguardarDecisaoModulo } from '../../../sei-comum/src/pagina/moduloSei';
import { linkDoMenu } from '../../../sei-nucleo/src/links/links';
import { lerContexto } from '../../../sei-nucleo/src/sei';
import { paginaDe } from '../../../sei-nucleo/src/sessao/pagina';
import { criarFonteSei } from '../adaptadores/sei/fonteSei';
import { criarWorkspace, type Workspace } from '../estado/workspace';
import { criarArmazemPreferencias } from '../persistencia/preferencias';
import { linkMesmaOrigem } from '../seguranca/urls';
import { montarWorkspace, type Montagem } from '../ui/montar';
import { instalarBotao, type BotaoAlternar } from './botao';

export const OPCAO = 'seimodern';
export const CHAVE_LEMBRAR = 'sei_modern_ativo';
const ATRIBUTO_ATIVO = 'data-sei-modern-ativo';

const noControle = (): boolean => new URL(location.href).searchParams.get('acao') === 'procedimento_controlar';
const telaCompleta = (): boolean => !!document.querySelector('#frmProtocoloPesquisaRapida, #lnkInfraUnidade, #selInfraUnidades');

function lembrar(v: boolean) {
  try {
    if (v) localStorage.setItem(CHAVE_LEMBRAR, '1');
    else localStorage.removeItem(CHAVE_LEMBRAR);
  } catch {
    /* sem storage: só não reabre sozinho */
  }
}
function lembrado(): boolean {
  try {
    return localStorage.getItem(CHAVE_LEMBRAR) === '1';
  } catch {
    return false;
  }
}

let habilitada = false;
let montagem: Montagem | null = null;
let ws: Workspace | null = null;
let botao: BotaoAlternar | null = null;
let focoAntes: Element | null = null;

function marcarPagina(ativo: boolean) {
  const raiz = document.documentElement;
  if (ativo) raiz.setAttribute(ATRIBUTO_ATIVO, '');
  else raiz.removeAttribute(ATRIBUTO_ATIVO);
  // A página nativa fica fora do alcance do teclado e dos leitores de tela enquanto o workspace a cobre.
  if (document.body) document.body.inert = ativo;
  raiz.style.overflow = ativo ? 'hidden' : '';
  botao?.definirAtivo(ativo);
}

function desativar(o: { manterLembrado: boolean }) {
  montagem?.mostrar(false);
  marcarPagina(false);
  if (!o.manterLembrado) lembrar(false);
  if (focoAntes instanceof HTMLElement) focoAntes.focus();
}

function linkDoControle(): string | undefined {
  try {
    return linkMesmaOrigem(linkDoMenu(paginaDe(document, location.href), 'procedimento_controlar'), location.href);
  } catch {
    return undefined;
  }
}

function criar(): Montagem {
  const local = areaChrome(chrome.storage.local, 'local');
  const ctx = lerContexto(paginaDe(document, location.href));
  const fonte = criarFonteSei({ doc: document, url: location.href, armazenamento: local });
  ws = criarWorkspace(fonte, criarArmazemPreferencias(local, ctx.host, ctx.usuario.login), {
    sairParaOriginal(link) {
      // Com link (abrir processo, pesquisa, blocos): navega e mantém a escolha, para o workspace voltar no Controle.
      desativar({ manterLembrado: !!link });
      const seguro = linkMesmaOrigem(link, location.href);
      if (seguro) location.assign(seguro);
    },
    trocarUnidade() {
      desativar({ manterLembrado: true });
      const lnk = document.querySelector<HTMLElement>('#lnkInfraUnidade');
      if (lnk) lnk.click();
      else document.querySelector<HTMLElement>('#selInfraUnidades')?.focus();
    },
    copiar: (t) => navigator.clipboard.writeText(t),
  });
  const m = montarWorkspace(document, ws);
  void ws.iniciar();
  addEventListener('pagehide', () => void ws?.encerrar(), { once: true });
  return m;
}

function ativar() {
  if (!habilitada) return;
  if (!noControle()) {
    // O workspace parte da tela do Controle de Processos (a lista da unidade já vem pronta nela).
    const link = linkDoControle();
    if (!link) {
      botao?.avisar('Abra o Controle de Processos para usar o SEI Modern.');
      return;
    }
    lembrar(true);
    location.assign(link);
    return;
  }
  focoAntes = document.activeElement;
  lembrar(true);
  if (!montagem) montagem = criar();
  montagem.mostrar(true);
  marcarPagina(true);
  (montagem.host.shadowRoot?.querySelector('.sm-lista, #sm-busca') as HTMLElement | null)?.focus();
}

function alternar() {
  if (montagem?.visivel() && document.documentElement.hasAttribute(ATRIBUTO_ATIVO)) desativar({ manterLembrado: false });
  else ativar();
}

function aoAtalho(e: KeyboardEvent) {
  if (habilitada && e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM') {
    e.preventDefault();
    e.stopPropagation();
    alternar();
  }
}

async function abrirSeLembrado() {
  if (!noControle() || !lembrado()) return;
  // A preferência "abrir automaticamente" é por SEI e usuário; sem conseguir lê-la, vale o lembrado.
  try {
    const ctx = lerContexto(paginaDe(document, location.href));
    const prefs = await criarArmazemPreferencias(areaChrome(chrome.storage.local, 'local'), ctx.host, ctx.usuario.login).carregar();
    if (!prefs.abrirAutomaticamente) return;
  } catch {
    /* segue */
  }
  ativar();
}

function configurar(valor: boolean) {
  if (valor === habilitada) return;
  habilitada = valor;
  if (valor) {
    botao ??= instalarBotao(document, alternar);
    void abrirSeLembrado();
  } else {
    if (montagem) desativar({ manterLembrado: true });
    montagem?.desmontar();
    montagem = null;
    void ws?.encerrar();
    ws = null;
    botao?.remover();
    botao = null;
  }
}

function partir() {
  if (window.top !== window || !telaCompleta()) return;
  document.addEventListener('keydown', aoAtalho, true);
  let mudou = false;
  chrome.storage.onChanged.addListener((m, area) => {
    if (area !== 'sync' || !('dataValues' in m)) return;
    mudou = true;
    configurar(opcaoLegadaMarcada(m.dataValues!.newValue, OPCAO));
  });
  chrome.storage.sync
    .get('dataValues')
    .then((i) => {
      if (!mudou) configurar(opcaoLegadaMarcada(i.dataValues, OPCAO));
    })
    .catch(() => undefined);
}

void aguardarDecisaoModulo(document, window).then((ceder) => {
  if (!ceder) partir();
});
