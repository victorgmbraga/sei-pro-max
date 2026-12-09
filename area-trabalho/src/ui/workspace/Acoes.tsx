/**
 * Ações do processo (Entrega 2): o menu "Ações" do cabeçalho e o diálogo de cada ação.
 *
 * Regra central: NADA é gravado sem o usuário ver a prévia "antes → depois" que o próprio SEI calculou e clicar em
 * "Confirmar e gravar no SEI". Por isso:
 * - o botão do formulário é "Revisar" (só pede a prévia; nada é enviado);
 * - "Confirmar" só existe na fase `revisar` com mudanças, nunca recebe foco automático, não tem atalho e fica
 *   desabilitado por um instante depois que a prévia aparece (o segundo clique de um duplo clique em "Revisar" não grava);
 * - durante a gravação, nada se cancela: Esc, "Fechar" e o véu não fazem nada.
 * O que o usuário escreve fica só no estado do componente (memória); não vai para preferências nem para o console.
 */
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { acaoDeImpacto, efeitoNaLinha, ROTULO_ACAO, type AcaoProcesso, type ListaOpcoesAcao, type OpcaoAcao, type TipoAcao } from '../../dominio/acoes';
import type { DetalheProcesso } from '../../dominio/detalhe';
import type { Processo } from '../../dominio/processos';
import { useStore } from '../../estado/store';
import type { EstadoAcao, Remoto } from '../../estado/workspace';
import { Alerta, Botao, BotaoIcone, Carregando, Marcador } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import {
  ACOES_DE_REGISTRO,
  acoesDoProcesso,
  avisoDeImpacto,
  avisoDoFormulario,
  grupoAtual,
  LIMITE,
  listaDaAcao,
  MANTER_GRUPO,
  montarAcao,
  opcaoDoMarcador,
  usuarioAtual,
  valoresDaAcao,
  type ValoresAcao,
} from '../formularioAcao';
import { I, type Icone } from '../icones';
import { FormularioIncluirDocumento } from './IncluirDocumento'; // Entrega 3 · B
// Entrega 3 · C
import { aplicarPreenchimento, descreverPreenchimento, type PreenchimentoAcao } from '../preenchimentoAcao';
import { CandidatasUnidade, trocarSigla } from './CandidatasUnidade';

export const ICONE_ACAO: Record<TipoAcao, Icone> = {
  anotacao: 'nota',
  andamento: 'historico',
  atribuir: 'usuario',
  acompanhamento: 'olho',
  marcador: 'etiqueta',
  enviar: 'enviados',
  concluir: 'ok',
  reabrir: 'recarregar',
  incluirDocumento: 'documentoMais', // Entrega 3 · B
};

/** Tempo em que "Confirmar" fica desabilitado depois que a prévia aparece (o segundo clique de um duplo clique). */
const CARENCIA_CONFIRMAR_MS = 450;

// ---------------------------------------------------------------------------------------------------------------------
// Contexto: quem abre o diálogo (menu do cabeçalho, paleta de comandos, atalho).

export interface DialogoAberto {
  tipo: TipoAcao;
  id: string;
  /** Para onde o foco volta ao fechar. */
  origem: HTMLElement | null;
  // Entrega 3 · C
  /** Valores iniciais (quadro). Só escolhem campos do formulário: nada é gravado sem prévia e confirmação. */
  inicial?: PreenchimentoAcao;
}

export interface ControleAcoes {
  /** `inicial` (Entrega 3 · C): abre o formulário já preenchido. */
  abrir(tipo: TipoAcao, id: string, origem?: HTMLElement | null, inicial?: PreenchimentoAcao): void;
}

export const ContextoAcoes = createContext<ControleAcoes | null>(null);

export function useAcoes(): ControleAcoes {
  const c = useContext(ContextoAcoes);
  if (!c) throw new Error('Ações fora do contexto');
  return c;
}

// ---------------------------------------------------------------------------------------------------------------------
// Menu "Ações" do cabeçalho do processo.

/** Botão "Ações" com as ações que o SEI oferece neste processo. Sigiloso ou sem ações: nada. Atalho: A. */
export function MenuAcoes({ p, detalhe }: { p: Processo; detalhe?: DetalheProcesso }) {
  const acoes = useAcoes();
  const tipos = acoesDoProcesso(p, detalhe);
  const [aberto, setAberto] = useState(false);
  const ancora = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => {
      if (!e.composedPath().includes(ancora.current!)) setAberto(false);
    };
    const raiz = ancora.current?.getRootNode() as Document | ShadowRoot;
    raiz.addEventListener('mousedown', fora as EventListener, true);
    lista.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => raiz.removeEventListener('mousedown', fora as EventListener, true);
  }, [aberto]);
  if (!tipos.length) return null;
  const fechar = () => {
    setAberto(false);
    botao.current?.focus();
  };
  const teclas = (e: KeyboardEvent) => {
    const itens = [...(lista.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = itens.indexOf(e.target as HTMLElement);
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowDown') itens[(i + 1) % itens.length]?.focus();
    else if (e.key === 'ArrowUp') itens[(i - 1 + itens.length) % itens.length]?.focus();
    else if (e.key === 'Home') itens[0]?.focus();
    else if (e.key === 'End') itens[itens.length - 1]?.focus();
    else if (e.key === 'Tab') return setAberto(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  let registro = false;
  return (
    <div class="sm-menu-ancora" ref={ancora}>
      <button
        type="button"
        ref={botao}
        class="sm-botao pequeno"
        data-menu-acoes=""
        aria-haspopup="menu"
        aria-expanded={aberto}
        title="Ações no processo, com prévia antes de gravar (A)"
        onClick={() => setAberto(!aberto)}
      >
        <I n="caneta" t={14} />
        Ações
        <I n="baixo" t={12} />
      </button>
      {aberto && (
        <div class="sm-menu esquerda" role="menu" aria-label={`Ações no processo ${p.protocolo}`} ref={lista} onKeyDown={teclas}>
          {tipos.map((t) => {
            const separar = !registro && ACOES_DE_REGISTRO.has(t) && t !== tipos[0];
            if (ACOES_DE_REGISTRO.has(t)) registro = true;
            return [
              separar ? <div key={`sep-${t}`} role="separator" class="sm-menu-sep" /> : null,
              <button
                type="button"
                key={t}
                role="menuitem"
                onClick={() => {
                  setAberto(false);
                  acoes.abrir(t, p.id, botao.current);
                }}
              >
                <span class="marca">
                  <I n={ICONE_ACAO[t]} t={14} />
                </span>
                <span class="sm-trunca">{ROTULO_ACAO[t]}…</span>
              </button>,
            ];
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Diálogo.

const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focaveis(caixa: HTMLElement): HTMLElement[] {
  return [...caixa.querySelectorAll<HTMLElement>(FOCAVEIS)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0);
}

/** Texto vazio na prévia: o campo não tinha (antes) ou deixa de ter (depois) valor. */
function Valor({ texto }: { texto: string }) {
  return texto ? <span class="valor">{texto}</span> : <span class="sm-fraco">(vazio)</span>;
}

function TabelaMudancas({ mudancas, legenda }: { mudancas: ReadonlyArray<{ campo: string; antes: string; depois: string }>; legenda: string }) {
  return (
    <table class="sm-tabela-simples sm-previa">
      <caption>{legenda}</caption>
      <thead>
        <tr>
          <th scope="col">Campo</th>
          <th scope="col">Antes</th>
          <th scope="col">Depois</th>
        </tr>
      </thead>
      <tbody>
        {mudancas.map((m, i) => (
          <tr key={`${i}-${m.campo}`}>
            <th scope="row">{m.campo}</th>
            <td class="antes">
              <Valor texto={m.antes} />
            </td>
            <td class="depois">
              <Valor texto={m.depois} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Contador de caracteres de um campo com limite. */
export function Contador({ n, max }: { n: number; max: number }) {
  return (
    <span class={`sm-contador${n > max ? ' excedido' : ''}`} aria-live={n > max * 0.9 ? 'polite' : 'off'}>
      {n}/{max}
    </span>
  );
}

export function Campo({ rotulo, id, ajuda, children, contador }: { rotulo: string; id: string; ajuda?: ComponentChildren; children: ComponentChildren; contador?: ComponentChildren }) {
  return (
    <div class="sm-campo-form">
      <div class="cab">
        <label for={id}>{rotulo}</label>
        {contador}
      </div>
      {children}
      {ajuda && (
        <p class="ajuda" id={`${id}-ajuda`}>
          {ajuda}
        </p>
      )}
    </div>
  );
}

export function Opcoes({ r, aoTentar, nome }: { r: Remoto<OpcaoAcao[]> | undefined; aoTentar: () => void; nome: string }) {
  if (!r || r.estado === 'carregando') return <Carregando texto={`Carregando ${nome} da unidade…`} t={14} />;
  if (r.estado === 'erro')
    return (
      <Alerta tom="perigo" acoes={<Botao pequeno onClick={aoTentar}>Tentar de novo</Botao>}>
        Não foi possível ler {nome}. {r.erro}
      </Alerta>
    );
  return null;
}

type Mudar = <K extends keyof ValoresAcao>(campo: K, valor: ValoresAcao[K]) => void;

/** Retorno programado (enviar) ou reabertura programada (concluir): não programar, numa data ou em N dias. */
function Programar({ v, mudar, rotulo }: { v: ValoresAcao; mudar: Mudar; rotulo: string }) {
  return (
    <fieldset class="sm-grupo-form">
      <legend>{rotulo}</legend>
      <div class="sm-opcoes-linha">
        {(
          [
            ['nao', 'Não programar'],
            ['data', 'Numa data'],
            ['dias', 'Em dias'],
          ] as const
        ).map(([valor, texto]) => (
          <label key={valor}>
            <input type="radio" name="programar" value={valor} checked={v.programar === valor} onChange={() => mudar('programar', valor)} />
            {texto}
          </label>
        ))}
      </div>
      {v.programar === 'data' && (
        <input class="sm-entrada" type="date" name="data" aria-label={`${rotulo}: data`} value={v.data} onInput={(e) => mudar('data', (e.currentTarget as HTMLInputElement).value)} />
      )}
      {v.programar === 'dias' && (
        <input
          class="sm-entrada"
          type="number"
          name="dias"
          min={1}
          max={365}
          inputMode="numeric"
          aria-label={`${rotulo}: número de dias`}
          placeholder="Dias (1 a 365)"
          value={v.dias}
          onInput={(e) => mudar('dias', (e.currentTarget as HTMLInputElement).value)}
        />
      )}
    </fieldset>
  );
}

/** Campos de cada ação. Os textos vão só para o estado do componente. */
function Formulario({
  tipo,
  p,
  v,
  mudar,
  opcoes,
  tentarOpcoes,
  retirarMarcador,
}: {
  tipo: TipoAcao;
  p: Processo;
  v: ValoresAcao;
  mudar: Mudar;
  opcoes: Partial<Record<ListaOpcoesAcao, Remoto<OpcaoAcao[]>>>;
  tentarOpcoes: () => void;
  retirarMarcador: (m: OpcaoAcao) => void;
}) {
  const texto = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value;
  switch (tipo) {
    case 'anotacao':
      return (
        <>
          <Campo rotulo="Anotação da unidade" id="sm-acao-texto" contador={<Contador n={v.texto.trim().length} max={LIMITE.anotacao} />} ajuda="Visível só para esta unidade, na caixa do SEI.">
            <textarea
              id="sm-acao-texto"
              name="texto"
              class="sm-entrada area"
              rows={4}
              maxLength={LIMITE.anotacao}
              disabled={v.remover}
              value={v.texto}
              aria-describedby="sm-acao-texto-ajuda"
              onInput={(e) => mudar('texto', texto(e))}
            />
          </Campo>
          <div class="sm-opcoes-linha">
            <label>
              <input type="checkbox" name="prioridade" checked={v.prioridade} disabled={v.remover} onChange={() => mudar('prioridade', !v.prioridade)} />
              Prioridade
            </label>
            {p.anotacao && (
              <label>
                <input type="checkbox" name="remover" checked={v.remover} onChange={() => mudar('remover', !v.remover)} />
                Remover anotação
              </label>
            )}
          </div>
        </>
      );
    case 'andamento':
      return (
        <Campo
          rotulo="Texto do andamento (obrigatório)"
          id="sm-acao-texto"
          contador={<Contador n={v.texto.trim().length} max={LIMITE.andamento} />}
          ajuda="Fica no histórico do processo, visível para as unidades por onde ele passar."
        >
          <textarea
            id="sm-acao-texto"
            name="texto"
            class="sm-entrada area"
            rows={5}
            maxLength={LIMITE.andamento}
            required
            aria-required="true"
            value={v.texto}
            aria-describedby="sm-acao-texto-ajuda"
            onInput={(e) => mudar('texto', texto(e))}
          />
        </Campo>
      );
    case 'atribuir': {
      const r = opcoes.usuarios;
      return (
        <>
          <p class="sm-suave sm-hoje">
            Hoje: {p.atribuicao ? `atribuído a ${p.atribuicao.nome || p.atribuicao.sigla} (${p.atribuicao.sigla})` : 'sem atribuição'}.
          </p>
          <Opcoes r={r} aoTentar={tentarOpcoes} nome="as pessoas" />
          {r?.estado === 'pronto' && (
            <Campo rotulo="Atribuir a" id="sm-acao-usuario">
              <select id="sm-acao-usuario" name="usuario" class="sm-entrada" value={v.usuarioId} disabled={v.remover} onChange={(e) => mudar('usuarioId', texto(e))}>
                <option value="">Escolha a pessoa…</option>
                {(r.dados ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          {p.atribuicao && (
            <label class="sm-opcoes-linha">
              <input type="checkbox" name="remover" checked={v.remover} onChange={() => mudar('remover', !v.remover)} />
              Remover atribuição
            </label>
          )}
        </>
      );
    }
    case 'marcador': {
      const r = opcoes.marcadores;
      const lista = r?.dados ?? [];
      return (
        <>
          <Opcoes r={r} aoTentar={tentarOpcoes} nome="os marcadores" />
          {p.marcadores.length > 0 && (
            <fieldset class="sm-grupo-form">
              <legend>Marcadores atuais</legend>
              <ul class="sm-marcadores-atuais">
                {p.marcadores.map((m) => {
                  const op = opcaoDoMarcador(m.nome, lista);
                  return (
                    <li key={m.nome}>
                      <Marcador nome={m.nome} cor={m.cor} />
                      {m.texto && <span class="sm-suave sm-trunca">{m.texto}</span>}
                      <Botao
                        pequeno
                        variante="fantasma"
                        icone="fechar"
                        disabled={!op}
                        aria-label={`Retirar o marcador ${m.nome}`}
                        title={op ? 'Revisar a retirada (nada é gravado antes da confirmação)' : 'Aguarde a lista de marcadores da unidade'}
                        onClick={() => op && retirarMarcador(op)}
                      >
                        Retirar
                      </Botao>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}
          {r?.estado === 'pronto' && (
            <fieldset class="sm-grupo-form">
              <legend>Adicionar ou mudar o texto</legend>
              <Campo rotulo="Marcador" id="sm-acao-marcador">
                <select
                  id="sm-acao-marcador"
                  name="marcador"
                  class="sm-entrada"
                  value={v.marcadorId}
                  onChange={(e) => {
                    const id = texto(e);
                    mudar('marcadorId', id);
                    const op = lista.find((m) => m.id === id);
                    const atual = op && p.marcadores.find((m) => opcaoDoMarcador(m.nome, [op]));
                    mudar('marcadorTexto', atual?.texto ?? '');
                  }}
                >
                  <option value="">Escolha o marcador…</option>
                  {lista.map((m) => (
                    <option key={m.id} value={m.id} data-cor={m.cor || undefined}>
                      {m.nome}
                    </option>
                  ))}
                </select>
                <MarcadorEscolhido op={lista.find((m) => m.id === v.marcadorId)} />{/* Entrega 3 · C */}
              </Campo>
              <Campo rotulo="Texto do marcador (opcional)" id="sm-acao-marcador-texto" contador={<Contador n={v.marcadorTexto.trim().length} max={LIMITE.marcador} />}>
                <input
                  id="sm-acao-marcador-texto"
                  name="marcadorTexto"
                  class="sm-entrada"
                  type="text"
                  maxLength={LIMITE.marcador}
                  value={v.marcadorTexto}
                  onInput={(e) => mudar('marcadorTexto', texto(e))}
                />
              </Campo>
            </fieldset>
          )}
        </>
      );
    }
    case 'acompanhamento': {
      const r = opcoes.grupos_acompanhamento;
      return (
        <>
          <p class="sm-suave sm-hoje">
            Hoje: {p.acompanhamentoEspecial ? `no acompanhamento especial${p.acompanhamentoGrupo ? ` (grupo ${p.acompanhamentoGrupo})` : ''}` : 'fora do acompanhamento especial'}.
          </p>
          <Opcoes r={r} aoTentar={tentarOpcoes} nome="os grupos" />
          {r?.estado === 'pronto' && (
            <Campo rotulo="Grupo" id="sm-acao-grupo">
              <select id="sm-acao-grupo" name="grupo" class="sm-entrada" value={v.grupoId} onChange={(e) => mudar('grupoId', texto(e))}>
                {p.acompanhamentoEspecial && <option value={MANTER_GRUPO}>Manter o grupo atual</option>}
                <option value="">Sem grupo</option>
                {(r.dados ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </Campo>
          )}
          <Campo
            rotulo="Observação (opcional)"
            id="sm-acao-observacao"
            contador={<Contador n={v.observacao.trim().length} max={LIMITE.observacao} />}
            ajuda="Em branco, a observação atual (se houver) continua como está."
          >
            <textarea
              id="sm-acao-observacao"
              name="observacao"
              class="sm-entrada area"
              rows={3}
              maxLength={LIMITE.observacao}
              value={v.observacao}
              aria-describedby="sm-acao-observacao-ajuda"
              onInput={(e) => mudar('observacao', texto(e))}
            />
          </Campo>
        </>
      );
    }
    case 'enviar':
      return (
        <>
          <Campo rotulo="Unidades de destino (siglas)" id="sm-acao-unidades" ajuda="Siglas completas, separadas por vírgula. Sigla incompleta ou que corresponde a mais de uma unidade é recusada na prévia, com as opções.">
            <input
              id="sm-acao-unidades"
              name="unidades"
              class="sm-entrada"
              type="text"
              autoComplete="off"
              spellcheck={false}
              placeholder="Ex.: DEMO-GAB, DEMO-AJU"
              value={v.unidades}
              aria-describedby="sm-acao-unidades-ajuda"
              onInput={(e) => mudar('unidades', texto(e))}
            />
          </Campo>
          <div class="sm-opcoes-coluna">
            <label>
              <input type="checkbox" name="manterAberto" checked={v.manterAberto} onChange={() => mudar('manterAberto', !v.manterAberto)} />
              Manter aberto nesta unidade
            </label>
            <label>
              <input type="checkbox" name="removerAnotacao" checked={v.removerAnotacao} onChange={() => mudar('removerAnotacao', !v.removerAnotacao)} />
              Remover anotação
            </label>
            <label>
              <input type="checkbox" name="enviarEmail" checked={v.enviarEmail} onChange={() => mudar('enviarEmail', !v.enviarEmail)} />
              Enviar e-mail de notificação às unidades
            </label>
          </div>
          <Programar v={v} mudar={mudar} rotulo="Retorno programado" />
        </>
      );
    case 'concluir':
      return <Programar v={v} mudar={mudar} rotulo="Reabertura programada" />;
    case 'reabrir':
      return <p class="sm-suave">O processo volta a ficar aberto nesta unidade e reaparece na caixa.</p>;
    // Entrega 3 · B
    case 'incluirDocumento':
      return <FormularioIncluirDocumento p={p} v={v.documento} mudar={(d) => mudar('documento', d)} opcoes={opcoes} />;
  }
}

/** Fase visível do diálogo: o formulário (sem ação em curso) ou a fase da ação deste diálogo. */
type Fase = 'formulario' | EstadoAcao['fase'];

export function DialogoAcao({ dialogo, aoFechar }: { dialogo: DialogoAberto; aoFechar: (raiz: ShadowRoot | Document) => void }) {
  const ws = useWorkspace();
  const { tipo, id } = dialogo;
  const s = useStore(ws.store, (e) => ({ p: e.porId.get(id), acao: e.acao, opcoes: e.opcoesAcao, demo: e.contexto.demo }));
  const p = s.p;
  const acao = s.acao && s.acao.id === id && s.acao.acao.tipo === tipo ? s.acao : null;
  const fase: Fase = acao ? acao.fase : 'formulario';
  const [v, setV] = useState<ValoresAcao>(() => (p ? valoresDaAcao(tipo, p) : ({} as ValoresAcao)));
  // Entrega 3 · C: preenchimento do quadro (aplicado quando a lista de apoio chega) e troca de sigla pelas candidatas.
  const inicial = dialogo.inicial;
  const [preenchido, setPreenchido] = useState<'pendente' | 'ok' | 'sem-opcao'>(inicial ? 'pendente' : 'ok');
  const [siglaTrocada, setSiglaTrocada] = useState<string | null>(null);
  const [erroForm, setErroForm] = useState<{ erro: string; campo: string } | null>(null);
  const [nErros, setNErros] = useState(0);
  const caixa = useRef<HTMLDivElement>(null);
  const [armado, setArmado] = useState(false);
  const lista = listaDaAcao(tipo);
  const tituloId = `sm-acao-titulo`;

  const mudar: Mudar = (campo, valor) => {
    setErroForm(null);
    setV((x) => ({ ...x, [campo]: valor }));
  };

  // Lista de apoio, ao abrir o diálogo.
  useEffect(() => {
    if (lista) ws.carregarOpcoesAcao(lista, id);
  }, [lista, id]);

  // Atribuir e acompanhamento: pré-seleciona o que a linha já mostra, quando a lista chega.
  const dadosLista = lista ? s.opcoes[lista]?.dados : undefined;
  useEffect(() => {
    if (!p) return;
    // Entrega 3 · C: aberto já preenchido (quadro): o preenchimento vale no lugar da pré-seleção, uma vez. "Remover a
    // atribuição" não depende da lista: vale já, mesmo se a lista de usuários não chegar.
    if (inicial) {
      if (preenchido !== 'pendente') return;
      const r = aplicarPreenchimento(inicial, v, p, dadosLista);
      if (r.pendente) return;
      if (r.achou) setV(r.valores);
      setPreenchido(r.achou ? 'ok' : 'sem-opcao');
      return;
    }
    if (!dadosLista) return;
    if (tipo === 'atribuir' && !v.usuarioId) {
      const u = usuarioAtual(p, dadosLista);
      if (u) setV((x) => ({ ...x, usuarioId: u.id }));
    }
    if (tipo === 'acompanhamento' && v.grupoId === MANTER_GRUPO) {
      const g = grupoAtual(p, dadosLista);
      if (g) setV((x) => ({ ...x, grupoId: g.id }));
    }
  }, [dadosLista]);

  const raiz = () => (caixa.current?.getRootNode() as ShadowRoot | Document | undefined) ?? document;
  // O processo sumiu (não deveria, com o diálogo aberto): fecha sem gravar.
  useEffect(() => {
    if (!p && fase !== 'gravando') aoFechar(raiz());
  }, [!!p]);

  // Foco: preso no diálogo; ao mudar de fase, vai a um lugar seguro (nunca ao "Confirmar").
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const alvo =
      fase === 'formulario'
        ? focaveis(el.querySelector('form') ?? el)[0]
        : fase === 'revisar'
          ? el.querySelector<HTMLElement>('#sm-acao-previa-titulo')
          : fase === 'feito'
            ? el.querySelector<HTMLElement>('[data-fechar-feito]')
            : fase === 'erro'
              ? el.querySelector<HTMLElement>('[data-foco-erro]')
              : null;
    (alvo ?? el).focus();
  }, [fase]);

  // "Confirmar" só se arma um instante depois de a prévia aparecer.
  useEffect(() => {
    setArmado(false);
    if (fase !== 'revisar') return;
    const t = setTimeout(() => setArmado(true), CARENCIA_CONFIRMAR_MS);
    return () => clearTimeout(t);
  }, [fase]);

  // Erro de validação local: o foco vai ao campo a corrigir (a mensagem é anunciada por `role="alert"`).
  useLayoutEffect(() => {
    if (!nErros || !erroForm) return;
    caixa.current?.querySelector<HTMLElement>(`[name="${erroForm.campo}"]`)?.focus();
  }, [nErros]);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const raiz = el.getRootNode() as ShadowRoot | Document;
    const guardar = (e: Event) => {
      if (!el.contains(e.target as Node)) el.focus();
    };
    raiz.addEventListener('focusin', guardar);
    return () => raiz.removeEventListener('focusin', guardar);
  }, []);

  if (!p) return null;

  const gravando = fase === 'gravando';
  const fechar = () => {
    if (store().acao?.fase === 'gravando') return;
    ws.cancelarAcao();
    aoFechar(raiz());
  };
  function store() {
    return ws.store.get();
  }

  const revisar = (e?: Event) => {
    e?.preventDefault();
    const opcoes = Object.fromEntries(Object.entries(s.opcoes).map(([k, r]) => [k, r?.dados ?? []]));
    const m = montarAcao(tipo, v, opcoes);
    if ('erro' in m) {
      setErroForm(m);
      setNErros((n) => n + 1);
      return;
    }
    setErroForm(null);
    setSiglaTrocada(null); // Entrega 3 · C
    ws.preverAcao(id, m.acao);
  };

  const confirmar = () => {
    if (armado) void ws.confirmarAcao();
  };

  const teclas = (e: KeyboardEvent) => {
    // Diálogo modal: nenhuma tecla daqui aciona os atalhos do workspace (nem chega ao SEI por baixo).
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!gravando) fechar();
      return;
    }
    if (e.key !== 'Tab' || !caixa.current) return;
    const itens = focaveis(caixa.current);
    const raiz = caixa.current.getRootNode() as ShadowRoot | Document;
    const i = itens.indexOf(raiz.activeElement as HTMLElement);
    if (!itens.length) {
      e.preventDefault();
      caixa.current.focus();
    } else if (e.shiftKey && i <= 0) {
      e.preventDefault();
      itens[itens.length - 1]!.focus();
    } else if (!e.shiftKey && (i < 0 || i === itens.length - 1)) {
      e.preventDefault();
      itens[0]!.focus();
    }
  };

  const link = ws.fonte.linkProcesso(p);
  const acaoVista: AcaoProcesso | null = acao?.acao ?? null;
  const impacto = acaoVista && acaoDeImpacto(acaoVista) ? avisoDeImpacto(acaoVista) : null;
  const opcoesTentar = () => lista && ws.carregarOpcoesAcao(lista, id, true);
  const mostrarFormulario = fase === 'formulario' || fase === 'previa' || (fase === 'erro' && acao?.etapaErro === 'previa');
  // Aviso de impacto já no formulário (enviar sem "manter aberto", concluir, andamento).
  const avisoForm = avisoDoFormulario(tipo, v);

  let corpo: ComponentChildren;
  let rodape: ComponentChildren;
  if (mostrarFormulario) {
    corpo = (
      <form id="sm-acao-form" class="sm-form-acao" onSubmit={revisar} noValidate>
        {fase === 'erro' && (
          <div tabIndex={-1} data-foco-erro="" class="sm-foco-alvo">
            <Alerta tom="perigo">
              <strong>Nada foi enviado ao SEI.</strong> {acao?.erro} Corrija abaixo e revise de novo.
            </Alerta>
            {/* Entrega 3 · C: candidatas da sigla ambígua; escolher só troca a sigla no formulário. */}
            {tipo === 'enviar' && acao?.candidatas && (
              <CandidatasUnidade
                c={acao.candidatas}
                aoEscolher={(sigla) => {
                  mudar('unidades', trocarSigla(v.unidades, acao.candidatas!.termo, sigla));
                  setSiglaTrocada(sigla);
                  ws.cancelarAcao();
                }}
              />
            )}
          </div>
        )}
        {/* Entrega 3 · C */}
        {inicial && fase === 'formulario' && (
          <div id="sm-acao-preenchido">
            <Alerta tom={preenchido === 'sem-opcao' ? 'aviso' : 'info'} icone="quadro">
              {preenchido === 'sem-opcao'
                ? `Aberto pelo quadro para ${descreverPreenchimento(inicial)}, mas a opção não está na lista da unidade: escolha abaixo.`
                : `Aberto pelo quadro para ${descreverPreenchimento(inicial)}. Nada é gravado antes de você revisar e confirmar.`}
            </Alerta>
          </div>
        )}
        {siglaTrocada && fase === 'formulario' && (
          <p class="sm-suave" role="status">
            Unidade trocada por {siglaTrocada}. Clique em “Revisar” para ver a prévia de novo.
          </p>
        )}
        <fieldset class="sm-sem-borda" disabled={fase === 'previa'}>
          <Formulario
            tipo={tipo}
            p={p}
            v={v}
            mudar={mudar}
            opcoes={s.opcoes}
            tentarOpcoes={opcoesTentar}
            retirarMarcador={(m) => ws.preverAcao(id, { tipo: 'marcador', marcador: m, remover: true })}
          />
        </fieldset>
        {avisoForm && (
          <Alerta tom="aviso" icone="alerta">
            {avisoForm}
          </Alerta>
        )}
        {erroForm && (
          <p class="sm-erro-form" role="alert">
            {erroForm.erro}
          </p>
        )}
      </form>
    );
    rodape =
      fase === 'previa' ? (
        <>
          <Carregando texto="Consultando o SEI para montar a prévia…" t={14} />
          <Botao onClick={() => ws.cancelarAcao()}>Cancelar</Botao>
        </>
      ) : (
        <>
          <Botao onClick={fechar}>Cancelar</Botao>
          <button type="submit" form="sm-acao-form" class="sm-botao primario">
            <I n="olho" t={15} />
            Revisar
          </button>
        </>
      );
  } else if (fase === 'revisar' && acao?.previa) {
    const pr = acao.previa;
    const temMudanca = pr.mudancas.length > 0;
    corpo = (
      <section class="sm-previa-acao" aria-labelledby="sm-acao-previa-titulo">
        <h3 id="sm-acao-previa-titulo" tabIndex={-1}>
          {temMudanca ? 'Confira antes de gravar' : 'Nada a gravar'}
        </h3>
        <p class="sm-resumo-acao">{pr.resumo}</p>
        {temMudanca && impacto && (
          <Alerta tom="aviso" icone="alerta">
            <strong>Atenção:</strong> {impacto}
          </Alerta>
        )}
        {temMudanca && <TabelaMudancas mudancas={pr.mudancas} legenda="O que muda, segundo o SEI" />}
        <p class="sm-fraco sm-nota-previa">
          {temMudanca ? 'Valores lidos agora do SEI. Nada foi gravado ainda.' : 'O SEI informou que o processo já está assim. Nada será enviado.'}
          {s.demo && ' Demonstração: nenhum SEI real é alterado.'}
        </p>
      </section>
    );
    rodape = temMudanca ? (
      <>
        <Botao onClick={() => ws.cancelarAcao()}>Voltar e editar</Botao>
        <button type="button" class={`sm-botao primario${impacto ? ' perigo' : ''}`} data-confirmar="" disabled={!armado} onClick={confirmar}>
          <I n="salvar" t={15} />
          Confirmar e gravar no SEI
        </button>
      </>
    ) : (
      <>
        <Botao onClick={() => ws.cancelarAcao()}>Voltar e editar</Botao>
        <Botao variante="primario" onClick={fechar}>
          Fechar
        </Botao>
      </>
    );
  } else if (fase === 'gravando') {
    corpo = (
      <div class="sm-gravando" role="status">
        <I n="carregando" t={22} classe="sm-gira" />
        <div>
          <strong>Gravando no SEI…</strong>
          <p class="sm-suave">Aguarde a resposta do SEI. Esta etapa não pode ser cancelada.</p>
        </div>
      </div>
    );
    rodape = null;
  } else if (fase === 'feito' && acao?.resultado) {
    const r = acao.resultado;
    const saiu = acao.acao && !!efeitoNaLinha(p, acao.acao, { login: '' }).saiDaCaixa;
    corpo = (
      <div class="sm-feito">
        <Alerta tom="ok" icone="ok">
          {r.resumo}
        </Alerta>
        {r.mudancas.length > 0 && <TabelaMudancas mudancas={r.mudancas} legenda="O que foi gravado" />}
        {saiu && <p class="sm-suave">O processo saiu da caixa desta unidade. A aba dele no painel continua aberta para consulta.</p>}
        {/* Entrega 3 · B */}
        {tipo === 'incluirDocumento' && (
          <p class="sm-suave">
            O documento aparece na aba Documentos do painel. O texto se escreve no editor do SEI{link ? ': abra o processo no SEI e escolha o documento na árvore.' : '.'}
            {s.demo && ' Demonstração: não há editor; o documento fica só nesta página.'}
          </p>
        )}
      </div>
    );
    rodape = (
      <>
        {/* Entrega 3 · B: a edição do texto continua no SEI (pelo link do processo que o SEI entregou). */}
        {tipo === 'incluirDocumento' && link && (
          <Botao icone="externo" onClick={() => ws.sairParaOriginal(link)}>
            Abrir no SEI para editar
          </Botao>
        )}
        <Botao variante="primario" data-fechar-feito="" onClick={fechar}>
          Fechar
        </Botao>
      </>
    );
  } else if (acao?.nadaGravado) {
    // Entrega 3 · B: erro de gravação em que o adaptador sabe que nada foi gravado (ex.: antes do POST do cadastro).
    corpo = (
      <div tabIndex={-1} data-foco-erro="" class="sm-foco-alvo">
        <Alerta tom="perigo">
          <strong>Nada foi gravado no SEI.</strong> {acao.erro} Volte ao formulário, corrija e revise de novo.
        </Alerta>
      </div>
    );
    rodape = (
      <>
        <Botao onClick={() => ws.cancelarAcao()}>Voltar ao formulário</Botao>
        <Botao variante="primario" onClick={fechar}>
          Fechar
        </Botao>
      </>
    );
  } else {
    // Erro na gravação: o SEI pode ter gravado. Conferir antes de tentar de novo.
    corpo = (
      <div tabIndex={-1} data-foco-erro="" class="sm-foco-alvo">
        <Alerta tom="perigo">
          <strong>Não deu para confirmar a gravação.</strong> {acao?.erro}{' '}
          {/* Entrega 3 · B */}
          {tipo === 'incluirDocumento'
            ? 'O documento pode ter sido criado mesmo assim: confira a árvore do processo no SEI antes de tentar de novo, para não criar dois.'
            : 'O SEI pode ter gravado mesmo assim: confira o processo no SEI antes de tentar de novo.'}
        </Alerta>
        {/* Entrega 3 · B: incluir documento não tem "estado atual" a comparar: a prévia sempre diria "Vai criar". */}
        {tipo !== 'incluirDocumento' && (
          <p class="sm-suave sm-nota-previa">Ao revisar de novo, a prévia mostra o estado atual: se a ação já foi gravada, ela dirá que não há nada a alterar.</p>
        )}
      </div>
    );
    rodape = (
      <>
        {link && (
          <Botao icone="externo" onClick={() => ws.sairParaOriginal(link)}>
            Abrir no SEI
          </Botao>
        )}
        <Botao onClick={() => ws.cancelarAcao()}>Voltar ao formulário</Botao>
        <Botao variante="primario" onClick={fechar}>
          Fechar
        </Botao>
      </>
    );
  }

  return (
    <div class="sm-veu sm-veu-acao">
      <div
        ref={caixa}
        class="sm-dialogo sm-dialogo-acao"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        aria-describedby={inicial ? 'sm-acao-preenchido' : undefined}
        aria-busy={gravando || fase === 'previa' ? 'true' : undefined}
        tabIndex={-1}
        data-fase={fase}
        onKeyDown={teclas}
      >
        <div class="sm-dialogo-cab">
          <div class="titulos">
            <h2 id={tituloId}>
              <I n={ICONE_ACAO[tipo]} t={17} />
              {ROTULO_ACAO[tipo]}
            </h2>
            <span class="sm-mono sm-suave">{p.protocolo}</span>
          </div>
          {!gravando && <BotaoIcone icone="fechar" rotulo="Fechar (Esc)" onClick={fechar} />}
        </div>
        <div class="sm-dialogo-corpo">{corpo}</div>
        {rodape && <footer class="sm-dialogo-rodape">{rodape}</footer>}
      </div>
    </div>
  );
}

/** Estado do diálogo de ação na raiz do workspace (o diálogo vive acima do painel e da paleta). */
export function useDialogoAcao(): [DialogoAberto | null, ControleAcoes, (raiz: ShadowRoot | Document) => void] {
  const ws = useWorkspace();
  const [dialogo, setDialogo] = useState<DialogoAberto | null>(null);
  const controle = useMemo<ControleAcoes>(
    () => ({
      abrir(tipo, id, origem, inicial) {
        const a = ws.store.get().acao;
        if (a?.fase === 'gravando') {
          ws.avisar('Aguarde: outra ação está sendo gravada no SEI.', 'info');
          return;
        }
        // Começa do formulário: uma prévia, resultado ou erro antigo não vale para este diálogo.
        if (a) ws.cancelarAcao();
        setDialogo({ tipo, id, origem: origem ?? null, ...(inicial ? { inicial } : {}) }); // inicial: Entrega 3 · C
      },
    }),
    [ws],
  );
  const fechar = (raiz: ShadowRoot | Document) => {
    const origem = dialogo?.origem;
    setDialogo(null);
    requestAnimationFrame(() => {
      if (origem?.isConnected && !origem.closest('[inert]')) origem.focus();
      // Origem que sumiu (a paleta, ou o menu de um processo que saiu da tela): o botão "Ações" do painel, ou o título.
      else (raiz.querySelector<HTMLElement>('[data-menu-acoes]') ?? raiz.querySelector<HTMLElement>('.sm-painel-cab h2'))?.focus();
    });
  };
  return [dialogo, controle, fechar];
}

// Entrega 3 · C
/** Cor do marcador escolhido no seletor (a opção nativa não mostra a cor do ícone do SEI). */
function MarcadorEscolhido({ op }: { op: OpcaoAcao | undefined }) {
  if (!op) return null;
  return (
    <p class="sm-marcador-escolhido" data-cor={op.cor || undefined}>
      <Marcador nome={op.nome} cor={op.cor ?? ''} dica={op.cor ? `${op.nome} (cor: ${op.cor.replace(/_/g, ' ')})` : op.nome} />
    </p>
  );
}
