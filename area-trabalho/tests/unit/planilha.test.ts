/**
 * Leitor de planilhas .xlsx. `tests/fixtures/planilha-ficticia.xlsx` foi gravada pelo ExcelJS (dados FICTÍCIOS); as
 * demais são montadas aqui. Os anexos da árvore vêm das telas reais anonimizadas do `sei-nucleo`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { lerArvore } from '../../../sei-nucleo/src/dominio/arvore';
import { planilhaDemo } from '../../src/adaptadores/demo/planilhaDemo';
import { anexosDaArvore, baixarAnexoDoSei } from '../../src/adaptadores/sei/anexos';
import { conteudoDe, detalheDe } from '../../src/adaptadores/sei/mapear';
import { formatar } from '../../src/dominio/ooxml/formato';
import { abrirPacote } from '../../src/dominio/ooxml/pacote';
import { letraDaColuna, MAX_COLUNAS, MAX_LINHAS, type Aba } from '../../src/dominio/ooxml/grade';
import { lerPlanilha } from '../../src/dominio/ooxml/xlsx';
import { abrirZip } from '../../src/dominio/ooxml/zip';
import { montarZip } from '../../src/dominio/ooxml/zipar';
import { paginaDaFixture } from './apoio';

const abrirPlanilha = async (b: Uint8Array) => lerPlanilha(await abrirPacote(b));
const arquivo = () => new Uint8Array(readFileSync(new URL('../fixtures/planilha-ficticia.xlsx', import.meta.url)));
const celula = (a: Aba, ref: string) => {
  const [, letra, n] = /^([A-Z]+)(\d+)$/.exec(ref)!;
  return a.linhas.find((l) => l.n === Number(n))?.celulas[a.colunas.findIndex((c) => c.letra === letra)];
};

/** Pasta mínima com uma aba; `sheet` é o miolo de `<worksheet>`. */
const comAba = (sheet: string, extras: Record<string, string> = {}, p = '') =>
  montarZip({
    'xl/workbook.xml': `<${p}workbook><${p}sheets><${p}sheet name="A &amp; B" sheetId="1" r:id="r1"/></${p}sheets></${p}workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Type="x/worksheet" Target="/xl/a.xml"/><Relationship Id="r2" Type="x/styles" Target="styles.xml"/><Relationship Id="r3" Type="x/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="r4" Type="x/theme" Target="theme.xml"/></Relationships>',
    'xl/a.xml': `<?xml version="1.0"?><${p}worksheet>${sheet}</${p}worksheet>`,
    ...extras,
  });
const abrir = async (b: Uint8Array, i = 0) => (await abrirPlanilha(b)).lerAba(i);

describe('formato de número', () => {
  it.each([
    [1234.5, '', '1234,5'],
    [0.1 + 0.2, 'General', '0,3'],
    [1200, '', '1200'],
    [-0.00000000001, '', '-1E-11'],
    [1234567.891, '#,##0.00', '1.234.567,89'],
    [1.005, '0.00', '1,01'],
    [-5, '#,##0.00', '-5,00'],
    [-0.001, '0.00', '0,00'],
    [-1500, '"R$" #,##0.00;[Red]-"R$" #,##0.00', '-R$ 1.500,00'],
    [1500, '_-"R$"\\ * #,##0.00_-;\\-"R$"\\ * #,##0.00_-;_-"R$"\\ * "-"??_-;_-@_-', 'R$ 1.500,00'],
    [0, '_-"R$"\\ * #,##0.00_-;\\-"R$"\\ * #,##0.00_-;_-"R$"\\ * "-"??_-;_-@_-', 'R$ -'],
    [10, '[$R$-416]\\ #,##0.00', 'R$ 10,00'],
    [0.105, '0.0%', '10,5%'],
    [1, '0%', '100%'],
    [12345678901, '000"."000"."000\\-00', '123.456.789-01'],
    [11987654321, '\\(00\\)\\ 00000\\-0000', '(11) 98765-4321'],
    [7, '0000', '0007'],
    [12345, '0.00E+00', '1,23E+04'],
    [2500000, '0.0,,"M"', '2,5M'],
    [2500000, '#,##0," mil"', '2.500 mil'],
    [1.5, '0.##', '1,5'],
    [2, '0.##', '2'],
    [5, '"Total geral:" 0', 'Total geral: 5'],
    [5, 'General" un."', '5 un.'],
    [-3, '[<0]"neg";0', '-neg'],
    [46023, 'dd/mm/yyyy', '01/01/2026'],
    [46023, 'dd.mm.yyyy', '01.01.2026'],
    [46023.75, 'dd/mm/yyyy hh:mm', '01/01/2026 18:00'],
    [46023.75, 'h:mm AM/PM', '6:00 PM'],
    [46023, 'mmm/yy', 'jan/26'],
    [46023, '[$-F800]dddd, mmmm dd, yyyy', 'quinta-feira, 1 de janeiro de 2026'],
    [1.5, '[h]:mm:ss', '36:00:00'],
    [0.5, 'mm:ss', '00:00'],
    [1, 'dd/mm/yyyy', '01/01/1900'],
    [0.5, '# ?/?', '0,5'],
  ])('%d com "%s" = "%s"', (v, f, esperado) => expect(formatar(v, f)).toBe(esperado));
  it('sistema de datas de 1904', () => expect(formatar(0, 'dd/mm/yyyy', true)).toBe('01/01/1904'));
});

describe('planilha gravada por outro programa', () => {
  it('abas, valores, formatos, mescla, fórmula e linha oculta', async () => {
    const p = await abrirPlanilha(arquivo());
    expect(p.abas).toEqual(['Orçamento', 'Muitas linhas']);
    expect(p.abasOcultas).toBe(1);
    const a = await p.lerAba(0);
    expect(a.colunas.map((c) => c.letra)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(celula(a, 'A1')).toMatchObject({ texto: 'Orçamento fictício 2026', negrito: true, alinhar: 'centro', colunas: 6, linhas: 1 });
    expect(celula(a, 'B1')).toBeUndefined();
    expect(celula(a, 'A2')).toMatchObject({ texto: 'Item', fundo: '#1f4e78', negrito: true });
    expect(a.linhas.find((l) => l.n === 4)!.celulas.map((c) => c?.texto)).toEqual(['Caderno <pautado>', '20', 'R$ 12,35', '246,90', '28/02/2026', '50,0%']);
    expect(celula(a, 'C5')).toMatchObject({ texto: '-R$ 1.500,00', numero: true, alinhar: 'direita' });
    expect(celula(a, 'D3')).toMatchObject({ formula: 'B3*C3' });
    expect(celula(a, 'A7')).toMatchObject({ texto: 'Observação: valores fictícios' });
    expect(celula(a, 'A8')).toMatchObject({ texto: 'Duas\nlinhas', quebrar: true });
    expect(celula(a, 'A9')?.texto).toBe('VERDADEIRO');
    expect(celula(a, 'A11')?.texto).toBe('123.456.789-01');
    expect(celula(a, 'A12')?.texto).toBe('link fictício');
    expect(a.linhas.some((l) => l.n === 10)).toBe(false);
    expect(a).toMatchObject({ linhasOcultas: 1, linhasCortadas: false, colunasCortadas: false, temDesenho: false });
  });
  it('aba com mais linhas que o teto: só o começo, e diz isso', async () => {
    const a = await abrir(arquivo(), 1);
    expect(a.linhas).toHaveLength(MAX_LINHAS);
    expect(a.linhasCortadas).toBe(true);
    expect(a.linhas.at(-1)!.celulas.map((c) => c?.texto)).toEqual(['5000', 'Linha 5000']);
  });
  it('a da demonstração', async () => {
    const a = await abrir(planilhaDemo());
    expect(celula(a, 'D4')?.texto).toBe('R$ 3.348,00');
    expect(celula(a, 'E4')?.texto).toMatch(/^\d\d\/\d\d\/20\d\d$/);
  });
});

describe('variações do formato', () => {
  it('prefixo de espaço de nomes, sem endereços, entidades, erro, booleano, data ISO e fórmula sem valor', async () => {
    const b = comAba(
      '<x:sheetData><x:row><x:c t="inlineStr"><x:is><x:t>&lt;b&gt; &#233; _x000D_\n</x:t></x:is></x:c><x:c t="e"><x:v>#REF!</x:v></x:c><x:c t="b"><x:v>0</x:v></x:c><x:c t="d"><x:v>2026-12-07T00:00:00</x:v></x:c><x:c><x:f>A1&amp;B1</x:f></x:c></x:row></x:sheetData>',
      {},
      'x:',
    );
    expect((await abrirPlanilha(b)).abas).toEqual(['A & B']);
    expect((await abrir(b)).linhas[0]!.celulas.map((c) => c?.texto)).toEqual(['<b> é \n', '#REF!', 'FALSO', '07/12/2026', '=A1&B1']);
  });
  it('textos compartilhados (sem a leitura fonética), cor do tema com tinta e fundo branco ignorado', async () => {
    const a = await abrir(
      comAba('<sheetData><row r="1"><c r="A1" t="s" s="1"><v>0</v></c><c r="B1" t="s" s="2"><v>1</v></c></row></sheetData>', {
        'xl/sharedStrings.xml': '<sst><si><t>um</t><rPh><t>X</t></rPh></si><si><r><t>do</t></r><r><t>is</t></r></si></sst>',
        'xl/theme.xml': '<a:theme><a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="111111"/></a:dk2><a:lt2><a:srgbClr val="EEEEEE"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme></a:theme>',
        'xl/styles.xml': '<styleSheet><fills><fill><patternFill patternType="solid"><fgColor theme="0"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor theme="4" tint="0.5"/></patternFill></fill></fills><cellXfs><xf/><xf fillId="1"/><xf fillId="0"/></cellXfs><dxfs><dxf><fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill></dxf></dxfs></styleSheet>',
      }),
    );
    expect(celula(a, 'A1')).toMatchObject({ texto: 'um', fundo: '#a2b9e2' });
    expect(celula(a, 'B1')).toEqual({ texto: 'dois', alinhar: 'esquerda' });
  });
  it('texto longo avança sobre as vizinhas vazias e para na primeira ocupada', async () => {
    const t = (r: string, x: string) => `<c r="${r}" t="str"><v>${x}</v></c>`;
    const a = await abrir(comAba(`<cols><col min="1" max="5" width="10"/></cols><sheetData><row r="1">${t('A1', 'x'.repeat(60))}${t('D1', 'fim')}</row></sheetData>`));
    expect(a.linhas[0]!.celulas.map((c) => c && (c.colunas ?? 1))).toEqual([3, undefined, undefined, 1]);
  });
  it('coluna oculta sai da mescla; mescla gigante ou sobreposta não passa da grade', async () => {
    const a = await abrir(
      comAba(
        '<cols><col min="2" max="2" hidden="1"/></cols><sheetData><row r="1"><c r="A1"><v>1</v></c><c r="D1"><v>2</v></c></row><row r="2"><c r="A2"><v>3</v></c></row></sheetData><mergeCells><mergeCell ref="A1:C1"/><mergeCell ref="C1:C2"/><mergeCell ref="A2:XFD1048576"/></mergeCells><drawing r:id="d"/>',
      ),
    );
    expect(a.colunas.map((c) => c.letra)).toEqual(['A', 'C', 'D']);
    expect(celula(a, 'A1')).toMatchObject({ colunas: 2, linhas: 1 });
    expect(celula(a, 'C2')).toBeUndefined();
    expect(celula(a, 'A2')).toMatchObject({ colunas: 3, linhas: 1 });
    expect(a).toMatchObject({ colunasOcultas: 1, temDesenho: true });
  });
  it('linha e coluna absurdas não viram uma grade enorme', async () => {
    const a = await abrir(comAba('<sheetData><row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>2</v></c></row><row r="1048576"><c r="A1048576"><v>1</v></c></row></sheetData>'));
    expect(a.linhas).toHaveLength(1);
    expect(a.colunas.length).toBeLessThanOrEqual(MAX_COLUNAS);
    expect(a).toMatchObject({ linhasCortadas: true, colunasCortadas: true });
  });
  it('aba vazia', async () => expect((await abrir(comAba('<sheetData/>'))).linhas).toEqual([]));
  it('letras das colunas', () => expect([1, 26, 27, 702, 703].map(letraDaColuna)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']));
});

describe('arquivo que não é .xlsx, ou malfeito', () => {
  const recusa = (b: Uint8Array) => abrirPlanilha(b).then(() => 'abriu', (e: Error) => `${e.name}: ${e.message}`);
  it('diz o que é, sem citar conteúdo', async () => {
    expect(await recusa(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toMatch(/^ErroArquivo: .*\.ppt\) ou protegido por senha/);
    expect(await recusa(montarZip({ mimetype: 'x', 'content.xml': '<a/>' }))).toMatch(/LibreOffice/);
    expect(await recusa(montarZip({ 'xl/workbook.bin': 'x' }))).toMatch(/\.xlsb/);
    expect(await recusa(montarZip({ 'visio/document.xml': '<VisioDocument/>', '_rels/.rels': '<Relationships><Relationship Id="a" Type="x/officeDocument" Target="visio/document.xml"/></Relationships>' }))).toMatch(/não é uma planilha/);
    expect(await recusa(new TextEncoder().encode('%PDF-1.4'))).toMatch(/não é uma planilha/);
    expect(await recusa(new Uint8Array())).toMatch(/não é uma planilha/);
  });
  it('truncado em qualquer ponto: erro de planilha, nunca outro', async () => {
    const b = arquivo();
    for (const n of [3, 30, 500, b.length >> 1, b.length - 30, b.length - 1]) expect(await recusa(b.slice(0, n)), String(n)).toMatch(/^ErroArquivo: /);
  });
  it('descompressão para no teto', async () => {
    const { texto, cortado } = await abrirZip(arquivo()).texto('xl/worksheets/sheet2.xml', 1000);
    expect(texto).toHaveLength(1000);
    expect(cortado).toBe(true);
  });
});

describe('anexo na árvore do SEI', () => {
  const pagina = paginaDaFixture('sei-nucleo/tests/fixtures/sei41/arvore_completa.html');
  it('o link e o tamanho saem do texto do nó quando o SEI não oferece a visualização', () => {
    const arv = lerArvore(pagina);
    expect(arv.documentos.find((d) => d.id === '160172')!.src).toBe('');
    expect(anexosDaArvore(arv).get('160172')).toMatchObject({ link: expect.stringMatching(/^controlador\.php\?acao=documento_download_anexo&.*id_anexo=26976&.*infra_hash=0{64}$/), tamanho: 5417 });
    const docs = detalheDe(arv, pagina.url).documentos;
    expect(conteudoDe(docs.find((d) => d.id === '160172')!)).toMatchObject({ tipo: 'anexo', automatico: false });
    expect(conteudoDe(docs.find((d) => d.id === '160177')!)).toMatchObject({ tipo: 'indisponivel', url: expect.stringContaining('id_anexo=26977') });
  });

  const url = 'https://sei.exemplo.gov.br/sei/controlador.php?acao=documento_download_anexo';
  const responde = (corpo: BodyInit, cabecalhos: Record<string, string> = {}, status = 200) => vi.fn(async () => new Response(corpo, { status, headers: cabecalhos })) as unknown as typeof fetch;
  it('baixa os bytes, mesmo com "%" no nome do arquivo', async () => {
    const buscar = responde(new Uint8Array([1, 2, 3]), { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="Desconto 50%.xlsx"' });
    expect([...(await baixarAnexoDoSei(buscar, url, 10))]).toEqual([1, 2, 3]);
    expect(buscar).toHaveBeenCalledTimes(1);
  });
  it('arquivo acima do teto: recusa, com ou sem o tamanho no cabeçalho', async () => {
    await expect(baixarAnexoDoSei(responde(new Uint8Array(20)), url, 10)).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
    await expect(baixarAnexoDoSei(responde('', { 'content-length': '999' }), url, 10)).rejects.toMatchObject({ codigo: 'SEI_ACAO_INDISPONIVEL' });
  });
  it('página no lugar do arquivo: exceção do SEI ou resposta inesperada', async () => {
    const tipo = { 'content-type': 'text/html; charset=iso-8859-1' };
    await expect(baixarAnexoDoSei(responde('<div id="divInfraExcecao">Sem acesso.</div>', tipo), url, 999)).rejects.toMatchObject({ codigo: 'SEI_EXCECAO' });
    await expect(baixarAnexoDoSei(responde('<p>outra coisa</p>', tipo), url, 999)).rejects.toMatchObject({ codigo: 'SEI_RESPOSTA_INESPERADA' });
    await expect(baixarAnexoDoSei(responde('x', {}, 404), url, 999)).rejects.toMatchObject({ codigo: 'SEI_RESPOSTA_INESPERADA' });
  });
});
