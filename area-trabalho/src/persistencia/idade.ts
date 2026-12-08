/**
 * Onde o SEI Pro Max guarda "quando viu cada processo pela primeira vez" (Fase 2 · C: novos desde a última visita).
 *
 * O formato e as regras são os da grade do SEI Pro (`grade-controle/src/modelo/idade.ts`, reaproveitado sem cópia):
 * só ids internos de processo e instantes, nunca número, tipo ou texto. A chave é PRÓPRIA do SEI Pro Max e separada
 * por instância, usuário E UNIDADE (`seipromax/<host>|<login>|u:<idUnidade>/idade`): a caixa e as visitas são da
 * unidade. Unidade desconhecida: não há armazém (nada é registrado).
 */
import type { Area } from '../../../sei-comum/src/armazenamento/area';
import { estadoVazio, normalizarEstado, type EstadoIdade } from '../../../grade-controle/src/modelo/idade';

/** Chave por instância, usuário (login em minúsculas, como `chavePreferencias`) e unidade. `null` sem unidade. */
export function chaveIdade(host: string, login: string, idUnidade: string): string | null {
  const unidade = idUnidade.trim();
  if (!unidade) return null;
  return `seipromax/${host}|${login.trim().toLowerCase() || 'anonimo'}|u:${unidade}/idade`;
}

export interface ArmazemIdade {
  carregar(): Promise<EstadoIdade>;
  /** Grava com atraso (agrupa as gravações de uma carga em lotes). */
  gravar(e: EstadoIdade): void;
  /** Grava o que estiver pendente agora (ao sair da tela). */
  descarregar(): Promise<void>;
}

/** `null` quando a unidade é desconhecida ou não há armazenamento: o recurso fica desligado. */
export function criarArmazemIdade(area: Area | null, host: string, login: string, idUnidade: string, atrasoMs = 1500): ArmazemIdade | null {
  const chave = chaveIdade(host, login, idUnidade);
  if (!area || !chave) return null;
  let pendente: EstadoIdade | null = null;
  let relogio: ReturnType<typeof setTimeout> | null = null;
  const escrever = async () => {
    if (!pendente) return;
    const e = pendente;
    pendente = null;
    try {
      await area.gravar({ [chave]: e });
    } catch {
      // Sem cota ou sem storage: vale até fechar a aba.
    }
  };
  return {
    async carregar() {
      try {
        const itens = await area.obter(chave);
        return normalizarEstado(itens[chave]);
      } catch {
        return estadoVazio();
      }
    },
    gravar(e) {
      pendente = e;
      if (relogio) clearTimeout(relogio);
      relogio = setTimeout(() => void escrever(), atrasoMs);
    },
    async descarregar() {
      if (relogio) clearTimeout(relogio);
      relogio = null;
      await escrever();
    },
  };
}
