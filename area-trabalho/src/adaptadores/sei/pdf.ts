/**
 * PDF dos documentos escolhidos, no SEI real (Entrega 3 · A).
 *
 * Usa `gerarPdfDocumentos` do `sei-nucleo` (tela "Gerar Arquivo PDF do Processo", opção "Apenas selecionados"; provas
 * com a tela real do SEI 4.1 em `sei-nucleo/tests/verificar-acoes-lote.ts`). Sequência de requisições, com a árvore
 * já aberta pelo painel: GET `procedimento_gerar_pdf` (link da árvore) → GET `documento_selecionar` (lupa, para saber
 * o que o SEI aceita; páginas seguintes por POST de paginação, se houver) → UM POST de geração. Nenhuma delas altera o
 * processo.
 *
 * O link devolvido é o que o SEI pôs no `ifrDownload` (assinado por ele): só passa se for da mesma origem do SEI.
 */
import { gerarPdfDocumentos } from '../../../../sei-nucleo/src/dominio/pdfProcesso';
import type { Sei } from '../../../../sei-nucleo/src/sei';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import type { PdfGerado } from '../../dominio/pdf';
import { linkMesmaOrigem } from '../../seguranca/urls';

/** Gera e valida o link. `base`: endereço da tela do SEI (o link do `ifrDownload` é relativo a `/sei/`). */
export async function gerarPdfNoSei(sei: Sei, protocolo: string, idsDocumentos: string[], base: string, sinal?: AbortSignal): Promise<PdfGerado> {
  const ids = [...new Set(idsDocumentos.filter(Boolean))];
  if (!ids.length) throw new ErroSei('ARGUMENTO_INVALIDO', 'Escolha ao menos um documento para o PDF.');
  const r = await gerarPdfDocumentos(sei, protocolo, ids, sinal);
  const link = linkMesmaOrigem(r.link, base);
  if (!link) throw new ErroSei('SEI_RESPOSTA_INESPERADA', 'O SEI devolveu um endereço de arquivo que o SEI Pro Max não abre (fora do próprio SEI).');
  return { link, nome: r.nome, foraDoPdf: r.foraDoPdf };
}
