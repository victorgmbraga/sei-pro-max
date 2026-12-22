/**
 * A lista que está na tela (visão, filtro e ordem) como tabela de planilha. Só o que já está em memória: nada é lido do
 * SEI. Processo sigiloso fica de fora, porque o arquivo sai do navegador. Coluna sem nenhum valor não aparece.
 */
import { observacaoDoAcompanhamento } from './externos';
import type { ColunaXlsx, ValorCelula } from './ooxml/gravarXlsx';
import { diasNaCaixa, diasParado, resumoDoPrazo, responsavelDe, type Ctx, type Processo } from './processos';

type Coluna = ColunaXlsx & { valor: (p: Processo, ctx: Ctx, fora: boolean) => ValorCelula };

const sim = (v: boolean | undefined) => (v ? 'Sim' : '');
const data = (d: string | undefined): ValorCelula => (d ? { data: d } : null);

const COLUNAS: readonly Coluna[] = [
  { titulo: 'Processo', largura: 26, valor: (p) => p.protocolo },
  { titulo: 'Tipo', largura: 36, valor: (p) => p.tipo },
  { titulo: 'Especificação', largura: 50, valor: (p) => p.especificacao },
  { titulo: 'Interessados', largura: 36, valor: (p) => p.interessados },
  { titulo: 'Responsável', largura: 20, valor: responsavelDe },
  { titulo: 'Nome do responsável', largura: 30, valor: (p) => (p.atribuicao && p.atribuicao.nome !== p.atribuicao.sigla ? p.atribuicao.nome : '') },
  { titulo: 'Marcadores', largura: 32, valor: (p) => p.marcadores.map((m) => (m.texto ? `${m.nome}: ${m.texto}` : m.nome)).join('; ') },
  { titulo: 'Vencimento', largura: 13, valor: (p) => data(p.prazo?.vencimento) },
  { titulo: 'Situação do prazo', largura: 24, valor: (p, ctx) => [resumoDoPrazo(p, ctx)?.texto, p.prazo?.vencimento && p.prazo.hora ? `às ${p.prazo.hora}` : ''].filter(Boolean).join(' ') },
  { titulo: 'Retorno programado', largura: 34, valor: (p) => p.retornos.map((r) => `${r.descricao}${r.atrasado ? ' (atrasado)' : ''}`).join('; ') },
  { titulo: 'Última movimentação', largura: 20, valor: (p) => data(p.ultimaMov) },
  { titulo: 'Dias sem movimentação', largura: 22, valor: diasParado },
  { titulo: 'Dias na caixa', largura: 14, valor: diasNaCaixa },
  { titulo: 'Anotação', largura: 44, valor: (p) => p.anotacao?.texto },
  { titulo: 'Autor da anotação', largura: 20, valor: (p) => p.anotacao?.autor },
  { titulo: 'Grupo do acompanhamento', largura: 26, valor: (p) => p.acompanhamentoGrupo },
  { titulo: 'Observação do acompanhamento', largura: 40, valor: observacaoDoAcompanhamento },
  { titulo: 'Não visualizado', largura: 16, valor: (p) => sim(p.naoVisualizado) },
  { titulo: 'Documento novo', largura: 16, valor: (p) => sim(p.documentoNovo) },
  { titulo: 'Urgente', largura: 10, valor: (p) => sim(p.urgente) },
  // Fora da caixa (favorito, histórico), o grupo é só um preenchimento interno: não se diz que foi recebido ou gerado.
  { titulo: 'Na unidade', largura: 16, valor: (p, _, fora) => (fora ? 'Fora da caixa' : p.grupo === 'gerados' ? 'Gerado' : 'Recebido') },
];

export interface TabelaExportada {
  colunas: ColunaXlsx[];
  linhas: ValorCelula[][];
  sigilosos: number;
}

export function tabelaDaLista(processos: readonly Processo[], ctx: Ctx, foraDaCaixa: ReadonlySet<string>): TabelaExportada {
  const abertos = processos.filter((p) => !p.sigiloso);
  const linhas = abertos.map((p) => COLUNAS.map((c) => c.valor(p, ctx, foraDaCaixa.has(p.id))));
  const usadas = COLUNAS.map((_, i) => i).filter((i) => i === 0 || linhas.some((l) => l[i] !== '' && l[i] !== null && l[i] !== undefined));
  return {
    colunas: usadas.map((i) => ({ titulo: COLUNAS[i]!.titulo, largura: COLUNAS[i]!.largura })),
    linhas: linhas.map((l) => usadas.map((i) => l[i])),
    sigilosos: processos.length - abertos.length,
  };
}
