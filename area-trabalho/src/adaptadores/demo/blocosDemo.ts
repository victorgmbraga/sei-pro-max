/** Blocos de assinatura FICTÍCIOS da demonstração (sem rede, sempre os mesmos). */
import type { BlocoAssinatura } from '../../dominio/blocos';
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
