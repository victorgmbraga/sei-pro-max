/**
 * Coluna da direita: o processo aberto, com abas internas (vários processos), documentos com leitor integrado,
 * tramitações (histórico resumido do SEI) e detalhes (dados do processo, como a tela "Consultar/Alterar Processo").
 *
 * Tela cheia do processo (`leitorMaximizado`): o painel ocupa a área da navegação e da lista e se reorganiza para
 * leitura: árvore (documentos ou tramitações) numa coluna, leitor grande ao centro e os dados do processo ao lado.
 *
 * Leitor: o documento abre no MESMO endereço que o SEI usa no quadro da árvore (`#ifrArvoreHtml`). Documento HTML
 * gerado no SEI vai num quadro `sandbox` sem scripts; PDF usa o leitor do navegador; planilha, documento
 * de texto e apresentação (.xlsx, .ods, .docx, .odt, .pptx, .odp) são lidos e desenhados aqui mesmo (`LeitorAnexo.tsx`). Nada é copiado nem guardado.
 * Ações do processo (anotação, atribuir, enviar...): menu "Ações" do cabeçalho, sempre com prévia antes de gravar
 * (`Acoes.tsx`). Assinar, incluir e editar documentos continuam na interface original: "Abrir no SEI".
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ehTeclaDaPaleta } from '../../dominio/atalhos';
import type { ConteudoDocumento, DadosProcesso, DetalheProcesso, DocumentoProcesso, NivelAcesso } from '../../dominio/detalhe';
import type { Processo } from '../../dominio/processos';
import { observacaoDoAcompanhamento } from '../../dominio/externos';
import { useStore } from '../../estado/store';
import type { AbaPainel, Remoto } from '../../estado/workspace';
import { AbrirNoSei, Alerta, Botao, BotaoIcone, Esqueleto, Marcador, Selo, Vazio } from '../componentes/basicos';
import { enderecoDeLogin } from '../../seguranca/urls';
import { aplicarDocumentoEscuro, comFolhaEscura, FILTRO_DOCUMENTO_ESCURO } from '../documentoEscuro';
import { enderecoDoPdf } from '../leitorPdf';
import { temaEfetivo, usePrefereEscuro } from '../tema';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, plural, prazoDe, ROTULO_NIVEL } from '../formato';
import { I, type Icone } from '../icones';
import { acoesDoProcesso } from '../formularioAcao';
import { MenuAcoes } from './Acoes';
import { DicaDocumentos } from './Atalhos'; // Fase 2 · A
import type { TipoAnexo } from './anexo';
import { LeitorAnexo } from './LeitorAnexo';
import { BotaoFavorito, NotaLocalProcesso } from './Locais'; // Fase 2 · B
import { usePreviaDocumentos } from './PreviaDocumento'; // Fase 2 · C
import { BarraPdf, ItemMarcavelPdf, useSelecaoPdf } from './Pdf'; // Entrega 3 · A

/** Largura a partir da qual a tela cheia mostra os dados do processo numa coluna fixa (abaixo, vira gaveta). */
const LARGURA_COLUNA_DADOS = 1100;

function iconeDoDocumento(d: DocumentoProcesso): Icone {
  if (d.formato === 'imagem') return 'imagem';
  if (d.formato === 'planilha') return 'tabela';
  if (!d.externo) return 'documento';
  return 'arquivo';
}

function rotuloPasta(id: string): string {
  const n = /(\d+)$/.exec(id)?.[1];
  return n ? `Pasta ${n}` : 'Pasta';
}

/** Nível de acesso: o da tela "Consultar/Alterar Processo" quando já lida; senão, o da árvore. */
function nivelDe(p: Processo, detalhe?: DetalheProcesso, dados?: DadosProcesso): { nivel: NivelAcesso; hipotese?: string } | null {
  if (p.sigiloso) return { nivel: 'sigiloso' };
  const fonte = dados ?? detalhe;
  if (!fonte) return null;
  return { nivel: fonte.nivel, ...(fonte.hipotese ? { hipotese: fonte.hipotese } : {}) };
}

/** Teclas de uma lista de abas (`tablist`): setas mudam de aba e levam o foco junto. */
function teclasDeAbas(e: KeyboardEvent, ids: readonly AbaPainel[], atual: AbaPainel, prefixo: string, escolher: (a: AbaPainel) => void) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  const i = Math.max(0, ids.indexOf(atual));
  const prox = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]!;
  escolher(prox);
  ((e.currentTarget as HTMLElement).querySelector(`#${prefixo}${prox}`) as HTMLElement | null)?.focus();
}

function AbasProcessos() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ abas: e.abas, aberto: e.aberto, porId: e.porId }));
  if (s.abas.length < 2) return null;
  return (
    <div class="sm-abas-proc" role="tablist" aria-label="Processos abertos">
      {s.abas.map((id) => {
        const p = s.porId.get(id);
        return (
          <button
            key={id}
            type="button"
            role="tab"
            class="sm-aba-proc"
            aria-selected={s.aberto === id}
            title={p ? `${p.protocolo} — ${p.tipo}` : id}
            onClick={() => ws.abrir(id)}
            onAuxClick={(e) => {
              if (e.button === 1) ws.fecharAba(id);
            }}
          >
            <span class="sm-trunca">{p?.protocolo ?? id}</span>
            <span
              class="fechar"
              role="button"
              aria-label={`Fechar ${p?.protocolo ?? id}`}
              onClick={(e) => {
                e.stopPropagation();
                ws.fecharAba(id);
              }}
            >
              <I n="fechar" t={12} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Cabecalho({ p, detalhe, dadosVisiveis, alternarDados }: { p: Processo; detalhe?: DetalheProcesso; dadosVisiveis: boolean; alternarDados: () => void }) {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ fora: e.foraDaCaixa.has(p.id), telaCheia: e.leitorMaximizado, estado: e.detalhes[p.id]?.estado, dados: e.dados[p.id] }));
  const link = ws.fonte.linkProcesso(p);
  const pr = prazoDe(p, ctx);
  const nivel = nivelDe(p, detalhe, s.dados?.dados);
  const recarregar = () => {
    ws.recarregarDetalhe(p.id);
    // Os dados só são relidos se já tinham sido pedidos (pelo usuário) neste processo.
    if (s.dados && !p.sigiloso) ws.carregarDados(p.id, true);
  };
  return (
    <div class="sm-painel-cab">
      <div class="sobre">
        <span>{s.telaCheia ? 'Processo em tela cheia' : 'Processo'}</span>
        <span class="sm-mono" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '12px', color: 'var(--sm-texto-suave)' }}>
          {p.protocolo}
        </span>
        <BotaoIcone icone="copiar" rotulo="Copiar número do processo" pequeno onClick={() => ws.copiar(p.protocolo, 'Número do processo')} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: '2px' }}>
          <BotaoFavorito p={p} /> {/* Fase 2 · B */}
          {s.telaCheia && (
            <BotaoIcone icone="info" rotulo="Dados do processo" pequeno aria-pressed={dadosVisiveis} aria-controls="sm-tc-dados" onClick={alternarDados} />
          )}
          <BotaoIcone icone="recarregar" rotulo="Recarregar do SEI" pequeno onClick={recarregar} disabled={s.estado === 'carregando'} />
          <BotaoIcone
            icone={s.telaCheia ? 'minimizar' : 'maximizar'}
            rotulo={s.telaCheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia do processo (F)'}
            pequeno
            data-tela-cheia=""
            onClick={() => ws.alternarLeitorMaximizado()}
          />
          <BotaoIcone icone="fechar" rotulo={s.telaCheia ? 'Fechar processo' : 'Fechar painel (Esc)'} pequeno onClick={() => ws.fecharAba(p.id)} />
        </span>
      </div>
      <h2 tabIndex={-1}>{p.sigiloso ? 'Processo sigiloso' : p.especificacao || p.tipo || p.protocolo}</h2>
      {!p.sigiloso && p.especificacao && <div class="tipo">{p.tipo || detalhe?.tipo}</div>}
      <div class="selos">
        {p.sigiloso && <Selo tom="perigo" icone="cadeado">Sigiloso</Selo>}
        {nivel && !p.sigiloso && nivel.nivel !== 'publico' && <Selo tom="aviso" icone="cadeado" dica={nivel.hipotese}>{ROTULO_NIVEL[nivel.nivel]}</Selo>}
        {p.naoVisualizado && <Selo tom="acento">Não visualizado</Selo>}
        {p.urgente && <Selo tom="perigo" icone="raio">Urgente</Selo>}
        {pr && <Selo tom={pr.tom} icone="relogio" dica={pr.dica}>{pr.texto}</Selo>}
        {p.atribuicao && <Selo icone="usuario" dica={p.atribuicao.nome}>{p.atribuicao.sigla}</Selo>}
        {s.fora ? <Selo dica="Veio de favoritos, histórico ou pesquisa">fora da caixa</Selo> : <Selo>{p.grupo === 'gerados' ? 'Gerado' : 'Recebido'}</Selo>}
        {p.marcadores.map((m) => (
          <Marcador key={m.nome} nome={m.nome} cor={m.cor} dica={m.texto ? `${m.nome}: ${m.texto}` : m.nome} />
        ))}
      </div>
      <div class="acoes">
        <MenuAcoes p={p} detalhe={detalhe} />
        {link ? (
          <AbrirNoSei link={link} pequeno primario />
        ) : (
          <span class="sm-fraco" style={{ fontSize: '12px' }}>
            Para assinar documentos, abra o processo pela pesquisa do SEI.
          </span>
        )}
      </div>
    </div>
  );
}

/** Filtro do quadro no tema escuro (`ui/documentoEscuro.ts`): o papel fica escuro, as imagens voltam pela folha de dentro. */
const ESTILO_ESCURO = { filter: FILTRO_DOCUMENTO_ESCURO };

function Quadro({ d, conteudo, escuro, ferramentasPdf, aoIdentificar }: { d: DocumentoProcesso; conteudo: ConteudoDocumento; escuro: boolean; ferramentasPdf: boolean; aoIdentificar: (tipo: TipoAnexo) => void }) {
  const { titulo } = d;
  if (conteudo.tipo === 'anexo') return <LeitorAnexo key={d.id} d={d} automatico={conteudo.automatico} url={conteudo.url} escuro={escuro} aoIdentificar={aoIdentificar} />;
  if (conteudo.tipo === 'indisponivel') {
    return (
      <Vazio
        icone="arquivo"
        titulo="Sem visualização no painel"
        acoes={
          conteudo.url ? (
            <a class="sm-botao" href={conteudo.url} target="_blank" rel="noopener noreferrer">
              <I n="baixar" t={14} /> Abrir ou baixar pelo SEI
            </a>
          ) : undefined
        }
      >
        {conteudo.motivo}
      </Vazio>
    );
  }
  if (conteudo.tipo === 'html') {
    // Demonstração: HTML fictício, num quadro sem scripts e sem a origem da página (a folha escura vai no próprio HTML).
    return (
      <iframe
        title={titulo}
        sandbox=""
        srcDoc={escuro ? comFolhaEscura(conteudo.html) : conteudo.html}
        referrerpolicy="no-referrer"
        data-escuro={escuro ? '' : undefined}
        style={escuro ? ESTILO_ESCURO : undefined}
      />
    );
  }
  // Trocar só o que vem depois do `#` não muda um PDF já aberto: a `key` refaz o quadro.
  const url = conteudo.pdf ? enderecoDoPdf(conteudo.url, ferramentasPdf) : conteudo.url;
  return <QuadroDoSei key={url} url={url} sandbox={conteudo.sandbox} titulo={titulo} escurecivel={!!conteudo.escurecivel} escuro={escuro} />;
}

/**
 * O documento como o SEI o entrega, num quadro. Com a sessão encerrada, o SEI responde com a tela de login: ela não
 * aparece dentro do painel (sem scripts, nem daria para entrar por ela); no lugar, o aviso, e o da sessão no topo.
 * Só dá para ver o endereço de um quadro da mesma origem (é o caso do SEI); de outra origem, fica como está.
 *
 * Tema escuro (documento gerado no SEI): o filtro vai no quadro desde o início (sem clarão branco enquanto carrega) e,
 * a cada carga, a folha que devolve as cores das imagens entra no documento. Se ela não pegar, o documento fica claro.
 */
function QuadroDoSei({ url, sandbox, titulo, escurecivel, escuro }: { url: string; sandbox: boolean; titulo: string; escurecivel: boolean; escuro: boolean }) {
  const ws = useWorkspace();
  const [semSessao, setSemSessao] = useState(false);
  const [semFolha, setSemFolha] = useState(false);
  const quadro = useRef<HTMLIFrameElement>(null);
  const carregou = useRef(false);
  const escuroAgora = useRef(escuro);
  escuroAgora.current = escuro;
  const ajustarTema = (f: HTMLIFrameElement | null) => {
    if (!escurecivel || !f) return;
    let doc: Document | null = null;
    try {
      doc = f.contentDocument;
    } catch {
      doc = null; // outra origem: não dá para alcançar
    }
    if (!aplicarDocumentoEscuro(doc, escuroAgora.current) && escuroAgora.current) setSemFolha(true);
  };
  // Trocar o tema com o documento aberto: ajusta o que já carregou, sem recarregar.
  useEffect(() => {
    if (carregou.current) ajustarTema(quadro.current);
  }, [escuro]);
  const aoCarregar = (e: Event) => {
    const f = e.currentTarget as HTMLIFrameElement;
    let endereco: string | undefined;
    try {
      endereco = f.contentWindow?.location.href;
    } catch {
      endereco = undefined; // outra origem: não dá para saber
    }
    if (enderecoDeLogin(endereco)) {
      setSemSessao(true);
      ws.sessaoEncerrada('leitor');
      return;
    }
    carregou.current = true;
    ajustarTema(f);
    // Com o foco no documento, as teclas nascem dentro do quadro e não chegam ao workspace: os dois atalhos fixos valem aqui também.
    try {
      f.contentDocument?.addEventListener('keydown', (t) => {
        if (ehTeclaDaPaleta(t)) ws.abrirPaleta(true);
        else if (t.altKey && t.shiftKey && t.code === 'KeyM') ws.sairParaOriginal();
        else return;
        t.preventDefault();
      });
    } catch {
      /* outra origem: não dá para alcançar */
    }
  };
  if (semSessao) {
    return (
      <Vazio icone="cadeado" titulo="Sessão do SEI encerrada">
        O SEI pediu para entrar de novo antes de mostrar o documento. Use “Voltar e entrar”, no alto.
      </Vazio>
    );
  }
  const filtro = escurecivel && escuro && !semFolha;
  const comuns = { ref: quadro, title: titulo, src: url, referrerpolicy: 'same-origin' as const, onLoad: aoCarregar, 'data-escuro': filtro ? '' : undefined, style: filtro ? ESTILO_ESCURO : undefined };
  return sandbox ? <iframe {...comuns} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads" /> : <iframe {...comuns} />;
}

function Leitor({ idProcesso, documentos, idDoc, fechavel = true }: { idProcesso: string; documentos: DocumentoProcesso[]; idDoc: string; fechavel?: boolean }) {
  const ws = useWorkspace();
  // O que o anexo aberto é (planilha ou texto), descoberto ao ler o arquivo.
  const [anexo, setAnexo] = useState<{ id: string; tipo: TipoAnexo } | null>(null);
  const i = documentos.findIndex((d) => d.id === idDoc);
  const d = documentos[i];
  if (!d) return null;
  const conteudo = ws.fonte.conteudo(d);
  const urlNova = conteudo.tipo === 'html' ? undefined : conteudo.url;
  // Tema escuro: só o documento gerado no SEI (ou o fictício da demonstração) e o documento de texto que o painel desenha acompanham, e só se a pessoa quiser.
  const prefsTema = useStore(ws.store, (e) => ({ tema: e.prefs.tema, documentosEscuros: e.prefs.documentosEscuros }));
  const ferramentasPdf = useStore(ws.store, (e) => e.prefs.ferramentasPdf);
  const temaEscuro = temaEfetivo(prefsTema.tema, usePrefereEscuro()) === 'escuro';
  const escurecivel = conteudo.tipo === 'html' || (conteudo.tipo === 'anexo' && anexo?.id === d.id && anexo.tipo === 'texto') || (conteudo.tipo === 'quadro' && !!conteudo.escurecivel);
  const escuro = temaEscuro && escurecivel && prefsTema.documentosEscuros;
  return (
    <section class="sm-leitor" aria-label={`Documento ${d.titulo}`}>
      <div class="sm-leitor-cab">
        <I n={iconeDoDocumento(d)} t={15} />
        <span class="tit sm-trunca" title={`${d.titulo} (${d.numero})`}>
          {d.titulo} <span class="sm-mono sm-fraco" style={{ fontSize: '11px' }}>{d.numero}</span>
        </span>
        {d.assinado && <Selo tom="ok" icone="assinado" dica={d.assinaturas.join('\n')}>assinado</Selo>}
        <span class="sm-fraco sm-posicao-doc" aria-hidden="true">
          {i + 1}/{documentos.length}
        </span>
        {temaEscuro && escurecivel && (
          <BotaoIcone
            icone="lua"
            rotulo="Documento no tema escuro"
            pequeno
            aria-pressed={prefsTema.documentosEscuros}
            onClick={() => ws.mudarPrefs({ documentosEscuros: !prefsTema.documentosEscuros })}
          />
        )}
        {conteudo.tipo === 'quadro' && conteudo.pdf && (
          <BotaoIcone icone="ferramentas" rotulo="Ferramentas do PDF" pequeno aria-pressed={ferramentasPdf} onClick={() => ws.mudarPrefs({ ferramentasPdf: !ferramentasPdf })} />
        )}
        <BotaoIcone icone="cima" rotulo="Documento anterior ([)" pequeno disabled={i <= 0} onClick={() => ws.documentoVizinho(-1)} />
        <BotaoIcone icone="baixo" rotulo="Próximo documento (])" pequeno disabled={i >= documentos.length - 1} onClick={() => ws.documentoVizinho(1)} />
        {urlNova && (
          <a class="sm-botao-icone pequeno" href={urlNova} target="_blank" rel="noopener noreferrer" title="Abrir o documento em outra aba" aria-label="Abrir o documento em outra aba">
            <I n="externo" t={14} />
          </a>
        )}
        {fechavel && (
          <BotaoIcone
            icone="fechar"
            rotulo="Fechar documento"
            pequeno
            onClick={(e) => {
              // O botão some junto com o leitor: o foco volta ao documento na lista, para o teclado continuar no workspace.
              const raiz = (e.currentTarget as HTMLElement).getRootNode() as ShadowRoot | Document;
              ws.abrirDocumento(idProcesso, null);
              requestAnimationFrame(() => raiz.querySelector<HTMLElement>(`.sm-doc[data-doc="${CSS.escape(d.id)}"]`)?.focus());
            }}
          />
        )}
      </div>
      <Quadro d={d} conteudo={conteudo} escuro={escuro} ferramentasPdf={ferramentasPdf} aoIdentificar={(tipo) => setAnexo({ id: d.id, tipo })} />
    </section>
  );
}

function ListaDocumentos({ p, docs, idDoc, cheia }: { p: Processo; docs: DocumentoProcesso[]; idDoc: string | null; cheia: boolean }) {
  const ws = useWorkspace();
  const previa = usePreviaDocumentos(p.id); // Fase 2 · C
  const pdf = useSelecaoPdf(p.id); // Entrega 3 · A
  const temPastas = docs.some((d) => d.pasta);
  let pastaAtual: string | null = null;
  const itens = [];
  for (const d of docs) {
    if (temPastas && d.pasta && d.pasta !== pastaAtual) {
      pastaAtual = d.pasta;
      itens.push(
        <li class="pasta" key={`pasta-${d.pasta}`} aria-hidden="true">
          {rotuloPasta(d.pasta)}
        </li>,
      );
    }
    // Entrega 3 · A: o conteúdo do item é o mesmo no modo de seleção para PDF (caixa de marcação em vez de abrir).
    const conteudo = (
      <>
        <span class="tipo-doc">
          <I n={iconeDoDocumento(d)} t={15} />
        </span>
        <span class="tit">
          <span title={d.titulo}>{d.titulo}</span>
          <span class="num">
            {d.numero}
            {d.unidadeGeradora ? ` · ${d.unidadeGeradora}` : ''}
            {d.cancelado ? ' · cancelado' : ''}
          </span>
        </span>
        {d.nivel !== 'publico' && <I n="cadeado" t={12} rotulo={ROTULO_NIVEL[d.nivel]} />}
        {d.assinado && (
          <span style={{ color: 'var(--sm-ok)', display: 'inline-flex' }} title={d.assinaturas.join('\n') || 'Assinado'}>
            <I n="assinado" t={14} rotulo="Assinado" />
          </span>
        )}
      </>
    );
    const classe = `sm-doc${d.cancelado ? ' cancelado' : ''}`;
    itens.push(
      <li key={d.id}>
        {pdf.ativo ? (
          <ItemMarcavelPdf d={d} classe={classe} marcado={pdf.marcados.has(d.id)} gerando={pdf.gerando}>
            {conteudo}
          </ItemMarcavelPdf>
        ) : (
          <button
            type="button"
            class={classe}
            data-doc={d.id}
            aria-current={idDoc === d.id ? 'true' : undefined}
            {...previa.propsDoItem(d)}
            onClick={(e) => {
              // Outro clique no documento aberto o fecha; o segundo clique de um duplo clique não conta.
              if (e.detail > 1) return;
              ws.abrirDocumento(p.id, idDoc === d.id ? null : d.id);
            }}
          >
            {conteudo}
          </button>
        )}
      </li>,
    );
  }
  return (
    <>
      <BarraPdf p={p} docs={docs} /> {/* Entrega 3 · A */}
      <ul class="sm-docs sm-rolagem" aria-label="Documentos do processo" style={cheia ? { flex: 1 } : undefined} onScroll={previa.esconder}>
        {itens}
      </ul>
      {previa.cartao /* Fase 2 · C */}
    </>
  );
}

function Documentos({ p, detalhe }: { p: Processo; detalhe: DetalheProcesso }) {
  const ws = useWorkspace();
  const idDoc = useStore(ws.store, (e) => e.documento[p.id] ?? null);
  const docs = detalhe.documentos;
  if (!docs.length) return <Vazio icone="documento" titulo="Processo sem documentos" />;
  return (
    <div class={`sm-painel-corpo${idDoc ? ' sm-docs-recolhidos' : ''}`}>
      <ListaDocumentos p={p} docs={docs} idDoc={idDoc} cheia={!idDoc} />
      {idDoc && <Leitor idProcesso={p.id} documentos={docs} idDoc={idDoc} />}
    </div>
  );
}

function ProcessoNoSei({ p, pequeno, primario }: { p: Processo; pequeno?: boolean; primario?: boolean }) {
  const ws = useWorkspace();
  const link = ws.fonte.linkProcesso(p);
  if (!link) return null;
  return <AbrirNoSei link={link} pequeno={pequeno} primario={primario} />;
}

/**
 * Estados da árvore que não são a lista de documentos: sigiloso, carregando e erro. `null` quando a árvore está pronta.
 */
function estadoDaArvore(p: Processo, r: Remoto<DetalheProcesso> | undefined, recarregar: () => void): ComponentChildren | null {
  if (p.sigiloso)
    return (
      <Vazio icone="cadeado" titulo="Processo sigiloso" acoes={<ProcessoNoSei p={p} primario />}>
        O SEI Pro Max não abre processos sigilosos no painel: a interface original aplica as regras de credencial de acesso.
      </Vazio>
    );
  if (!r || (r.estado === 'carregando' && !r.dados))
    return (
      <div style={{ padding: '12px 16px', display: 'grid', gap: '14px' }} aria-busy="true" aria-label="Carregando documentos">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <Esqueleto largura={16} altura={16} />
            <Esqueleto largura={`${45 + ((i * 13) % 40)}%`} altura={12} />
          </div>
        ))}
      </div>
    );
  if (r.estado === 'erro')
    return (
      <div style={{ padding: '16px' }}>
        <Alerta
          tom="perigo"
          acoes={
            <>
              <Botao pequeno onClick={recarregar}>
                Tentar de novo
              </Botao>
              <ProcessoNoSei p={p} pequeno />
            </>
          }
        >
          {r.erro}
        </Alerta>
      </div>
    );
  return null;
}

function Tramitacoes({ p }: { p: Processo }) {
  const ws = useWorkspace();
  const r = useStore(ws.store, (e) => e.andamentos[p.id]);
  useEffect(() => {
    ws.carregarAndamentos(p.id);
  }, [p.id]);
  if (!r || r.estado === 'carregando')
    return (
      <div style={{ padding: '16px 20px', display: 'grid', gap: '18px' }} aria-busy="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} style={{ display: 'grid', gap: '6px' }}>
            <Esqueleto largura="40%" altura={10} />
            <Esqueleto largura="85%" altura={12} />
          </div>
        ))}
      </div>
    );
  if (r.estado === 'erro')
    return (
      <div style={{ padding: '16px' }}>
        <Alerta tom="perigo" acoes={<Botao pequeno onClick={() => ws.carregarAndamentos(p.id, true)}>Tentar de novo</Botao>}>
          {r.erro}
        </Alerta>
      </div>
    );
  const itens = r.dados?.itens ?? [];
  // Região rolável sem nada focável dentro: o tabIndex deixa rolar pelo teclado (setas, PgDn).
  return (
    <div class="sm-rolagem" style={{ flex: 1 }} tabIndex={0} role="region" aria-label="Tramitações do processo">
      <div class="sm-fraco" style={{ padding: '12px 20px 0', fontSize: '12px' }}>
        Histórico resumido do SEI: {plural(itens.length, 'andamento', 'andamentos')}
        {r.dados && r.dados.total > itens.length ? ` de ${numero(r.dados.total)}` : ''}, do mais recente ao mais antigo.
      </div>
      <ol class="sm-linha-tempo">
        {itens.map((a, i) => (
          <li key={i} class={a.aberto ? 'aberto' : ''}>
            <div class="quando">
              <span class="sm-mono">{a.data}</span>
              <span title={a.unidadeNome}>{a.unidade}</span>
              {a.usuario && <span title={a.usuarioNome}>· {a.usuario}</span>}
              {a.aberto && <Selo tom="acento">aberto na unidade</Selo>}
            </div>
            <div class="desc">{a.descricao}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Lista de textos (assuntos, interessados) ou traço quando vazia. */
function ListaTextos({ itens, rotulo }: { itens: string[]; rotulo: string }) {
  if (!itens.length) return <span class="sm-fraco">Nenhum</span>;
  return (
    <ul class="sm-lista-dados" aria-label={rotulo}>
      {itens.map((t, i) => (
        <li key={`${i}-${t}`}>{t}</li>
      ))}
    </ul>
  );
}

/**
 * "Dados do processo" (Consultar/Alterar Processo do SEI, só leitura). Pede os dados ao ser exibido: só aparece na aba
 * Detalhes ou na tela cheia, que o usuário abre de propósito. Processo sigiloso não é pedido nem exibido.
 */
function DadosDoProcesso({ p, detalhe }: { p: Processo; detalhe?: DetalheProcesso }) {
  const ws = useWorkspace();
  const r = useStore(ws.store, (e) => e.dados[p.id]);
  useEffect(() => {
    if (!p.sigiloso) ws.carregarDados(p.id);
  }, [p.id]);
  const sigiloso = p.sigiloso || r?.codigo === 'SEI_SIGILOSO';
  const d = sigiloso ? undefined : r?.dados;
  const carregando = !sigiloso && !d && (!r || r.estado === 'carregando');
  const nivel = nivelDe(p, detalhe, d);
  const tardio = (largura: string) => <Esqueleto largura={largura} altura={12} estilo={{ margin: '3px 0' }} />;
  return (
    <section class="sm-dados" aria-label="Dados do processo" aria-busy={carregando ? 'true' : undefined}>
      <h3>Dados do processo</h3>
      {sigiloso ? (
        <Alerta tom="aviso" icone="cadeado" acoes={<ProcessoNoSei p={p} pequeno />}>
          Processo sigiloso: o SEI Pro Max não lê os dados de processos sigilosos. Consulte-os na interface original, que aplica as regras de credencial de acesso.
        </Alerta>
      ) : (
        r?.estado === 'erro' && (
          <Alerta
            tom="perigo"
            acoes={
              <>
                <Botao pequeno onClick={() => ws.carregarDados(p.id, true)}>
                  Tentar de novo
                </Botao>
                <ProcessoNoSei p={p} pequeno />
              </>
            }
          >
            Não foi possível ler os dados do processo. {r.erro}
          </Alerta>
        )
      )}
      <dl class="sm-ficha-tecnica">
        <dt>Processo</dt>
        <dd class="sm-mono">{p.protocolo}</dd>
        <dt>Tipo</dt>
        <dd>{d?.tipo || p.tipo || detalhe?.tipo || '—'}</dd>
        {!sigiloso && (
          <>
            <dt>Especificação</dt>
            <dd>{(d ? d.especificacao : p.especificacao) || '—'}</dd>
          </>
        )}
        <dt>Nível de acesso</dt>
        <dd>
          {nivel ? ROTULO_NIVEL[nivel.nivel] : carregando ? tardio('30%') : '—'}
          {nivel?.hipotese && <span class="sm-fraco"> · {nivel.hipotese}</span>}
        </dd>
        {!sigiloso && (carregando || d) && (
          <>
            <dt>Autuação</dt>
            <dd>{d ? d.autuacao || '—' : tardio('40%')}</dd>
            <dt>Assuntos</dt>
            <dd>{d ? <ListaTextos itens={d.assuntos} rotulo="Assuntos" /> : tardio('85%')}</dd>
          </>
        )}
        {!sigiloso && (d || carregando || p.interessados) && (
          <>
            <dt>Interessados</dt>
            <dd>{d ? <ListaTextos itens={d.interessados} rotulo="Interessados" /> : p.interessados || tardio('70%')}</dd>
          </>
        )}
      </dl>
      {d && (d.observacoes || d.observacoesOutras.length > 0) && (
        <div class="sm-observacoes">
          {d.observacoes && (
            <div>
              <h4>Observações desta unidade</h4>
              <p class="sm-observacao">{d.observacoes}</p>
            </div>
          )}
          {d.observacoesOutras.length > 0 && (
            <div>
              <h4>Observações de outras unidades</h4>
              <ul class="sm-lista-dados">
                {d.observacoesOutras.map((o, i) => (
                  <li key={`${i}-${o.unidade}`}>
                    <strong>{o.unidade}:</strong> {o.observacao}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {d && (
        <p class="sm-fraco sm-nota">
          {d.editavel
            ? 'Processo aberto nesta unidade: estes dados podem ser alterados na interface original (Consultar/Alterar Processo).'
            : 'O processo não está aberto nesta unidade: o SEI só permite consultar estes dados.'}
        </p>
      )}
    </section>
  );
}

function Detalhes({ p, detalhe }: { p: Processo; detalhe?: DetalheProcesso }) {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  const pr = prazoDe(p, ctx);
  return (
    <div class="sm-rolagem" style={{ flex: 1 }}>
      <DadosDoProcesso p={p} detalhe={detalhe} />
      <NotaLocalProcesso key={p.id} p={p} /> {/* Fase 2 · B */}
      <section class="sm-secao">
        <h3>Na unidade</h3>
        <dl class="sm-ficha-tecnica sm-ficha-secao">
          <dt>Na caixa</dt>
          <dd>{ws.store.get().foraDaCaixa.has(p.id) ? 'Não (fora da caixa da unidade)' : p.grupo === 'gerados' ? 'Gerado na unidade' : 'Recebido na unidade'}</dd>
          <dt>Responsável</dt>
          <dd>{p.atribuicao ? `${p.atribuicao.nome}${p.atribuicao.nome !== p.atribuicao.sigla ? ` (${p.atribuicao.sigla})` : ''}` : 'Sem atribuição'}</dd>
          {pr && (
            <>
              <dt>Prazo</dt>
              <dd>
                <Selo tom={pr.tom}>{pr.texto}</Selo>
                <span class="sm-fraco" style={{ fontSize: '12px' }}>{pr.dica}</span>
              </dd>
            </>
          )}
          {p.retornos.length > 0 && (
            <>
              <dt>Retorno programado</dt>
              <dd>{p.retornos.map((r) => r.descricao).join('; ')}</dd>
            </>
          )}
          {p.acompanhamentoEspecial && (
            <>
              <dt>Acompanhamento especial</dt>
              <dd>{p.acompanhamentoGrupo || 'Sim'}</dd>
              {observacaoDoAcompanhamento(p) && (
                <>
                  <dt>Observação do acompanhamento</dt>
                  <dd>{observacaoDoAcompanhamento(p)}</dd>
                </>
              )}
            </>
          )}
          {p.prioridade && (
            <>
              <dt>Prioridade</dt>
              <dd>{p.prioridade}</dd>
            </>
          )}
        </dl>
      </section>
      {p.anotacao && (
        <section class="sm-secao">
          <h3>Anotação da unidade</h3>
          <div class={`sm-anotacao${p.anotacao.prioridade ? ' prioridade' : ''}`}>{p.anotacao.texto}</div>
          <div class="sm-fraco" style={{ fontSize: '12px', marginTop: '6px' }}>
            {p.anotacao.prioridade ? 'Prioritária · ' : ''}
            {p.anotacao.autor}
          </div>
        </section>
      )}
      {(p.marcadores.length > 0 || (detalhe?.marcadores.length ?? 0) > 0) && (
        <section class="sm-secao">
          <h3>Marcadores</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {p.marcadores.length
              ? p.marcadores.map((m) => <Marcador key={m.nome} nome={m.nome} cor={m.cor} dica={m.texto ? `${m.nome}: ${m.texto}` : m.nome} />)
              : detalhe!.marcadores.map((m) => <Selo key={m} icone="etiqueta">{m}</Selo>)}
          </div>
          {p.marcadores.some((m) => m.texto) && (
            <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '12px' }} class="sm-suave">
              {p.marcadores.filter((m) => m.texto).map((m) => (
                <li key={m.nome}>
                  <strong>{m.nome}:</strong> {m.texto}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {detalhe && detalhe.relacionados.length > 0 && (
        <section class="sm-secao">
          <h3>Processos relacionados</h3>
          <ul class="sm-lista-simples" style={{ margin: '0 -20px' }}>
            {detalhe.relacionados.map((r) => (
              <li key={r.protocolo}>
                <button type="button" onClick={() => void ws.localizar(r.protocolo)} title="Abrir no painel (pesquisa rápida do SEI)">
                  <I n="vinculo" t={14} />
                  <span class="sm-mono" style={{ fontSize: '12px' }}>{r.protocolo}</span>
                  <span class="sm-trunca sm-suave" style={{ flex: 1 }}>{r.descricao || r.tipo}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {detalhe && detalhe.acoesDisponiveis.length > 0 && (
        <section class="sm-secao">
          <h3>Botões que o SEI oferece neste processo</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {detalhe.acoesDisponiveis.slice(0, 40).map((a) => (
              <Selo key={a}>{a}</Selo>
            ))}
          </div>
          <p class="sm-fraco" style={{ fontSize: '12px', margin: '8px 0 0' }}>
            {acoesDoProcesso(p, detalhe).length
              ? 'As ações do botão “Ações” (anotação, atribuição, marcador, andamento, envio…) mostram uma prévia antes de gravar. As demais ações de escrita são feitas na interface original (“Abrir no SEI”).'
              : 'Neste processo, as ações de escrita são feitas na interface original (botão “Abrir no SEI”).'}
          </p>
        </section>
      )}
    </div>
  );
}

const ABAS_ARVORE: readonly AbaPainel[] = ['documentos', 'tramitacoes'];

/** Tela cheia: árvore (documentos ou tramitações) | leitor | dados do processo. */
function TelaCheia({ p, r, dadosVisiveis }: { p: Processo; r?: Remoto<DetalheProcesso>; dadosVisiveis: boolean }) {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ aba: e.abaPainel === 'tramitacoes' ? ('tramitacoes' as const) : ('documentos' as const), idDoc: e.documento[p.id] ?? null }));
  const docs = r?.dados?.documentos;
  const estado = estadoDaArvore(p, r, () => ws.recarregarDetalhe(p.id));
  let arvore;
  if (s.aba === 'tramitacoes' && !p.sigiloso) arvore = <Tramitacoes p={p} />;
  else if (estado) arvore = estado;
  else if (!docs?.length) arvore = <Vazio icone="documento" titulo="Processo sem documentos" />;
  else arvore = <ListaDocumentos p={p} docs={docs} idDoc={s.idDoc} cheia />;

  let leitor;
  if (p.sigiloso) leitor = null;
  else if (s.idDoc && docs?.some((d) => d.id === s.idDoc)) leitor = <Leitor idProcesso={p.id} documentos={docs} idDoc={s.idDoc} />;
  else
    leitor = (
      <Vazio
        icone="documento"
        titulo="Nenhum documento aberto"
        acoes={
          docs?.length ? (
            <Botao icone="documento" onClick={() => ws.documentoVizinho(1)}>
              Abrir o primeiro documento
            </Botao>
          ) : undefined
        }
      >
        <DicaDocumentos /> {/* Fase 2 · A */}
      </Vazio>
    );

  const rotulos: Record<string, string> = { documentos: 'Documentos', tramitacoes: 'Tramitações' };
  return (
    <div class={`sm-tc${dadosVisiveis ? ' com-dados' : ''}`}>
      <section class="sm-tc-arvore" aria-label="Árvore do processo">
        <div
          class="sm-abas"
          role="tablist"
          aria-label="Árvore do processo"
          onKeyDown={(e) => teclasDeAbas(e, ABAS_ARVORE, s.aba, 'sm-tc-aba-', (a) => ws.definirAbaPainel(a))}
        >
          {ABAS_ARVORE.map((a) => (
            <button
              key={a}
              id={`sm-tc-aba-${a}`}
              type="button"
              role="tab"
              class="sm-aba"
              aria-selected={s.aba === a}
              aria-controls="sm-tc-arvore-conteudo"
              tabIndex={s.aba === a ? 0 : -1}
              onClick={() => ws.definirAbaPainel(a)}
            >
              {rotulos[a]}
              {a === 'documentos' && docs && <span class="n">{docs.length}</span>}
            </button>
          ))}
        </div>
        <div id="sm-tc-arvore-conteudo" role="tabpanel" aria-labelledby={`sm-tc-aba-${s.aba}`} class="sm-painel-corpo">
          {arvore}
        </div>
      </section>
      <div class="sm-tc-leitor">{leitor}</div>
      {dadosVisiveis && (
        <aside id="sm-tc-dados" class="sm-tc-dados" aria-label="Dados do processo">
          <Detalhes p={p} detalhe={r?.dados} />
        </aside>
      )}
    </div>
  );
}

const telaLarga = () => typeof matchMedia !== 'function' || matchMedia(`(min-width: ${LARGURA_COLUNA_DADOS + 1}px)`).matches;

export function Painel() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({
    aberto: e.aberto,
    aba: e.abaPainel,
    largura: e.prefs.larguraPainel,
    telaCheia: e.leitorMaximizado,
    porId: e.porId,
    detalhes: e.detalhes,
  }));
  // Na tela cheia, os dados ficam numa coluna em tela larga; em tela estreita, numa gaveta que começa fechada.
  const [dadosVisiveis, setDadosVisiveis] = useState(telaLarga);
  const raiz = useRef<HTMLElement>(null);
  const ultimoFoco = useRef<HTMLElement | null>(null);
  const focoAntes = useRef<HTMLElement | null>(null);
  const telaCheiaAntes = useRef(s.telaCheia);
  const p = s.aberto ? s.porId.get(s.aberto) : undefined;

  // Guarda o último elemento focado: ao entrar na tela cheia a lista fica `inert` e o foco se perde.
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const dono = el.getRootNode() as ShadowRoot | Document;
    const ouvir = (e: Event) => {
      ultimoFoco.current = e.target as HTMLElement;
    };
    dono.addEventListener('focusin', ouvir);
    return () => dono.removeEventListener('focusin', ouvir);
  }, [!!p]);

  // Foco ao entrar e sair da tela cheia.
  useEffect(() => {
    if (telaCheiaAntes.current === s.telaCheia) return;
    telaCheiaAntes.current = s.telaCheia;
    const el = raiz.current;
    if (!el) return;
    const ativo = (el.getRootNode() as ShadowRoot | Document).activeElement as HTMLElement | null;
    if (s.telaCheia) {
      setDadosVisiveis(telaLarga());
      const antes = ultimoFoco.current;
      focoAntes.current = antes && antes.isConnected && !el.contains(antes) ? antes : null;
      if (!ativo || !el.contains(ativo)) el.querySelector<HTMLElement>('.sm-painel-cab h2')?.focus();
    } else {
      const volta = focoAntes.current;
      focoAntes.current = null;
      if (volta?.isConnected) volta.focus();
      else if (!ativo || !el.contains(ativo)) el.querySelector<HTMLElement>('[data-tela-cheia]')?.focus();
    }
  }, [s.telaCheia]);

  // Fase 2 · B: "Nota local do processo" (paleta) na tela cheia abre a gaveta dos dados, onde fica a nota.
  const focarNota = useStore(ws.store, (e) => e.focarNota);
  useEffect(() => {
    if (focarNota && s.telaCheia) setDadosVisiveis(true);
  }, [focarNota]);

  const r = s.aberto ? s.detalhes[s.aberto] : undefined;
  const nDocs = r?.dados?.documentos.length;
  const abas: Array<{ id: AbaPainel; rotulo: string; n?: number }> = useMemo(
    () => [
      { id: 'documentos', rotulo: 'Documentos', ...(nDocs !== undefined ? { n: nDocs } : {}) },
      { id: 'tramitacoes', rotulo: 'Tramitações' },
      { id: 'detalhes', rotulo: 'Detalhes' },
    ],
    [nDocs],
  );
  if (!p) return null;
  const cabecalho = <Cabecalho p={p} detalhe={r?.dados} dadosVisiveis={dadosVisiveis} alternarDados={() => setDadosVisiveis((v) => !v)} />;

  if (s.telaCheia) {
    return (
      <aside ref={raiz} class="sm-painel tela-cheia" aria-label={`Processo ${p.protocolo} em tela cheia`}>
        <AbasProcessos />
        {cabecalho}
        <TelaCheia p={p} r={r} dadosVisiveis={dadosVisiveis} />
      </aside>
    );
  }

  let corpo;
  if (s.aba === 'detalhes') corpo = <Detalhes p={p} detalhe={r?.dados} />;
  else if (s.aba === 'tramitacoes' && !p.sigiloso) corpo = <Tramitacoes p={p} />;
  else corpo = estadoDaArvore(p, r, () => ws.recarregarDetalhe(p.id)) ?? <Documentos p={p} detalhe={r!.dados!} />;

  return (
    <aside ref={raiz} class="sm-painel" style={{ width: s.largura }} aria-label={`Processo ${p.protocolo}`}>
      <AbasProcessos />
      {cabecalho}
      <div class="sm-abas" role="tablist" aria-label="Seções do processo" onKeyDown={(e) => teclasDeAbas(e, abas.map((a) => a.id), s.aba, 'sm-aba-', (a) => ws.definirAbaPainel(a))}>
        {abas.map((a) => (
          <button
            key={a.id}
            id={`sm-aba-${a.id}`}
            type="button"
            role="tab"
            class="sm-aba"
            aria-selected={s.aba === a.id}
            aria-controls="sm-painel-conteudo"
            tabIndex={s.aba === a.id ? 0 : -1}
            onClick={() => ws.definirAbaPainel(a.id)}
          >
            {a.rotulo}
            {a.n !== undefined && <span class="n">{a.n}</span>}
          </button>
        ))}
      </div>
      <div id="sm-painel-conteudo" role="tabpanel" aria-labelledby={`sm-aba-${s.aba}`} class="sm-painel-corpo">
        {corpo}
      </div>
    </aside>
  );
}
