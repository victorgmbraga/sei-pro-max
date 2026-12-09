import { normalizarTexto as normalizar } from '../../../sei-comum/src/texto';

/**
 * Blocos de assinatura da unidade, como a tela "Blocos de Assinatura" do SEI os lista (`bloco_assinatura_listar`).
 * Só leitura: assinar, disponibilizar, concluir e as demais ações ficam no SEI (o bloco abre na tela dele).
 */

/** Unidade como o SEI mostra: a sigla e, na dica, o nome. */
export interface UnidadeDoBloco {
  sigla: string;
  nome: string;
}

export interface BlocoAssinatura {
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
  blocos: BlocoAssinatura[];
  /** Blocos que o SEI informa (todas as páginas, com o filtro de estado da tela dele). */
  total: number;
  lidos: number;
  /** Por que a leitura parou antes do fim. */
  motivo?: 'falha' | 'limite';
}

/** Estados na ordem em que o SEI os oferece no filtro da tela. */
export const ESTADOS_BLOCO = ['Gerado', 'Disponibilizado', 'Recebido', 'Retornado', 'Concluído'] as const;

/** Filtra pelo texto (número, descrição, grupo, unidades) e pelos estados marcados (nenhum: todos). */
export function filtrarBlocos(blocos: readonly BlocoAssinatura[], busca: string, estados: ReadonlySet<string>): BlocoAssinatura[] {
  const termos = normalizar(busca).split(' ').filter(Boolean);
  return blocos.filter((b) => {
    if (estados.size && !estados.has(b.estado)) return false;
    if (!termos.length) return true;
    const alvo = normalizar([b.numero, b.descricao, b.grupo, b.atribuido, b.estado, b.geradora.sigla, b.geradora.nome, ...b.disponibilizado.flatMap((u) => [u.sigla, u.nome])].join(' '));
    return termos.every((t) => alvo.includes(t));
  });
}


/** Um documento de um bloco de assinatura, como a tela do bloco (`rel_bloco_protocolo_listar`) o mostra. */
export interface DocumentoDoBloco {
  /** Posição no bloco (coluna "Seq."). */
  seq: string;
  /** Id interno do documento (do link do processo). */
  idDocumento: string;
  /** Número SEI do documento. */
  numero: string;
  tipo: string;
  processo: { id: string; protocolo: string; link?: string };
  /** Quem já assinou, como o SEI escreve (um item por assinatura). */
  assinaturas: string[];
  anotacoes: string[];
}

export interface DocumentosDoBloco {
  documentos: DocumentoDoBloco[];
  /** O SEI informa (legenda da tabela). */
  total: number;
  /** A tela do bloco tinha mais de uma página: só a primeira foi lida. */
  incompleto?: boolean;
}
