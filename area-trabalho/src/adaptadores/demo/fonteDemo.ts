/**
 * Fonte de dados da demonstração: só dados fictícios (`gerador.ts`), sem rede, com latência simulada para mostrar
 * esqueletos, carga progressiva e cancelamento. Implementa o mesmo contrato do SEI real.
 */
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { ItemExterno, OrigemExterna } from '../../dominio/externos';
import { processoExterno } from '../../dominio/externos';
import type { Processo } from '../../dominio/processos';
import type { FonteDados } from '../fonte';
import { dadosDemo, gerarDemo, htmlDoDocumento, UNIDADE_DEMO, USUARIO_DEMO, type BaseDemo } from './gerador';

export interface OpcoesDemo {
  quantidade?: number;
  /** Multiplica as esperas simuladas (0 = instantâneo, para testes). */
  latencia?: number;
  hoje?: Date;
}

function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) return reject(new DOMException('Cancelado', 'AbortError'));
    if (ms <= 0) return resolve();
    const t = setTimeout(resolve, ms);
    sinal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Cancelado', 'AbortError'));
    }, { once: true });
  });
}

export function criarFonteDemo(o: OpcoesDemo = {}): FonteDados & { base: BaseDemo } {
  const base = gerarDemo(o.quantidade ?? 1200, o.hoje ?? new Date());
  const lat = o.latencia ?? 1;
  const porId = new Map(base.processos.map((p) => [p.id, p]));
  const porProtocolo = new Map(base.processos.map((p) => [p.protocolo, p]));
  return {
    base,
    contexto: () => ({ host: 'demonstracao.sei-pro-max', versao: '', maior: 0, unidade: UNIDADE_DEMO, usuario: USUARIO_DEMO, demo: true }),

    async listarProcessos({ sinal, aoParcial, aoProgresso }) {
      const total = base.processos.length;
      const lote = 300;
      for (let i = 0; i < total; i += lote) {
        await esperar(120 * lat, sinal);
        const parte = base.processos.slice(i, i + lote);
        aoParcial?.(parte);
        aoProgresso?.({ carregados: Math.min(total, i + lote), total });
      }
      return { processos: base.processos, completo: true };
    },

    async detalhe(p, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: abra-o na interface original do SEI.');
      await esperar(350 * lat, sinal);
      const d = base.detalhes.get(p.id);
      if (!d) throw new ErroSei('SEI_NAO_ENCONTRADO', 'Processo não encontrado na demonstração.');
      return d;
    },

    async dados(p, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: consulte os dados na interface original.');
      await esperar(250 * lat, sinal);
      // Fora da base (processo de outra unidade): o SEI só deixa consultar, então não é editável.
      return dadosDemo(p, base.detalhes.get(p.id), base.andamentos.get(p.id) ?? []);
    },

    async andamentos(p, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: consulte o histórico na interface original.');
      await esperar(300 * lat, sinal);
      const itens = base.andamentos.get(p.id) ?? [];
      return { total: itens.length, itens };
    },

    conteudo(d) {
      if (d.cancelado) return { tipo: 'indisponivel', motivo: 'Documento cancelado.' };
      if (d.formato === 'planilha') return { tipo: 'indisponivel', motivo: 'Este formato não tem visualização no navegador. No SEI real, baixe pelo SEI.' };
      const idProc = d.id.split('-')[0]!;
      const p = porId.get(idProc) ?? { protocolo: '', tipo: '', especificacao: '' };
      return { tipo: 'html', html: htmlDoDocumento(p, d) };
    },

    linkProcesso: () => undefined,
    linkNativo: () => undefined,
    sondas: () => ({ estruturas: {}, contagens: {}, linksMenu: { controle: false, pesquisa: false, blocosAssinatura: false, acompanhamento: false } }),

    async externos(qual: OrigemExterna): Promise<ItemExterno[]> {
      await esperar(150 * lat);
      const escolhidos = qual === 'favoritos' ? [3, 8, 15, 21, 42, 77] : [1, 2, 5, 13, 34, 55, 89, 144];
      const agora = Date.now();
      const itens: ItemExterno[] = escolhidos
        .map((n, i) => base.processos[n])
        .filter((p): p is Processo => !!p)
        .map((p, i) => ({ id: p.id, protocolo: p.protocolo, tipo: p.tipo, ...(p.sigiloso ? { sigiloso: true } : { titulo: p.especificacao }), quando: agora - i * 3_600_000 }));
      // Um item fora da caixa, para mostrar o caso.
      itens.push({ id: '999999', protocolo: '00001.999999/2025-01', tipo: 'Comunicação: Ofício', titulo: 'Processo de outra unidade (fictício)', quando: agora - 86_400_000 * 3 });
      return itens;
    },

    async localizar(referencia, sinal) {
      await esperar(400 * lat, sinal);
      const ref = referencia.trim();
      const achado = porProtocolo.get(ref) ?? base.processos.find((p) => p.protocolo.replace(/\D/g, '') === ref.replace(/\D/g, ''));
      if (achado) return { processo: achado };
      for (const [id, d] of base.detalhes) {
        const doc = d.documentos.find((x) => x.numero === ref);
        if (doc) return { processo: porId.get(id)!, idDocumento: doc.id };
      }
      if (ref === '00001.999999/2025-01') return { processo: processoExterno({ id: '999999', protocolo: ref, tipo: 'Comunicação: Ofício' }) };
      throw new ErroSei('SEI_NAO_ENCONTRADO', `Nada encontrado no SEI para "${ref}", ou você não tem acesso a ele.`);
    },

    // PROVISÓRIO (Entrega 2): a demonstração simula as ações sem rede.
    async executarAcao(p, acao, { aplicar, sinal }) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
      await esperar(300 * lat, sinal);
      return { alvo: p.protocolo, mudancas: [{ campo: acao.tipo, antes: '', depois: 'fictício' }], aplicado: aplicar, resumo: aplicar ? 'Feito (demonstração).' : 'Vai fazer (demonstração).' };
    },

    async opcoesAcao(_p, _lista, sinal) {
      await esperar(200 * lat, sinal);
      return [];
    },
  };
}
