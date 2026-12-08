/**
 * Domínio da lista de processos.
 *
 * O modelo do Controle de Processos é o da `grade-controle` (o "Novo Controle de Processos" do SEI Pro), reaproveitado
 * SEM alteração: leitura da tabela nativa, busca com operadores, facetas, agrupamento, ordenação e resumo de prazos.
 * Esta fachada é o único ponto do SEI Pro Max que conhece esses caminhos: se o upstream mover um arquivo, só ela muda.
 */
export type {
  AgruparPor,
  AnotacaoLinha,
  CampoOrdem,
  CriterioOrdem,
  Grupo,
  LeituraTabela,
  MarcadorLinha,
  Processo,
} from '../../../grade-controle/src/modelo/tipos';
export type { Ctx } from '../../../grade-controle/src/modelo/contexto';
export { CAMPOS, filtrarPorBusca, interpretar, acrescentar, remover } from '../../../grade-controle/src/modelo/busca';
export { alternarOrdem, chaveProtocolo, ordenar } from '../../../grade-controle/src/modelo/ordem';
export { agrupar, faixaDoPrazo, FAIXAS_PRAZO, ROTULO_AGRUPAR, type GrupoLista } from '../../../grade-controle/src/modelo/grupos';
export { facetasDe, type Faceta, type Facetas } from '../../../grade-controle/src/modelo/facetas';
export { diasParado, diasParaVencer, resumoDoPrazo, responsavelDe } from '../../../grade-controle/src/modelo/derivados';
// Fase 2 · C: "novo desde a última visita" e "na caixa há N dias".
export { diasNaCaixa, novoDesdeUltimaVisita } from '../../../grade-controle/src/modelo/derivados';
export { JANELA_VISITA, rotuloIdade } from '../../../grade-controle/src/modelo/idade';
export type { Resumo as ResumoPrazo } from '../../../prazos/src/modelo/tipos';
