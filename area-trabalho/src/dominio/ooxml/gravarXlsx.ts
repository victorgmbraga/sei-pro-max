/**
 * Grava uma tabela simples em .xlsx: uma aba, cabeçalho em negrito e fixo, filtro automático e datas de verdade. Todo
 * texto vai como texto (`inlineStr`): o que vier do SEI começando com "=" não vira fórmula.
 */
import { letraDaColuna } from './grade';
import { montarZipComprimido } from './zipar';

export type ValorCelula = string | number | { data: string } | null | undefined;

export interface ColunaXlsx {
  titulo: string;
  /** Em caracteres, como no Excel. */
  largura: number;
}

const PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACOTE = 'http://schemas.openxmlformats.org/package/2006';
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/** O máximo que o Excel aceita numa célula. */
const MAX_TEXTO = 32_767;
const ESTILO = { cabecalho: 1, data: 2 } as const;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Texto seguro no XML: sem os caracteres que o XML 1.0 proíbe (controle e metade solta de par substituto). */
const escapar = (t: string): string =>
  t
    .slice(0, MAX_TEXTO)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
    .replace(/[&<>"]/g, (c) => ESCAPES[c]!);

/** `AAAA-MM-DD` → número de série do Excel; `null` se não for data. */
function serie(data: string): number | null {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(data) ? Date.parse(`${data}T00:00:00Z`) : NaN;
  return Number.isFinite(ms) ? Math.round(ms / 86_400_000) + 25_569 : null;
}

function celula(ref: string, v: ValorCelula, estilo = 0): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : '';
  if (typeof v === 'object') {
    const n = serie(v.data);
    return n === null ? celula(ref, v.data) : `<c r="${ref}" s="${ESTILO.data}"><v>${n}</v></c>`;
  }
  return `<c r="${ref}"${estilo ? ` s="${estilo}"` : ''} t="inlineStr"><is><t xml:space="preserve">${escapar(v)}</t></is></c>`;
}

/** Nome de aba que o Excel aceita: até 31 caracteres, sem `[ ] : * ? / \` nem apóstrofo na ponta. */
const nomeDaAba = (t: string): string => t.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31).replace(/^'+|'+$/g, '').trim() || 'Lista';

export function gravarXlsx(aba: string, colunas: readonly ColunaXlsx[], linhas: ReadonlyArray<readonly ValorCelula[]>): Promise<Uint8Array<ArrayBuffer>> {
  const letras = colunas.map((_, i) => letraDaColuna(i + 1));
  const linha = (n: number, valores: readonly ValorCelula[], estilo = 0) => `<row r="${n}">${valores.map((v, i) => celula(`${letras[i]}${n}`, v, estilo)).join('')}</row>`;
  const area = `A1:${letras[letras.length - 1]}${linhas.length + 1}`;
  return montarZipComprimido({
    '[Content_Types].xml': `${XML}<Types xmlns="${PACOTE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TIPO}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PACOTE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${REL}"><sheets><sheet name="${escapar(nomeDaAba(aba))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PACOTE}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    // numFmtId 14: a data curta do idioma do computador (dd/mm/aaaa em português).
    'xl/styles.xml': `${XML}<styleSheet xmlns="${PRINCIPAL}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${PRINCIPAL}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura}" customWidth="1"/>`).join('')}</cols><sheetData>${linha(1, colunas.map((c) => c.titulo), ESTILO.cabecalho)}${linhas.map((l, i) => linha(i + 2, l)).join('')}</sheetData><autoFilter ref="${area}"/></worksheet>`,
  });
}
