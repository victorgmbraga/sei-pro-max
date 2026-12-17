/** Planilha .xlsx FICTÍCIA da demonstração, montada em memória (zip sem compressão), para o leitor de planilhas. */

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sem compressão com as partes dadas (também usado nos testes). */
export function montarZip(partes: Record<string, string>): Uint8Array {
  const utf8 = new TextEncoder();
  const arquivos = Object.entries(partes).map(([nome, texto]) => ({ nome: utf8.encode(nome), dados: utf8.encode(texto) }));
  const total = arquivos.reduce((t, a) => t + 76 + a.nome.length * 2 + a.dados.length, 22);
  const bytes = new Uint8Array(total);
  const v = new DataView(bytes.buffer);
  let p = 0;
  const posicoes: number[] = [];
  // Cabeçalho comum ao arquivo e ao índice: versão, opções (nome em UTF-8), método 0, data, CRC, tamanhos, nome.
  const comum = (a: { nome: Uint8Array; dados: Uint8Array }) => {
    v.setUint16(p, 20, true);
    v.setUint16(p + 2, 0x0800, true);
    v.setUint16(p + 8, 0x21, true);
    v.setUint32(p + 10, crc32(a.dados), true);
    v.setUint32(p + 14, a.dados.length, true);
    v.setUint32(p + 18, a.dados.length, true);
    v.setUint16(p + 22, a.nome.length, true);
  };
  for (const a of arquivos) {
    posicoes.push(p);
    v.setUint32(p, 0x04034b50, true);
    p += 4;
    comum(a);
    p += 26;
    bytes.set(a.nome, p);
    bytes.set(a.dados, p + a.nome.length);
    p += a.nome.length + a.dados.length;
  }
  const indice = p;
  arquivos.forEach((a, i) => {
    v.setUint32(p, 0x02014b50, true);
    v.setUint16(p + 4, 20, true);
    p += 6;
    comum(a);
    v.setUint32(p + 36, posicoes[i]!, true);
    p += 40;
    bytes.set(a.nome, p);
    p += a.nome.length;
  });
  v.setUint32(p, 0x06054b50, true);
  v.setUint16(p + 8, arquivos.length, true);
  v.setUint16(p + 10, arquivos.length, true);
  v.setUint32(p + 12, p - indice, true);
  v.setUint32(p + 16, indice, true);
  return bytes;
}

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
