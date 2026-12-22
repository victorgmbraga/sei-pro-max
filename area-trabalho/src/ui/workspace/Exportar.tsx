/** Exportar a lista da tela (visão, filtro e ordem) para uma planilha .xlsx no computador da pessoa. */
import { useRef } from 'preact/hooks';
import { tabelaDaLista } from '../../dominio/exportar';
import type { OrigemExterna } from '../../dominio/externos';
import { gravarXlsx } from '../../dominio/ooxml/gravarXlsx';
import { definicaoDe } from '../../dominio/visoes';
import { useStore } from '../../estado/store';
import { registrarFalha } from '../../seguranca/registro';
import { baixarArquivo } from '../baixar';
import { BotaoIcone } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { plural } from '../formato';

/** `null` fora das visões de lista. `impedimento`: por que não dá agora (lista vazia ou ainda chegando). */
export function useExportar(): { impedimento: string | null; exportar(): Promise<void> } | null {
  const ws = useWorkspace();
  const { consulta, ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ visao: e.visao, carga: e.carga, externos: e.externos, fora: e.foraDaCaixa }));
  const ocupado = useRef(false);
  const def = definicaoDe(s.visao);
  if (def.tipo !== 'lista' && def.tipo !== 'externa') return null;
  const externo = def.tipo === 'externa' ? s.externos[s.visao as OrigemExterna] : undefined;
  // Uma planilha pela metade passaria por completa: espera a leitura terminar.
  const lendo = s.carga.estado === 'carregando' || externo?.estado === 'carregando' || !!externo?.lendo;
  const incompleta = def.tipo === 'lista' ? !s.carga.completo : externo?.total !== undefined && externo.lidos !== undefined && externo.lidos < externo.total;
  return {
    impedimento: lendo ? 'espere a lista terminar de carregar' : consulta.filtrados.length ? null : 'a lista está vazia',
    async exportar() {
      if (ocupado.current) return;
      const t = tabelaDaLista(consulta.filtrados, ctx, s.fora);
      if (!t.linhas.length) return ws.avisar('Só há processos sigilosos na lista, e eles não vão para a planilha.', 'info');
      ocupado.current = true;
      try {
        const nome = def.rotulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        baixarArquivo(`sei-${nome}-${ctx.hoje}.xlsx`, await gravarXlsx(def.rotulo, t.colunas, t.linhas), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        ws.avisar(
          `Planilha salva: ${plural(t.linhas.length, 'processo', 'processos')}.${t.sigilosos ? ` De fora, por sigilo: ${t.sigilosos}.` : ''}${incompleta ? ' A lista do SEI não foi lida inteira.' : ''}`,
          'ok',
        );
      } catch (e) {
        registrarFalha('exportar', e);
        ws.avisar('Não foi possível montar a planilha.', 'erro');
      } finally {
        ocupado.current = false;
      }
    },
  };
}

export function BotaoExportar() {
  const x = useExportar();
  if (!x) return null;
  return <BotaoIcone icone="baixar" rotulo={`Exportar a lista para planilha (.xlsx)${x.impedimento ? `: ${x.impedimento}` : ''}`} disabled={!!x.impedimento} onClick={() => void x.exportar()} />;
}
