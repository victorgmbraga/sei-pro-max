/**
 * Formulário de "Incluir documento" (Entrega 3 · B): valores, filtro da lista de tipos e montagem da ação. Funções
 * puras, sem DOM. Como nos outros formulários, a validação daqui só evita pedir uma prévia sem sentido; quem decide é o
 * SEI, na prévia e na gravação.
 */
import { normalizarTexto } from '../../../sei-comum/src/texto';
import { LIMITE_DOCUMENTO, type IncluirDocumento, type ListaOpcoesAcao, type OpcaoAcao } from '../dominio/acoes';

export interface ValoresDocumento {
  /** Texto do filtro da lista de tipos (não vai a lugar nenhum). */
  filtroTipo: string;
  tipoId: string;
  descricao: string;
  nomeArvore: string;
  numero: string;
  nivel: 'publico' | 'restrito';
  hipoteseId: string;
  documentoModelo: string;
}

export function documentoInicial(): ValoresDocumento {
  return { filtroTipo: '', tipoId: '', descricao: '', nomeArvore: '', numero: '', nivel: 'publico', hipoteseId: '', documentoModelo: '' };
}

/**
 * Tipos que casam com o filtro (sem acento e caixa; cada palavra digitada precisa aparecer no nome). Os que começam
 * pelo texto vêm primeiro; a ordem da lista do SEI vale dentro de cada grupo.
 */
export function filtrarTipos(tipos: readonly OpcaoAcao[], filtro: string): OpcaoAcao[] {
  const termos = normalizarTexto(filtro).split(/\s+/).filter(Boolean);
  if (!termos.length) return [...tipos];
  const casam = tipos.filter((t) => {
    const n = normalizarTexto(t.nome);
    return termos.every((x) => n.includes(x));
  });
  const inicio = normalizarTexto(filtro).trim();
  return [...casam.filter((t) => normalizarTexto(t.nome).startsWith(inicio)), ...casam.filter((t) => !normalizarTexto(t.nome).startsWith(inicio))];
}

/** Só os algarismos do nº SEI digitado (pontos, traços, barras e espaços saem). */
const soNumero = (t: string) => t.replace(/[\s.\-/]/g, '');

export type MontagemDocumento = { acao: IncluirDocumento } | { erro: string; campo: string };

/** Monta a ação. Erro: a mensagem e o campo (`name`) a focar. Nada é enviado aqui. */
export function montarIncluirDocumento(v: ValoresDocumento, opcoes: Partial<Record<ListaOpcoesAcao, readonly OpcaoAcao[]>>): MontagemDocumento {
  const tipoDocumento = opcoes.tipos_documento?.find((t) => t.id === v.tipoId);
  if (!tipoDocumento) return { erro: 'Escolha o tipo do documento na lista.', campo: 'tipoDocumento' };
  const descricao = v.descricao.trim();
  const nomeArvore = v.nomeArvore.trim();
  const numero = v.numero.trim();
  if (descricao.length > LIMITE_DOCUMENTO.descricao) return { erro: `A descrição passa de ${LIMITE_DOCUMENTO.descricao} caracteres.`, campo: 'descricao' };
  if (numero.length > LIMITE_DOCUMENTO.numero) return { erro: `O número passa de ${LIMITE_DOCUMENTO.numero} caracteres.`, campo: 'numero' };
  if (nomeArvore.length > LIMITE_DOCUMENTO.nomeArvore) return { erro: `O nome na árvore passa de ${LIMITE_DOCUMENTO.nomeArvore} caracteres.`, campo: 'nomeArvore' };
  let hipotese: OpcaoAcao | undefined;
  if (v.nivel === 'restrito') {
    hipotese = opcoes.hipoteses_legais?.find((h) => h.id === v.hipoteseId);
    if (!hipotese) return { erro: 'Documento restrito exige hipótese legal: escolha a hipótese na lista.', campo: 'hipotese' };
  }
  const modelo = soNumero(v.documentoModelo);
  if (modelo && !/^\d{1,20}$/.test(modelo)) return { erro: 'Documento modelo: informe o número SEI do documento (só algarismos).', campo: 'documentoModelo' };
  return {
    acao: {
      tipo: 'incluirDocumento',
      tipoDocumento,
      ...(descricao ? { descricao } : {}),
      ...(nomeArvore ? { nomeArvore } : {}),
      ...(numero ? { numero } : {}),
      nivel: v.nivel,
      ...(hipotese ? { hipotese } : {}),
      ...(modelo ? { documentoModelo: modelo } : {}),
    },
  };
}
