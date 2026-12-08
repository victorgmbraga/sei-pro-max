/**
 * Quadro (Kanban) por marcador, responsável, tipo ou prazo. Nesta fase é SÓ DE LEITURA: mover cartão mudaria
 * marcador ou atribuição no SEI, e escrita fica na interface original (ou no Novo Controle de Processos do SEI Pro,
 * que já tem quadro com arrastar e soltar) até a validação em SEI real.
 */
import { useMemo, useState } from 'preact/hooks';
import { agrupar } from '../../dominio/processos';
import type { ColunasQuadro } from '../../persistencia/preferencias';
import { useStore } from '../../estado/store';
import { Botao, Marcador, MenuEscolha, Selo } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, prazoDe, responsavelDe } from '../formato';
import { EstrelaFavorito, IndicadorNota } from './Locais'; // Fase 2 · B
import { MarcaNovo } from './Novidades'; // Fase 2 · C

const LIMITE = 60;
const ROTULOS: Record<ColunasQuadro, string> = { marcador: 'Marcador', responsavel: 'Responsável', tipo: 'Tipo', prazo: 'Prazo' };

export function Quadro() {
  const ws = useWorkspace();
  const { consulta, ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ colunas: e.prefs.colunasQuadro, aberto: e.aberto }));
  const [mais, setMais] = useState<Record<string, number>>({});
  const grupos = useMemo(() => agrupar(consulta.filtrados, s.colunas, ctx), [consulta.filtrados, s.colunas, ctx]);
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
        <span style={{ fontSize: '12px' }}>Somente leitura: para mover cartões, use a interface original.</span>
      </div>
      <div class="sm-quadro" role="list" aria-label="Quadro de processos">
        {grupos.map((g) => {
          const limite = mais[g.chave] ?? LIMITE;
          return (
            <section class="sm-coluna" role="listitem" key={g.chave} aria-label={`${g.rotulo}: ${g.itens.length} processos`}>
              <header>
                <span class="sm-trunca" title={g.rotulo} style={{ color: g.tom === 'perigo' ? 'var(--sm-perigo)' : g.tom === 'aviso' ? 'var(--sm-aviso)' : undefined }}>
                  {g.rotulo}
                </span>
                <span class="n">{numero(g.itens.length)}</span>
              </header>
              <div class="cartoes">
                {g.itens.slice(0, limite).map((p) => {
                  const pr = prazoDe(p, ctx);
                  return (
                    <button type="button" key={p.id} class={`sm-cartao${s.aberto === p.id ? ' aberta' : ''}`} onClick={() => ws.abrir(p.id)}>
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
                  );
                })}
                {g.itens.length > limite && (
                  <Botao pequeno variante="fantasma" onClick={() => setMais({ ...mais, [g.chave]: limite + LIMITE })}>
                    Mostrar mais {Math.min(LIMITE, g.itens.length - limite)}
                  </Botao>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
