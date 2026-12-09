import { normalizarTexto as normalizar } from '../../../sei-comum/src/texto';

/**
 * Blocos da unidade (de assinatura, de reunião e internos), como as telas de blocos do SEI os listam
 * (`bloco_assinatura_listar`, `bloco_reuniao_listar`, `bloco_interno_listar`, a mesma tela). Só leitura: assinar,
 * disponibilizar, concluir e as demais ações ficam no SEI (o bloco abre na tela dele).
 */

/** Unidade como o SEI mostra: a sigla e, na dica, o nome. */
export interface UnidadeDoBloco {
  sigla: string;
  nome: string;
}

export interface Bloco {
  /** Id do bloco (valor da caixa de seleção da linha). */
  id: string;
  numero: string;
  /** Como o SEI escreve: Gerado, Disponibilizado, Recebido, Retornado, Concluído. */
  estado: string;
  descricao: string;
  geradora: UnidadeDoBloco;
  /** Unidades a quem o bloco foi disponibilizado. */
  disponibilizado: UnidadeDoBloco[];
  grupo: string;
  atribuido: string;
  /** Link da relação de documentos do bloco (`rel_bloco_protocolo_listar`), assinado pelo SEI e validado. */
  link?: string;
}

export interface ListaBlocos {
  blocos: Bloco[];
  /** Blocos que o SEI informa (todas as páginas, com o filtro de estado da tela dele). */
  total: number;
  lidos: number;
  /** Por que a leitura parou antes do fim. */
  motivo?: 'falha' | 'limite';
}

/** Estados na ordem em que o SEI os oferece no filtro da tela. */
export const ESTADOS_BLOCO = ['Gerado', 'Disponibilizado', 'Recebido', 'Retornado', 'Concluído'] as const;

/** Filtra pelo texto (número, descrição, grupo, unidades) e pelos estados marcados (nenhum: todos). */
export function filtrarBlocos(blocos: readonly Bloco[], busca: string, estados: ReadonlySet<string>): Bloco[] {
  const termos = normalizar(busca).split(' ').filter(Boolean);
  return blocos.filter((b) => {
    if (estados.size && !estados.has(b.estado)) return false;
    if (!termos.length) return true;
    const alvo = normalizar([b.numero, b.descricao, b.grupo, b.atribuido, b.estado, b.geradora.sigla, b.geradora.nome, ...b.disponibilizado.flatMap((u) => [u.sigla, u.nome])].join(' '));
    return termos.every((t) => alvo.includes(t));
  });
}


/** Os três blocos do menu do SEI (Blocos → Assinatura, Reunião, Internos): a mesma tela de lista. */
export type TipoBloco = 'assinatura' | 'reuniao' | 'interno';

export const TIPOS_BLOCO: Readonly<Record<TipoBloco, { titulo: string; menu: string; itens: string }>> = {
  assinatura: { titulo: 'Blocos de assinatura', menu: 'Blocos de Assinatura', itens: 'documentos' },
  reuniao: { titulo: 'Blocos de reunião', menu: 'Blocos de Reunião', itens: 'processos' },
  interno: { titulo: 'Blocos internos', menu: 'Blocos Internos', itens: 'processos' },
};

/**
 * Um item de um bloco, como a tela do bloco (`rel_bloco_protocolo_listar`) o mostra: no bloco de assinatura, um
 * documento (com quem já assinou); nos de reunião e internos, um processo.
 */
export interface ItemDoBloco {
  /** Posição no bloco (coluna "Seq."). */
  seq: string;
  processo: { id: string; protocolo: string; link?: string };
  tipo: string;
  anotacoes: string[];
  /** Só no bloco de assinatura. */
  documento?: { id: string; numero: string; assinaturas: string[] };
}

export interface ItensDoBloco {
  itens: ItemDoBloco[];
  /** O SEI informa (legenda da tabela). */
  total: number;
  /** A tela do bloco tinha mais de uma página: só a primeira foi lida. */
  incompleto?: boolean;
}
