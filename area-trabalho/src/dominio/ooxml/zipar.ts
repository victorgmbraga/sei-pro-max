/** Escrita de .zip em memória, só o que um .xlsx pede. */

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

interface Parte {
  nome: Uint8Array;
  /** Como vai no arquivo: guardado (método 0) ou comprimido (8). */
  dados: Uint8Array;
  metodo: 0 | 8;
  crc: number;
  tamanho: number;
}

const utf8 = new TextEncoder();

function guardar([nome, texto]: [string, string]): Parte {
  const dados = utf8.encode(texto);
  return { nome: utf8.encode(nome), dados, metodo: 0, crc: crc32(dados), tamanho: dados.length };
}

/** Zip sem compressão com as partes dadas (demonstração e testes). */
export const montarZip = (partes: Record<string, string>): Uint8Array<ArrayBuffer> => escrever(Object.entries(partes).map(guardar));

/** O mesmo, com as partes comprimidas pelo navegador (`CompressionStream`, sem biblioteca). */
export async function montarZipComprimido(partes: Record<string, string>): Promise<Uint8Array<ArrayBuffer>> {
  const arquivos = Object.entries(partes).map(async (e): Promise<Parte> => {
    const p = guardar(e);
    const fluxo = new Blob([p.dados as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return { ...p, metodo: 8, dados: new Uint8Array(await new Response(fluxo).arrayBuffer()) };
  });
  return escrever(await Promise.all(arquivos));
}

function escrever(arquivos: Parte[]): Uint8Array<ArrayBuffer> {
  const total = arquivos.reduce((t, a) => t + 76 + a.nome.length * 2 + a.dados.length, 22);
  const bytes = new Uint8Array(total);
  const v = new DataView(bytes.buffer);
  let p = 0;
  const posicoes: number[] = [];
  // Cabeçalho comum ao arquivo e ao índice: versão, opções (nome em UTF-8), método, data, CRC, tamanhos, nome.
  const comum = (a: Parte) => {
    v.setUint16(p, 20, true);
    v.setUint16(p + 2, 0x0800, true);
    v.setUint16(p + 4, a.metodo, true);
    v.setUint16(p + 8, 0x21, true);
    v.setUint32(p + 10, a.crc, true);
    v.setUint32(p + 14, a.dados.length, true);
    v.setUint32(p + 18, a.tamanho, true);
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
