/** Textos derivados para exibição (puros). */
import { resumoDoPrazo, type Ctx, type Processo } from '../dominio/processos';

export type Tom = 'perigo' | 'aviso' | 'ok' | 'info' | 'acento';

export function prazoDe(p: Processo, ctx: Ctx): { texto: string; tom?: Tom; dica: string } | null {
  const r = resumoDoPrazo(p, ctx);
  if (r) {
    const tom: Tom | undefined = r.situacao === 'atrasado' ? 'perigo' : r.situacao === 'hoje' ? 'aviso' : r.situacao === 'noPrazo' && r.ordem <= 3 ? 'aviso' : r.situacao === 'concluido' ? 'ok' : undefined;
    return { texto: r.texto, ...(tom ? { tom } : {}), dica: r.dica };
  }
  const retorno = p.retornos[0];
  if (retorno) {
    return {
      texto: retorno.atrasado ? 'retorno atrasado' : retorno.tipo === 'aguardando' ? 'aguardando retorno' : 'retorno programado',
      ...(retorno.atrasado ? { tom: 'perigo' as const } : {}),
      dica: retorno.descricao,
    };
  }
  return null;
}

export function responsavelDe(p: Processo, nomesCompletos = false): string {
  if (!p.atribuicao) return '';
  return nomesCompletos && p.atribuicao.nome && p.atribuicao.nome !== p.atribuicao.sigla ? p.atribuicao.nome : p.atribuicao.sigla;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]/.test(p));
  const letras = (partes.length >= 2 ? [partes[0]!, partes[partes.length - 1]!] : [partes[0] ?? nome]).map((p) => p[0] ?? '');
  return letras.join('').toUpperCase().slice(0, 2) || '?';
}

const nf = new Intl.NumberFormat('pt-BR');
export const numero = (n: number): string => nf.format(n);

export function plural(n: number, um: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? um : varios}`;
}

/** "há 3 dias", "hoje", "ontem" para um instante em ms. */
export function relativo(ms: number, agora: number): string {
  const dias = Math.floor((agora - ms) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 30) return `há ${dias} dias`;
  const meses = Math.floor(dias / 30);
  return meses === 1 ? 'há 1 mês' : `há ${meses} meses`;
}

export const ROTULO_NIVEL: Record<string, string> = { publico: 'Público', restrito: 'Restrito', sigiloso: 'Sigiloso' };
