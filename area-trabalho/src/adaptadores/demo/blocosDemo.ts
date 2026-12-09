/** Blocos FICTÍCIOS da demonstração (de assinatura, de reunião e internos; sem rede, sempre os mesmos). */
import type { Bloco, ItensDoBloco, TipoBloco } from '../../dominio/blocos';
import type { Processo } from '../../dominio/processos';
import { UNIDADE_DEMO, UNIDADES_ENVIO } from './gerador';

const DESCRICOES: Readonly<Record<TipoBloco, readonly string[]>> = {
  assinatura: [
    'Ofícios da semana',
    'Portarias de designação',
    'Despachos de encaminhamento',
    'Contrato de manutenção predial',
    'Notas técnicas para o gabinete',
    'Termos de referência',
    'Atestados de capacidade técnica',
    'Memorandos de diárias',
    '',
  ],
  reuniao: ['Reunião de diretoria (fictícia)', 'Comitê de governança', 'Pauta do colegiado', 'Reunião de planejamento'],
  interno: ['Processos para análise', 'Aguardando parecer', 'Licitações em curso'],
};
const ESTADOS = ['Gerado', 'Gerado', 'Disponibilizado', 'Retornado', 'Recebido', 'Gerado', 'Retornado'];
const QUANTOS: Readonly<Record<TipoBloco, number>> = { assinatura: 23, reuniao: 6, interno: 3 };
const BASE: Readonly<Record<TipoBloco, number>> = { assinatura: 40210, reuniao: 51300, interno: 62400 };

export function blocosDemo(tipo: TipoBloco = 'assinatura'): Bloco[] {
  const outras = UNIDADES_ENVIO.filter((u) => u.sigla !== UNIDADE_DEMO.sigla);
  const descricoes = DESCRICOES[tipo];
  return Array.from({ length: QUANTOS[tipo] }, (_, i) => {
    const numero = String(BASE[tipo] - i * 7);
    // Blocos internos não saem da unidade: ficam gerados.
    const estado = tipo === 'interno' ? 'Gerado' : ESTADOS[i % ESTADOS.length]!;
    const recebido = estado === 'Recebido';
    const destino = outras[i % outras.length]!;
    return {
      id: numero,
      numero,
      estado,
      descricao: descricoes[i % descricoes.length]!,
      geradora: recebido ? destino : { sigla: UNIDADE_DEMO.sigla, nome: UNIDADE_DEMO.nome },
      disponibilizado: recebido ? [{ sigla: UNIDADE_DEMO.sigla, nome: UNIDADE_DEMO.nome }] : estado === 'Gerado' ? [] : [destino, ...(i % 3 === 0 ? [outras[(i + 1) % outras.length]!] : [])],
      grupo: i % 5 === 0 ? 'Gabinete' : '',
      atribuido: '',
    };
  });
}

const TIPOS = ['Ofício', 'Despacho', 'Portaria', 'Nota Técnica', 'Memorando'];
const ASSINANTES = ['Ana Lima (fictícia)', 'Bruno Costa (fictício)', 'Carla Dias (fictícia)'];

/** Itens FICTÍCIOS do bloco: de um a quatro, em processos não sigilosos da caixa da demonstração. */
export function itensDemo(tipo: TipoBloco, bloco: Bloco, processos: readonly Processo[]): ItensDoBloco {
  const n = Number(bloco.numero);
  const abertos = processos.filter((p) => !p.sigiloso);
  const itens = Array.from({ length: 1 + (n % 4) }, (_, i) => {
    const p = abertos[(n + i * 13) % abertos.length]!;
    return {
      seq: String(i + 1),
      processo: { id: p.id, protocolo: p.protocolo },
      tipo: tipo === 'assinatura' ? TIPOS[(n + i) % TIPOS.length]! : p.tipo,
      anotacoes: i === 0 && bloco.descricao ? [`Conferir antes (${bloco.descricao.toLowerCase()})`] : [],
      ...(tipo === 'assinatura'
        ? { documento: { id: `${n}${i}`, numero: String(1_000_000 + n * 10 + i), assinaturas: bloco.estado === 'Gerado' ? [] : ASSINANTES.slice(0, 1 + ((n + i) % 3)) } }
        : {}),
    };
  });
  return { itens, total: itens.length };
}
