/**
 * Fonte de dados da demonstração: só dados fictícios (`gerador.ts`), sem rede, com latência simulada para mostrar
 * esqueletos, carga progressiva e cancelamento. Implementa o mesmo contrato do SEI real.
 */
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { ItemExterno, ListaExterna, OrigemExterna } from '../../dominio/externos';
import { processoExterno } from '../../dominio/externos';
import type { Processo } from '../../dominio/processos';
import type { ItensDoBloco, ListaBlocos } from '../../dominio/blocos';
import { blocosDemo, itensDemo } from './blocosDemo';
import type { FonteDados } from '../fonte';
import { extrairTrecho, temTrecho } from '../../dominio/trecho'; // Fase 2 · C
import { OPCOES_DEMO, planejarAcaoDemo } from './acoesDemo';
import { htmlDocumentoNovo } from './documentoDemo'; // Entrega 3 · B
import { planilhaDemo } from './planilhaDemo';
import { textoDemo } from './textoDemo';
import { montarPdfMinimo } from './pdfDemo'; // Entrega 3 · A
import { dadosDemo, gerarDemo, htmlDoDocumento, rotulosDasAcoes, UNIDADE_DEMO, USUARIO_DEMO, type BaseDemo } from './gerador';

export interface OpcoesDemo {
  quantidade?: number;
  /** Multiplica as esperas simuladas (0 = instantâneo, para testes). */
  latencia?: number;
  /** Processos por lote da carga (padrão 300). O SEI entrega 100 por página. */
  lote?: number;
  /** Espera antes de cada lote, em ms (padrão 120 × latência). */
  esperaLote?: number;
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

export function criarFonteDemo(o: OpcoesDemo = {}): FonteDados & { base: BaseDemo; leiturasDeTrecho(): number; pdfsGerados(): number } {
  const base = gerarDemo(o.quantidade ?? 1200, o.hoje ?? new Date());
  const lat = o.latencia ?? 1;
  const porId = new Map(base.processos.map((p) => [p.id, p]));
  const porProtocolo = new Map(base.processos.map((p) => [p.protocolo, p]));
  // Estado das ações, só em memória: posição original na caixa (para a reabertura) e observação do acompanhamento.
  const posicao = new Map(base.processos.map((p, i) => [p.id, i]));
  const observacoes = new Map<string, string>();
  const relogio = () => o.hoje ?? new Date();
  // Fase 2 · B: favoritos da demonstração, em memória (os mesmos de antes como ponto de partida).
  let favoritos: Map<string, ItemExterno> | null = null;
  const itemFavorito = (p: Processo, quando: number): ItemExterno => ({
    id: p.id,
    protocolo: p.protocolo,
    tipo: p.tipo,
    ...(p.sigiloso ? { sigiloso: true } : { titulo: p.especificacao }),
    quando,
    lista: UNIDADE_DEMO.sigla,
  });
  function favoritosDemo(): Map<string, ItemExterno> {
    if (favoritos) return favoritos;
    const agora = Date.now();
    favoritos = new Map(
      [3, 8, 15, 21, 42, 77]
        .map((n) => base.processos[n])
        .filter((p): p is Processo => !!p)
        .map((p, i) => [p.id, itemFavorito(p, agora - i * 3_600_000)]),
    );
    // Um item fora da caixa, para mostrar o caso.
    favoritos.set('999999', { id: '999999', protocolo: '00001.999999/2025-01', tipo: 'Comunicação: Ofício', titulo: 'Processo de outra unidade (fictício)', quando: agora - 86_400_000 * 3 });
    return favoritos;
  }
  let leiturasDeTrecho = 0; // Fase 2 · C: contador para os testes (nenhuma leitura com a preferência desligada).
  // Entrega 3 · B: documentos criados por "Incluir documento" (só em memória) e o último nº SEI fictício dado.
  const documentosNovos = new Set<string>();
  let ultimoNumero = 0;
  const numeroNovo = (): string => {
    if (!ultimoNumero) for (const d of base.detalhes.values()) for (const x of d.documentos) ultimoNumero = Math.max(ultimoNumero, Number(x.numero) || 0);
    ultimoNumero += 1;
    return String(ultimoNumero).padStart(7, '0');
  };
  const existeDocumento = (numero: string): boolean => [...base.detalhes.values()].some((d) => d.documentos.some((x) => x.numero === numero && !x.cancelado));
  // Entrega 3 · A: o último PDF fictício (um `blob:` em memória; o anterior é liberado ao gerar outro).
  let pdfsGerados = 0;
  let ultimoPdf: string | null = null;

  /** Guarda o processo alterado por uma ação (objeto novo: quem já leu a versão anterior não é afetado). */
  function substituir(novo: Processo, naCaixa: boolean) {
    porId.set(novo.id, novo);
    porProtocolo.set(novo.protocolo, novo);
    const i = base.processos.findIndex((x) => x.id === novo.id);
    if (naCaixa && i >= 0) base.processos[i] = novo;
    else if (!naCaixa && i >= 0) base.processos.splice(i, 1);
    else if (naCaixa) {
      const alvo = posicao.get(novo.id) ?? base.processos.length;
      const j = base.processos.findIndex((x) => (posicao.get(x.id) ?? 0) > alvo);
      base.processos.splice(j < 0 ? base.processos.length : j, 0, novo);
    }
  }
  return {
    base,
    contexto: () => ({ host: 'demonstracao.sei-pro-max', versao: '', maior: 0, unidade: UNIDADE_DEMO, usuario: USUARIO_DEMO, demo: true }),

    async listarProcessos({ sinal, aoParcial, aoProgresso }) {
      const total = base.processos.length;
      const lote = Math.max(1, o.lote ?? 300);
      for (let i = 0; i < total; i += lote) {
        await esperar(o.esperaLote ?? 120 * lat, sinal);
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
      if (d.formato === 'planilha' || d.formato === 'docx') return { tipo: 'anexo', automatico: true };
      const idProc = d.id.split('-')[0]!;
      const p = porId.get(idProc) ?? { protocolo: '', tipo: '', especificacao: '' };
      if (documentosNovos.has(d.id)) return { tipo: 'html', html: htmlDocumentoNovo(p, d) }; // Entrega 3 · B
      return { tipo: 'html', html: htmlDoDocumento(p, d) };
    },

    async baixarAnexo(d, sinal) {
      if (this.conteudo(d).tipo !== 'anexo') throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Este documento não tem arquivo na demonstração.');
      await esperar(300 * lat, sinal);
      return d.formato === 'docx' ? textoDemo() : planilhaDemo();
    },

    // Fase 2 · C: o trecho sai do mesmo HTML fictício que o leitor mostra, só como texto.
    async trecho(d, sinal) {
      const c = this.conteudo(d);
      if (c.tipo !== 'html' || !temTrecho(d, c)) throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Este documento não tem prévia de conteúdo.');
      leiturasDeTrecho += 1;
      await esperar(250 * lat, sinal);
      return extrairTrecho(c.html);
    },
    leiturasDeTrecho: () => leiturasDeTrecho,

    linkProcesso: () => undefined,
    linkNativo: () => undefined,
    sondas: () => ({ estruturas: {}, contagens: {}, linksMenu: { controle: false, pesquisa: false, blocosAssinatura: false, blocosReuniao: false, blocosInternos: false, acompanhamento: false } }),

    // Acompanhamento especial da demonstração: os processos da caixa marcados nele (e o que as ações mudaram).
    async acompanhamentos(sinal): Promise<ListaExterna> {
      await esperar(150 * lat, sinal);
      const itens: ItemExterno[] = [...porId.values()]
        .filter((p) => p.acompanhamentoEspecial)
        .map((p) => ({
          id: p.id,
          protocolo: p.protocolo,
          tipo: p.tipo,
          acompanhamento: { grupos: p.acompanhamentoGrupo ? [p.acompanhamentoGrupo] : [], observacoes: observacoes.has(p.id) ? [observacoes.get(p.id)!] : [] },
        }));
      return { itens, total: itens.length, lidos: itens.length };
    },

    // Blocos de assinatura FICTÍCIOS (a demonstração não assina: o botão do bloco não aparece sem link).
    async blocos(tipo, sinal): Promise<ListaBlocos> {
      await esperar(150 * lat, sinal);
      const blocos = blocosDemo(tipo);
      return { blocos, total: blocos.length, lidos: blocos.length };
    },

    async itensDoBloco(tipo, bloco, sinal): Promise<ItensDoBloco> {
      await esperar(120 * lat, sinal);
      return itensDemo(tipo, bloco, base.processos);
    },

    async externos(qual: Exclude<OrigemExterna, 'monitorados'>): Promise<ItemExterno[]> {
      await esperar(150 * lat);
      // Fase 2 · B: os favoritos da demonstração vivem em memória e mudam pela estrela.
      if (qual === 'favoritos') return [...favoritosDemo().values()].sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
      const escolhidos = [1, 2, 5, 13, 34, 55, 89, 144];
      const agora = Date.now();
      const itens: ItemExterno[] = escolhidos
        .map((n, i) => base.processos[n])
        .filter((p): p is Processo => !!p)
        .map((p, i) => ({ id: p.id, protocolo: p.protocolo, tipo: p.tipo, ...(p.sigiloso ? { sigiloso: true } : { titulo: p.especificacao }), quando: agora - i * 3_600_000 }));
      return itens;
    },

    // Fase 2 · B: favoritar na demonstração (só em memória; some ao recarregar a página).
    async alternarFavorito(p, favoritar) {
      await esperar(60 * lat);
      const favs = favoritosDemo();
      if (!favoritar) favs.delete(p.id);
      else if (!favs.has(p.id)) favs.set(p.id, itemFavorito(p, Date.now()));
      return favoritar;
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

    // Ações simuladas sobre o estado fictício em memória (`acoesDemo.ts`): a prévia não muda nada; a gravação muda.
    async executarAcao(p, acao, { aplicar, sinal }) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
      await esperar((aplicar ? 700 : 300) * lat, sinal);
      const atual = porId.get(p.id);
      const detalhe = base.detalhes.get(p.id);
      if (!atual || !detalhe) throw new ErroSei('SEI_ACAO_INDISPONIVEL', 'Este processo não está nesta unidade: as ações dele só podem ser feitas pela unidade onde está aberto.');
      const agora = new Date();
      const plano = planejarAcaoDemo(
        { processo: atual, acoes: detalhe.acoes, ...(observacoes.has(p.id) ? { observacaoAcompanhamento: observacoes.get(p.id)! } : {}) },
        acao,
        {
          hoje: relogio(),
          agora,
          login: USUARIO_DEMO.login,
          // Entrega 3 · B: o nº SEI só é consumido na gravação (a prévia mostra o tipo, sem número).
          ...(acao.tipo === 'incluirDocumento' ? { documentoNovo: { numero: aplicar ? numeroNovo() : '', id: `${p.id}-n${documentosNovos.size + 1}`, existe: existeDocumento } } : {}),
        },
      );
      if (!aplicar || !plano.mudancas.length) return { alvo: atual.protocolo, mudancas: plano.mudancas, aplicado: false, resumo: plano.resumo };

      const { processo, acoes, observacaoAcompanhamento } = plano.depois;
      substituir(processo, plano.naCaixa);
      if (observacaoAcompanhamento) observacoes.set(p.id, observacaoAcompanhamento);
      base.detalhes.set(p.id, {
        ...detalhe,
        acoes,
        acoesDisponiveis: rotulosDasAcoes(acoes),
        marcadores: processo.marcadores.map((m) => m.nome),
        // Entrega 3 · B: o documento novo entra no fim da árvore fictícia.
        ...(plano.documento ? { documentos: [...detalhe.documentos, plano.documento] } : {}),
      });
      if (plano.documento) documentosNovos.add(plano.documento.id); // Entrega 3 · B
      if (plano.andamento) {
        const hoje = relogio();
        const pad = (n: number) => String(n).padStart(2, '0');
        const anteriores = (base.andamentos.get(p.id) ?? []).map(({ aberto: _, ...a }) => a);
        base.andamentos.set(p.id, [
          {
            data: `${pad(hoje.getDate())}/${pad(hoje.getMonth() + 1)}/${hoje.getFullYear()} ${pad(agora.getHours())}:${pad(agora.getMinutes())}`,
            dataISO: `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`,
            unidade: UNIDADE_DEMO.sigla,
            unidadeNome: UNIDADE_DEMO.nome,
            usuario: USUARIO_DEMO.login,
            usuarioNome: USUARIO_DEMO.nome,
            descricao: plano.andamento,
            ...(plano.naCaixa ? { aberto: true } : {}),
          },
          ...anteriores,
        ]);
      }
      return { alvo: processo.protocolo, mudancas: plano.mudancas, aplicado: true, resumo: plano.feito };
    },

    // Entrega 3 · A: PDF fictício montado em memória (uma página por documento, só título e número fictícios), como
    // `blob:` da própria página. Cancelados e sigilosos ficam de fora, como no SEI.
    async gerarPdf(p, idsDocumentos, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
      await esperar(1200 * lat, sinal);
      const docs = base.detalhes.get(p.id)?.documentos ?? [];
      const porIdDoc = new Map(docs.map((d) => [d.id, d]));
      const pedidos = [...new Set(idsDocumentos)];
      const dentro = pedidos.map((id) => porIdDoc.get(id)).filter((d): d is NonNullable<typeof d> => !!d && !d.cancelado && d.nivel !== 'sigiloso');
      const foraDoPdf = pedidos.filter((id) => !dentro.some((d) => d.id === id));
      if (!dentro.length) throw new ErroSei('SEI_ACAO_INDISPONIVEL', `Nenhum dos documentos escolhidos pode entrar no PDF do processo ${p.protocolo} (sem PDF, cancelado ou sem acesso).`);
      const bytes = montarPdfMinimo(`Processo ${p.protocolo} (demonstracao)`, dentro.map((d) => ({
        linhas: [`Processo ${p.protocolo} - demonstracao do SEI Pro Max`, `${d.titulo} (${d.numero})`, '', 'Documento ficticio: no SEI real, aqui viria o conteudo do documento.'],
      })));
      if (ultimoPdf) URL.revokeObjectURL(ultimoPdf);
      ultimoPdf = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      pdfsGerados += 1;
      return { link: ultimoPdf, nome: `SEI-${p.protocolo.replace(/[^\d.-]/g, '_')}.pdf`, foraDoPdf };
    },
    pdfsGerados: () => pdfsGerados,

    async opcoesAcao(p, lista, sinal) {
      if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
      await esperar(200 * lat, sinal);
      return OPCOES_DEMO[lista].map((x) => ({ ...x }));
    },
  };
}
