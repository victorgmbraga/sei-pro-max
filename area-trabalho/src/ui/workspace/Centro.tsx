/** Coluna central: cabeçalho da visão (filtros, facetas, agrupamento, modo) e o corpo (lista, quadro ou página). */
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { FILTROS_RAPIDOS, filtroLigado, termoDeFaceta, termosDa } from '../../dominio/consulta';
import { facetasDe, ROTULO_AGRUPAR, type AgruparPor } from '../../dominio/processos';
import { definicaoDe } from '../../dominio/visoes';
import { useStore } from '../../estado/store';
import { MAX_ABAS } from '../../estado/workspace';
import { HISTORICO_SEM_USUARIO } from '../../persistencia/historico';
import type { OrigemExterna } from '../../dominio/externos';
import { Alerta, AvisoPaginacao, Botao, BotaoIcone, Carregando, MenuEscolha, Vazio } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, plural } from '../formato';
import { I } from '../icones';
import { animar } from '../movimento';
import { Blocos } from './Blocos';
import { Configuracoes } from './Configuracoes';
import { Dashboard } from './Dashboard';
import { useTeclas } from './Atalhos'; // Fase 2 · A
import { BotaoExportar } from './Exportar';
import { IndicadorFiltrosVisao } from './FiltrosVisao'; // Fase 2 · A
import { Lista } from './Lista';
import { Pesquisa } from './Pesquisa';
import { Quadro } from './Quadro';
import { TelaDoSei } from './TelaDoSei';

const AGRUPAMENTOS: AgruparPor[] = ['nenhum', 'responsavel', 'tipo', 'marcador', 'prazo', 'grupo', 'anotacao', 'acompanhamento'];

function CabecalhoLista() {
  const ws = useWorkspace();
  const { consulta, ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({
    visao: e.visao,
    busca: e.busca,
    agrupar: e.agrupar,
    modo: e.prefs.modoLista,
    carga: e.carga,
    selecao: e.selecao,
  }));
  const def = definicaoDe(s.visao);
  const teclas = useTeclas(); // Fase 2 · A
  const facetas = useMemo(() => facetasDe(consulta.base, ctx), [consulta.base, ctx]);
  const termos = termosDa(s.busca);
  const naoVistos = consulta.filtrados.filter((p) => p.naoVisualizado).length;
  return (
    <div class="sm-cabecalho-lista">
      <div class="linha1">
        <div>
          <h1>{def.rotulo}</h1>
          <div class="resumo" aria-live="polite">
            {plural(consulta.filtrados.length, 'processo', 'processos')}
            {consulta.filtrados.length !== consulta.base.length && ` de ${numero(consulta.base.length)}`}
            {naoVistos > 0 && ` · ${plural(naoVistos, 'não visualizado', 'não visualizados')}`}
            {s.carga.estado === 'carregando' && s.carga.total > 0 && ` · carregando ${numero(s.carga.carregados)} de ${numero(s.carga.total)}`}
          </div>
        </div>
        <div class="ferramentas">
          <div class="sm-segmentado" role="group" aria-label="Modo de exibição">
            <button type="button" aria-pressed={s.modo === 'tabela'} onClick={() => ws.mudarPrefs({ modoLista: 'tabela' })} title={`Tabela (${teclas.modoTabela})`}>
              <I n="tabela" t={14} /> Tabela
            </button>
            <button type="button" aria-pressed={s.modo === 'compacta'} onClick={() => ws.mudarPrefs({ modoLista: 'compacta' })} title={`Lista compacta (${teclas.modoCompacta})`}>
              <I n="lista" t={14} /> Lista
            </button>
            <button type="button" aria-pressed={s.modo === 'quadro'} onClick={() => ws.mudarPrefs({ modoLista: 'quadro' })} title={`Quadro Kanban (${teclas.modoQuadro})`}>
              <I n="quadro" t={14} /> Quadro
            </button>
          </div>
          {s.modo !== 'quadro' && (
            <MenuEscolha
              rotulo={s.agrupar === 'nenhum' ? 'Agrupar' : `Grupo: ${ROTULO_AGRUPAR[s.agrupar]}`}
              icone="camadas"
              titulo="Agrupar por"
              valor={s.agrupar}
              opcoes={AGRUPAMENTOS.map((a) => ({ valor: a, rotulo: a === 'nenhum' ? 'Sem agrupamento' : ROTULO_AGRUPAR[a] }))}
              aoEscolher={(a) => ws.definirAgrupar(a)}
            />
          )}
          <BotaoExportar />
          <BotaoIcone icone="recarregar" rotulo="Recarregar a caixa do SEI" onClick={() => void ws.carregar()} disabled={s.carga.estado === 'carregando'} />
        </div>
      </div>
      <div class="sm-filtros" role="group" aria-label="Filtros rápidos">
        {FILTROS_RAPIDOS.map((f) => (
          <button key={f.id} type="button" class="sm-ficha" aria-pressed={filtroLigado(s.busca, f.termo)} title={f.dica} onClick={() => ws.alternarFiltro(f.termo)}>
            {f.rotulo}
          </button>
        ))}
        <span class="separador" aria-hidden="true" />
        <MenuEscolha
          rotulo="Tipo"
          icone="filtro"
          titulo="Filtrar por tipo"
          esquerda
          multiplo
          marcados={new Set(facetas.tipos.map((f) => termoDeFaceta('tipo', f.valor)).filter((t) => termos.includes(t)))}
          opcoes={facetas.tipos.slice(0, 40).map((f) => ({ valor: termoDeFaceta('tipo', f.valor), rotulo: f.rotulo, n: f.n }))}
          aoEscolher={(t) => ws.alternarFiltro(t)}
        />
        <MenuEscolha
          rotulo="Marcador"
          icone="etiqueta"
          titulo="Filtrar por marcador"
          esquerda
          multiplo
          marcados={new Set(facetas.marcadores.map((f) => termoDeFaceta('marcador', f.valor)).filter((t) => termos.includes(t)))}
          opcoes={facetas.marcadores.slice(0, 40).map((f) => ({ valor: termoDeFaceta('marcador', f.valor), rotulo: f.rotulo, n: f.n }))}
          aoEscolher={(t) => ws.alternarFiltro(t)}
        />
        <MenuEscolha
          rotulo="Responsável"
          icone="usuario"
          titulo="Filtrar por responsável"
          esquerda
          multiplo
          marcados={new Set(facetas.responsaveis.map((f) => termoDeFaceta('resp', f.valor)).filter((t) => termos.includes(t)))}
          opcoes={facetas.responsaveis.slice(0, 40).map((f) => ({ valor: termoDeFaceta('resp', f.valor), rotulo: f.rotulo, n: f.n }))}
          aoEscolher={(t) => ws.alternarFiltro(t)}
        />
        {s.busca.trim() && (
          <>
            <span class="separador" aria-hidden="true" />
            <Botao
              pequeno
              variante="fantasma"
              icone="salvar"
              onClick={() => {
                const nome = prompt('Nome do filtro salvo:', '');
                if (nome) ws.salvarFiltro(nome);
              }}
            >
              Salvar filtro
            </Botao>
            <Botao pequeno variante="fantasma" icone="fechar" onClick={() => ws.definirBusca('')}>
              Limpar
            </Botao>
          </>
        )}
        <IndicadorFiltrosVisao /> {/* Fase 2 · A */}
      </div>
      {s.selecao.size > 0 && <BarraSelecao />}
    </div>
  );
}

function BarraSelecao() {
  const ws = useWorkspace();
  const sel = useStore(ws.store, (e) => e.selecao);
  const porId = useStore(ws.store, (e) => e.porId);
  const ids = [...sel];
  const protocolos = ids.map((id) => porId.get(id)?.protocolo).filter(Boolean) as string[];
  return (
    <div class="sm-barra-selecao" role="region" aria-label="Seleção">
      <I n="ok" t={14} />
      <strong>{plural(ids.length, 'selecionado', 'selecionados')}</strong>
      <div class="acoes">
        <Botao pequeno icone="copiar" onClick={() => ws.copiar(protocolos.join('\n'), protocolos.length === 1 ? 'Número' : 'Números')}>
          Copiar números
        </Botao>
        <Botao pequeno icone="externo" onClick={() => ids.slice(0, MAX_ABAS).forEach((id) => ws.abrir(id, { novaAba: true }))} title="Abre até 8 processos nas abas do painel">
          Abrir em abas
        </Botao>
        {/* Fase 2 · B */}
        {ws.podeFavoritar() && (
          <Botao pequeno icone="estrela" onClick={() => void ws.favoritarVarios(ids)} title="Adiciona os selecionados aos favoritos (guardados só neste navegador)">
            Favoritar selecionados
          </Botao>
        )}
        <Botao pequeno variante="fantasma" icone="fechar" onClick={() => ws.limparSelecao()}>
          Limpar
        </Botao>
      </div>
    </div>
  );
}

function CorpoLista() {
  const ws = useWorkspace();
  const { consulta } = useDerivados();
  const s = useStore(ws.store, (e) => ({
    modo: e.prefs.modoLista,
    carga: e.carga,
    visao: e.visao,
    externos: e.externos,
    busca: e.busca,
    historicoLocal: e.historicoLocal,
    registrarHistorico: e.prefs.registrarHistorico,
  }));
  const def = definicaoDe(s.visao);
  const externo = def.tipo === 'externa' ? s.externos[s.visao as OrigemExterna] : undefined;

  if (s.carga.estado === 'erro' && !consulta.base.length) {
    return (
      <Vazio
        icone="alerta"
        titulo="Não foi possível ler a caixa do SEI"
        acoes={
          <>
            <Botao variante="primario" icone="recarregar" onClick={() => void ws.carregar()}>
              Tentar de novo
            </Botao>
            <Botao icone="voltar" onClick={() => ws.sairParaOriginal()}>
              Interface original
            </Botao>
          </>
        }
      >
        {s.carga.erro}
      </Vazio>
    );
  }
  const acompanhamento = def.id === 'monitorados';
  const tela = { destino: 'acompanhamento', nome: 'Acompanhamento Especial' } as const;
  if (externo?.estado === 'carregando') return <Vazio icone="carregando" titulo={acompanhamento ? 'Lendo o acompanhamento especial do SEI…' : 'Lendo…'} />;
  if (externo?.estado === 'erro')
    return (
      <Vazio
        icone="alerta"
        titulo="Não foi possível ler a lista"
        acoes={
          acompanhamento ? (
            <>
              <Botao variante="primario" icone="recarregar" onClick={() => ws.carregarExternos('monitorados', true)}>
                Tentar de novo
              </Botao>
              <TelaDoSei {...tela} />
            </>
          ) : undefined
        }
      >
        {externo.erro}
      </Vazio>
    );
  if (s.carga.estado === 'carregando' && !consulta.base.length && def.tipo !== 'externa') return <EsqueletoLista />;
  if (!consulta.filtrados.length) {
    if (s.busca.trim())
      return (
        <Vazio icone="busca" titulo="Nenhum processo com esse filtro" acoes={<Botao onClick={() => ws.definirBusca('')}>Limpar filtro</Botao>}>
          Os filtros valem sobre os processos carregados da caixa da unidade.
        </Vazio>
      );
    if (def.id === 'favoritos')
      return <Vazio icone="estrela" titulo="Nenhum favorito">Os processos que você favoritar aparecem aqui, guardados só neste navegador. Favorite processos pela estrela no cabeçalho do processo.</Vazio>;
    if (def.id === 'historico')
      return (
        <Vazio icone="historico" titulo="Histórico vazio">
          {!s.historicoLocal.disponivel
            ? HISTORICO_SEM_USUARIO
            : s.registrarHistorico
              ? 'Os processos que você abrir, no painel ou na interface original do SEI, aparecem aqui, do mais recente ao mais antigo.'
              : 'O registro dos processos abertos está desligado em Configurações → Histórico.'}
        </Vazio>
      );
    if (acompanhamento) return <Vazio icone="olho" titulo="Nenhum processo em acompanhamento especial">A tela de Acompanhamento Especial do SEI não trouxe nenhum processo desta unidade.</Vazio>;
    return <Vazio icone="ok" titulo="Nada por aqui">{def.dica}.</Vazio>;
  }
  const lendo = acompanhamento && !!externo?.lendo;
  const parcial = acompanhamento && !lendo && externo?.total !== undefined && externo.lidos !== undefined && externo.lidos < externo.total;
  return (
    <>
      <AvisoPaginacao
        lendo={lendo}
        parcial={parcial}
        lidos={externo?.lidos}
        total={externo?.total}
        motivo={externo?.motivo}
        textoLendo="Lendo as demais páginas do Acompanhamento Especial no SEI"
        singular="acompanhamento"
        pluralRotulo="acompanhamentos"
        aoReler={() => ws.carregarExternos('monitorados', true)}
        verTodos={
          <TelaDoSei {...tela} pequeno>
            Ver todos no SEI
          </TelaDoSei>
        }
        estilo={{ padding: '8px 16px 0' }}
      />
      {s.modo === 'quadro' ? <Quadro /> : <Lista />}
    </>
  );
}

function EsqueletoLista() {
  return (
    <div class="sm-lista" aria-busy="true" aria-label="Carregando processos">
      <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            <span class="sm-esqueleto" style={{ width: 14, height: 14 }} />
            <span class="sm-esqueleto" style={{ width: 150, height: 12 }} />
            <span class="sm-esqueleto" style={{ width: `${30 + ((i * 17) % 35)}%`, height: 12 }} />
            <span class="sm-esqueleto" style={{ width: 70, height: 12, marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Centro() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ visao: e.visao, aviso: e.carga.aviso, completo: e.carga.completo, estado: e.carga.estado, localizando: e.localizando, modo: e.prefs.modoLista }));
  const raiz = useRef<HTMLElement>(null);
  const primeira = useRef(true);
  // Trocar de visão ou de modo: o conteúdo entra com um movimento curto (o contêiner, nunca linha a linha).
  useLayoutEffect(() => {
    if (primeira.current) primeira.current = false;
    else animar(raiz.current, [{ opacity: 0.25, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200 });
  }, [s.visao, s.modo]);
  const def = definicaoDe(s.visao);
  let corpo;
  if (def.tipo === 'painel') corpo = <Dashboard />;
  else if (def.tipo === 'configuracoes') corpo = <Configuracoes />;
  else if (def.tipo === 'pesquisa') corpo = <Pesquisa />;
  else if (def.tipo === 'blocos' && def.bloco) corpo = <Blocos key={def.bloco} tipo={def.bloco} />;
  else
    corpo = (
      <>
        <CabecalhoLista />
        {s.aviso && (
          <div style={{ padding: '8px 16px 0' }}>
            <Alerta tom="aviso">{s.aviso}</Alerta>
          </div>
        )}
        <CorpoLista />
      </>
    );
  return (
    <main ref={raiz} class="sm-centro" aria-label={def.rotulo}>
      {corpo}
      {s.localizando?.estado === 'carregando' && (
        <div style={{ padding: '8px 16px' }}>
          <Carregando texto="Localizando no SEI…" />
        </div>
      )}
    </main>
  );
}
