/**
 * PDF de documentos escolhidos do processo (Entrega 3 · A).
 *
 * No SEI real, o PDF é gerado pela tela "Gerar Arquivo PDF do Processo" (`procedimento_gerar_pdf`, opção "Apenas
 * selecionados"), pelo `sei-nucleo` (`gerarPdfDocumentos`). Gerar faz um POST no SEI, mas não altera o processo; mesmo
 * assim, só acontece por CLIQUE explícito. O arquivo não é copiado nem guardado: o SEI Pro Max só repassa o link que o
 * SEI entregou (no SEI) ou um `blob:` criado em memória (na demonstração).
 */
import type { DocumentoProcesso } from './detalhe';

export interface PdfGerado {
  /** Link do arquivo: o `exibir_arquivo` que o SEI entregou (mesma origem) ou, na demonstração, um `blob:`. */
  link: string;
  /** Nome de download proposto pelo SEI (pode vir vazio). */
  nome: string;
  /** Ids pedidos que ficaram fora do PDF (sem PDF, cancelados, sigilosos ou sem acesso). */
  foraDoPdf: string[];
}

/**
 * Documento que vale oferecer para o PDF: o SEI deixa de fora cancelados e sigilosos de qualquer modo. Os demais
 * (inclusive externos e sem PDF) são oferecidos: quem decide é o SEI, e o que ficar de fora é informado.
 */
export const podeIrParaPdf = (d: DocumentoProcesso): boolean => !d.cancelado && d.nivel !== 'sigiloso';

/** Os ids marcados, na ordem da árvore (a ordem do PDF). */
export function idsNaOrdem(docs: readonly DocumentoProcesso[], marcados: ReadonlySet<string>): string[] {
  return docs.filter((d) => marcados.has(d.id) && podeIrParaPdf(d)).map((d) => d.id);
}

/**
 * Última barreira antes de virar `href`: só `http(s)` ou `blob:` (a demonstração). Os adaptadores já validaram a
 * origem (`linkMesmaOrigem` no SEI); aqui só se recusa o que nunca pode ser link de arquivo (`javascript:`, `data:`...).
 */
export function linkSeguroDoPdf(link: string | undefined | null): string | undefined {
  if (!link) return undefined;
  const l = link.trim();
  return /^(https?:\/\/|blob:(https?|chrome-extension|moz-extension):\/\/)/i.test(l) ? l : undefined;
}

/** Nome de arquivo para o atributo `download`: sem barras nem caracteres de controle, terminado em `.pdf`. */
export function nomeDoArquivoPdf(nome: string, protocolo: string): string {
  const base = (nome || `SEI-${protocolo}`).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 150) || 'processo';
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}
