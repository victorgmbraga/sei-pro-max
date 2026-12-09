/**
 * Notas locais por processo (Fase 2 · B): um texto pessoal por processo, que fica SÓ neste navegador.
 *
 * - Nunca vai ao SEI, a log, a diagnóstico ou a servidor nenhum. É o único texto do usuário que o SEI Pro Max guarda,
 *   e só quando ele manda salvar.
 * - Uma chave POR NOTA, por instância e usuário: `seipromax/<host>|<login em minúsculas>/notas/<idProcedimento>`, com
 *   valor `{ texto, atualizadoEm }` (como `chavePreferencias`). Gravar uma nota não regrava as outras.
 * - Limites: `LIMITES_NOTAS.texto` caracteres por nota e `LIMITES_NOTAS.quantidade` notas. Passou do limite: a nova
 *   é recusada com mensagem; nenhuma nota antiga é apagada sozinha.
 * - Processo sigiloso não tem nota (recusado aqui; a interface nem oferece).
 * - Sem login identificado na tela do SEI, as notas ficam DESLIGADAS (`disponivel: false`): numa chave comum, a nota
 *   de uma pessoa apareceria para outra que usasse o mesmo navegador. Nada é lido nem gravado.
 * - Tudo que é lido passa por `normalizarNota`: valor corrompido é ignorado. Texto vazio (ou só espaços) apaga a nota.
 */
import type { Area } from '../../../sei-comum/src/armazenamento/area';

export const LIMITES_NOTAS = { texto: 2000, quantidade: 1000 } as const;

export interface NotaLocal {
  texto: string;
  /** Quando foi salva (ms). */
  atualizadoEm: number;
}

export type CodigoErroNota = 'NOTA_SIGILOSO' | 'NOTA_LONGA' | 'NOTA_LIMITE' | 'NOTA_ID' | 'NOTA_ARMAZENAMENTO' | 'NOTA_USUARIO';

/** Por que as notas estão desligadas (sem login identificado). Texto para o usuário. */
export const NOTAS_SEM_USUARIO = 'Nota local desligada: o SEI Pro Max não identificou o seu usuário nesta tela do SEI, e sem isso a nota poderia aparecer para outra pessoa que use este navegador.';

/** Recusa da nota. A mensagem é para o usuário e não cita o texto nem o processo. */
export class ErroNota extends Error {
  constructor(
    readonly codigo: CodigoErroNota,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroNota';
  }
}

const loginDe = (login: string) => login.trim().toLowerCase() || 'anonimo';

/** Prefixo das notas desta instância e usuário (login em minúsculas, como as preferências). */
export function prefixoNotas(host: string, login: string): string {
  return `seipromax/${host}|${loginDe(login)}/notas/`;
}

export function chaveNota(host: string, login: string, idProcedimento: string): string {
  return `${prefixoNotas(host, login)}${idProcedimento}`;
}

/** Id do procedimento no SEI (numérico); a demonstração usa o mesmo formato. Nada que vire caminho ou chave estranha. */
export const idNotaValido = (id: string): boolean => /^[A-Za-z0-9_-]{1,40}$/.test(id);

/** Valor lido do armazenamento → nota, ou `null` se não for uma nota válida (corrompida, vazia, de outro formato). */
export function normalizarNota(bruto: unknown): NotaLocal | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const b = bruto as Record<string, unknown>;
  if (typeof b.texto !== 'string' || !b.texto.trim()) return null;
  const atualizadoEm = typeof b.atualizadoEm === 'number' && Number.isFinite(b.atualizadoEm) && b.atualizadoEm > 0 ? b.atualizadoEm : 0;
  return { texto: b.texto.slice(0, LIMITES_NOTAS.texto), atualizadoEm };
}

export interface ArmazemNotas {
  /** `false` quando o usuário não foi identificado: nada é lido nem gravado (ver `NOTAS_SEM_USUARIO`). */
  readonly disponivel: boolean;
  /** Todas as notas desta instância e usuário (id do processo → nota). */
  carregar(): Promise<Map<string, NotaLocal>>;
  /**
   * Salva a nota do processo. Texto vazio (ou só espaços) apaga e devolve `null`. Recusa (`ErroNota`) processo
   * sigiloso, texto acima do limite e nota NOVA quando já há `LIMITES_NOTAS.quantidade` notas.
   */
  salvar(p: { id: string; sigiloso: boolean }, texto: string): Promise<NotaLocal | null>;
  apagar(id: string): Promise<void>;
  /** Apaga todas as notas desta instância e usuário. Devolve quantas apagou. */
  apagarTodas(): Promise<number>;
  /** Mudanças feitas por qualquer contexto (outra aba): id → nota nova, ou `null` quando apagada. */
  aoMudar(cb: (mudancas: Map<string, NotaLocal | null>) => void): () => void;
}

export function criarArmazemNotas(area: Area, host: string, login: string, agora: () => number = () => Date.now()): ArmazemNotas {
  if (!login.trim())
    return {
      disponivel: false,
      carregar: async () => new Map(),
      salvar: async () => {
        throw new ErroNota('NOTA_USUARIO', NOTAS_SEM_USUARIO);
      },
      apagar: async () => {},
      apagarTodas: async () => 0,
      aoMudar: () => () => {},
    };
  const prefixo = prefixoNotas(host, login);

  async function chavesDasNotas(): Promise<string[]> {
    if (area.chaves) return (await area.chaves()).filter((k) => k.startsWith(prefixo));
    return Object.keys(await area.obter(null)).filter((k) => k.startsWith(prefixo));
  }

  async function lerTodas(): Promise<Map<string, NotaLocal>> {
    const chaves = await chavesDasNotas();
    const notas = new Map<string, NotaLocal>();
    if (!chaves.length) return notas;
    const valores = await area.obter(chaves);
    for (const [chave, valor] of Object.entries(valores)) {
      const id = chave.slice(prefixo.length);
      const nota = normalizarNota(valor);
      if (nota && idNotaValido(id)) notas.set(id, nota);
    }
    return notas;
  }

  const falhaDoArmazenamento = () =>
    new ErroNota('NOTA_ARMAZENAMENTO', 'Não foi possível gravar a nota neste navegador (armazenamento cheio ou indisponível).');

  return {
    disponivel: true,
    carregar: lerTodas,

    async salvar(p, texto) {
      if (!idNotaValido(p.id)) throw new ErroNota('NOTA_ID', 'Este processo não aceita nota local.');
      if (p.sigiloso) throw new ErroNota('NOTA_SIGILOSO', 'Processos sigilosos não têm nota local.');
      if (!texto.trim()) {
        await this.apagar(p.id);
        return null;
      }
      if (texto.length > LIMITES_NOTAS.texto) {
        throw new ErroNota('NOTA_LONGA', `A nota passa de ${LIMITES_NOTAS.texto.toLocaleString('pt-BR')} caracteres. Encurte o texto para salvar.`);
      }
      const chave = chaveNota(host, login, p.id);
      const chaves = await chavesDasNotas();
      if (!chaves.includes(chave) && chaves.length >= LIMITES_NOTAS.quantidade) {
        throw new ErroNota(
          'NOTA_LIMITE',
          `Limite de ${LIMITES_NOTAS.quantidade.toLocaleString('pt-BR')} notas locais atingido. Apague notas que não usa mais (Configurações) para criar uma nova.`,
        );
      }
      const nota: NotaLocal = { texto, atualizadoEm: agora() };
      try {
        await area.gravar({ [chave]: nota });
      } catch {
        throw falhaDoArmazenamento();
      }
      return nota;
    },

    async apagar(id) {
      if (!idNotaValido(id)) return;
      try {
        await area.remover(chaveNota(host, login, id));
      } catch {
        throw falhaDoArmazenamento();
      }
    },

    async apagarTodas() {
      const chaves = await chavesDasNotas();
      if (chaves.length) await area.remover(chaves);
      return chaves.length;
    },

    aoMudar(cb) {
      return area.aoMudar((m) => {
        const mudancas = new Map<string, NotaLocal | null>();
        for (const [chave, c] of Object.entries(m)) {
          if (!chave.startsWith(prefixo)) continue;
          const id = chave.slice(prefixo.length);
          if (idNotaValido(id)) mudancas.set(id, normalizarNota(c.novo));
        }
        if (mudancas.size) cb(mudancas);
      });
    },
  };
}
