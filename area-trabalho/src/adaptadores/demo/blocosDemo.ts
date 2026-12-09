/** Blocos de assinatura FICTÍCIOS da demonstração (sem rede, sempre os mesmos). */
import type { BlocoAssinatura, DocumentosDoBloco } from '../../dominio/blocos';
import type { Processo } from '../../dominio/processos';
import { UNIDADE_DEMO, UNIDADES_ENVIO } from './gerador';

const DESCRICOES = [
  'Ofícios da semana',
  'Portarias de designação',
  'Despachos de encaminhamento',
  'Contrato de manutenção predial',
  'Notas técnicas para o gabinete',
  'Termos de referência',
  'Atestados de capacidade técnica',
  'Memorandos de diárias',
  '',
];
const ESTADOS = ['Gerado', 'Gerado', 'Disponibilizado', 'Retornado', 'Recebido', 'Gerado', 'Retornado'];

export function blocosDemo(): BlocoAssinatura[] {
  const outras = UNIDADES_ENVIO.filter((u) => u.sigla !== UNIDADE_DEMO.sigla);
  return Array.from({ length: 23 }, (_, i) => {
    const numero = String(40210 - i * 7);
    const estado = ESTADOS[i % ESTADOS.length]!;
    const recebido = estado === 'Recebido';
    const destino = outras[i % outras.length]!;
    return {
      id: numero,
      numero,
      estado,
      descricao: DESCRICOES[i % DESCRICOES.length]!,
      geradora: recebido ? destino : { sigla: UNIDADE_DEMO.sigla, nome: UNIDADE_DEMO.nome },
      disponibilizado: recebido ? [{ sigla: UNIDADE_DEMO.sigla, nome: UNIDADE_DEMO.nome }] : estado === 'Gerado' ? [] : [destino, ...(i % 3 === 0 ? [outras[(i + 1) % outras.length]!] : [])],
      grupo: i % 5 === 0 ? 'Gabinete' : '',
      atribuido: '',
    };
  });
}

const TIPOS = ['Ofício', 'Despacho', 'Portaria', 'Nota Técnica', 'Memorando'];
const ASSINANTES = ['Ana Lima (fictícia)', 'Bruno Costa (fictício)', 'Carla Dias (fictícia)'];

/** Documentos FICTÍCIOS do bloco: de um a quatro, em processos não sigilosos da caixa da demonstração. */
export function documentosDemo(bloco: BlocoAssinatura, processos: readonly Processo[]): DocumentosDoBloco {
  const n = Number(bloco.numero);
  const abertos = processos.filter((p) => !p.sigiloso);
  const quantos = 1 + (n % 4);
  const documentos = Array.from({ length: quantos }, (_, i) => {
    const p = abertos[(n + i * 13) % abertos.length]!;
    return {
      seq: String(i + 1),
      idDocumento: `${n}${i}`,
      numero: String(1_000_000 + n * 10 + i),
      tipo: TIPOS[(n + i) % TIPOS.length]!,
      processo: { id: p.id, protocolo: p.protocolo },
      assinaturas: bloco.estado === 'Gerado' ? [] : ASSINANTES.slice(0, 1 + ((n + i) % 3)),
      anotacoes: i === 0 && bloco.descricao ? [`Conferir antes de assinar (${bloco.descricao.toLowerCase()})`] : [],
    };
  });
  return { documentos, total: documentos.length };
}
