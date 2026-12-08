/**
 * Filtros e ordem lembrados por visão na interface (Fase 2 · A): o indicador na barra de filtros da lista e a seção
 * das Configurações. As regras (o que é gravado) ficam em `dominio/filtrosVisao.ts`.
 */
import { visaoLembravel } from '../../dominio/filtrosVisao';
import { useStore } from '../../estado/store';
import { Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { plural } from '../formato';
import { I } from '../icones';

/** "Esta visão lembra..." + "Limpar filtros desta visão". Só aparece quando a visão tem algo gravado. */
export function IndicadorFiltrosVisao() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ visao: e.visao, ligado: e.prefs.lembrarPorVisao, pv: e.prefs.porVisao[e.visao] }));
  if (!s.ligado || !visaoLembravel(s.visao) || !s.pv) return null;
  const partes = [
    s.pv.filtros.length ? plural(s.pv.filtros.length, 'filtro', 'filtros') : '',
    s.pv.ordem ? 'ordem' : '',
    s.pv.agrupar ? 'agrupamento' : '',
  ].filter(Boolean);
  const resumo = partes.join(', ');
  return (
    <span class="sm-lembrados">
      <span class="rotulo" title={`Esta visão lembra: ${resumo}. O texto livre digitado na busca não é guardado.`}>
        <I n="salvar" t={13} />
        <span>Lembrado nesta visão: {resumo}</span>
      </span>
      <Botao pequeno variante="fantasma" icone="fechar" title="Esquece os filtros, a ordem e o agrupamento lembrados desta visão" onClick={() => ws.limparFiltrosDaVisao()}>
        Limpar filtros desta visão
      </Botao>
    </span>
  );
}

/** Seção das Configurações: interruptor "Lembrar filtros e ordem por visão". */
export function SecaoFiltrosPorVisao() {
  const ws = useWorkspace();
  const ligado = useStore(ws.store, (e) => e.prefs.lembrarPorVisao);
  return (
    <section>
      <h2>Filtros por visão</h2>
      <div class="sm-campo">
        <div class="textos">
          <span id="sm-lembrar-visao">Lembrar filtros e ordem por visão</span>
          <span>
            Cada lista (Recebidos, Prazos, Favoritos…) guarda os seus filtros, a sua ordem e o seu agrupamento. O texto livre da busca (números, nomes) vale só
            até fechar a aba e nunca é guardado; filtros por número, interessado ou especificação também não. Desligado: uma busca, uma ordem e um
            agrupamento para todas as listas.
          </span>
        </div>
        <input type="checkbox" role="switch" checked={ligado} aria-labelledby="sm-lembrar-visao" onChange={() => ws.definirLembrarPorVisao(!ligado)} />
      </div>
    </section>
  );
}
