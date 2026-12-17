/** Arquivo que o leitor de planilhas e documentos não abre. A mensagem é para a tela e nunca leva conteúdo nem nome do arquivo. */
export class ErroArquivo extends Error {
  override name = 'ErroArquivo';
}
