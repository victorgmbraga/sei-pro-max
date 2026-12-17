/**
 * Leitor de .ods e .odt. `planilha-ficticia.ods` e `texto-ficticio.odt` foram gravados pelo LibreOffice 26.8 (pt-BR) a
 * partir das fixtures .xlsx e .docx (dados FICTÍCIOS): o painel tem de mostrar o mesmo nos dois formatos. Os demais são
 * montados aqui; a numeração e os recuos esperados de `LISTAS` foram conferidos com o desenho do próprio LibreOffice.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { montarZip } from '../../src/adaptadores/demo/planilhaDemo';
import { lerDocumento } from '../../src/dominio/ooxml/docx';
import { MAX_LINHAS, type Aba } from '../../src/dominio/ooxml/grade';
import { juntarBrancos, medida } from '../../src/dominio/ooxml/odf';
import { lerPlanilhaOdf } from '../../src/dominio/ooxml/ods';
import { lerDocumentoOdf } from '../../src/dominio/ooxml/odt';
import { abrirPacote } from '../../src/dominio/ooxml/pacote';
import type { Bloco, Paragrafo, TabelaTexto } from '../../src/dominio/ooxml/texto';
import { lerPlanilha } from '../../src/dominio/ooxml/xlsx';

const fixture = (nome: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${nome}`, import.meta.url)));
const planilha = async (b: Uint8Array) => lerPlanilhaOdf(await abrirPacote(b));
const documento = async (b: Uint8Array) => lerDocumentoOdf(await abrirPacote(b));
const textos = (a: Aba) => a.linhas.map((l) => [l.n, ...l.celulas.map((c) => (c === undefined ? '<' : (c?.texto ?? '')))]);

const MANIFESTO = '<manifest:manifest><manifest:file-entry manifest:full-path="/"/></manifest:manifest>';
const odf = (tipo: string, corpo: string, automaticos = '', partes: Record<string, string> = {}) =>
  montarZip({
    'META-INF/manifest.xml': MANIFESTO,
    'content.xml': `<office:document-content><office:automatic-styles>${automaticos}</office:automatic-styles><office:body><office:${tipo}>${corpo}</office:${tipo}></office:body></office:document-content>`,
    ...partes,
  });
const ods = (aba: string, automaticos = '', partes: Record<string, string> = {}) => odf('spreadsheet', `<table:table table:name="A &amp; B">${aba}</table:table>`, automaticos, partes);
const odt = (corpo: string, automaticos = '', partes: Record<string, string> = {}) => odf('text', corpo, automaticos, partes);
const estilos = (s: string, resto = '') => ({ 'styles.xml': `<office:document-styles><office:styles>${s}</office:styles>${resto}</office:document-styles>` });
const cel = (t: string, a = '') => `<table:table-cell office:value-type="string" ${a}><text:p>${t}</text:p></table:table-cell>`;
const linha = (c: string, a = '') => `<table:table-row ${a}>${c}</table:table-row>`;

const paragrafos = (bs: Bloco[]) => bs.filter((b): b is Paragrafo => b.tipo === 'p');
const texto = (b: Bloco): string =>
  b.tipo === 'p' ? b.itens.map((i) => ('texto' in i ? i.texto : `[${i.alt}]`)).join('') : b.tipo === 'tabela' ? b.linhas.map((l) => l.map((c) => c.blocos.map(texto).join('/')).join('|')).join('\n') : b.tipo === 'caixa' ? `(${b.blocos.map(texto).join('/')})` : '---';

describe('planilha .ods gravada pelo LibreOffice', () => {
  it('mostra o mesmo que o .xlsx de origem', async () => {
    const o = await planilha(fixture('planilha-ficticia.ods'));
    const x = await lerPlanilha(await abrirPacote(fixture('planilha-ficticia.xlsx')));
    expect(o.abas).toEqual(x.abas);
    expect(o.abasOcultas).toBe(1);
    for (const i of [0, 1]) {
      const [a, b] = [await o.lerAba(i), await x.lerAba(i)];
      const semLargura = ({ colunas, linhas, ...resto }: Aba) => ({
        ...resto,
        letras: colunas.map((c) => c.letra),
        linhas: linhas.map((l) => ({ n: l.n, celulas: l.celulas.map((c) => c && { ...c, formula: c.texto === 'VERDADEIRO' ? undefined : c.formula }) })),
      });
      expect(semLargura(a)).toEqual(semLargura(b));
      a.colunas.forEach((c, n) => expect(Math.abs(c.largura - b.colunas[n]!.largura)).toBeLessThan(4));
    }
  });
});

describe('variações do .ods', () => {
  it('repetições: linha e coluna contam, célula vazia até o fim da folha não vira grade', async () => {
    const a = await (
      await planilha(
        ods(
          `<table:table-column table:number-columns-repeated="16384"/>${linha(cel('x', 'table:number-columns-repeated="2"') + '<table:table-cell table:number-columns-repeated="16382"/>', 'table:number-rows-repeated="2"')}${linha('<table:table-cell/>', 'table:number-rows-repeated="3"')}${linha('<table:table-cell/>' + cel('y'))}${linha('<table:table-cell table:style-name="azul" table:number-columns-repeated="16384"/>', 'table:number-rows-repeated="1048570"')}`,
          '<style:style style:name="azul" style:family="table-cell"><style:table-cell-properties fo:background-color="#0000FF"/></style:style>',
        ),
      )
    ).lerAba(0);
    expect(textos(a)).toEqual([[1, 'x', 'x'], [2, 'x', 'x'], [3, '', ''], [4, '', ''], [5, '', ''], [6, '', 'y']]);
    expect(a).toMatchObject({ linhasCortadas: false, colunasCortadas: false });
  });
  it('linhas com fundo entre linhas com texto aparecem; as depois da última, não', async () => {
    const azul = '<table:table-cell table:style-name="azul"/>';
    const a = await (await planilha(ods(linha(cel('a')) + linha(azul) + linha(cel('b')) + linha(azul), '<style:style style:name="azul" style:family="table-cell"><style:table-cell-properties fo:background-color="#0000FF"/></style:style>'))).lerAba(0);
    expect(a.linhas.map((l) => l.celulas[0]?.fundo)).toEqual([undefined, '#0000ff', undefined]);
  });
  it('texto repetido até o fim da folha para no teto, e diz isso', async () => {
    const a = await (await planilha(ods(linha(cel('x', 'table:number-columns-repeated="16384"'), 'table:number-rows-repeated="1048576"')))).lerAba(0);
    expect(a.linhas).toHaveLength(MAX_LINHAS);
    expect(a.colunas).toHaveLength(200);
    expect(a).toMatchObject({ linhasCortadas: true, colunasCortadas: true });
  });
  it('mescla, coluna e linha ocultas, linha e coluna em grupo, estilo da coluna, comentário e desenho fora do texto', async () => {
    const a = await (
      await planilha(
        ods(
          `<table:shapes><draw:frame><draw:text-box><text:p>CAIXA</text:p></draw:text-box></draw:frame></table:shapes><table:table-column table:default-cell-style-name="n"/><table:table-column-group><table:table-column table:visibility="collapse"/></table:table-column-group><table:table-column/>` +
            `<table:table-header-rows>${linha(cel('T', 'table:number-columns-spanned="3"') + '<table:covered-table-cell table:number-columns-repeated="2"/>')}</table:table-header-rows>` +
            linha(cel('oculta'), 'table:visibility="filter"') +
            linha(`<table:table-cell office:value-type="string"><office:annotation><text:p>COMENTARIO</text:p></office:annotation><text:p>a<text:s text:c="2"/><text:span>b</text:span></text:p><text:p>c</text:p></table:table-cell>${cel('some')}${cel('fim')}`),
          '<style:style style:name="n" style:family="table-cell" style:parent-style-name="Forte"/>',
          estilos('<style:style style:name="Forte" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style>'),
        ),
      )
    ).lerAba(0);
    expect(textos(a)).toEqual([[1, 'T', '<'], [3, 'a  b\nc', 'fim']]);
    expect(a.linhas[0]!.celulas[0]).toMatchObject({ colunas: 2, negrito: true });
    expect(a.linhas[1]!.celulas[0]).toMatchObject({ quebrar: true, negrito: true });
    expect(a).toMatchObject({ linhasOcultas: 1, colunasOcultas: 1, temDesenho: true });
  });
  it('valor sem o texto da tela, fórmula legível e erro', async () => {
    const v = (a: string, t = '') => `<table:table-cell ${a}>${t}</table:table-cell>`;
    const a = await (
      await planilha(
        ods(
          linha(
            v('office:value-type="float" office:value="1234.5"') + v('office:value-type="percentage" office:value="0.07"') + v('office:value-type="date" office:date-value="2026-12-17T09:30:00"') + v('office:value-type="time" office:time-value="PT08H05M00S"') + v('office:value-type="boolean" office:boolean-value="false"') +
              v('office:value-type="float" office:value="3" table:formula="of:=SUM([.A1:.B2];[$Outra.C3])"', '<text:p>3</text:p>') + v('office:value-type="string" calcext:value-type="error"', '<text:p>#N/D</text:p>') + v('table:formula="of:=[.A1]"'),
          ),
        ),
      )
    ).lerAba(0);
    const cs = a.linhas[0]!.celulas;
    expect(cs.map((c) => c?.texto)).toEqual(['1234,5', '7%', '17/12/2026 09:30', '08:05:00', 'FALSO', '3', '#N/D', '=A1']);
    expect(cs[5]).toMatchObject({ formula: 'SUM(A1:B2;$Outra.C3)', numero: true, alinhar: 'direita' });
    expect(cs.map((c) => c?.alinhar)).toEqual(['direita', 'direita', 'direita', 'direita', 'centro', 'direita', 'centro', 'esquerda']);
  });
  it('a cópia de planilha externa não é aba; só aba oculta: erro', async () => {
    const fora = `<table:table table:name="'file:///x.ods'#Plan1">${linha(cel('x'))}</table:table>`;
    const p = await planilha(odf('spreadsheet', `<table:table table:name="Um">${linha(cel('1'))}</table:table>${fora}`));
    expect([p.abas, p.abasOcultas]).toEqual([['Um'], 0]);
    await expect(planilha(odf('spreadsheet', fora))).rejects.toThrow(/nenhuma aba/);
  });
});

describe('documento .odt gravado pelo LibreOffice', () => {
  it('mostra o mesmo que o .docx de origem', async () => {
    const o = await documento(fixture('texto-ficticio.odt'));
    const d = await lerDocumento(await abrirPacote(fixture('texto-ficticio.docx')));
    const marcas = (bs: Bloco[]) => paragrafos(bs).filter((p) => p.marcador).map((p) => [p.marcador, p.esquerda, p.primeira, texto(p)]);
    // O LibreOffice põe um parágrafo vazio entre a tabela e a quebra.
    const cheios = (bs: Bloco[]) => bs.map(texto).filter(Boolean);
    expect(cheios(o.blocos)).toEqual(cheios(d.blocos));
    expect(marcas(o.blocos)).toEqual(marcas(d.blocos));
    expect(marcas(o.blocos).map((m) => m[0])).toEqual(['1.', '2.', '2.a)', '3.', '●']);
    for (const k of ['cabecalho', 'rodape'] as const) expect(o[k].map(texto)).toEqual(d[k].map(texto));
    expect(o.notas.map((n) => [n.n, n.blocos.map(texto).join()])).toEqual([[1, 'Nota de rodapé fictícia.']]);
    expect(o).toMatchObject({ temAlteracoes: true, temComentarios: false, cortado: false, largura: d.largura, margem: d.margem });
    const ps = paragrafos(o.blocos);
    expect(ps[0]).toMatchObject({ titulo: 1 });
    expect(ps[1]).toMatchObject({ alinhar: 'justificado' });
    expect(ps[1]!.itens).toContainEqual(expect.objectContaining({ texto: 'vermelho', cor: '#ff0000', italico: true }));
    expect(ps.flatMap((p) => p.itens)).toContainEqual(expect.objectContaining({ texto: 'link fictício', dica: 'https://exemplo.invalid/pagina' }));
    const tabela = (bs: Bloco[]) => (bs.find((b) => b.tipo === 'tabela') as TabelaTexto).linhas.map((l) => l.map((c) => [c.colunas, c.linhas, c.fundo]));
    expect(tabela(o.blocos)).toEqual(tabela(d.blocos));
    const img = paragrafos(o.cabecalho).flatMap((p) => p.itens).find((i) => 'imagem' in i) as { imagem: string };
    expect(img).toMatchObject({ largura: 40, altura: 40, alt: 'Brasão fictício' });
    expect((await o.imagem(img.imagem))?.type).toBe('image/png');
  });
});

const nivel = (n: number, atributos: string, props: string) => `<text:list-level-style-number text:level="${n}" ${atributos}><style:list-level-properties ${props}</style:list-level-properties></text:list-level-style-number>`;
const rotulo = (margem: string) => `text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment fo:text-indent="-0.5cm" fo:margin-left="${margem}"/>`;
const LISTAS = estilos(
  `<style:style style:name="Da_20_Lista" style:family="paragraph" style:list-style-name="L1"><style:paragraph-properties fo:margin-left="3cm" fo:text-indent="0cm"/></style:style>
  <text:outline-style><text:outline-level-style text:level="1" style:num-format="I" style:num-suffix=" -"/><text:outline-level-style text:level="2" style:num-format="1" text:display-levels="2" style:num-suffix="."/></text:outline-style>
  <text:list-style style:name="L1">${nivel(1, 'style:num-format="1" style:num-suffix="."', rotulo('1cm'))}${nivel(2, 'style:num-format="1" text:display-levels="2" style:num-suffix="."', rotulo('2cm'))}${nivel(3, 'style:num-format="a" style:num-prefix="(" style:num-suffix=")"', 'text:space-before="1cm" text:min-label-width="0.5cm">')}</text:list-style>`,
);

describe('estrutura do .odt', () => {
  const par = (t: string, e = '') => `<text:p text:style-name="${e}">${t}</text:p>`;
  const item = (c: string, a = '') => `<text:list-item ${a}>${c}</text:list-item>`;
  const lista = (c: string, a = '') => `<text:list text:style-name="L1" ${a}>${c}</text:list>`;
  const marcas = (bs: Bloco[]) => paragrafos(bs).map((p) => `${p.marcador ?? ''}|${Math.round(p.esquerda ?? 0)}|${Math.round(p.primeira ?? 0)}|${texto(p)}`);

  it('listas: níveis, segundo parágrafo do item, lista que continua outra, início próprio e estilo que traz a lista', async () => {
    const d = await documento(
      odt(
        lista(item(par('Um') + par('segundo')) + item(par('Dois') + `<text:list>${item(par('Dois um') + `<text:list>${item(par('Fundo'))}</text:list>`)}${item(par('Dois dois'))}</text:list>`) + `<text:list-header>${par('Sem número')}</text:list-header>`, 'xml:id="l1"') +
          par('Entre') +
          lista(item(par('Três')), 'text:continue-list="l1"') +
          lista(item(par('Novo'))) +
          lista(item(`<text:list>${item(par('Direto no dois'))}</text:list>`), 'text:continue-numbering="true"') +
          lista(item(par('Sete', 'Da_20_Lista'), 'text:start-value="7"')),
        '',
        LISTAS,
      ),
    );
    expect(marcas(d.blocos)).toEqual(['1.|38|-19|Um', '|38|0|segundo', '2.|38|-19|Dois', '2.1.|76|-19|Dois um', '(a)|57|-19|Fundo', '2.2.|76|-19|Dois dois', '|38|0|Sem número', '|0|0|Entre', '3.|38|-19|Três', '1.|38|-19|Novo', '1.1.|76|-19|Direto no dois', '7.|113|0|Sete']);
  });
  it('títulos numerados', async () => {
    const h = (n: number, t: string, a = '') => `<text:h text:outline-level="${n}" ${a}>${t}</text:h>`;
    const d = await documento(odt(h(1, 'A') + h(2, 'B') + h(2, 'C') + h(1, 'D') + h(2, 'E') + h(1, 'F', 'text:is-list-header="true"'), '', LISTAS));
    expect(paragrafos(d.blocos).map((p) => `${p.titulo} ${p.marcador ?? ''} ${texto(p)}`)).toEqual(['1 I - A', '2 I.1. B', '2 I.2. C', '1 II - D', '2 II.1. E', '1  F']);
  });
  it('brancos, tamanho em porcentagem, oculto, sobrescrito, campo de página, seção escondida, índice', async () => {
    const d = await documento(
      odt(
        par(' Metade  de\n  <text:span> x</text:span><text:s text:c="3"/>y<text:tab/><text:span text:style-name="O">OCULTO</text:span><text:span text:style-name="S">2</text:span>', 'M') +
          `<text:section text:display="none">${par('ESCONDIDA')}</text:section><text:section>${par('Na seção')}</text:section>` +
          `<text:table-of-content><text:table-of-content-source><text:index-title-template>MODELO</text:index-title-template></text:table-of-content-source><text:index-body>${par('Sumário <text:page-number>9</text:page-number>')}</text:index-body></text:table-of-content>`,
        '<style:style style:name="O" style:family="text"><style:text-properties text:display="none"/></style:style><style:style style:name="S" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>',
        estilos('<style:default-style style:family="paragraph"><style:text-properties fo:font-size="12pt"/></style:default-style><style:style style:name="G" style:family="paragraph"><style:text-properties fo:font-size="30pt"/></style:style><style:style style:name="M" style:family="paragraph" style:parent-style-name="G"><style:text-properties fo:font-size="50%"/></style:style>'),
      ),
    );
    expect(d.blocos.map(texto)).toEqual(['Metade de x   y\t2', 'Na seção', 'Sumário …']);
    expect(d.base.tamanho).toBe(16);
    expect(paragrafos(d.blocos)[0]!.itens).toEqual([{ texto: 'Metade de x   y\t', tamanho: 20 }, { texto: '2', tamanho: 20, posicao: 'sup' }]);
  });
  it('caixa de texto, imagem presa à página, imagem de fora do arquivo, comentário e nota', async () => {
    const quadro = (c: string) => `<draw:frame svg:width="2.54cm">${c}<svg:title>foto</svg:title></draw:frame>`;
    const d = await documento(
      odt(
        quadro('<draw:image xlink:href="Pictures/a.svg"/><draw:image xlink:href="./Pictures/a.png"/>') +
          par(quadro(`<draw:text-box>${par('Na caixa')}</draw:text-box>`)) +
          par(`fora${quadro('<draw:image xlink:href="https://exemplo.invalid/x.png"/>')}<office:annotation>${par('COMENTARIO')}</office:annotation><text:note><text:note-citation>i</text:note-citation><text:note-body>${par('Fim')}</text:note-body></text:note>`),
        '',
        { 'Pictures/a.svg': '<svg/>', 'Pictures/a.png': 'x' },
      ),
    );
    expect(d.blocos.map(texto)).toEqual(['[foto]', '(Na caixa)', 'fora1']);
    expect(paragrafos(d.blocos)[0]!.itens).toEqual([{ imagem: 'Pictures/a.png', largura: 96, altura: 0, alt: 'foto' }]);
    expect(await d.imagem('Pictures/a.svg')).toBeNull();
    expect(d.temComentarios).toBe(true);
    expect(d.notas.map((n) => [n.n, n.blocos.map(texto)])).toEqual([[1, ['Fim']]]);
  });
  it('página: medidas, cabeçalho da primeira, quebras; a primeira página não é quebra', async () => {
    const quebra = '<style:paragraph-properties fo:break-before="page"/>';
    const d = await documento(
      odt(
        par('um', 'P1') + par('dois', 'P2'),
        `<style:style style:name="P1" style:family="paragraph" style:master-page-name="Oficio"/><style:style style:name="P2" style:family="paragraph">${quebra}</style:style>`,
        estilos('', `<office:automatic-styles><style:style style:name="P1" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/></style:style><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="21cm" fo:margin="2cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard"/><style:master-page style:name="Oficio" style:page-layout-name="pm"><style:header>${par('Demais')}</style:header><style:header-first>${par('Timbre', 'P1')}</style:header-first><style:footer style:display="false">${par('NAO')}</style:footer></style:master-page></office:master-styles>`),
      ),
    );
    expect(d.blocos.map(texto)).toEqual(['um', '---', 'dois']);
    expect(d.cabecalho).toMatchObject([{ alinhar: 'centro', itens: [{ texto: 'Timbre' }] }]);
    expect(d.rodape).toEqual([]);
    expect([Math.round(d.largura), Math.round(d.margem)]).toEqual([794, 76]);
  });
  it('cor e fonte inválidas são descartadas; estilo que herda de si mesmo não trava', async () => {
    const d = await documento(odt(par('x', 'A'), '<style:style style:name="A" style:family="paragraph" style:parent-style-name="B"><style:text-properties fo:color="red;x:url(a)" fo:font-family="a;b{}"/></style:style><style:style style:name="B" style:family="paragraph" style:parent-style-name="A"/>'));
    const [t] = paragrafos(d.blocos)[0]!.itens as Array<{ cor?: string; fonte?: string }>;
    expect([t!.cor, t!.fonte]).toEqual([undefined, undefined]);
  });
});

describe('arquivo ODF que o painel não abre', () => {
  const recusa = (b: Uint8Array) => abrirPacote(b).then(() => 'abriu', (e: Error) => `${e.name}: ${e.message}`);
  it('senha, desenho e zip qualquer', async () => {
    const cifrado = '<manifest:manifest><manifest:file-entry manifest:full-path="content.xml"><manifest:encryption-data/></manifest:file-entry></manifest:manifest>';
    expect(await recusa(montarZip({ 'META-INF/manifest.xml': cifrado, 'content.xml': 'lixo' }))).toMatch(/^ErroArquivo: .*protegido por senha/);
    // Versões novas do LibreOffice cifram o arquivo inteiro numa parte só.
    expect(await recusa(montarZip({ 'META-INF/manifest.xml': cifrado, 'encrypted-package': 'lixo' }))).toMatch(/protegido por senha/);
    expect(await recusa(odf('drawing', ''))).toMatch(/não é planilha, documento de texto nem apresentação/);
    expect(await recusa(montarZip({ 'META-INF/manifest.xml': MANIFESTO, 'a.txt': 'x' }))).toMatch(/não é uma planilha/);
  });
  it('truncado em qualquer ponto: erro de arquivo, nunca outro', async () => {
    const b = fixture('texto-ficticio.odt');
    for (let n = 0; n < b.length; n += 997) expect(await documento(b.slice(0, n)).then(() => 'abriu', (e: Error) => e.name), String(n)).toBe('ErroArquivo');
  });
  it('medidas e brancos', () => {
    expect([medida('2.54cm'), medida('-12pt'), medida('1in'), medida('50%'), medida('x')]).toEqual([96, -16, 96, undefined, undefined]);
    expect([juntarBrancos(' a \n b', true), juntarBrancos(' a', false)]).toEqual(['a b', ' a']);
  });
});
