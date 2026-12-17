/** Arquivo que o leitor de planilhas não abre. A mensagem é para a tela e nunca leva conteúdo nem nome do arquivo. */
export class ErroPlanilha extends Error {
  override name = 'ErroPlanilha';
}
