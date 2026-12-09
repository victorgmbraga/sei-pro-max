/** Coluna da esquerda: visões, ferramentas, filtros salvos, unidade atual e configurações. */
import { contagemDaVisao, definicaoDe, VISAO_CONFIGURACOES, VISOES, type DefinicaoVisao, type IdVisao } from '../../dominio/visoes';

const blocoDe = (id: string) => definicaoDe(id as IdVisao).bloco;
import { useStore } from '../../estado/store';
import { BotaoIcone } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero } from '../formato';
import { I } from '../icones';
import { SeloNovosNav, useNovos } from './Novidades'; // Fase 2 · C

function Item({ v, atual, n, aoEscolher, novos = 0 }: { v: DefinicaoVisao; atual: boolean; n?: number; aoEscolher: () => void; novos?: number }) {
  return (
    <li class={novos > 0 ? 'com-novos' : undefined}>
      <button type="button" class="sm-nav-item" aria-current={atual ? 'page' : undefined} title={v.dica} onClick={aoEscolher}>
        <I n={v.icone} t={16} />
        <span class="rotulo">{v.rotulo}</span>
        {n !== undefined && n > 0 && <span class="n">{numero(n)}</span>}
        {v.tipo === 'nativo' && <I n="externo" t={12} classe="externo" />}
      </button>
      <SeloNovosNav visao={v.id} n={novos} /> {/* Fase 2 · C */}
    </li>
  );
}

export function Navegacao() {
  const ws = useWorkspace();
  const { contagens } = useDerivados();
  const s = useStore(ws.store, (e) => ({
    visao: e.visao,
    largura: e.prefs.larguraNavegacao,
    recolhida: e.prefs.navegacaoRecolhida,
    filtros: e.prefs.filtrosSalvos,
    unidade: e.contexto.unidade,
    externos: e.externos,
    blocos: e.blocos,
  }));
  // Fase 2 · C: selo de novos em Recebidos e Gerados (escondido com a navegação recolhida).
  const novos = useNovos();
  const novosDa = (id: string) => (s.recolhida ? 0 : id === 'recebidos' ? novos.recebidos : id === 'gerados' ? novos.gerados : 0);
  // Acompanhamento e blocos: o total que o SEI informa (todas as páginas), não só o que foi lido.
  const contagemExterna = (id: string) =>
    id === 'favoritos' || id === 'historico' ? s.externos[id]?.dados?.length : id === 'monitorados' ? s.externos.monitorados?.total : blocoDe(id) ? s.blocos[blocoDe(id)!]?.total : undefined;
  return (
    <nav class={`sm-nav${s.recolhida ? ' recolhida' : ''}`} style={{ width: s.largura }} aria-label="Navegação do SEI Pro Max">
      <div class="rolagem">
        <h2>Trabalho</h2>
        <ul>
          {VISOES.filter((v) => v.secao === 'trabalho').map((v) => (
            <Item key={v.id} v={v} atual={s.visao === v.id} n={contagemDaVisao(v.id, contagens) ?? contagemExterna(v.id)} aoEscolher={() => ws.definirVisao(v.id)} novos={novosDa(v.id)} />
          ))}
        </ul>
        <h2>Ferramentas</h2>
        <ul>
          {VISOES.filter((v) => v.secao === 'ferramentas').map((v) => (
            <Item key={v.id} v={v} atual={s.visao === v.id} n={contagemExterna(v.id)} aoEscolher={() => ws.definirVisao(v.id)} />
          ))}
        </ul>
        {s.filtros.length > 0 && !s.recolhida && (
          <>
            <h2>Filtros salvos</h2>
            <ul>
              {s.filtros.map((f) => (
                <li key={f.id}>
                  <button type="button" class="sm-nav-item" title={f.busca} onClick={() => ws.aplicarFiltro(f.id)}>
                    <I n="filtro" t={14} />
                    <span class="rotulo">{f.nome}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div class="sm-unidade" title={s.unidade.nome || s.unidade.sigla}>
        <I n="unidade" t={16} />
        <div class="textos">
          <span class="rotulo">Unidade atual</span>
          <strong class="sm-trunca">{s.unidade.sigla || '—'}</strong>
          {s.unidade.nome && <span class="nome sm-trunca">{s.unidade.nome}</span>}
        </div>
        {!s.recolhida && <BotaoIcone icone="recarregar" rotulo="Trocar de unidade (interface original do SEI)" pequeno onClick={() => ws.trocarUnidade()} />}
      </div>
      <div class="rodape">
        <ul>
          <Item v={VISAO_CONFIGURACOES} atual={s.visao === 'configuracoes'} aoEscolher={() => ws.definirVisao('configuracoes')} />
        </ul>
        <button type="button" class="sm-nav-item" onClick={() => ws.mudarPrefs({ navegacaoRecolhida: !s.recolhida })} aria-expanded={!s.recolhida} title={s.recolhida ? 'Expandir navegação' : 'Recolher navegação'}>
          <I n="recolher" t={16} />
          <span class="rotulo">{s.recolhida ? 'Expandir' : 'Recolher'}</span>
        </button>
      </div>
    </nav>
  );
}
