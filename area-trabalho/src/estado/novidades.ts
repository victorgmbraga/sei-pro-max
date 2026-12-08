/**
 * "Novos desde a última visita" (Fase 2 · C). O SEI não informa quando o processo chegou: como a grade do SEI Pro,
 * guardamos quando o SEI Pro Max viu cada processo pela primeira vez na unidade (`vistoEm`) e o início da visita
 * anterior (`visitaAnterior`). As regras puras são as da grade (`abrirVisita`, `registrarVistos`, `comIdade`,
 * `novoDesdeUltimaVisita`), reaproveitadas sem cópia; aqui fica só o ciclo de vida no workspace.
 *
 * - Abre a visita ao iniciar (recarregar dentro de 30 min é a mesma visita).
 * - Registra os vistos a cada lote da carga; só esquece os ausentes depois de uma carga COMPLETA.
 * - Instante do registro: na PRIMEIRA carga da sessão, o início da visita (quem já estava na caixa quando a visita
 *   começou não pode virar "novo" na visita seguinte só porque a carga terminou alguns segundos depois); nas cargas
 *   seguintes, o início daquela carga.
 * - "Marcar todos como vistos": a visita anterior e a atual passam a ser agora; os novos zeram e isso fica gravado.
 * - Sem armazém (unidade desconhecida, sem storage): desligado, nada é registrado e nada é "novo".
 */
import { abrirVisita, comIdade, estadoVazio, registrarVistos, type EstadoIdade } from '../../../grade-controle/src/modelo/idade';
import type { Processo } from '../dominio/processos';
import type { ArmazemIdade } from '../persistencia/idade';

/** O que a interface precisa saber (vai para o estado do workspace). Nenhum id de processo. */
export interface ResumoNovidades {
  /** Há onde guardar (unidade conhecida): o recurso funciona. */
  ativo: boolean;
  /** A visita foi aberta (o estado guardado já foi lido). */
  pronto: boolean;
  /** Processos com registro. */
  registros: number;
  /** Início da visita anterior: a referência de "novo". Ausente na primeira visita. */
  visitaAnterior?: number;
}

export interface ControleNovidades {
  resumo(): ResumoNovidades;
  /** Lê o estado guardado e abre a visita. */
  iniciar(): Promise<void>;
  /** Uma carga da caixa começou: fixa o instante com que os processos dela serão registrados. */
  comecarCarga(): void;
  /** Registra os ids vistos; `completo` = a carga cobriu a caixa toda (só então os ausentes são esquecidos). */
  registrar(ids: readonly string[], completo: boolean): void;
  /** Põe `vistoEm` nos processos (nova lista). */
  aplicar(processos: Processo[]): Processo[];
  /** A referência passa a ser agora: nada mais é "novo" até chegar algo depois disto. */
  marcarTodosVistos(): void;
  descarregar(): Promise<void>;
}

export function criarNovidades(armazem: ArmazemIdade | null, agora: () => number): ControleNovidades {
  let estado: EstadoIdade = estadoVazio();
  let pronto = false;
  let primeiraCarga = true;
  let instanteCarga: number | null = null;

  const gravar = () => armazem?.gravar(estado);

  return {
    resumo() {
      return {
        ativo: !!armazem,
        pronto,
        registros: Object.keys(estado.vistoEm).length,
        ...(estado.visitaAnterior !== undefined ? { visitaAnterior: estado.visitaAnterior } : {}),
      };
    },

    async iniciar() {
      if (!armazem || pronto) return;
      const lido = await armazem.carregar();
      estado = abrirVisita(lido, agora());
      pronto = true;
      gravar();
    },

    comecarCarga() {
      if (!pronto) return;
      instanteCarga = primeiraCarga ? (estado.visitaAtual ?? agora()) : agora();
      primeiraCarga = false;
    },

    registrar(ids, completo) {
      if (!pronto || !ids.length) return;
      estado = registrarVistos(estado, [...ids], instanteCarga ?? agora(), completo);
      gravar();
    },

    aplicar(processos) {
      return pronto ? comIdade(processos, estado) : processos;
    },

    marcarTodosVistos() {
      if (!pronto) return;
      const t = agora();
      estado = { ...estado, visitaAnterior: t, visitaAtual: t };
      gravar();
      // Escolha explícita do usuário: grava já, sem esperar o agrupamento.
      void armazem?.descarregar();
    },

    async descarregar() {
      await armazem?.descarregar();
    },
  };
}
