/**
 * Leitor de documentos .docx. `tests/fixtures/texto-ficticio.docx` foi gravado pela biblioteca `docx` (texto FICTÍCIO);
 * os demais são montados aqui.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { montarZip } from '../../src/adaptadores/demo/planilhaDemo';
import { textoDemo } from '../../src/adaptadores/demo/textoDemo';
import { lerDocumento } from '../../src/dominio/ooxml/docx';
import { contador, tipoDaImagem, type Bloco, type Paragrafo, type TabelaTexto } from '../../src/dominio/ooxml/texto';
import { abrirPacote } from '../../src/dominio/ooxml/pacote';

const abrir = async (b: Uint8Array) => lerDocumento(await abrirPacote(b));
const arquivo = () => new Uint8Array(readFileSync(new URL('../fixtures/texto-ficticio.docx', import.meta.url)));
const texto = (b: Bloco): string =>
  b.tipo === 'p' ? b.itens.map((i) => ('texto' in i ? i.texto : `[${i.alt}]`)).join('') : b.tipo === 'tabela' ? b.linhas.map((l) => l.map((c) => c.blocos.map(texto).join('/')).join('|')).join('\n') : b.tipo === 'caixa' ? `(${b.blocos.map(texto).join('/')})` : '---';
const paragrafos = (bs: Bloco[]) => bs.filter((b): b is Paragrafo => b.tipo === 'p');
const tabela = (bs: Bloco[]) => bs.find((b): b is TabelaTexto => b.tipo === 'tabela')!;

const RELS = (r: string) => `<Relationships>${r}</Relationships>`;
/** Documento mínimo; `corpo` é o miolo de `<w:body>`. */
const comCorpo = (corpo: string, partes: Record<string, string> = {}, rels = '') =>
  montarZip({
    'word/document.xml': `<w:document><w:body>${corpo}</w:body></w:document>`,
    'word/_rels/document.xml.rels': RELS(`<Relationship Id="s" Type="x/styles" Target="styles.xml"/><Relationship Id="n" Type="x/numbering" Target="numbering.xml"/>${rels}`),
    ...partes,
  });
const p = (t: string, pPr = '', rPr = '') => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t>${t}</w:t></w:r></w:p>`;

describe('documento gravado por outro programa', () => {
  it('texto, formatação, listas, notas, cabeçalho, rodapé e alterações', async () => {
    const d = await abrir(arquivo());
    const ps = paragrafos(d.blocos);
    expect(ps[0]).toMatchObject({ titulo: 1 });
    expect(texto(ps[0]!)).toBe('Termo fictício');
    expect(ps[1]).toMatchObject({ alinhar: 'justificado' });
    expect(texto(ps[1]!)).toBe('Texto negrito e vermelho <b>literal</b> & nota1.');
    expect(ps[1]!.itens).toContainEqual(expect.objectContaining({ texto: 'negrito', negrito: true }));
    expect(ps[1]!.itens).toContainEqual(expect.objectContaining({ texto: 'vermelho', cor: '#ff0000', italico: true }));
    expect(ps[1]!.itens).toContainEqual(expect.objectContaining({ texto: '1', posicao: 'sup' }));
    expect(ps.filter((x) => x.marcador).map((x) => `${x.marcador} ${texto(x)}`)).toEqual(['1. Primeiro', '2. Segundo', '2.a) Subitem', '3. Terceiro', expect.stringMatching(/^[•●] Marcador$/)]);
    const link = ps.find((x) => texto(x).startsWith('link'))!;
    expect(texto(link)).toBe('link fictício\tincluído');
    expect(link.itens[0]).toMatchObject({ dica: 'https://exemplo.invalid/pagina' });
    expect(d.temAlteracoes).toBe(true);
    expect(d.notas.map((n) => [n.n, n.blocos.map(texto).join().trim()])).toEqual([[1, 'Nota de rodapé fictícia.']]);
    expect(d.cabecalho.map(texto).join()).toBe('[Brasão fictício]\nÓRGÃO FICTÍCIO');
    expect(d.rodape.map(texto).join()).toBe('Página …');
    expect(d.blocos.map((b) => b.tipo)).toContain('quebra');
  });
  it('tabela com mesclas nas duas direções', async () => {
    const t = tabela((await abrir(arquivo())).blocos);
    expect(t.bordas).toBe(true);
    expect(t.linhas.map((l) => l.map((c) => [c.blocos.map(texto).join(), c.colunas, c.linhas]))).toEqual([
      [['Cabeçalho largo', 2, 1], ['C1', 1, 1]],
      [['Alta', 1, 2], ['B2', 1, 1], ['C2', 1, 1]],
      [['B3', 1, 1], ['C3', 1, 1]],
    ]);
    expect(t.linhas[0]![0]!.fundo).toBe('#1f4e78');
  });
  it('imagem: bytes de dentro do arquivo, com o tipo conferido', async () => {
    const d = await abrir(arquivo());
    const img = paragrafos(d.cabecalho).flatMap((x) => x.itens).find((i) => 'imagem' in i)!;
    expect(img).toMatchObject({ largura: 40, altura: 40 });
    expect((await d.imagem((img as { imagem: string }).imagem))?.type).toBe('image/png');
    expect(await d.imagem('word/nao-existe.png')).toBeNull();
    expect(tipoDaImagem(new TextEncoder().encode('<svg onload="x">'))).toBeNull();
  });
  it('a da demonstração', async () => {
    const d = await abrir(textoDemo());
    expect(tabela(d.blocos).larguras.reduce((s, x) => s + x, 0)).toBeCloseTo(1);
    expect(paragrafos(d.blocos).filter((x) => x.marcador).map((x) => x.marcador)).toEqual(['1.', '2.', '3.']);
    expect(d.base.tamanho).toBeCloseTo(14.7);
  });
});

describe('estrutura e estilos', () => {
  it('estilo herda do anterior, e o parágrafo e o trecho têm a última palavra', async () => {
    const d = await abrir(
      comCorpo(p('a', '<w:pStyle w:val="B"/>', '<w:b w:val="0"/>') + p('b', '<w:pStyle w:val="B"/><w:jc w:val="right"/>') + p('c', '<w:pStyle w:val="X"/>'), {
        'word/styles.xml':
          '<w:styles><w:style w:type="paragraph" w:styleId="A"><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="B"><w:basedOn w:val="A"/><w:rPr><w:i/></w:rPr></w:style><w:style w:styleId="X"><w:basedOn w:val="Y"/></w:style><w:style w:styleId="Y"><w:basedOn w:val="X"/></w:style></w:styles>',
      }),
    );
    const [a, b, c] = paragrafos(d.blocos);
    expect(a).toMatchObject({ alinhar: 'centro', itens: [{ texto: 'a', negrito: false, italico: true, tamanho: 16 }] });
    expect(b).toMatchObject({ alinhar: 'direita', itens: [{ negrito: true }] });
    expect(c!.itens).toEqual([{ texto: 'c' }]);
  });
  it('listas que dividem a definição continuam a contagem; `startOverride` recomeça', async () => {
    const li = (id: number, n = 0) => p('x', `<w:numPr><w:ilvl w:val="${n}"/><w:numId w:val="${id}"/></w:numPr>`);
    const nivel = (i: number, f: string, t: string) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${f}"/><w:lvlText w:val="${t}"/></w:lvl>`;
    const d = await abrir(
      comCorpo([li(1), li(1, 1), li(1, 1), li(2), li(2, 1), li(3), li(3), li(0), li(9)].join(''), {
        'word/numbering.xml': `<w:numbering><w:abstractNum w:abstractNumId="7">${nivel(0, 'upperRoman', '%1 -')}${nivel(1, 'decimal', '%1.%2')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="7"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="7"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="7"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num></w:numbering>`,
      }),
    );
    expect(paragrafos(d.blocos).map((x) => x.marcador)).toEqual(['I -', 'I.1', 'I.2', 'II -', 'II.1', 'I -', 'II -', undefined, undefined]);
  });
  it.each([[27, 'lowerLetter', 'aa'], [4, 'upperRoman', 'IV'], [1994, 'lowerRoman', 'mcmxciv'], [3, 'ordinal', '3º'], [3, 'decimalZero', '03']])('contador %d %s = %s', (n, f, e) => expect(contador(n, f)).toBe(e));
  it('campos: só o resultado; número de página vira reticências; sumário fica', async () => {
    const fc = (t: string) => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`;
    const campo = (cod: string, res: string) => `${fc('begin')}<w:r><w:instrText> ${cod} </w:instrText></w:r>${fc('separate')}<w:r><w:t>${res}</w:t></w:r>${fc('end')}`;
    const d = await abrir(comCorpo(`<w:p>${campo('PAGE', '1')}</w:p><w:p>${campo('PAGEREF _Toc1', '7')}</w:p><w:p><w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>9</w:t></w:r></w:fldSimple></w:p>`));
    expect(d.blocos.map(texto)).toEqual(['…', '7', '…']);
  });
  it('caixa de texto uma vez só, símbolo de caixa marcada, texto oculto fora, controle de conteúdo dentro', async () => {
    const caixa = `<w:txbxContent>${p('na caixa')}</w:txbxContent>`;
    const d = await abrir(
      comCorpo(
        `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${caixa}</w:drawing></mc:Choice><mc:Fallback><w:pict>${caixa}</w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p><w:p><w:r><w:sym w:font="Wingdings" w:char="F0FE"/></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>oculto</w:t></w:r></w:p><w:sdt><w:sdtPr><w:alias w:val="x"/></w:sdtPr><w:sdtContent>${p('controle')}</w:sdtContent></w:sdt>`,
      ),
    );
    expect(d.blocos.map(texto)).toEqual(['(na caixa)', '☒', 'controle']);
  });
  it('imagem de fora do arquivo não é buscada; cor e fonte inválidas são descartadas', async () => {
    const d = await abrir(
      comCorpo(`<w:p><w:r><w:rPr><w:color w:val="red;x:url(//a)"/><w:rFonts w:ascii="A&quot;;b"/></w:rPr><w:t>x</w:t><w:drawing><a:blip r:link="im" r:embed="im"/></w:drawing></w:r></w:p>`, {}, '<Relationship Id="im" Type="x/image" Target="https://exemplo.invalid/a.png" TargetMode="External"/>'),
    );
    expect(paragrafos(d.blocos)[0]!.itens).toEqual([{ texto: 'x' }]);
  });
  it('truncado ou aninhado demais: erro de arquivo, nunca outro', async () => {
    const recusa = (b: Uint8Array) => abrir(b).then(() => 'abriu', (e: Error) => e.name);
    const b = arquivo();
    for (const n of [3, 500, b.length >> 1, b.length - 1]) expect(await recusa(b.slice(0, n)), String(n)).toBe('ErroArquivo');
    expect(await recusa(comCorpo('<w:tbl><w:tr><w:tc>'.repeat(5000)))).toBe('ErroArquivo');
    expect(await recusa(montarZip({ 'word/document.xml': '<w:document/>' }))).toBe('ErroArquivo');
  });
});
