/**
 * Leitura de .zip em memória, só o que um .xlsx ou .docx usa: índice central, partes guardadas (0) ou `deflate` (8). A
 * descompressão é a do navegador (`DecompressionStream`), sem biblioteca. Cada parte tem um teto de bytes JÁ
 * DESCOMPACTADOS, contado enquanto sai (o tamanho declarado no arquivo não é confiável): um zip feito para estourar a
 * memória para no teto.
 */
import { ErroArquivo } from './erro';

interface Entrada {
  metodo: number;
  cifrada: boolean;
  tamanho: number;
  posicao: number;
}

export interface Zip {
  nomes(): string[];
  tem(nome: string): boolean;
  /** Texto UTF-8 da parte. `cortado`: passou do teto e veio só o começo. */
  texto(nome: string, max: number): Promise<{ texto: string; cortado: boolean }>;
  /** Bytes da parte (imagem), até `max`. */
  bytes(nome: string, max: number): Promise<{ bytes: Uint8Array; cortado: boolean }>;
}

const ASSINATURA_FIM = 0x06054b50;
const ASSINATURA_INDICE = 0x02014b50;
const ASSINATURA_LOCAL = 0x04034b50;
const corrompido = () => new ErroArquivo('O arquivo está incompleto ou corrompido. Baixe-o pelo SEI para conferir.');

async function descompactar(bytes: Uint8Array, max: number): Promise<{ bytes: Uint8Array; cortado: boolean }> {
  const leitor = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  let cortado = false;
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      const cabe = max - total;
      if (value.length > cabe) {
        partes.push(value.subarray(0, cabe));
        total = max;
        cortado = true;
        break;
      }
      partes.push(value);
      total += value.length;
    }
  } catch {
    throw corrompido();
  } finally {
    void leitor.cancel().catch(() => {});
  }
  const saida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    saida.set(p, i);
    i += p.length;
  }
  return { bytes: saida, cortado };
}

export function abrirZip(bytes: Uint8Array): Zip {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entradas = new Map<string, Entrada>();
  try {
    // O fim do índice fica nos últimos 22 bytes, mais um comentário de até 64 KB.
    let fim = bytes.length - 22;
    const limite = Math.max(0, fim - 0xffff);
    while (fim >= limite && v.getUint32(fim, true) !== ASSINATURA_FIM) fim -= 1;
    if (fim < limite) throw corrompido();
    const quantas = v.getUint16(fim + 10, true);
    let p = v.getUint32(fim + 16, true);
    const utf8 = new TextDecoder();
    for (let i = 0; i < quantas; i += 1) {
      if (v.getUint32(p, true) !== ASSINATURA_INDICE) throw corrompido();
      const nome = v.getUint16(p + 28, true);
      entradas.set(utf8.decode(bytes.subarray(p + 46, p + 46 + nome)).replace(/\\/g, '/').replace(/^\//, ''), {
        cifrada: (v.getUint16(p + 8, true) & 1) === 1,
        metodo: v.getUint16(p + 10, true),
        tamanho: v.getUint32(p + 20, true),
        posicao: v.getUint32(p + 42, true),
      });
      p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
  } catch {
    throw corrompido(); // RangeError do DataView: índice aponta para fora do arquivo
  }

  const ler = async (nome: string, max: number): Promise<{ bytes: Uint8Array; cortado: boolean }> => {
    const e = entradas.get(nome);
    if (!e) throw corrompido();
    if (e.cifrada) throw new ErroArquivo('O arquivo está protegido por senha. Baixe-o pelo SEI para abrir.');
    let dados: Uint8Array;
    try {
      if (v.getUint32(e.posicao, true) !== ASSINATURA_LOCAL) throw corrompido();
      const inicio = e.posicao + 30 + v.getUint16(e.posicao + 26, true) + v.getUint16(e.posicao + 28, true);
      if (inicio + e.tamanho > bytes.length) throw corrompido();
      dados = bytes.subarray(inicio, inicio + e.tamanho);
    } catch {
      throw corrompido();
    }
    let cortado = false;
    if (e.metodo === 8) ({ bytes: dados, cortado } = await descompactar(dados, max));
    else if (e.metodo !== 0) throw corrompido();
    else if (dados.length > max) {
      dados = dados.subarray(0, max);
      cortado = true;
    }
    return { bytes: dados, cortado };
  };
  return {
    nomes: () => [...entradas.keys()],
    tem: (nome) => entradas.has(nome),
    bytes: ler,
    async texto(nome, max) {
      const { bytes: dados, cortado } = await ler(nome, max);
      return { texto: new TextDecoder().decode(dados), cortado };
    },
  };
}
