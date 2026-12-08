/**
 * Contadores da sessão para o diagnóstico: quantas leituras deram certo ou errado DESDE QUE A ABA ABRIU, inclusive de
 * processos já fechados (o estado do workspace esquece o processo ao fechar a aba). Só números e códigos de erro;
 * nunca dado do processo. Só em memória.
 */
export type LeituraContada = 'detalhe' | 'tramitacoes' | 'dados';

const leituras: Record<LeituraContada, Map<string, number>> = { detalhe: new Map(), tramitacoes: new Map(), dados: new Map() };
const acoes = new Map<string, number>();
const camposDados = { assuntos: 0, interessados: 0, observacoes: 0, autuacao: 0, editaveis: 0 };
const pdfs = new Map<string, number>(); // Entrega 3 · A
/** Envio com sigla ambígua ou inexistente: quantas vezes vieram candidatas e quantas opções, no máximo. */
const candidatas = { vezes: 0, maxOpcoes: 0 };

/** `resultado`: "pronto" ou o código do erro. */
export function contarLeitura(qual: LeituraContada, resultado: string): void {
  const m = leituras[qual];
  m.set(resultado, (m.get(resultado) ?? 0) + 1);
}

/** Ações no processo: só o tipo, a etapa e o resultado ("pronto" ou o código do erro). Nunca o conteúdo. */
export function contarAcao(tipo: string, etapa: 'previa' | 'gravacao', resultado: string): void {
  const k = `${tipo} ${etapa} ${resultado}`;
  acoes.set(k, (acoes.get(k) ?? 0) + 1);
}

// Entrega 3 · A
/** PDF do processo: só o resultado ("pronto" ou o código do erro). Nunca link, nome, processo ou documentos. */
export function contarPdf(resultado: string): void {
  pdfs.set(resultado, (pdfs.get(resultado) ?? 0) + 1);
}

/** Candidatas do envio oferecidas como botões: só quantas vezes e o maior número de opções. Nunca siglas ou nomes. */
export function contarCandidatas(opcoes: number): void {
  candidatas.vezes += 1;
  candidatas.maxOpcoes = Math.max(candidatas.maxOpcoes, opcoes);
}

export function contarCamposDados(d: { assuntos: string[]; interessados: string[]; observacoes: string; autuacao?: string; editavel: boolean }): void {
  if (d.assuntos.length) camposDados.assuntos += 1;
  if (d.interessados.length) camposDados.interessados += 1;
  if (d.observacoes) camposDados.observacoes += 1;
  if (d.autuacao) camposDados.autuacao += 1;
  if (d.editavel) camposDados.editaveis += 1;
}

export function contadoresDaSessao(): {
  leituras: Record<LeituraContada, ReadonlyMap<string, number>>;
  camposDados: Readonly<typeof camposDados>;
  acoes: ReadonlyMap<string, number>;
  pdfs: ReadonlyMap<string, number>; // Entrega 3 · A
  candidatas: Readonly<typeof candidatas>;
} {
  return {
    leituras: { detalhe: new Map(leituras.detalhe), tramitacoes: new Map(leituras.tramitacoes), dados: new Map(leituras.dados) },
    camposDados: { ...camposDados },
    acoes: new Map(acoes),
    pdfs: new Map(pdfs), // Entrega 3 · A
    candidatas: { ...candidatas },
  };
}

/** Só para testes. */
export function zerarContadores(): void {
  for (const m of Object.values(leituras)) m.clear();
  acoes.clear();
  pdfs.clear(); // Entrega 3 · A
  candidatas.vezes = 0;
  candidatas.maxOpcoes = 0;
  for (const k of Object.keys(camposDados) as Array<keyof typeof camposDados>) camposDados[k] = 0;
}
