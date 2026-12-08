/**
 * "Novos desde a última visita" na interface (Fase 2 · C): resumo na Visão geral, selo na navegação, marca na linha
 * da lista e a ação "Marcar todos como vistos". A contagem é a do filtro `novo:visita` da busca (grade do SEI Pro).
 */
import { useMemo } from 'preact/hooks';
import { JANELA_VISITA, novoDesdeUltimaVisita, type Processo } from '../../dominio/processos';
import type { IdVisao } from '../../dominio/visoes';
import { useStore } from '../../estado/store';
import { Botao } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, plural } from '../formato';
import { I } from '../icones';

export const FILTRO_NOVOS = 'novo:visita';
const MINUTOS_VISITA = Math.round(JANELA_VISITA / 60_000);
export const DICA_NOVO = `Novo desde a sua visita anterior: o SEI Pro Max viu este processo na unidade pela primeira vez depois dela. Uma visita é uma entrada no SEI Pro Max mais de ${MINUTOS_VISITA} min depois da outra (o SEI não informa quando o processo chegou).`;
export const DICA_CAIXA = 'Desde a primeira vez que o SEI Pro Max viu o processo nesta unidade (o SEI não informa a data de chegada).';

export interface ContagemNovos {
  recebidos: number;
  gerados: number;
  total: number;
}

export function contarNovos(processos: readonly Processo[], ctx: ReturnType<typeof useDerivados>['ctx']): ContagemNovos {
  const c: ContagemNovos = { recebidos: 0, gerados: 0, total: 0 };
  if (ctx.visitaAnterior === undefined) return c;
  for (const p of processos) {
    if (!novoDesdeUltimaVisita(p, ctx)) continue;
    c.total += 1;
    if (p.grupo === 'recebidos') c.recebidos += 1;
    else c.gerados += 1;
  }
  return c;
}

export function useNovos(): ContagemNovos {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  const processos = useStore(ws.store, (e) => e.processos);
  return useMemo(() => contarNovos(processos, ctx), [processos, ctx]);
}

/** Vai para a visão com o filtro de novos. */
export function verNovos(ws: ReturnType<typeof useWorkspace>, visao: IdVisao) {
  ws.definirVisao(visao);
  ws.definirBusca(FILTRO_NOVOS);
}

/** Marca de "novo" na linha (tabela, lista compacta e quadro). */
export function MarcaNovo({ p }: { p: Processo }) {
  const { ctx } = useDerivados();
  if (!novoDesdeUltimaVisita(p, ctx)) return null;
  return (
    <span class="sm-novo" title={DICA_NOVO} aria-label="Novo desde a sua visita anterior">
      novo
    </span>
  );
}

/** Selo da navegação (Recebidos / Gerados): clicar mostra só os novos daquela visão. */
export function SeloNovosNav({ visao, n }: { visao: IdVisao; n: number }) {
  const ws = useWorkspace();
  if (n <= 0) return null;
  const rotulo = `${plural(n, 'novo', 'novos')} desde a sua visita anterior`;
  return (
    <button type="button" class="sm-nav-novos" title={`${rotulo}. Clique para ver só eles.`} aria-label={`${rotulo} em ${visao === 'gerados' ? 'Gerados' : 'Recebidos'}`} onClick={() => verNovos(ws, visao)}>
      +{numero(n)}
    </button>
  );
}

/** Bloco da Visão geral. */
export function ResumoNovidades() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ novidades: e.novidades, carga: e.carga }));
  const novos = useNovos();
  if (!s.novidades.ativo || !s.novidades.pronto) return null;
  const primeira = s.novidades.visitaAnterior === undefined;
  const desde = s.novidades.visitaAnterior !== undefined ? new Date(s.novidades.visitaAnterior) : null;
  const quando = desde ? desde.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <section class="sm-novidades" aria-label="Novos desde a última visita" data-novos={novos.total}>
      <span class="icone" aria-hidden="true">
        <I n="caixa" t={18} />
      </span>
      <div class="textos">
        {primeira ? (
          <>
            <strong>Primeira visita registrada nesta unidade</strong>
            <span class="sm-suave">
              A contagem de novos começa na sua próxima visita (uma entrada mais de {MINUTOS_VISITA} min depois desta). O SEI não informa quando o processo
              chegou: o SEI Pro Max anota quando o viu pela primeira vez.
            </span>
          </>
        ) : (
          <>
            <strong>
              <span class="valor">{numero(novos.total)}</span> {novos.total === 1 ? 'novo' : 'novos'} desde a última visita
            </strong>
            <span class="sm-suave" title={DICA_NOVO}>
              {novos.total
                ? `${plural(novos.recebidos, 'recebido', 'recebidos')} e ${plural(novos.gerados, 'gerado', 'gerados')} desde ${quando}.`
                : `Nada chegou desde ${quando}.`}
              {s.carga.estado === 'carregando' ? ' A caixa ainda está carregando.' : ''}
            </span>
          </>
        )}
      </div>
      {!primeira && (
        <div class="acoes">
          {novos.recebidos > 0 && (
            <Botao pequeno onClick={() => verNovos(ws, 'recebidos')}>
              Ver recebidos
            </Botao>
          )}
          {novos.gerados > 0 && (
            <Botao pequeno onClick={() => verNovos(ws, 'gerados')}>
              Ver gerados
            </Botao>
          )}
          <Botao pequeno variante="fantasma" icone="ok" disabled={!novos.total} onClick={() => ws.marcarTodosVistos()}>
            Marcar todos como vistos
          </Botao>
        </div>
      )}
    </section>
  );
}
