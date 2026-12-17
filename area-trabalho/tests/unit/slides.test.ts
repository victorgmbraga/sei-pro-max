/**
 * Leitor de .pptx e .odp. `slides-ficticios.pptx` foi gravado pelo python-pptx e `slides-ficticios.odp` pelo LibreOffice 26.8
 * a partir dele (dados FICTÍCIOS): o painel tem de mostrar o mesmo nos dois. Os demais são montados aqui.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { montarZip } from '../../src/adaptadores/demo/planilhaDemo';
import { lerApresentacaoOdf } from '../../src/dominio/ooxml/odp';
import { abrirPacote } from '../../src/dominio/ooxml/pacote';
import { lerApresentacao } from '../../src/dominio/ooxml/pptx';
import { formaPronta, type Apresentacao, type Elemento, type Slide } from '../../src/dominio/ooxml/slides';
import type { Bloco, Paragrafo, Trecho } from '../../src/dominio/ooxml/texto';

const fixture = (tipo: string) => new Uint8Array(readFileSync(new URL(`../fixtures/slides-ficticios.${tipo}`, import.meta.url)));
const abrir = async (b: Uint8Array): Promise<Apresentacao> => {
  const p = await abrirPacote(b);
  expect(p.tipo).toBe('slides');
  return p.formato === 'odf' ? lerApresentacaoOdf(p) : lerApresentacao(p);
};
const primeiro = async (b: Uint8Array) => (await abrir(b)).lerSlide(0);

type DoTipo<T extends Elemento['tipo']> = Elemento & { tipo: T };
const doTipo = <T extends Elemento['tipo']>(s: Slide, tipo: T) => s.elementos.filter((e): e is DoTipo<T> => e.tipo === tipo);
const paragrafos = (bs: Bloco[] = []) => bs.filter((b): b is Paragrafo => b.tipo === 'p');
const texto = (bs: Bloco[] = []) => paragrafos(bs).map((p) => `${p.marcador ? `${p.marcador} ` : ''}${p.itens.map((i) => ('texto' in i ? i.texto : '')).join('')}`).join('/');
const textos = (s: Slide) => doTipo(s, 'forma').flatMap((e) => (e.texto ? [texto(e.texto.blocos)] : []));
const comTexto = (s: Slide, t: string) => doTipo(s, 'forma').find((e) => texto(e.texto?.blocos).includes(t))!;

// .pptx montado -----------------------------------------------------------------------------------------------------------
const rels = (...r: Array<[string, string, string, boolean?]>) =>
  `<Relationships>${r.map(([id, tipo, alvo, fora]) => `<Relationship Id="${id}" Type="x/${tipo}" Target="${alvo}"${fora ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
const pptx = (corpo: string, partes: Record<string, string> = {}, antes = '') =>
  montarZip({
    '_rels/.rels': rels(['a', 'officeDocument', 'ppt/presentation.xml']),
    'ppt/presentation.xml': '<p:presentation><p:sldIdLst><p:sldId id="256" r:id="s1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels': rels(['s1', 'slide', 'slides/slide1.xml']),
    'ppt/slides/slide1.xml': `<p:sld><p:cSld>${antes}<p:spTree>${corpo}</p:spTree></p:cSld></p:sld>`,
    'ppt/slides/_rels/slide1.xml.rels': rels(['l', 'slideLayout', '../slideLayouts/l.xml'], ['fora', 'image', 'https://exemplo.invalid/a.png', true]),
    'ppt/slideLayouts/l.xml': '<p:sldLayout><p:cSld><p:spTree/></p:cSld></p:sldLayout>',
    'ppt/slideLayouts/_rels/l.xml.rels': rels(['m', 'slideMaster', '../slideMasters/m.xml']),
    'ppt/slideMasters/m.xml': '<p:sldMaster><p:cSld><p:spTree/></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1"/></p:sldMaster>',
    'ppt/slideMasters/_rels/m.xml.rels': rels(['t', 'theme', '../theme/t.xml']),
    'ppt/theme/t.xml': '<a:theme><a:themeElements><a:clrScheme><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:accent1><a:srgbClr val="4472C4"/></a:accent1></a:clrScheme></a:themeElements></a:theme>',
    ...partes,
  });
const xfrm = (x: number, y: number, w: number, h: number, a = '', resto = '') => `<a:xfrm ${a}><a:off x="${x * 9525}" y="${y * 9525}"/><a:ext cx="${w * 9525}" cy="${h * 9525}"/>${resto}</a:xfrm>`;
const forma = (props: string, txBody = '', geo = '<a:prstGeom prst="rect"/>', lugar = xfrm(10, 20, 100, 50)) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/></p:nvSpPr><p:spPr>${lugar}${geo}${props}</p:spPr>${txBody ? `<p:txBody>${txBody}</p:txBody>` : ''}</p:sp>`;
const solido = (cor: string) => `<a:solidFill>${cor}</a:solidFill>`;
const VERDE = solido('<a:srgbClr val="00B050"/>');
const par = (t: string, pPr = '') => `<a:p>${pPr}<a:r><a:t>${t}</a:t></a:r></a:p>`;

// .odp montado ------------------------------------------------------------------------------------------------------------
const odp = (corpo: string, automaticos = '', pagina = '', antes = '') =>
  montarZip({
    'META-INF/manifest.xml': '<manifest:manifest><manifest:file-entry manifest:full-path="/"/></manifest:manifest>',
    'content.xml': `<office:document-content><office:automatic-styles>${automaticos}</office:automatic-styles><office:body><office:presentation>${antes}<draw:page draw:name="p1" draw:master-page-name="M" ${pagina}>${corpo}</draw:page></office:presentation></office:body></office:document-content>`,
    'styles.xml': `<office:document-styles><office:automatic-styles><style:page-layout style:name="PM"><style:page-layout-properties fo:page-width="25.4cm" fo:page-height="19.05cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="M" style:page-layout-name="PM"><draw:frame presentation:class="footer" svg:x="1cm" svg:y="18cm" svg:width="5cm" svg:height="1cm"><draw:text-box><text:p><presentation:footer/></text:p></draw:text-box></draw:frame><draw:frame presentation:class="page-number" svg:x="20cm" svg:y="18cm" svg:width="5cm" svg:height="1cm"><draw:text-box><text:p>Pág. <text:page-number>&lt;número&gt;</text:page-number></text:p></draw:text-box></draw:frame></style:master-page></office:master-styles></office:document-styles>`,
  });
const grafico = (nome: string, props: string, resto = '') => `<style:style style:name="${nome}" style:family="graphic"><style:graphic-properties ${props}/>${resto}</style:style>`;
const LUGAR = 'svg:x="2.54cm" svg:y="1in" svg:width="5.08cm" svg:height="2.54cm"';

describe.each(['pptx', 'odp'])('slides-ficticios.%s', (tipo) => {
  it('slides, título, anotações e o que fica de fora', async () => {
    const a = await abrir(fixture(tipo));
    expect([Math.round(a.largura), Math.round(a.altura), a.slides, a.ocultos, a.cortada]).toEqual([960, 720, [1, 2, 3, 4], 1, false]);
    const s = await Promise.all(a.slides.map((_, i) => a.lerSlide(i)));
    expect(s.map((x) => x.titulo)).toEqual(['Plano de contratação fictício', 'Etapas', 'Custos', 'Gráfico']);
    expect(s.map((x) => texto(x.anotacoes))).toEqual(['Anotação fictícia do apresentador.', '', '', '']);
    expect(doTipo(s[3]!, 'ausente').map((e) => e.nome)).toEqual([tipo === 'odp' ? 'Gráfico ou objeto' : 'Gráfico']); // o .odp não diz qual dos dois é
    expect(s[3]!.fundo?.cor).toBe('#1f4e78');
  });
  it('níveis da lista: marcador, tamanho, recuo e o destaque de um trecho', async () => {
    const s = await (await abrir(fixture(tipo))).lerSlide(1);
    const ps = paragrafos(comTexto(s, 'Levantamento').texto!.blocos);
    expect(texto(ps)).toBe('• Levantamento <b>literal</b> & pesquisa/– Três orçamentos/• Mapa comparativo/• Assinatura do contrato');
    const tamanhos = ps.map((p) => (p.itens[0] as Trecho).tamanho!);
    expect(tamanhos[0]).toBeGreaterThan(tamanhos[1]!);
    expect(tamanhos[1]).toBeGreaterThan(tamanhos[2]!);
    expect(ps[3]!.itens[0]).toMatchObject({ negrito: true, cor: '#ff0000' });
  });
  it('tabela com mescla, imagem, giro e alinhamento', async () => {
    const a = await abrir(fixture(tipo));
    const s = await a.lerSlide(2);
    const { tabela } = doTipo(s, 'tabela')[0]!;
    expect(tabela.linhas.map((l) => l.celulas.map((c) => texto(c.blocos)))).toEqual([['Item', 'Qtd.', 'Valor'], ['Licença', '50', 'R$ 18.500,00'], ['Suporte/12', 'R$ 33.000,00']]);
    expect(tabela.linhas[2]!.celulas[0]!.colunas).toBe(2);
    expect(tabela.linhas[0]!.celulas[0]!.fundo).toBe('#4f81bd');
    const img = doTipo(s, 'imagem')[0]!;
    expect([img.alt, Math.round(img.x), Math.round(img.largura)]).toEqual(['Brasão fictício', 718, 113]);
    expect((await a.imagem(img.imagem))?.size).toBeGreaterThan(50);
    expect(doTipo(s, 'forma').map((e) => Math.round(e.giro))).toContain(30);
    expect(comTexto(s, 'Forma com texto').fundo?.cor).toBe('#c0504d');
    expect(paragrafos(comTexto(s, 'Caixa à direita').texto!.blocos)[0]!.alinhar).toBe('direita');
  });
  it('truncado em qualquer ponto: erro de arquivo, nunca outro', async () => {
    const b = fixture(tipo);
    for (let n = 0; n < b.length; n += 997) expect(await abrirPacote(b.slice(0, n)).then(() => 'abriu', (e: Error) => e.name), String(n)).toBe('ErroArquivo');
  });
});

describe('variações do .pptx', () => {
  it('cor do tema com brilho, transparência e cor inválida', async () => {
    const s = await primeiro(pptx([
      forma(solido('<a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr>')),
      forma(solido('<a:schemeClr val="bg1"/>')),
      forma(solido('<a:srgbClr val="FF0000"><a:alpha val="40000"/></a:srgbClr>')),
      forma(solido('<a:srgbClr val="red;background:url(x)"/>'), par('fica')),
    ].join('')));
    const f = doTipo(s, 'forma').map((e) => e.fundo);
    expect(f[0]!.cor).toMatch(/^#[12][0-9a-f]3[0-9a-f]6[0-9a-f]$/); // metade do brilho de #4472c4
    expect(f[1]!.cor).toBe('#ffffff');
    expect(f[2]).toEqual({ cor: '#ff0000', opacidade: 0.4 });
    expect(JSON.stringify(s)).not.toContain('url');
  });
  it('lugar, texto e corpo do marcador vêm do leiaute e do mestre; o exemplo deles não aparece', async () => {
    const ph = (corpo: string, spPr = '') => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>${spPr}</p:spPr><p:txBody>${corpo}</p:txBody></p:sp>`;
    const s = await primeiro(pptx(ph(par('Meu título')), {
      'ppt/slideLayouts/l.xml': `<p:sldLayout><p:cSld><p:spTree>${ph(`<a:bodyPr anchor="b"/>${par('Clique para editar')}`, xfrm(30, 40, 500, 60))}</p:spTree></p:cSld></p:sldLayout>`,
      'ppt/slideMasters/m.xml': `<p:sldMaster><p:cSld><p:spTree>${forma(VERDE, par('Faixa do mestre'))}</p:spTree></p:cSld><p:txStyles><p:titleStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="3000" b="1"/></a:lvl1pPr></p:titleStyle></p:txStyles></p:sldMaster>`,
    }));
    expect(textos(s)).toEqual(['Faixa do mestre', 'Meu título']);
    expect(s.titulo).toBe('Meu título');
    const t = comTexto(s, 'Meu título');
    expect(t).toMatchObject({ x: 30, y: 40, largura: 500, altura: 60, texto: { vertical: 'base' } });
    expect(paragrafos(t.texto!.blocos)[0]).toMatchObject({ alinhar: 'centro', itens: [{ tamanho: 40, negrito: true }] });
  });
  it('grupo redimensionado: filho no lugar e margem do texto na mesma proporção', async () => {
    const filhoDoGrupo = forma(VERDE, `<a:bodyPr/>${par('seta')}`, '<a:prstGeom prst="chevron"/>', xfrm(0, 0, 100, 40));
    const s = await primeiro(pptx(`<p:grpSp><p:grpSpPr>${xfrm(100, 100, 400, 160, '', `<a:chOff x="0" y="0"/><a:chExt cx="${200 * 9525}" cy="${80 * 9525}"/>`)}</p:grpSpPr>${filhoDoGrupo}</p:grpSp>`));
    const e = comTexto(s, 'seta');
    expect(e).toMatchObject({ x: 100, y: 100, largura: 200, altura: 80 });
    expect(e.texto!.margens[3]).toBeCloseTo(9.6 + 40, 1); // a reentrância, de 20 px no desenho, dobra com o grupo
  });
  it('numeração automática por nível', async () => {
    const num = (t: string, tipo: string, lvl = 0) => par(t, `<a:pPr lvl="${lvl}"><a:buFont typeface="+mj-lt"/><a:buAutoNum type="${tipo}"/></a:pPr>`);
    const s = await primeiro(pptx(forma('', [num('um', 'arabicPeriod'), num('dois', 'arabicPeriod'), num('a', 'alphaLcParenR', 1), num('b', 'alphaLcParenR', 1), num('três', 'arabicPeriod')].join(''))));
    expect(textos(s)).toEqual(['1. um/2. dois/a) a/b) b/3. três']);
  });
  it('recorte da imagem; imagem vinculada de fora não é buscada', async () => {
    const pic = (id: string) => `<p:pic><p:nvPicPr><p:cNvPr id="3" name="i" descr="foto"/></p:nvPicPr><p:blipFill><a:blip r:${id}/><a:srcRect l="25000" b="10000"/></p:blipFill><p:spPr>${xfrm(0, 0, 10, 10)}</p:spPr></p:pic>`;
    const s = await primeiro(pptx(pic('embed="dentro"') + pic('link="fora"') + pic('embed="fora"'), {
      'ppt/slides/_rels/slide1.xml.rels': rels(['dentro', 'image', '../media/a.png'], ['fora', 'image', 'https://exemplo.invalid/a.png', true]),
      'ppt/media/a.png': 'x',
    }));
    expect(doTipo(s, 'imagem')).toMatchObject([{ imagem: 'ppt/media/a.png', alt: 'foto', recorte: [0, 0, 0.1, 0.25] }]);
    expect(JSON.stringify(s)).not.toContain('exemplo.invalid');
  });
  it('contorno livre: só comando conhecido e número entram no desenho', async () => {
    const livre = (x: string) => `<a:custGeom><a:pathLst><a:path w="100" h="50"><a:moveTo><a:pt x="0" y="0"/></a:moveTo><a:lnTo><a:pt x="${x}" y="50"/></a:lnTo><a:script/><a:close/></a:path></a:pathLst></a:custGeom>`;
    const s = await primeiro(pptx(forma(VERDE, '', livre('100')) + forma(VERDE, '', livre('&quot;/>&lt;script>'))));
    for (const e of doTipo(s, 'forma')) expect(e.forma!.d).toMatch(/^[MLCQAZ\d.\s-]*$/i);
    expect(doTipo(s, 'forma')[0]!.forma!.d).toBe('M0.00 0.00L100.00 50.00Z');
  });
  it('sem slide ou com todos ocultos: diz o que é', async () => {
    const erro = (b: Uint8Array) => abrir(b).then(() => 'abriu', (e: Error) => `${e.name}: ${e.message}`);
    expect(await erro(pptx('', { 'ppt/presentation.xml': '<p:presentation/>' }))).toMatch(/^ErroArquivo: .*nenhum slide/);
    expect(await erro(pptx('', { 'ppt/slides/slide1.xml': '<p:sld show="0"><p:cSld/></p:sld>' }))).toMatch(/^ErroArquivo: .*ocultos/);
  });
});

describe('variações do .odp', () => {
  it('rodapé e número de página do mestre só quando a página pede', async () => {
    const pagina = (v: string) => `<style:style style:name="dp1" style:family="drawing-page"><style:drawing-page-properties presentation:display-footer="${v}" presentation:display-page-number="${v}"/></style:style>`;
    const rodape = '<presentation:footer-decl presentation:name="f1">Rodapé fictício</presentation:footer-decl>';
    const ler = (v: string) => primeiro(odp('', pagina(v), 'draw:style-name="dp1" presentation:use-footer-name="f1"', rodape));
    expect(textos(await ler('true'))).toEqual(['Rodapé fictício', 'Pág. 1']);
    expect(textos(await ler('false'))).toEqual([]);
  });
  it('forma: medidas, cores, centralização, estilo de parágrafo da forma e texto deitado', async () => {
    const s = await primeiro(odp(
      `<draw:custom-shape draw:style-name="g1" draw:text-style-name="P1" ${LUGAR}><text:p>Olá</text:p><draw:enhanced-geometry draw:type="diamond"/></draw:custom-shape><draw:frame draw:style-name="g2" ${LUGAR}><draw:text-box><text:p>Deitado</text:p></draw:text-box></draw:frame>`,
      grafico('g1', 'draw:fill="solid" draw:fill-color="#00B050" draw:stroke="dash" svg:stroke-color="#ff0000" svg:stroke-width="0.1cm" draw:textarea-horizontal-align="center" draw:textarea-vertical-align="middle"') +
        grafico('g2', 'draw:fill="none" draw:stroke="none"', '<style:paragraph-properties style:writing-mode="tb-rl" loext:writing-mode="bt-lr"/>').replace('style:graphic-properties ', 'style:graphic-properties loext:writing-mode="bt-lr" ') +
        '<style:style style:name="P1" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-top="1cm"/></style:style>',
    ));
    const [a, b] = doTipo(s, 'forma');
    expect([a!.x, a!.y, a!.largura, a!.altura].map(Math.round)).toEqual([96, 96, 192, 96]);
    expect(a).toMatchObject({ fundo: { cor: '#00b050' }, traco: { cor: '#ff0000', tracejado: true }, texto: { centrado: true, vertical: 'meio' } });
    expect(a!.texto!.margens[3]).toBeCloseTo(9.6 + 48, 0);
    const p = paragrafos(a!.texto!.blocos)[0]!;
    expect([p.alinhar, p.antes]).toEqual(['direita', undefined]); // o espaço antes do primeiro parágrafo não conta
    expect(b!.texto!.deitado).toBe('sobe');
  });
  it('a numeração segue entre listas separadas da mesma caixa e recomeça na outra', async () => {
    const L = '<text:list-style style:name="L1"><text:list-level-style-number text:level="1" style:num-format="1" style:num-suffix="."/></text:list-style>';
    const item = (t: string) => `<text:list text:style-name="L1"><text:list-item><text:p>${t}</text:p></text:list-item></text:list>`;
    const caixa = (c: string) => `<draw:frame ${LUGAR}><draw:text-box>${c}</draw:text-box></draw:frame>`;
    expect(textos(await primeiro(odp(caixa(item('um') + item('dois')) + caixa(item('outra')), L)))).toEqual(['1. um/2. dois', '1. outra']);
  });
  it('imagem de fora do arquivo não é buscada', async () => {
    const s = await primeiro(odp(`<draw:frame ${LUGAR}><draw:image xlink:href="https://exemplo.invalid/a.png"/></draw:frame>`));
    expect(doTipo(s, 'imagem')).toEqual([]);
    expect(JSON.stringify(s)).not.toContain('exemplo.invalid');
  });
});

describe('formas prontas', () => {
  it('só números no contorno, em qualquer tamanho e ajuste; nome desconhecido vira retângulo', () => {
    for (const nome of ['ellipse', 'roundRect', 'triangle', 'diamond', 'chevron', 'homePlate', 'rightArrow', 'leftArrow', 'upArrow', 'star5', 'smileyFace', 'hexagon', 'can', 'plus', 'line', 'bentConnector3', 'nomeInventado'])
      for (const [w, h] of [[100, 50], [0, 80], [0, 0]] as const)
        for (const aj of [[], [999_999_999, -5], [NaN]]) expect(formaPronta(nome, w, h, aj).d, `${nome} ${w}x${h} ${aj}`).toMatch(/^[MLHVCSQTAZmlhvcsqtaz\d.\s-]+$/);
    expect(formaPronta('nomeInventado', 10, 10).d).toBe(formaPronta('rect', 10, 10).d);
  });
});
