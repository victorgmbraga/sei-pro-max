/** Documento .docx FICTÍCIO da demonstração, montado em memória, para o leitor de documentos de texto. */
import { montarZip } from '../../dominio/ooxml/zipar';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';

const r = (texto: string, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${texto}</w:t></w:r>`;
const p = (conteudo: string, props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${conteudo}</w:p>`;
const celula = (texto: string, props = '', fundo = '') => `<w:tc><w:tcPr>${fundo ? `<w:shd w:val="clear" w:fill="${fundo}"/>` : ''}</w:tcPr>${p(r(texto, props))}</w:tc>`;
const item = (texto: string) => p(r(texto), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');

const ITENS: Array<[string, string, string]> = [
  ['Licença de escritório (anual)', '50', 'R$ 18.500,00'],
  ['Suporte técnico', '12 meses', 'R$ 33.000,00'],
];

export function textoDemo(): Uint8Array {
  const bordas = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4"/>`).join('');
  const tabela = `<w:tbl><w:tblPr><w:tblBorders>${bordas}</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="5000"/><w:gridCol w:w="2000"/><w:gridCol w:w="2500"/></w:tblGrid><w:tr>${['Item', 'Quantidade', 'Valor'].map((x) => celula(x, '<w:b/>', 'D9E1F2')).join('')}</w:tr>${ITENS.map((l) => `<w:tr>${l.map((x) => celula(x)).join('')}</w:tr>`).join('')}</w:tbl>`;
  return montarZip({
    '_rels/.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`,
    'word/styles.xml': `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"/><w:style w:type="paragraph" w:styleId="Titulo1"><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    'word/document.xml': `<w:document xmlns:w="${W}"><w:body>${[
      p(r('Proposta comercial', '<w:b/><w:sz w:val="36"/>'), '<w:jc w:val="center"/>'),
      p(r('Documento fictício da demonstração.', '<w:i/>'), '<w:jc w:val="center"/>'),
      p(r('Objeto'), '<w:pStyle w:val="Titulo1"/>'),
      p(`${r('Fornecimento de licenças de software, com ')}${r('suporte técnico incluído', '<w:b/>')}${r(', conforme os valores abaixo.')}`, '<w:jc w:val="both"/>'),
      tabela,
      p(r('Condições'), '<w:pStyle w:val="Titulo1"/>'),
      item('Validade da proposta: 60 dias.'),
      item('Prazo de entrega: 10 dias úteis.'),
      item('Pagamento em até 30 dias após a nota fiscal.'),
    ].join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:left="1134" w:right="1134"/></w:sectPr></w:body></w:document>`,
  });
}
