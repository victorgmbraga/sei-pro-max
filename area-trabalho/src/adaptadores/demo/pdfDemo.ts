/**
 * PDF da demonstração (Entrega 3 · A): um PDF mínimo, válido, montado em memória, com uma página por documento e só
 * texto FICTÍCIO (título e número do documento da base fictícia e um aviso). Sem rede, sem biblioteca.
 *
 * Fonte Helvetica padrão (WinAnsi): o texto é reduzido a ASCII imprimível (acentos removidos) para não depender de
 * codificação; é só uma amostra honesta do que o SEI entregaria.
 */

const ascii = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\x20-\x7e]/g, '?');

/** Texto de string literal do PDF: escapa `\`, `(` e `)`. */
const literal = (t: string) => `(${ascii(t).replace(/[\\()]/g, (c) => `\\${c}`)})`;

export interface PaginaPdf {
  linhas: string[];
}

/** Bytes de um PDF 1.4 com uma página A4 por item (texto em Helvetica 12, de cima para baixo). */
export function montarPdfMinimo(titulo: string, paginas: readonly PaginaPdf[]): Uint8Array {
  const objetos: string[] = [];
  const n = Math.max(1, paginas.length);
  const lista = paginas.length ? paginas : [{ linhas: ['(sem paginas)'] }];
  // 1: catálogo, 2: páginas, 3: fonte, 4: informações; depois, por página: página e conteúdo.
  const idsPaginas = lista.map((_, i) => 5 + i * 2);
  objetos.push('<< /Type /Catalog /Pages 2 0 R >>');
  objetos.push(`<< /Type /Pages /Kids [${idsPaginas.map((id) => `${id} 0 R`).join(' ')}] /Count ${n} >>`);
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objetos.push(`<< /Title ${literal(titulo)} /Producer (SEI Pro Max - demonstracao) >>`);
  for (const [i, pg] of lista.entries()) {
    const linhas = pg.linhas.map((l, j) => `${j === 0 ? '' : '0 -18 Td '}${literal(l)} Tj`).join('\n');
    const fluxo = `BT /F1 12 Tf 56 780 Td\n${linhas}\nET`;
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idsPaginas[i]! + 1} 0 R >>`);
    objetos.push(`<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`);
  }
  let saida = '%PDF-1.4\n';
  const posicoes: number[] = [];
  for (const [i, o] of objetos.entries()) {
    posicoes.push(saida.length);
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  }
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Tudo é ASCII: um byte por caractere.
  return Uint8Array.from(saida, (c) => c.charCodeAt(0));
}
