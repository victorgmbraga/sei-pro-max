/**
 * Contadores da sessão para o diagnóstico: quantas leituras deram certo ou errado DESDE QUE A ABA ABRIU, inclusive de
 * processos já fechados (o estado do workspace esquece o processo ao fechar a aba). Só números e códigos de erro;
 * nunca dado do processo. Só em memória.
 */
export type LeituraContada = 'detalhe' | 'tramitacoes' | 'dados';

const leituras: Record<LeituraContada, Map<string, number>> = { detalhe: new Map(), tramitacoes: new Map(), dados: new Map() };
const camposDados = { assuntos: 0, interessados: 0, observacoes: 0, autuacao: 0, editaveis: 0 };

/** `resultado`: "pronto" ou o código do erro. */
export function contarLeitura(qual: LeituraContada, resultado: string): void {
  const m = leituras[qual];
  m.set(resultado, (m.get(resultado) ?? 0) + 1);
}

export function contarCamposDados(d: { assuntos: string[]; interessados: string[]; observacoes: string; autuacao?: string; editavel: boolean }): void {
  if (d.assuntos.length) camposDados.assuntos += 1;
  if (d.interessados.length) camposDados.interessados += 1;
  if (d.observacoes) camposDados.observacoes += 1;
  if (d.autuacao) camposDados.autuacao += 1;
  if (d.editavel) camposDados.editaveis += 1;
}

export function contadoresDaSessao(): { leituras: Record<LeituraContada, ReadonlyMap<string, number>>; camposDados: Readonly<typeof camposDados> } {
  return { leituras: { detalhe: new Map(leituras.detalhe), tramitacoes: new Map(leituras.tramitacoes), dados: new Map(leituras.dados) }, camposDados: { ...camposDados } };
}

/** Só para testes. */
export function zerarContadores(): void {
  for (const m of Object.values(leituras)) m.clear();
  for (const k of Object.keys(camposDados) as Array<keyof typeof camposDados>) camposDados[k] = 0;
}
