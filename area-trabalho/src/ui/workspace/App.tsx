/**
 * Raiz do workspace: tema, densidade, dados derivados (consulta e contagens), layout em três colunas, atalhos de
 * teclado e as camadas sobrepostas (paleta, ajuda, avisos).
 *
 * Isolamento: todo evento de teclado que nasce aqui dentro para na raiz (`stopPropagation`), para os atalhos do SEI e
 * do legado do SEI Pro (que escutam o `document`) não reagirem ao que o usuário digita no workspace.
 */
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { consultar } from '../../dominio/consulta';
import { comandoDaTecla, definicaoComando, ehTeclaDaPaleta, mapaDeTeclas, type IdComando } from '../../dominio/atalhos'; // Fase 2 · A
import { combinarComCaixa, type OrigemExterna } from '../../dominio/externos';
import { contar, definicaoDe } from '../../dominio/visoes';
import { LIMITES } from '../../persistencia/preferencias';
import { useStore } from '../../estado/store';
import type { Workspace } from '../../estado/workspace';
import { Botao, Divisor, Saida } from '../componentes/basicos';
import { ContextoDerivados, ContextoWorkspace, type Derivados } from '../contexto';
import { I } from '../icones';
import { ContextoAcoes, DialogoAcao, useDialogoAcao } from './Acoes';
import { acoesDoProcesso } from '../formularioAcao'; // Entrega 3
import { BarraTopo } from './BarraTopo';
import { Centro } from './Centro';
import { Ajuda, Paleta } from './Paleta';
import { Navegacao } from './Navegacao';
import { Painel } from './Painel';
import { instalarMovimento } from '../movimento';
import { temaEfetivo, usePrefereEscuro } from '../tema';

const ehCampoDeTexto = (alvo: EventTarget | null): boolean => {
  const el = alvo as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
};

/** Se algo quebrar no desenho, o usuário não fica preso: volta para a interface original sem perder a sessão. */
class Protecao extends Component<{ ws: Workspace; children: ComponentChildren }, { erro: boolean }> {
  override state = { erro: false };
  static override getDerivedStateFromError() {
    return { erro: true };
  }
  override componentDidCatch(e: unknown) {
    console.warn('[SEI Pro Max] erro de interface:', e instanceof Error ? e.name : 'desconhecido');
  }
  override render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div class="sm-raiz" data-tema="claro">
        <div class="sm-vazio" style={{ margin: 'auto' }}>
          <I n="alerta" t={32} />
          <strong>O SEI Pro Max encontrou um erro</strong>
          <p>Nada foi alterado no SEI. Volte para a interface original para continuar o trabalho.</p>
          <div class="acoes">
            <Botao variante="primario" icone="voltar" onClick={() => this.props.ws.sairParaOriginal()}>
              Voltar à interface original
            </Botao>
            <Botao icone="recarregar" onClick={() => this.setState({ erro: false })}>
              Tentar de novo
            </Botao>
          </div>
        </div>
      </div>
    );
  }
}

function Avisos({ ws }: { ws: Workspace }) {
  const aviso = useStore(ws.store, (s) => s.aviso);
  return (
    <div class="sm-avisos" aria-live="polite">
      {aviso && (
        <div class={`sm-aviso${aviso.tom === 'erro' ? ' erro' : ''}`} key={aviso.id} role={aviso.tom === 'erro' ? 'alert' : 'status'}>
          <I n={aviso.tom === 'ok' ? 'ok' : aviso.tom === 'erro' ? 'alerta' : 'info'} t={15} />
          <span>{aviso.texto}</span>
          <Saida />
        </div>
      )}
    </div>
  );
}

function Workspace({ ws }: { ws: Workspace }) {
  const s = useStore(ws.store, (e) => ({
    prefs: e.prefs,
    processos: e.processos,
    visao: e.visao,
    busca: e.busca,
    ordem: e.ordem,
    agrupar: e.agrupar,
    recolhidos: e.recolhidos,
    externos: e.externos,
    aberto: e.aberto,
    leitorMaximizado: e.leitorMaximizado,
    paletaAberta: e.paletaAberta,
    ajudaAberta: e.ajudaAberta,
    sessaoExpirada: e.sessaoExpirada,
    visitaAnterior: e.novidades.visitaAnterior, // Fase 2 · C
  }));
  const escuroSistema = usePrefereEscuro();
  const [dialogoAcao, controleAcoes, fecharDialogoAcao] = useDialogoAcao();
  const telaCheia = !!s.aberto && s.leitorMaximizado;
  const tema = temaEfetivo(s.prefs.tema, escuroSistema);
  // O "hoje" muda à meia-noite; recalcular junto com a carga basta para uma sessão de trabalho.
  const ctx = useMemo(() => ws.ctx(), [s.processos, s.visitaAnterior]); // visitaAnterior: Fase 2 · C
  const def = definicaoDe(s.visao);
  const externos = useMemo(() => {
    if (def.tipo !== 'externa') return undefined;
    const itens = s.externos[s.visao as OrigemExterna]?.dados ?? [];
    return combinarComCaixa(itens, s.processos).processos;
  }, [def.tipo, s.visao, s.externos, s.processos]);
  const consulta = useMemo(
    () => consultar(s.processos, { visao: s.visao, busca: s.busca, ordem: s.ordem, agrupar: s.agrupar }, ctx, { ...(externos ? { externos } : {}), recolhidos: s.recolhidos }),
    [s.processos, s.visao, s.busca, s.ordem, s.agrupar, s.recolhidos, externos, ctx],
  );
  const contagens = useMemo(() => contar(s.processos, ctx), [s.processos, ctx]);
  const derivados: Derivados = useMemo(() => ({ ctx, consulta, contagens }), [ctx, consulta, contagens]);
  const mapaAtalhos = useMemo(() => mapaDeTeclas(s.prefs.atalhos), [s.prefs.atalhos]); // Fase 2 · A

  const teclas = (e: KeyboardEvent) => {
    e.stopPropagation();
    const st = ws.store.get();
    const mod = e.ctrlKey || e.metaKey;
    if (ehTeclaDaPaleta(e)) {
      e.preventDefault();
      ws.abrirPaleta(!st.paletaAberta);
      return;
    }
    if (e.altKey && e.shiftKey && e.code === 'KeyM') {
      e.preventDefault();
      ws.sairParaOriginal();
      return;
    }
    if (e.key === 'Escape') {
      if (st.paletaAberta || st.ajudaAberta) {
        ws.abrirPaleta(false);
        ws.abrirAjuda(false);
      } else if (ehCampoDeTexto(e.target) && (e.target as HTMLInputElement).value) {
        return;
      } else if (st.selecao.size) ws.limparSelecao();
      else if (st.leitorMaximizado) ws.alternarLeitorMaximizado();
      else if (st.aberto) ws.fecharPainel();
      else return;
      e.preventDefault();
      return;
    }
    if (mod || e.altKey || ehCampoDeTexto(e.target) || st.paletaAberta || st.ajudaAberta) return;
    // Fase 2 · A: a tecla vem do registro de atalhos (com as escolhas do usuário), não de uma lista fixa.
    const comando = comandoDaTecla(mapaAtalhos, e);
    if (!comando) return;
    // Na tela cheia a lista está escondida (inert): as teclas dela não agem às cegas.
    if (st.aberto && st.leitorMaximizado && definicaoComando(comando).daLista) return;
    const linhas = consulta.linhas;
    const raiz = () => refRaiz.current!.getRootNode() as ShadowRoot | Document;
    // Um tratamento por comando; `false` = não se aplica agora (a tecla segue o caminho normal).
    const acoesDosAtalhos: Record<IdComando, () => boolean | void> = {
      buscar: () => void raiz().querySelector<HTMLInputElement>('#sm-busca')?.focus(),
      ajuda: () => ws.abrirAjuda(true),
      acoes: () => {
        // Menu "Ações" do processo aberto (o mesmo botão do cabeçalho; ele só existe quando o SEI oferece alguma ação).
        const botao = raiz().querySelector<HTMLButtonElement>('.sm-painel [data-menu-acoes]');
        if (!botao) return false;
        botao.click();
      },
      proximo: () => ws.moverFoco(1, linhas),
      anterior: () => ws.moverFoco(-1, linhas),
      abrir: () => (st.foco ? ws.abrir(st.foco) : false),
      selecionar: () => (st.foco ? ws.selecionar(st.foco, { alternar: true }, linhas) : false),
      modoTabela: () => ws.mudarPrefs({ modoLista: 'tabela' }),
      modoCompacta: () => ws.mudarPrefs({ modoLista: 'compacta' }),
      modoQuadro: () => ws.mudarPrefs({ modoLista: 'quadro' }),
      telaCheia: () => (st.aberto ? ws.alternarLeitorMaximizado() : false),
      documentoAnterior: () => ws.documentoVizinho(-1),
      documentoProximo: () => ws.documentoVizinho(1),
      // Fase 2 · B (atalhos acrescentados na integração): o processo aberto ou, sem painel, o que está em foco na lista.
      favoritar: () => {
        const id = st.aberto ?? st.foco;
        if (!id || !ws.podeFavoritar()) return false;
        void ws.alternarFavorito(id);
      },
      nota: () => {
        const id = st.aberto ?? st.foco;
        const p = id ? st.porId.get(id) : undefined;
        if (!p || p.sigiloso) return false;
        ws.editarNota(p.id);
      },
      // Entrega 3: abrem o formulário ou o modo de seleção, como o menu e a paleta. Nada grava nem gera por tecla.
      incluirDocumento: () => {
        const p = st.aberto ? st.porId.get(st.aberto) : undefined;
        if (!p || !acoesDoProcesso(p, st.detalhes[p.id]?.dados).includes('incluirDocumento')) return false;
        controleAcoes.abrir('incluirDocumento', p.id, raiz().querySelector<HTMLElement>('.sm-painel [data-menu-acoes]'));
      },
      pdf: () => {
        const p = st.aberto ? st.porId.get(st.aberto) : undefined;
        const d = p ? st.detalhes[p.id]?.dados : undefined;
        if (!p || !d?.documentos.length || !ws.pdf.disponivel(p, d)) return false;
        ws.definirAbaPainel('documentos');
        ws.pdf.abrir(p.id);
      },
    };
    if (acoesDosAtalhos[comando]() === false) return;
    e.preventDefault();
  };

  const refRaiz = useRef<HTMLDivElement>(null);
  const refCamada = useRef<HTMLDivElement>(null);
  useEffect(() => instalarMovimento(refRaiz.current!, refCamada.current!), []);

  // Sem nada focado (a paleta fechou, um botão sumiu, clique numa área vazia), a tecla nasce no corpo da página, fora da
  // raiz: sem isto, o Ctrl+K iria para o navegador até a pessoa clicar de novo num campo daqui.
  const teclasAgora = useRef(teclas);
  teclasAgora.current = teclas;
  useEffect(() => {
    const semFoco = (e: KeyboardEvent) => {
      const raiz = refRaiz.current;
      // `defaultPrevented`: o Alt+Shift+M já foi tratado pelo content script. Sem caixa: o workspace está escondido.
      if (e.defaultPrevented || !raiz?.getClientRects().length) return;
      if (e.target !== document.body && e.target !== document.documentElement) return;
      // Com o diálogo de ação aberto, o foco volta para ele; a tecla não age no que está por baixo.
      const dialogo = raiz.querySelector<HTMLElement>('.sm-dialogo-acao');
      if (dialogo) {
        dialogo.focus();
        e.stopPropagation();
        if (e.key === 'Escape' || ehTeclaDaPaleta(e)) e.preventDefault();
        return;
      }
      teclasAgora.current(e);
    };
    document.addEventListener('keydown', semFoco, true);
    return () => document.removeEventListener('keydown', semFoco, true);
  }, []);

  const parar = (e: Event) => e.stopPropagation();

  return (
    <ContextoDerivados.Provider value={derivados}>
      <ContextoAcoes.Provider value={controleAcoes}>
      <div
        ref={refRaiz}
        class="sm-raiz"
        data-tema={tema}
        data-densidade={s.prefs.densidade}
        lang="pt-BR"
        onKeyDown={teclas}
        onKeyUp={parar}
        onKeyPress={parar}
      >
        <BarraTopo />
        {s.sessaoExpirada && (
          <div style={{ padding: '8px 16px', background: 'var(--sm-superficie)' }}>
            <div class="sm-alerta perigo" role="alert">
              <I n="cadeado" t={16} />
              <div class="texto">Sua sessão do SEI terminou. Nada foi perdido: volte à interface original para entrar de novo.</div>
              <div class="acoes">
                <Botao pequeno variante="primario" icone="voltar" onClick={() => ws.sairParaOriginal(location.href)}>
                  Voltar e entrar
                </Botao>
              </div>
            </div>
          </div>
        )}
        <div class="sm-corpo">
          {/* Na tela cheia do processo, navegação e lista ficam por baixo do painel e fora do alcance do foco. */}
          <div class="sm-corpo-lista" inert={telaCheia}>
            <Navegacao />
            {!s.prefs.navegacaoRecolhida && (
              <Divisor
                rotulo="Largura da navegação"
                valor={s.prefs.larguraNavegacao}
                min={LIMITES.navegacao.min}
                max={LIMITES.navegacao.max}
                sentido={1}
                aoMudar={(v) => ws.mudarPrefs({ larguraNavegacao: v })}
              />
            )}
            <Centro />
          </div>
          {s.aberto && !s.leitorMaximizado && (
            <Divisor
              rotulo="Largura do painel do processo"
              valor={s.prefs.larguraPainel}
              min={LIMITES.painel.min}
              max={LIMITES.painel.max}
              sentido={-1}
              aoMudar={(v) => ws.mudarPrefs({ larguraPainel: v })}
            />
          )}
          {s.aberto && <Painel />}
        </div>
        {s.paletaAberta && <Paleta />}
        {s.ajudaAberta && <Ajuda />}
        {dialogoAcao && <DialogoAcao key={`${dialogoAcao.tipo}:${dialogoAcao.id}`} dialogo={dialogoAcao} aoFechar={fecharDialogoAcao} />}
        <Avisos ws={ws} />
        {/* Dicas e cópias de saída: o conteúdo é do movimento.ts, não do Preact. */}
        <div class="sm-camada" aria-hidden="true" ref={refCamada} />
      </div>
      </ContextoAcoes.Provider>
    </ContextoDerivados.Provider>
  );
}

export function App({ ws }: { ws: Workspace }) {
  return (
    <ContextoWorkspace.Provider value={ws}>
      <Protecao ws={ws}>
        <Workspace ws={ws} />
      </Protecao>
    </ContextoWorkspace.Provider>
  );
}
