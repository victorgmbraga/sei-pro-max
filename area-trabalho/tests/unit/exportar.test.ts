/** Exportação da lista para .xlsx. Dados fictícios; o arquivo é lido de volta pelo leitor de planilhas do painel. */
import { describe, expect, it } from 'vitest';
import { tabelaDaLista } from '../../src/dominio/exportar';
import { gravarXlsx } from '../../src/dominio/ooxml/gravarXlsx';
import { abrirPacote } from '../../src/dominio/ooxml/pacote';
import { lerPlanilha } from '../../src/dominio/ooxml/xlsx';
import { abrirZip } from '../../src/dominio/ooxml/zip';
import { ctx, HOJE, processo } from './apoio';

const NINGUEM: ReadonlySet<string> = new Set();
const valores = async (b: Uint8Array) => {
  const p = await lerPlanilha(await abrirPacote(b));
  return (await p.lerAba(0)).linhas.map((l) => l.celulas.map((c) => c?.texto ?? ''));
};
const xml = async (b: Uint8Array) => (await abrirZip(b).texto('xl/worksheets/sheet1.xml', 1e8)).texto;

describe('exportar a lista', () => {
  it('leva as linhas na ordem dada, só com as colunas que têm valor, e datas de verdade', async () => {
    const t = tabelaDaLista(
      [
        processo({
          protocolo: '00001.000002/2026-02', tipo: 'Ofício', especificacao: 'Compra <A> & "B"', naoVisualizado: true,
          atribuicao: { sigla: 'fulana', nome: 'Fulana Fictícia' },
          marcadores: [{ nome: 'Urgência', cor: 'azul', texto: 'cobrar' }, { nome: 'Lei', cor: 'verde', texto: '' }],
          prazo: { idProcedimento: '1', origem: 'nativo', vencimento: '2026-12-10', hora: '18:00' },
        }),
        processo({ protocolo: '00001.000001/2026-01', tipo: 'Ofício', especificacao: '', grupo: 'gerados', ultimaMov: '2026-12-01' }),
      ],
      ctx(),
      NINGUEM,
    );
    expect(HOJE).toBe('2026-12-07');
    expect(t.colunas.map((c) => c.titulo)).toEqual([
      'Processo', 'Tipo', 'Especificação', 'Responsável', 'Nome do responsável', 'Marcadores', 'Vencimento', 'Situação do prazo', 'Última movimentação', 'Dias sem movimentação', 'Não visualizado', 'Na unidade',
    ]);
    const b = await gravarXlsx('Recebidos', t.colunas, t.linhas);
    const [, um, dois] = await valores(b);
    expect(um).toEqual(['00001.000002/2026-02', 'Ofício', 'Compra <A> & "B"', 'fulana', 'Fulana Fictícia', 'Urgência: cobrar; Lei', '10/12/2026', 'vence em 3 dias às 18:00', '', '', 'Sim', 'Recebido']);
    expect(dois).toEqual(['00001.000001/2026-01', 'Ofício', '', '', '', '', '', '', '01/12/2026', '6', '', 'Gerado']);
    expect(await xml(b)).toContain('<autoFilter ref="A1:L3"/>');
  });

  it('sigiloso fica de fora e é contado; fora da caixa não vira "recebido"', () => {
    const fora = processo();
    const t = tabelaDaLista([processo({ sigiloso: true, protocolo: '00001.999999/2026-99' }), fora], ctx(), new Set([fora.id]));
    expect(t).toMatchObject({ sigilosos: 1, linhas: [expect.arrayContaining(['Fora da caixa'])] });
    expect(JSON.stringify(t)).not.toContain('999999');
  });

  it('texto do SEI nunca vira fórmula, nem quebra o XML', async () => {
    const maus = ['=HYPERLINK("http://exemplo.invalid","x")', '+1', '-1', '@a', '\u0000\u0008a\ud800b\uffff', 'linha 1\nlinha 2', '😀 ç', '</t><c>'];
    const b = await gravarXlsx("a/b:[c]*?'".repeat(9), [{ titulo: 'T', largura: 10 }], maus.map((m) => [m]));
    expect(await xml(b)).not.toMatch(/<f[ >]/);
    expect((await valores(b)).slice(1).flat()).toEqual([...maus.slice(0, 4), 'ab', ...maus.slice(5)]);
    const livro = (await abrirZip(b).texto('xl/workbook.xml', 1e6)).texto;
    expect(/<sheet name="([^"]*)"/.exec(livro)![1]).toMatch(/^[^[\]:*?/\\]{1,31}$/);
  });

  it('12.000 processos (o teto da caixa) saem num arquivo pequeno', async () => {
    const t = tabelaDaLista(Array.from({ length: 12_000 }, () => processo()), ctx(), NINGUEM);
    const b = await gravarXlsx('Recebidos', t.colunas, t.linhas);
    expect(b.length).toBeLessThan(3_000_000);
    expect((await xml(b)).match(/<row /g)).toHaveLength(12_001);
  });
});
