/** O que os leitores de anexo (`LeitorAnexo`, `LeitorPlanilha`, `LeitorTexto`) têm em comum. */
import { ErroArquivo } from '../../dominio/ooxml/erro';
import type { Pacote } from '../../dominio/ooxml/pacote';
import { mensagemParaUsuario } from '../../seguranca/registro';
import { I } from '../icones';

export type TipoAnexo = Pacote['tipo'];

export type Leitura<T> = { estado: 'lendo' } | { estado: 'erro'; mensagem: string } | { estado: 'pronto'; dados: T };

export const mensagemDoAnexo = (e: unknown): string => (e instanceof ErroArquivo ? e.message : mensagemParaUsuario(e));

export function BotaoBaixar({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <a class="sm-botao" href={url} target="_blank" rel="noopener noreferrer">
      <I n="baixar" t={14} /> Abrir ou baixar pelo SEI
    </a>
  );
}
