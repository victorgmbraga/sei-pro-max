/**
 * Content script do SEI Pro Max (mundo isolado, `document_idle`, só no quadro de topo).
 *
 * - Sempre ativo (não há opção para desligar), mas só numa tela completa do SEI (com cabeçalho); nunca em janelas de
 *   diálogo do SEI.
 * - Mostra um botão discreto "SEI Pro Max" e o atalho Alt+Shift+M. O workspace cobre a tela por cima da página nativa,
 *   que continua intacta por baixo (marcada `inert`): alternar é instantâneo, sem recarregar e sem perder a sessão ou o
 *   que estava na tela.
 * - No Controle de Processos, o workspace abre sozinho. Se a pessoa voltar à interface original pelo botão ou pelo
 *   atalho, a escolha fica lembrada (localStorage da origem do SEI) até ela reabrir o workspace. A preferência "Abrir
 *   automaticamente" (Configurações) também desliga a abertura sozinha.
 * - Na página inicial do SEI (nenhum item do menu selecionado), vai sozinho ao Controle pelo link do menu e abre lá, com
 *   as mesmas exceções (`paginaInicial.ts`).
 * - A interface original continua a um clique: é nela que ficam as ações de escrita.
 * - Enquanto o workspace cobre a tela, a aba mostra o ícone do SEI Pro Max (`favicon.ts`); fora dele, o do SEI.
 * - Na tela de um processo da interface original, o processo entra no Histórico, lido do quadro da árvore que o SEI já
 *   carregou (`historicoOriginal.ts`, sem requisição).
 * - Com o módulo SEI Pro instalado no servidor, a extensão cede (mesma regra dos demais módulos TS).
 */
import { areaChrome } from '../../../sei-comum/src/armazenamento/area';
import { aguardarDecisaoModulo } from '../../../sei-comum/src/pagina/moduloSei';
import { linkDoMenu } from '../../../sei-nucleo/src/links/links';
import { lerContexto } from '../../../sei-nucleo/src/sei';
import { paginaDe } from '../../../sei-nucleo/src/sessao/pagina';
import { criarFonteSei } from '../adaptadores/sei/fonteSei';
import { criarWorkspace, type Workspace } from '../estado/workspace';
import { criarArmazemPreferencias } from '../persistencia/preferencias';
import { criarArmazemBackup } from '../persistencia/backup';
import { criarArmazemNotas } from '../persistencia/notas'; // Fase 2 · B
import { criarArmazemIdade } from '../persistencia/idade'; // Fase 2 · C
import { criarArmazemHistorico } from '../persistencia/historico';
import { registrarFalha } from '../seguranca/registro';
import { linkMesmaOrigem } from '../seguranca/urls';
import { montarWorkspace, type Montagem } from '../ui/montar';
import { instalarBotao, type BotaoAlternar } from './botao';
import { trocarFavicon } from './favicon';
import { chegouAoControle, naPaginaInicial, podeIrAoControle } from './paginaInicial';
import { gravarVisitaDaArvore, naTelaDoProcesso, observarArvore } from './historicoOriginal';

/** Marca (por origem do SEI) que a pessoa preferiu a interface original. Ausente: o workspace abre no Controle. */
export const CHAVE_ORIGINAL = 'sei_pro_max_original';
const ATRIBUTO_ATIVO = 'data-sei-pro-max-ativo';

const noControle = (): boolean => new URL(location.href).searchParams.get('acao') === 'procedimento_controlar';
const telaCompleta = (): boolean => !!document.querySelector('#frmProtocoloPesquisaRapida, #lnkInfraUnidade, #selInfraUnidades');

function preferirOriginal(v: boolean) {
  try {
    if (v) localStorage.setItem(CHAVE_ORIGINAL, '1');
    else localStorage.removeItem(CHAVE_ORIGINAL);
  } catch {
    /* sem storage: só não lembra a escolha */
  }
}
function originalPreferida(): boolean {
  try {
    return localStorage.getItem(CHAVE_ORIGINAL) === '1';
  } catch {
    return false;
  }
}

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
  trocarFavicon(document, ativo); // a aba mostra o ícone do SEI Pro Max só enquanto ele cobre a tela
  botao?.definirAtivo(ativo);
}

function desativar(o: { lembrarOriginal: boolean }) {
  montagem?.mostrar(false);
  marcarPagina(false);
  if (o.lembrarOriginal) preferirOriginal(true);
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
      // Com link (entrar de novo, com a sessão encerrada) é só uma ida ao SEI: o workspace volta no Controle. Sem link, a
      // pessoa escolheu a interface original, e isso fica lembrado.
      desativar({ lembrarOriginal: !link });
      const seguro = linkMesmaOrigem(link, location.href);
      if (seguro) location.assign(seguro);
    },
    trocarUnidade() {
      desativar({ lembrarOriginal: false });
      const lnk = document.querySelector<HTMLElement>('#lnkInfraUnidade');
      if (lnk) lnk.click();
      else document.querySelector<HTMLElement>('#selInfraUnidades')?.focus();
    },
    copiar: (t) => navigator.clipboard.writeText(t),
    notas: criarArmazemNotas(local, ctx.host, ctx.usuario.login), // Fase 2 · B
    // Fase 2 · C: "novos desde a última visita", por instância, usuário e unidade (sem unidade, desligado).
    idade: criarArmazemIdade(local, ctx.host, ctx.usuario.login, ctx.unidade.id),
    // Histórico dos processos abertos (no painel; na interface original, `historicoDaInterfaceOriginal`), no formato do módulo Histórico do SEI Pro (sem login, desligado).
    historico: criarArmazemHistorico(local, ctx.host, ctx.usuario.login, ctx.unidade),
    backup: criarArmazemBackup(local, ctx.host, ctx.usuario.login),
  });
  const m = montarWorkspace(document, ws);
  void ws.iniciar();
  addEventListener('pagehide', () => void ws?.encerrar(), { once: true });
  return m;
}

function ativar() {
  if (!noControle()) {
    // O workspace parte da tela do Controle de Processos (a lista da unidade já vem pronta nela).
    const link = linkDoControle();
    if (!link) {
      botao?.avisar('Abra o Controle de Processos para usar o SEI Pro Max.');
      return;
    }
    preferirOriginal(false);
    location.assign(link);
    return;
  }
  focoAntes = document.activeElement;
  preferirOriginal(false);
  if (!montagem) montagem = criar();
  montagem.mostrar(true);
  marcarPagina(true);
  (montagem.host.shadowRoot?.querySelector('.sm-lista, #sm-busca') as HTMLElement | null)?.focus();
}

function alternar() {
  if (montagem?.visivel() && document.documentElement.hasAttribute(ATRIBUTO_ATIVO)) desativar({ lembrarOriginal: true });
  else ativar();
}

function aoAtalho(e: KeyboardEvent) {
  if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM') {
    e.preventDefault();
    e.stopPropagation();
    alternar();
  }
}

async function abrirSozinho() {
  const inicial = naPaginaInicial(location.href);
  if ((!noControle() && !inicial) || originalPreferida()) return;
  // A preferência "abrir automaticamente" é por SEI e usuário; sem conseguir lê-la, vale o padrão (abrir).
  try {
    const ctx = lerContexto(paginaDe(document, location.href));
    const prefs = await criarArmazemPreferencias(areaChrome(chrome.storage.local, 'local'), ctx.host, ctx.usuario.login).carregar();
    if (!prefs.abrirAutomaticamente) return;
  } catch {
    /* segue */
  }
  if (inicial) {
    // `replace`: a página inicial sai do histórico da aba, senão o "voltar" do navegador cairia nela e viria de novo.
    const link = linkDoControle();
    if (link && podeIrAoControle(() => sessionStorage)) location.replace(link);
    return;
  }
  chegouAoControle(() => sessionStorage);
  ativar();
}

/** Na tela de um processo da interface original, grava no histórico o processo que a árvore mostra (sem requisição). */
function historicoDaInterfaceOriginal() {
  try {
    const ctx = lerContexto(paginaDe(document, location.href));
    const local = areaChrome(chrome.storage.local, 'local');
    const historico = criarArmazemHistorico(local, ctx.host, ctx.usuario.login, ctx.unidade);
    if (!historico.disponivel) return;
    const prefs = criarArmazemPreferencias(local, ctx.host, ctx.usuario.login);
    const ligado = async () => (await prefs.carregar()).registrarHistorico;
    observarArvore(document, location.href, (pagina) => {
      gravarVisitaDaArvore(pagina, historico, ligado).catch((e) => registrarFalha('historico', e));
    });
  } catch (e) {
    registrarFalha('historico', e);
  }
}

function partir() {
  if (window.top !== window || !telaCompleta()) return;
  document.addEventListener('keydown', aoAtalho, true);
  botao = instalarBotao(document, alternar);
  if (naTelaDoProcesso(location.href)) historicoDaInterfaceOriginal();
  void abrirSozinho();
}

void aguardarDecisaoModulo(document, window).then((ceder) => {
  if (!ceder) partir();
});
