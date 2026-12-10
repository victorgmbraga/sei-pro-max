/**
 * Quadro (Kanban) por marcador, responsável, tipo ou prazo.
 *
 * Entrega 3 · C: mover um cartão para outra coluna (arrastar, ou o menu "Mover para…" pelo teclado) NÃO grava: só
 * abre o diálogo da ação já preenchido (Marcador: adicionar o da coluna; Atribuir: o responsável da coluna, ou remover
 * em "Sem responsável"), que segue o fluxo normal de prévia e confirmação. Colunas por tipo ou prazo não aceitam
 * soltar. Processo sigiloso não se move. Ver `MoverQuadro.tsx` e `arrastarQuadro.ts`.
 */
import { useMemo, useRef, useState } from 'preact/hooks';
import { agrupar } from '../../dominio/processos';
import type { ColunasQuadro } from '../../persistencia/preferencias';
import { useStore } from '../../estado/store';
import { Botao, Marcador, MenuEscolha, Selo } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, prazoDe, responsavelDe } from '../formato';
import { EstrelaFavorito, IndicadorNota } from './Locais'; // Fase 2 · B
import { MarcaNovo } from './Novidades'; // Fase 2 · C
import { acaoAoMover, acaoDaColuna, motivoSemMover, quadroAceitaMover } from './arrastarQuadro'; // Entrega 3 · C
import { MenuMover, useMoverNoQuadro, type ColunaDestino } from './MoverQuadro'; // Entrega 3 · C
import { LIMITE, limiteInicialPorColuna } from './limitesQuadro';

/** Tipo de dado do arrasto: só marca que é um cartão daqui (sem número nem texto do processo). */
const TIPO_ARRASTO = 'application/x-sei-pro-max-cartao';

const ROTULOS: Record<ColunasQuadro, string> = { marcador: 'Marcador', responsavel: 'Responsável', tipo: 'Tipo', prazo: 'Prazo' };

export function Quadro() {
  const ws = useWorkspace();
  const { consulta, ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ colunas: e.prefs.colunasQuadro, aberto: e.aberto }));
  const [mais, setMais] = useState<Record<string, number>>({});
  const grupos = useMemo(() => agrupar(consulta.filtrados, s.colunas, ctx), [consulta.filtrados, s.colunas, ctx]);
  const inicial = limiteInicialPorColuna(grupos.length);
  // Entrega 3 · C: arrastar e "Mover para…".
  const pedir = useMoverNoQuadro();
  const aceita = quadroAceitaMover(s.colunas);
  const [arrasto, setArrasto] = useState<{ id: string; origem: string } | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [menuDe, setMenuDe] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const cartao = (id: string) => raiz.current?.querySelector<HTMLElement>(`[data-cartao="${CSS.escape(id)}"]`) ?? null;
  const destinosDe = (origem: string): ColunaDestino[] =>
    grupos.flatMap((g) => {
      const pre = acaoAoMover(s.colunas, origem, g.chave);
      return pre ? [{ chave: g.chave, rotulo: g.rotulo, pre }] : [];
    });
  const soltar = (destino: string) => {
    const a = arrasto;
    setArrasto(null);
    setSobre(null);
    if (!a) return;
    const p = ws.store.get().porId.get(a.id);
    const pre = acaoAoMover(s.colunas, a.origem, destino);
    if (p && pre) pedir(p, pre, cartao(a.id));
  };
  return (
    <>
      <div style={{ padding: '8px 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }} class="sm-suave">
        <MenuEscolha
          rotulo={`Colunas: ${ROTULOS[s.colunas]}`}
          icone="quadro"
          titulo="Colunas do quadro"
          esquerda
          valor={s.colunas}
          opcoes={(Object.keys(ROTULOS) as ColunasQuadro[]).map((c) => ({ valor: c, rotulo: ROTULOS[c] }))}
          aoEscolher={(c) => ws.mudarPrefs({ colunasQuadro: c })}
        />
        {/* Entrega 3 · C */}
        <span style={{ fontSize: '12px' }} id="sm-quadro-dica">
          {aceita
            ? 'Arraste um cartão (ou use “Mover para…”) para abrir a ação já preenchida. Nada é gravado sem a sua confirmação.'
            : `Colunas por ${ROTULOS[s.colunas].toLowerCase()}: arrastar não muda nada. Para mover, use colunas por marcador ou responsável.`}
        </span>
      </div>
      <div class="sm-quadro" role="list" aria-label="Quadro de processos" ref={raiz}>
        {grupos.map((g) => {
          const limite = mais[g.chave] ?? inicial;
          // Entrega 3 · C: durante o arrasto, a coluna diz se aceita o cartão.
          const aceitaAqui = !!arrasto && arrasto.origem !== g.chave && !!acaoDaColuna(s.colunas, g.chave);
          const recusa = !!arrasto && arrasto.origem !== g.chave && !aceitaAqui;
          return (
            <div
              class={`sm-coluna${aceitaAqui ? ' aceita-soltar' : ''}${recusa ? ' recusa-soltar' : ''}${aceitaAqui && sobre === g.chave ? ' sobre' : ''}`}
              role="listitem"
              key={g.chave}
              aria-label={`${g.rotulo}: ${g.itens.length} processos`}
              title={recusa ? motivoSemMover(s.colunas, g.chave) : undefined}
              onDragOver={(e) => {
                if (!arrasto) return;
                if (!aceitaAqui) {
                  if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
                  return;
                }
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
                if (sobre !== g.chave) setSobre(g.chave);
              }}
              onDragLeave={(e) => {
                if (sobre === g.chave && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setSobre(null);
              }}
              onDrop={(e) => {
                if (!aceitaAqui) return;
                e.preventDefault();
                soltar(g.chave);
              }}
            >
              <div class="sm-coluna-cab">
                <span class="sm-trunca" title={g.rotulo} style={{ color: g.tom === 'perigo' ? 'var(--sm-perigo)' : g.tom === 'aviso' ? 'var(--sm-aviso)' : undefined }}>
                  {g.rotulo}
                </span>
                {recusa && <span class="sm-nao-aceita">não aceita</span>}
                <span class="n">{numero(g.itens.length)}</span>
              </div>
              <div class="cartoes">
                {g.itens.slice(0, limite).map((p) => {
                  const pr = prazoDe(p, ctx);
                  // Entrega 3 · C: sigiloso não arrasta nem tem "Mover para…".
                  const movel = !p.sigiloso;
                  return (
                    <div class={`sm-cartao-envolto${arrasto?.id === p.id ? ' arrastando' : ''}`} key={p.id}>
                    <button
                      type="button"
                      class={`sm-cartao${s.aberto === p.id ? ' aberta' : ''}`}
                      data-cartao={p.id}
                      draggable={movel}
                      title={p.sigiloso ? 'Processo sigiloso: não se move pelo quadro.' : undefined}
                      aria-describedby={movel && aceita ? 'sm-quadro-dica' : undefined}
                      onClick={() => ws.abrir(p.id)}
                      onDragStart={(e) => {
                        if (!movel || !e.dataTransfer) return e.preventDefault();
                        e.dataTransfer.setData(TIPO_ARRASTO, '');
                        e.dataTransfer.effectAllowed = 'move';
                        setMenuDe(null);
                        setArrasto({ id: p.id, origem: g.chave });
                      }}
                      onDragEnd={() => {
                        setArrasto(null);
                        setSobre(null);
                      }}
                      onKeyDown={(e) => {
                        // Menu de contexto ou Shift+F10 no cartão focado: "Mover para…".
                        if (!movel || !aceita || !(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setMenuDe(p.id);
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {p.naoVisualizado && <span class="sm-ponto" title="Não visualizado" />}
                        <span class="protocolo" style={{ fontWeight: p.naoVisualizado ? 700 : 400 }}>{p.protocolo}</span>
                        <EstrelaFavorito id={p.id} /> {/* Fase 2 · B */}
                        <IndicadorNota id={p.id} />
                        <MarcaNovo p={p} /> {/* Fase 2 · C */}
                      </span>
                      <span class="tipo sm-trunca">{p.tipo}</span>
                      {!p.sigiloso && p.especificacao && <span class="sm-trunca" style={{ fontSize: '12px' }}>{p.especificacao}</span>}
                      <span class="selos">
                        {pr && <Selo tom={pr.tom} dica={pr.dica}>{pr.texto}</Selo>}
                        {s.colunas !== 'responsavel' && p.atribuicao && <Selo icone="usuario">{responsavelDe(p)}</Selo>}
                        {s.colunas !== 'marcador' && p.marcadores.slice(0, 2).map((m) => <Marcador key={m.nome} nome={m.nome} cor={m.cor} />)}
                      </span>
                    </button>
                    {movel && aceita && (
                      <MenuMover
                        p={p}
                        destinos={menuDe === p.id ? destinosDe(g.chave) : []}
                        aberto={menuDe === p.id}
                        aoAbrir={(abrir) => setMenuDe(abrir ? p.id : null)}
                        aoEscolher={(d) => pedir(p, d.pre, cartao(p.id))}
                      />
                    )}
                    </div>
                  );
                })}
                {g.itens.length > limite && (
                  <Botao pequeno variante="fantasma" onClick={() => setMais({ ...mais, [g.chave]: limite + LIMITE })}>
                    Mostrar mais {Math.min(LIMITE, g.itens.length - limite)}
                  </Botao>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
