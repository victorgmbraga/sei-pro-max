/**
 * Lista de processos virtualizada, em dois modos: tabela (colunas configuráveis e ordenáveis) e lista compacta.
 *
 * Acessibilidade: o contêiner é focável e usa `aria-activedescendant` (a linha em foco), o padrão que funciona com
 * virtualização (só as linhas visíveis existem). Setas/j/k movem o foco SEM abrir o processo; Enter (ou clique)
 * abre — abrir registra a visualização no SEI, então nunca acontece só por mover o foco.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { LinhaLista } from '../../dominio/consulta';
import { diasNaCaixa, diasParado, rotuloIdade, type CampoOrdem, type Processo } from '../../dominio/processos';
import { dicaDoAcompanhamento, observacaoDoAcompanhamento } from '../../dominio/externos';
import { COLUNAS_TABELA } from '../../persistencia/preferencias';
import { useStore } from '../../estado/store';
import { Marcador, Selo } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { prazoDe, responsavelDe } from '../formato';
import { I } from '../icones';
import { colunasQueCabem, LARGURAS, type ColunaLista } from '../colunas';
import { useVirtual } from '../virtual';
import { EstrelaFavorito, IndicadorNota } from './Locais'; // Fase 2 · B
import { DICA_CAIXA, MarcaNovo } from './Novidades'; // Fase 2 · C

function useLargura(ref: { current: HTMLElement | null }): number {
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    obs?.observe(el);
    return () => obs?.disconnect();
  }, [ref.current]);
  return largura;
}

const ORDEM_DA_COLUNA: Partial<Record<ColunaLista | 'processo', CampoOrdem>> = {
  processo: 'protocolo',
  tipo: 'tipo',
  responsavel: 'responsavel',
  marcadores: 'marcador',
  prazo: 'prazo',
  movimentacao: 'parado',
  sinais: 'novo',
  caixa: 'caixa', // Fase 2 · C
};

const idLinha = (id: string) => `sm-p-${id}`;

function lerAltura(el: HTMLElement | null, variavel: string, padrao: number): number {
  if (!el) return padrao;
  const v = parseFloat(getComputedStyle(el).getPropertyValue(variavel));
  return Number.isFinite(v) && v > 0 ? v : padrao;
}

function Sinais({ p, fora }: { p: Processo; fora: boolean }) {
  return (
    <>
      <IndicadorNota id={p.id} /> {/* Fase 2 · B */}
      {p.documentoNovo && (
        <span title={p.documentoNovoDica || 'Documento novo desde a última visita da unidade'} style={{ color: 'var(--sm-acento)', display: 'inline-flex' }}>
          <I n="arquivo" t={14} rotulo="Documento novo" />
        </span>
      )}
      {p.retornos.length > 0 && (
        <span title={p.retornos.map((r) => r.descricao).join('\n')} style={{ color: p.retornos.some((r) => r.atrasado) ? 'var(--sm-perigo)' : 'var(--sm-texto-fraco)', display: 'inline-flex' }}>
          <I n="voltar" t={14} rotulo="Retorno programado" />
        </span>
      )}
      {p.acompanhamentoEspecial && (
        <span title={dicaDoAcompanhamento(p)} style={{ color: 'var(--sm-texto-fraco)', display: 'inline-flex' }}>
          <I n="olho" t={14} rotulo="Acompanhamento especial" />
        </span>
      )}
      {fora && <Selo dica="Não está na caixa da unidade">fora da caixa</Selo>}
    </>
  );
}

function Celula({ coluna, p, ctx, nota, destaque }: { coluna: ColunaLista; p: Processo; ctx: ReturnType<typeof useDerivados>['ctx']; nota?: boolean; destaque?: boolean }) {
  const ws = useWorkspace();
  const fora = useStore(ws.store, (e) => e.foraDaCaixa.has(p.id));
  switch (coluna) {
    case 'acompanhamento': {
      const obs = observacaoDoAcompanhamento(p);
      return (
        <div role="gridcell" title={dicaDoAcompanhamento(p)}>
          <span class="destaque acompanhamento sm-trunca">
            {[p.acompanhamentoGrupo, obs].filter(Boolean).join(' · ') || <span class="sm-fraco">Sem grupo</span>}
          </span>
        </div>
      );
    }
    case 'tipo':
      return (
        <div role="gridcell" title={p.tipo}>
          <span class="sm-trunca sm-suave">{p.tipo || <span class="sm-fraco">—</span>}</span>
        </div>
      );
    case 'especificacao':
      return (
        <div role="gridcell" title={p.sigiloso ? 'Sigiloso' : p.especificacao}>
          {nota && <IndicadorNota id={p.id} /> /* Fase 2 · B */}
          <span class={`sm-trunca${destaque ? ' destaque' : ''}`}>{p.sigiloso ? <em>Sigiloso</em> : p.especificacao || '—'}</span>
        </div>
      );
    case 'responsavel':
      return (
        <div role="gridcell" title={p.atribuicao?.nome}>
          <span class="sm-trunca">{responsavelDe(p) || <span class="sm-fraco">—</span>}</span>
        </div>
      );
    case 'marcadores':
      return (
        <div role="gridcell">
          {p.marcadores.slice(0, 1).map((m) => (
            <Marcador key={m.nome} nome={m.nome} cor={m.cor} dica={m.texto ? `${m.nome}: ${m.texto}` : m.nome} />
          ))}
          {p.marcadores.length > 1 && (
            <span class="sm-fraco" title={p.marcadores.slice(1).map((m) => m.nome).join(', ')}>
              +{p.marcadores.length - 1}
            </span>
          )}
        </div>
      );
    case 'prazo': {
      const pr = prazoDe(p, ctx);
      return <div role="gridcell">{pr && <Selo tom={pr.tom} dica={pr.dica}>{pr.texto}</Selo>}</div>;
    }
    case 'movimentacao': {
      const dias = diasParado(p, ctx);
      return (
        <div role="gridcell" title={p.ultimaMov ? `Última movimentação: ${p.ultimaMov.split('-').reverse().join('/')}` : 'O SEI só informa a última movimentação na visão detalhada do Controle de Processos.'}>
          {dias === null ? <span class="sm-fraco">—</span> : <span class="sm-suave">{dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}</span>}
        </div>
      );
    }
    case 'anotacao':
      return (
        <div role="gridcell" title={p.anotacao ? `${p.anotacao.texto}\n— ${p.anotacao.autor}` : undefined}>
          {p.anotacao && (
            <>
              <span style={{ color: p.anotacao.prioridade ? 'var(--sm-aviso)' : 'var(--sm-texto-fraco)', display: 'inline-flex' }}>
                <I n="nota" t={13} />
              </span>
              <span class="sm-trunca sm-suave">{p.anotacao.texto}</span>
            </>
          )}
        </div>
      );
    case 'sinais':
      return (
        <div role="gridcell">
          <Sinais p={p} fora={fora} />
        </div>
      );
    // Fase 2 · C
    case 'caixa': {
      const dias = diasNaCaixa(p, ctx);
      return (
        <div role="gridcell" title={DICA_CAIXA}>
          {dias === null ? <span class="sm-fraco">—</span> : <span class="sm-suave">{rotuloIdade(dias)}</span>}
        </div>
      );
    }
  }
}

interface PropsLinha {
  p: Processo;
  topo: number;
  indice: number;
  colunas: ColunaLista[];
  grade: string;
  selecionada: boolean;
  focada: boolean;
  aberta: boolean;
  linhas: readonly LinhaLista[];
}

function cliqueNaLinha(ws: ReturnType<typeof useWorkspace>, p: Processo, linhas: readonly LinhaLista[], e: MouseEvent) {
  if (e.shiftKey) ws.selecionar(p.id, { intervalo: true }, linhas);
  else if (e.ctrlKey || e.metaKey) ws.selecionar(p.id, { alternar: true }, linhas);
  else ws.abrir(p.id);
}

function LinhaTabela({ p, topo, indice, colunas, grade, selecionada, focada, aberta, linhas }: PropsLinha) {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  // Fase 2 · B: o indicador de nota local fica nos Sinais; sem essa coluna, no começo da Especificação; sem as duas,
  // junto do número (que então pode encurtar).
  const ondeNota = colunas.includes('sinais') ? 'sinais' : colunas.includes('especificacao') ? 'especificacao' : 'processo';
  // Mesma hierarquia da lista compacta: o acompanhamento (só naquela visão), depois a especificação; sem as duas, o número.
  const ondeDestaque = colunas.includes('acompanhamento') ? 'acompanhamento' : colunas.includes('especificacao') ? 'especificacao' : 'processo';
  return (
    <div
      id={idLinha(p.id)}
      role="row"
      aria-rowindex={indice + 2}
      aria-selected={selecionada}
      class={`sm-linha${p.naoVisualizado ? ' nao-visto' : ''}${focada ? ' focada' : ''}${aberta ? ' aberta' : ''}`}
      style={{ top: topo, gridTemplateColumns: grade }}
      onClick={(e) => cliqueNaLinha(ws, p, linhas, e)}
    >
      <div role="gridcell" class="chk" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" tabIndex={-1} checked={selecionada} aria-label={`Selecionar ${p.protocolo}`} onClick={(e) => ws.selecionar(p.id, { alternar: true, intervalo: e.shiftKey }, linhas)} />
      </div>
      <div role="gridcell">
        {p.naoVisualizado && <span class="ponto-novo" title="Não visualizado" />}
        <span class={`protocolo${ondeDestaque === 'processo' ? ' destaque' : ''}`} title={p.protocolo}>
          {p.protocolo}
        </span>
        <EstrelaFavorito id={p.id} /> {/* Fase 2 · B */}
        {ondeNota === 'processo' && <IndicadorNota id={p.id} />}
        <MarcaNovo p={p} /> {/* Fase 2 · C */}
        {p.sigiloso && <I n="cadeado" t={12} rotulo="Sigiloso" />}
        {p.urgente && (
          <span style={{ color: 'var(--sm-perigo)', display: 'inline-flex' }}>
            <I n="raio" t={12} rotulo="Urgente" />
          </span>
        )}
      </div>
      {colunas.map((c) => (
        <Celula key={c} coluna={c} p={p} ctx={ctx} nota={c === ondeNota} destaque={c === ondeDestaque} />
      ))}
    </div>
  );
}

/**
 * Item da lista compacta. Em destaque vai o que identifica o assunto: a especificação (sem ela, o tipo) ou, no
 * Acompanhamento especial, o grupo e a observação. Número e tipo ficam na segunda linha.
 */
function ItemCompacto({ p, topo, selecionada, focada, aberta, linhas }: PropsLinha) {
  const ws = useWorkspace();
  const acompanhamento = useStore(ws.store, (e) => e.visao === 'monitorados');
  const especificacao = p.sigiloso ? 'Sigiloso' : p.especificacao;
  const assunto = especificacao || p.tipo || '—';
  const grupoEObservacao = [p.acompanhamentoGrupo, observacaoDoAcompanhamento(p)].filter(Boolean).join(' · ');
  const { ctx } = useDerivados();
  const fora = useStore(ws.store, (e) => e.foraDaCaixa.has(p.id));
  const pr = prazoDe(p, ctx);
  return (
    <div
      id={idLinha(p.id)}
      role="option"
      aria-selected={selecionada}
      class={`sm-item${p.naoVisualizado ? ' nao-visto' : ''}${focada ? ' focada' : ''}${aberta ? ' aberta' : ''}`}
      style={{ top: topo }}
      onClick={(e) => cliqueNaLinha(ws, p, linhas, e)}
    >
      {/* Marca só para o mouse, sem ser controle: a lista é multisseleção e o item já diz se está selecionado
          (aria-selected; tecla X). Uma caixa de seleção dentro de "option" o leitor de tela não anuncia direito. */}
      <span class={`sm-item-marca${selecionada ? ' marcada' : ''}`} aria-hidden="true" title={`Selecionar ${p.protocolo}`} onClick={(e) => { e.stopPropagation(); ws.selecionar(p.id, { alternar: true, intervalo: e.shiftKey }, linhas); }}>
        {selecionada && <I n="ok" t={11} />}
      </span>
      <div class="conteudo">
        <div class="l1">
          {p.naoVisualizado && <span class="sm-ponto" title="Não visualizado" />}
          {acompanhamento ? (
            <span class="destaque acompanhamento sm-trunca" title={dicaDoAcompanhamento(p)}>{grupoEObservacao || <span class="sm-fraco">Sem grupo</span>}</span>
          ) : (
            <span class="destaque sm-trunca" title={assunto}>{assunto}</span>
          )}
          <EstrelaFavorito id={p.id} /> {/* Fase 2 · B */}
          <MarcaNovo p={p} /> {/* Fase 2 · C */}
          {p.sigiloso && <I n="cadeado" t={12} rotulo="Sigiloso" />}
        </div>
        <div class="l2">
          {acompanhamento && <span class="assunto sm-trunca" title={assunto}>{assunto}</span>}
          <span class="protocolo">{p.protocolo}</span>
          {/* Sem especificação, o tipo já está no lugar dela. */}
          {especificacao && <span class="tipo sm-trunca" title={p.tipo}>{p.tipo}</span>}
          {p.marcadores.slice(0, 1).map((m) => (
            <Marcador key={m.nome} nome={m.nome} cor={m.cor} />
          ))}
        </div>
      </div>
      <div class="lado">
        {pr ? <Selo tom={pr.tom} dica={pr.dica}>{pr.texto}</Selo> : <span class="sm-fraco" style={{ fontSize: '11px' }}>{responsavelDe(p)}</span>}
        <span style={{ display: 'inline-flex', gap: '4px' }}>
          <Sinais p={p} fora={fora} />
        </span>
      </div>
    </div>
  );
}

function CabecalhoGrupo({ l, topo }: { l: Extract<LinhaLista, { tipo: 'grupo' }>; topo: number }) {
  const ws = useWorkspace();
  return (
    <button type="button" class={`sm-grupo-cab${l.grupo.tom && l.grupo.tom !== 'neutro' ? ` ${l.grupo.tom}` : ''}`} style={{ top: topo }} aria-expanded={!l.recolhido} onClick={() => ws.alternarGrupo(l.grupo.chave)}>
      <I n={l.recolhido ? 'direita' : 'baixo'} t={14} />
      <span class="sm-trunca">{l.grupo.rotulo}</span>
      <span class="n">{l.grupo.itens.length}</span>
    </button>
  );
}

export function Lista() {
  const ws = useWorkspace();
  const { consulta } = useDerivados();
  const s = useStore(ws.store, (e) => ({
    modo: e.prefs.modoLista,
    colunas: e.prefs.colunas,
    visao: e.visao,
    densidade: e.prefs.densidade,
    ordem: e.ordem,
    selecao: e.selecao,
    foco: e.foco,
    aberto: e.aberto,
  }));
  const ref = useRef<HTMLDivElement>(null);
  const tabela = s.modo === 'tabela';
  const linhas = consulta.linhas;
  const altura = useMemo(() => lerAltura(ref.current, tabela ? '--sm-linha' : '--sm-linha-compacta-lista', tabela ? (s.densidade === 'compacta' ? 30 : 38) : s.densidade === 'compacta' ? 44 : 52), [tabela, s.densidade, ref.current]);
  const cab = tabela ? 32 : 0;
  const janela = useVirtual(ref, linhas.length, altura, cab);
  const largura = useLargura(ref);
  // O Acompanhamento especial mostra antes de tudo o grupo e a observação (coluna só desta visão).
  const escolhidas: ColunaLista[] = [...(s.visao === 'monitorados' ? (['acompanhamento'] as const) : []), ...COLUNAS_TABELA.map((c) => c.id).filter((c) => s.colunas.includes(c))];
  const colunas = colunasQueCabem(escolhidas, largura);
  const grade = `36px minmax(240px, 0.9fr) ${colunas.map((c) => LARGURAS[c]).join(' ')}`;
  const indiceFoco = s.foco ? linhas.findIndex((l) => l.tipo === 'processo' && l.processo.id === s.foco) : -1;

  useEffect(() => {
    if (indiceFoco >= 0) janela.mostrar(indiceFoco);
  }, [indiceFoco]);

  const idsVisiveis = useMemo(() => consulta.filtrados.map((p) => p.id), [consulta.filtrados]);
  const todosMarcados = idsVisiveis.length > 0 && idsVisiveis.every((id) => s.selecao.has(id));

  const teclas = (e: KeyboardEvent) => {
    const passo = e.key === 'PageDown' ? 10 : e.key === 'PageUp' ? -10 : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (passo) {
      e.preventDefault();
      e.stopPropagation();
      ws.moverFoco(passo, linhas);
      if (e.shiftKey) {
        const f = ws.store.get().foco;
        if (f) ws.selecionar(f, { intervalo: true }, linhas);
      }
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      ws.moverFoco(e.key === 'Home' ? -linhas.length : linhas.length, linhas);
    } else if (e.key === 'Enter' && s.foco) {
      e.preventDefault();
      e.stopPropagation();
      ws.abrir(s.foco);
    } else if (e.key === ' ' && s.foco) {
      e.preventDefault();
      e.stopPropagation();
      ws.selecionar(s.foco, { alternar: true }, linhas);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      e.stopPropagation();
      ws.selecionarTodos(idsVisiveis);
    }
  };

  const desenhadas: JSX.Element[] = [];
  for (let i = janela.inicio; i < janela.fim; i += 1) {
    const l = linhas[i]!;
    const topo = cab + i * altura;
    if (l.tipo === 'grupo') {
      desenhadas.push(<CabecalhoGrupo key={`g:${l.grupo.chave}`} l={l} topo={topo} />);
      continue;
    }
    const props: PropsLinha = {
      p: l.processo,
      topo,
      indice: i,
      colunas,
      grade,
      selecionada: s.selecao.has(l.processo.id),
      focada: s.foco === l.processo.id,
      aberta: s.aberto === l.processo.id,
      linhas,
    };
    desenhadas.push(tabela ? <LinhaTabela key={l.processo.id} {...props} /> : <ItemCompacto key={l.processo.id} {...props} />);
  }

  const ariaSort = (c: ColunaLista | 'processo'): 'ascending' | 'descending' | 'none' => {
    const campo = ORDEM_DA_COLUNA[c];
    const crit = s.ordem.find((o) => o.campo === campo);
    return crit ? (crit.decrescente ? 'descending' : 'ascending') : 'none';
  };
  const cabecalho = (c: ColunaLista | 'processo', rotulo: string) => {
    const campo = ORDEM_DA_COLUNA[c];
    const sort = ariaSort(c);
    return (
      <div role="columnheader" aria-sort={sort} key={c}>
        {campo ? (
          <button type="button" title="Ordenar (Shift+clique soma critérios)" onClick={(e) => ws.ordenarPor(campo, e.shiftKey)}>
            {rotulo}
            {sort !== 'none' && <I n={sort === 'ascending' ? 'setaCima' : 'setaBaixo'} t={12} />}
          </button>
        ) : (
          rotulo
        )}
      </div>
    );
  };

  return (
    <div
      ref={ref}
      class="sm-lista"
      tabIndex={0}
      role={tabela ? 'grid' : 'listbox'}
      aria-label="Processos"
      aria-multiselectable="true"
      aria-rowcount={tabela ? linhas.length + 1 : undefined}
      aria-activedescendant={s.foco && indiceFoco >= 0 ? idLinha(s.foco) : undefined}
      onKeyDown={teclas}
      onFocus={() => {
        if (!ws.store.get().foco) ws.moverFoco(1, linhas);
      }}
    >
      <div class={tabela ? 'sm-tabela' : ''} style={{ height: janela.alturaTotal, position: 'relative' }}>
        {tabela && (
          <div class="cab" role="row" aria-rowindex={1} style={{ gridTemplateColumns: grade }}>
            <div role="columnheader" class="chk">
              <input type="checkbox" checked={todosMarcados} aria-label="Selecionar todos os processos filtrados" onClick={() => ws.selecionarTodos(idsVisiveis)} />
            </div>
            {cabecalho('processo', 'Processo')}
            {colunas.map((c) => cabecalho(c, c === 'acompanhamento' ? 'Acompanhamento' : COLUNAS_TABELA.find((x) => x.id === c)!.rotulo))}
          </div>
        )}
        {desenhadas}
      </div>
    </div>
  );
}
