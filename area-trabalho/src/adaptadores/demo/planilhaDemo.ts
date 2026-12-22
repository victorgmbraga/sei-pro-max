/** Planilha .xlsx FICTÍCIA da demonstração, montada em memória (zip sem compressão), para o leitor de planilhas. */
import { montarZip } from '../../dominio/ooxml/zipar';

const PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';

const t = (ref: string, texto: string, s = 0) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t>${texto}</t></is></c>`;
const n = (ref: string, valor: number, s: number, formula = '') => `<c r="${ref}" s="${s}">${formula ? `<f>${formula}</f>` : ''}<v>${valor}</v></c>`;

const ITENS: Array<[string, number, number]> = [
  ['Papel A4 (resma)', 120, 27.9],
  ['Toner para impressora', 8, 412.5],
  ['Cadeira ergonômica', 15, 989.9],
  ['Monitor 27 polegadas', 10, 1349],
  ['Suporte técnico mensal', 12, 2750],
];

export function planilhaDemo(): Uint8Array {
  const linhas = ITENS.map(([item, qtd, preco], i) => {
    const l = i + 4;
    return `<row r="${l}">${t(`A${l}`, item)}${n(`B${l}`, qtd, 3)}${n(`C${l}`, preco, 4)}${n(`D${l}`, qtd * preco, 4, `B${l}*C${l}`)}${n(`E${l}`, 46_360 + i * 7, 5)}</row>`;
  }).join('');
  const total = ITENS.reduce((s, [, q, p]) => s + q * p, 0);
  return montarZip({
    '_rels/.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${PRINCIPAL}" xmlns:r="${REL}"><sheets><sheet name="Custos" sheetId="1" r:id="rId1"/><sheet name="Resumo" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${PRINCIPAL}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font/><font><b/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/></patternFill></fill></fills><cellXfs count="7"><xf/><xf fontId="1"><alignment horizontal="center"/></xf><xf fontId="1" fillId="2"/><xf numFmtId="3"/><xf numFmtId="164"/><xf numFmtId="14"/><xf fontId="1" numFmtId="164"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${PRINCIPAL}"><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="5" width="15" customWidth="1"/></cols><sheetData><row r="1">${t('A1', 'Planilha de custos (dados fictícios)', 1)}</row><row r="3">${['Item', 'Quantidade', 'Preço unitário', 'Total', 'Cotado em'].map((x, i) => t(`${'ABCDE'[i]}3`, x, 2)).join('')}</row>${linhas}<row r="9">${t('A9', 'Total', 2)}${n('D9', total, 6, 'SUM(D4:D8)')}</row></sheetData><mergeCells count="1"><mergeCell ref="A1:E1"/></mergeCells></worksheet>`,
    'xl/worksheets/sheet2.xml': `<worksheet xmlns="${PRINCIPAL}"><sheetData><row r="1">${t('A1', 'Itens', 2)}${n('B1', ITENS.length, 3)}</row><row r="2">${t('A2', 'Valor estimado', 2)}${n('B2', total, 4)}</row></sheetData></worksheet>`,
  });
}
