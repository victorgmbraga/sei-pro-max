/**
 * Abre o arquivo e diz o que ele é: .xlsx, .docx e .pptx (Open Packaging: partes e relações entre elas) ou .ods, .odt e .odp
 * (OpenDocument: tudo em `content.xml`).
 */
import { ErroArquivo } from './erro';
import { percorrerXml } from './xml';
import { abrirZip, type Zip } from './zip';

export const MB = 1024 * 1024;
/** Teto por parte descompactada. */
const MAX_PARTE = 32 * MB;
/** O `content.xml` traz todas as abas de uma planilha .ods: passou, abre só o começo. */
const MAX_CONTEUDO = 64 * MB;

export interface Relacao {
  id: string;
  tipo: string;
  /** Nome da parte no zip ou, se `externa`, o endereço como está no arquivo. */
  alvo: string;
  externa: boolean;
}

export interface Pacote {
  tipo: 'planilha' | 'texto' | 'slides';
  /** `ooxml`: .xlsx, .docx, .pptx. `odf`: .ods, .odt, .odp. */
  formato: 'ooxml' | 'odf';
  zip: Zip;
  principal: string;
  xml: string;
  /** `xml` veio só até o teto. */
  cortado: boolean;
}

/** `Target` de uma relação -> nome da parte no zip (relativo à pasta `pasta`, ou absoluto com `/`). */
function parte(pasta: string, alvo: string): string {
  if (alvo.startsWith('/')) return alvo.slice(1);
  const r = pasta.split('/').filter(Boolean);
  for (const p of alvo.split('/')) {
    if (p === '..') r.pop();
    else if (p && p !== '.') r.push(p);
  }
  return r.join('/');
}

export async function lerParte(zip: Zip, nome: string): Promise<string> {
  const { texto, cortado } = await zip.texto(nome, MAX_PARTE);
  if (cortado) throw new ErroArquivo('O arquivo é grande demais para abrir no painel. Baixe-o pelo SEI.');
  return texto;
}

export async function relacoes(zip: Zip, nome: string): Promise<Relacao[]> {
  const barra = nome.lastIndexOf('/');
  const pasta = nome.slice(0, barra + 1);
  const arquivo = `${pasta}_rels/${nome.slice(barra + 1)}.rels`;
  if (!zip.tem(arquivo)) return [];
  const r: Relacao[] = [];
  percorrerXml(await lerParte(zip, arquivo), {
    abre(n, a) {
      if (n !== 'Relationship') return;
      const externa = a.TargetMode === 'External';
      r.push({ id: a.Id ?? '', tipo: (a.Type ?? '').split('/').at(-1)!, alvo: externa ? (a.Target ?? '') : parte(pasta, a.Target ?? ''), externa });
    },
  });
  return r;
}

/** Arquivo que o painel não abre: diz o que parece ser, para a pessoa saber o que fazer. */
function recusar(bytes: Uint8Array, zip?: Zip): ErroArquivo {
  const so = 'O painel só abre .xlsx, .docx, .pptx, .ods, .odt e .odp: baixe-o pelo SEI.';
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return new ErroArquivo(`O arquivo está no formato antigo do Office (.xls, .doc ou .ppt) ou protegido por senha. ${so}`);
  if (zip?.tem('xl/workbook.bin')) return new ErroArquivo(`O arquivo está no formato binário do Excel (.xlsb). ${so}`);
  if (zip?.tem('content.xml')) return new ErroArquivo(`O arquivo é do LibreOffice, mas não é planilha, documento de texto nem apresentação. ${so}`);
  return new ErroArquivo('Este arquivo não é uma planilha (.xlsx, .ods), um documento de texto (.docx, .odt) nem uma apresentação (.pptx, .odp). Baixe-o pelo SEI para abrir.');
}

/** .ods, .odt e .odp. O arquivo protegido por senha também é um zip: as partes é que estão cifradas, e o manifesto diz. */
async function abrirOdf(bytes: Uint8Array, zip: Zip): Promise<Pacote> {
  let cifrado = false;
  if (zip.tem('META-INF/manifest.xml')) percorrerXml(await lerParte(zip, 'META-INF/manifest.xml'), { abre: (n) => void (cifrado ||= n === 'encryption-data'), parar: () => cifrado });
  if (cifrado) throw new ErroArquivo('O arquivo está protegido por senha. Baixe-o pelo SEI para abrir.');
  if (!zip.tem('content.xml')) throw recusar(bytes, zip);
  const { texto: xml, cortado } = await zip.texto('content.xml', MAX_CONTEUDO);
  let noCorpo = false;
  let conteudo = '';
  const corpo = xml.search(/<(?:\w+:)?body[\s>]/);
  if (corpo >= 0)
    percorrerXml(xml, {
      abre(n) {
        if (noCorpo) conteudo ||= n;
        else noCorpo = n === 'body';
      },
      parar: () => !!conteudo,
    }, corpo);
  const tipo = ({ spreadsheet: 'planilha', text: 'texto', presentation: 'slides' } as Record<string, Pacote['tipo'] | undefined>)[conteudo];
  if (!tipo) throw recusar(bytes, zip);
  return { tipo, formato: 'odf', zip, principal: 'content.xml', xml, cortado };
}

/** Abre o arquivo e decide o que ele é pelo CONTEÚDO (o SEI nem sempre diz o formato do anexo). */
export async function abrirPacote(bytes: Uint8Array): Promise<Pacote> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw recusar(bytes);
  const zip = abrirZip(bytes);
  const principal =
    (await relacoes(zip, '')).find((r) => r.tipo === 'officeDocument' && !r.externa)?.alvo ?? ['xl/workbook.xml', 'word/document.xml', 'ppt/presentation.xml'].find((n) => zip.tem(n)) ?? '';
  if (!principal && (zip.tem('META-INF/manifest.xml') || zip.tem('content.xml'))) return abrirOdf(bytes, zip);
  if (!zip.tem(principal) || !/\.xml$/i.test(principal)) throw recusar(bytes, zip);
  const xml = await lerParte(zip, principal);
  let raiz = '';
  percorrerXml(xml, { abre: (n) => void (raiz ||= n), parar: () => !!raiz });
  const tipo = ({ workbook: 'planilha', document: 'texto', presentation: 'slides' } as Record<string, Pacote['tipo'] | undefined>)[raiz];
  if (!tipo) throw recusar(bytes, zip);
  return { tipo, formato: 'ooxml', zip, principal, xml, cortado: false };
}
