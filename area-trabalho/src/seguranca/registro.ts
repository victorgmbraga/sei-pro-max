/**
 * Registro (console) sem dado processual.
 *
 * Mensagens de erro do SEI e do núcleo podem citar número de processo, nome de documento ou de pessoa. Aqui só sai
 * o CÓDIGO do erro (ex.: SEI_SESSAO_EXPIRADA) ou o nome da classe do erro, nunca a mensagem nem os dados.
 */
import { ehErroSei } from '../../../sei-nucleo/src/sessao/erros';

export function codigoDoErro(e: unknown): string {
  if (ehErroSei(e)) return e.codigo;
  if (e instanceof DOMException && e.name === 'AbortError') return 'CANCELADO';
  if (e instanceof Error) return e.name || 'Error';
  return 'DESCONHECIDO';
}

export function registrarFalha(onde: string, e: unknown): void {
  const codigo = codigoDoErro(e);
  if (codigo === 'CANCELADO') return;
  console.warn(`[SEI Pro Max] ${onde}: ${codigo}`);
}

/** Mensagem para o usuário (na tela, nunca no console). Erros do SEI já vêm em português. */
export function mensagemParaUsuario(e: unknown): string {
  if (ehErroSei(e)) {
    if (e.codigo === 'SEI_SESSAO_EXPIRADA') return 'Sua sessão do SEI terminou. Volte à interface original e entre novamente.';
    return e.message;
  }
  if (e instanceof DOMException && e.name === 'AbortError') return 'Operação cancelada.';
  if (e instanceof TypeError) return 'Não foi possível falar com o servidor do SEI. Verifique a conexão e tente de novo.';
  return 'Algo deu errado. Tente de novo ou volte à interface original.';
}

export function sessaoExpirada(e: unknown): boolean {
  return ehErroSei(e) && e.codigo === 'SEI_SESSAO_EXPIRADA';
}
