/** O pacote comum a .xlsx e .docx (Open Packaging): partes, relações entre elas e qual é a principal. */
import { ErroArquivo } from './erro';
import { percorrerXml } from './xml';
import { abrirZip, type Zip } from './zip';

export const MB = 1024 * 1024;
/** Teto por parte descompactada. */
const MAX_PARTE = 32 * MB;

export interface Relacao {
  id: string;
  tipo: string;
  /** Nome da parte no zip ou, se `externa`, o endereço como está no arquivo. */
  alvo: string;
  externa: boolean;
}

export interface Pacote {
  tipo: 'planilha' | 'texto';
  zip: Zip;
  principal: string;
  xml: string;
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
  const so = 'O painel só abre .xlsx e .docx: baixe-o pelo SEI.';
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return new ErroArquivo(`O arquivo está no formato antigo do Office (.xls ou .doc) ou protegido por senha. ${so}`);
  if (zip?.tem('xl/workbook.bin')) return new ErroArquivo(`O arquivo está no formato binário do Excel (.xlsb). ${so}`);
  if (zip?.tem('content.xml')) return new ErroArquivo(`O arquivo está no formato do LibreOffice (.ods ou .odt). ${so}`);
  return new ErroArquivo('Este arquivo não é uma planilha .xlsx nem um documento .docx. Baixe-o pelo SEI para abrir.');
}

/** Abre o arquivo e decide o que ele é pelo CONTEÚDO (o SEI nem sempre diz o formato do anexo). */
export async function abrirPacote(bytes: Uint8Array): Promise<Pacote> {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw recusar(bytes);
  const zip = abrirZip(bytes);
  const principal =
    (await relacoes(zip, '')).find((r) => r.tipo === 'officeDocument' && !r.externa)?.alvo ?? ['xl/workbook.xml', 'word/document.xml'].find((n) => zip.tem(n)) ?? '';
  if (!zip.tem(principal) || !/\.xml$/i.test(principal)) throw recusar(bytes, zip);
  const xml = await lerParte(zip, principal);
  let raiz = '';
  percorrerXml(xml, { abre: (n) => void (raiz ||= n), parar: () => !!raiz });
  if (raiz !== 'workbook' && raiz !== 'document') throw recusar(bytes, zip);
  return { tipo: raiz === 'workbook' ? 'planilha' : 'texto', zip, principal, xml };
}
