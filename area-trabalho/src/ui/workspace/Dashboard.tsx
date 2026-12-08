/** Visão geral: contadores da caixa (cada um leva ao recorte), o que pede atenção agora e a distribuição por tipo. */
import { useMemo } from 'preact/hooks';
import { diasParaVencer, facetasDe, type Processo } from '../../dominio/processos';
import { emPendencia, type IdVisao } from '../../dominio/visoes';
import { useStore } from '../../estado/store';
import { Alerta, Botao, Esqueleto, Selo } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, plural, prazoDe } from '../formato';
import { I, type Icone } from '../icones';
import { ResumoNovidades } from './Novidades'; // Fase 2 · C

interface Cartao {
  rotulo: string;
  valor: number;
  icone: Icone;
  visao: IdVisao;
  busca?: string;
  tom?: 'perigo' | 'aviso';
  dica: string;
}

/** Ordem de urgência: prazo vencido, vence hoje/logo, retorno atrasado, anotação prioritária, não visualizado. */
function urgencia(p: Processo, ctx: ReturnType<typeof useDerivados>['ctx']): number {
  const d = diasParaVencer(p, ctx);
  if (d !== null && d < 0) return 0 + d / 1000;
  if (d !== null && d <= 3) return 1 + d / 10;
  if (p.retornos.some((r) => r.atrasado)) return 2;
  if (p.urgente) return 2.5;
  if (p.anotacao?.prioridade) return 3;
  if (p.documentoNovo) return 4;
  if (p.naoVisualizado) return 5;
  return 9;
}

export function Dashboard() {
  const ws = useWorkspace();
  const { contagens: c, ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ processos: e.processos, carga: e.carga, contexto: e.contexto }));
  const atencao = useMemo(
    () => s.processos.filter((p) => emPendencia(p, ctx)).sort((a, b) => urgencia(a, ctx) - urgencia(b, ctx)).slice(0, 10),
    [s.processos, ctx],
  );
  const tipos = useMemo(() => facetasDe(s.processos, ctx).tipos.slice(0, 8), [s.processos, ctx]);
  const responsaveis = useMemo(() => facetasDe(s.processos, ctx).responsaveis.slice(0, 8), [s.processos, ctx]);
  const maxTipo = Math.max(1, ...tipos.map((t) => t.n));
  const maxResp = Math.max(1, ...responsaveis.map((t) => t.n));
  const carregando = s.carga.estado === 'carregando' && !s.processos.length;

  const cartoes: Cartao[] = [
    { rotulo: 'Na caixa', valor: c.total, icone: 'caixa', visao: 'recebidos', dica: 'Recebidos e gerados da unidade', busca: '' },
    { rotulo: 'Não visualizados', valor: c.naoVisualizados, icone: 'olho', visao: 'pendencias', busca: 'novo:sim', dica: 'Ninguém da unidade abriu desde que chegaram' },
    { rotulo: 'Documentos novos', valor: c.documentoNovo, icone: 'arquivo', visao: 'pendencias', dica: 'Documento incluído ou assinado desde a última visita' },
    { rotulo: 'Atribuídos a mim', valor: c.meus, icone: 'usuario', visao: 'meus', dica: 'Atribuídos ao seu usuário' },
    { rotulo: 'Prazos vencidos', valor: c.prazosVencidos, icone: 'alerta', visao: 'prazos', tom: c.prazosVencidos ? 'perigo' : undefined, dica: 'Prazo do SEI ou do marcador já vencido' },
    { rotulo: 'Vencem em 3 dias', valor: c.prazosProximos, icone: 'relogio', visao: 'prazos', busca: 'prazo:<4d', tom: c.prazosProximos ? 'aviso' : undefined, dica: 'Vencem hoje ou nos próximos 3 dias' },
    { rotulo: 'Retornos atrasados', valor: c.retornosAtrasados, icone: 'voltar', visao: 'prazos', busca: 'retorno:atrasado', tom: c.retornosAtrasados ? 'perigo' : undefined, dica: 'Retorno programado vencido' },
    { rotulo: 'Sem responsável', valor: c.semResponsavel, icone: 'usuario', visao: 'recebidos', busca: 'resp:sem', dica: 'Sem atribuição na unidade' },
  ];
  const ir = (k: Cartao) => {
    ws.definirVisao(k.visao);
    ws.definirBusca(k.busca ?? '');
  };

  return (
    <div class="sm-dash">
      <div>
        <h1 style={{ margin: 0, fontSize: 'var(--sm-texto-xl)', fontWeight: 600 }}>Visão geral</h1>
        <div class="sm-suave" style={{ fontSize: '12px' }}>
          {s.contexto.unidade.sigla}
          {s.contexto.versao && ` · SEI ${s.contexto.versao}`}
          {s.carga.estado === 'carregando' && ` · carregando ${numero(s.carga.carregados)}${s.carga.total ? ` de ${numero(s.carga.total)}` : ''}…`}
        </div>
      </div>
      {s.carga.estado === 'erro' && (
        <Alerta tom="perigo" acoes={<Botao pequeno icone="recarregar" onClick={() => void ws.carregar()}>Tentar de novo</Botao>}>
          {s.carga.erro}
        </Alerta>
      )}
      <ResumoNovidades /> {/* Fase 2 · C */}
      <div class="sm-cards">
        {cartoes.map((k) => (
          <button type="button" key={k.rotulo} class={`sm-card${k.tom ? ` ${k.tom}` : ''}`} title={k.dica} onClick={() => ir(k)}>
            <span class="rotulo">
              <I n={k.icone} t={14} />
              {k.rotulo}
            </span>
            {carregando ? <Esqueleto largura={48} altura={26} /> : <span class="valor">{numero(k.valor)}</span>}
          </button>
        ))}
      </div>
      <div class="sm-duas">
        <section class="sm-bloco" aria-label="Pede atenção agora">
          <header>
            <I n="alerta" t={16} /> Pede atenção agora
            <Botao pequeno variante="fantasma" onClick={() => ws.definirVisao('pendencias')}>
              Ver {plural(c.pendencias, 'pendência', 'pendências')}
            </Botao>
          </header>
          {carregando ? (
            <div style={{ padding: '16px', display: 'grid', gap: '12px' }}>
              {[1, 2, 3, 4].map((i) => <Esqueleto key={i} altura={14} />)}
            </div>
          ) : atencao.length ? (
            <ul class="sm-lista-simples">
              {atencao.map((p) => {
                const pr = prazoDe(p, ctx);
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => ws.abrir(p.id)}>
                      {p.naoVisualizado && <span class="sm-ponto" title="Não visualizado" />}
                      <span class="sm-mono" style={{ fontSize: '12px' }}>{p.protocolo}</span>
                      <span class="sm-trunca sm-suave" style={{ flex: 1 }}>{p.sigiloso ? 'Sigiloso' : p.especificacao || p.tipo}</span>
                      {pr ? <Selo tom={pr.tom}>{pr.texto}</Selo> : p.documentoNovo ? <Selo tom="info">documento novo</Selo> : p.anotacao?.prioridade ? <Selo tom="aviso">prioridade</Selo> : p.naoVisualizado ? <Selo tom="acento">não visto</Selo> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div class="sm-vazio" style={{ minHeight: 120 }}>
              <I n="ok" t={22} />
              <span>Nenhuma pendência na caixa.</span>
            </div>
          )}
        </section>
        <section class="sm-bloco" aria-label="Distribuição">
          <header>
            <I n="camadas" t={16} /> Por tipo de processo
          </header>
          <ul class="sm-barras">
            {tipos.map((t) => (
              <li key={t.valor}>
                <button type="button" class="sm-trunca" style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'inherit' }} onClick={() => { ws.definirVisao('recebidos'); ws.definirBusca(`tipo:"${t.valor.replace(/"/g, '')}"`); }}>
                  {t.rotulo}
                </button>
                <span class="sm-fraco">{numero(t.n)}</span>
                <span class="trilho" aria-hidden="true">
                  <i style={{ width: `${(t.n / maxTipo) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
          {responsaveis.length > 0 && (
            <>
              <header style={{ borderTop: '1px solid var(--sm-borda)' }}>
                <I n="usuario" t={16} /> Por responsável
              </header>
              <ul class="sm-barras">
                {responsaveis.map((t) => (
                  <li key={t.valor}>
                    <span class="sm-trunca">{t.rotulo}</span>
                    <span class="sm-fraco">{numero(t.n)}</span>
                    <span class="trilho" aria-hidden="true">
                      <i style={{ width: `${(t.n / maxResp) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
