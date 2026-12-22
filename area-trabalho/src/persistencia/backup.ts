/**
 * Backup das notas locais, dos favoritos e das preferências num arquivo que a pessoa salva no próprio computador, e a
 * volta desse arquivo para o navegador. Nada vai ao SEI nem a servidor nenhum.
 *
 * - Só deste SEI e deste usuário: o arquivo leva os dois, e restaurar recusa o de outro (o id do processo só vale na
 *   instância em que nasceu, e a nota é pessoal). Sem login identificado, desligado, como as notas.
 * - Processo sigiloso não vai para o arquivo nem volta dele.
 * - Favoritos: a lista Pessoal e a de cada unidade, nas chaves do módulo Favoritos. Pastas, etiquetas, prazos e
 *   lembretes do módulo, que o SEI Pro Max não mostra, não entram.
 * - Restaurar SOMA: nada daqui é apagado. Nota diferente da que já existe só é trocada se a pessoa pedir.
 * - O arquivo pode ter sido editado: tudo passa por validação, campo a campo; registro inválido é ignorado e contado.
 */
import type { Area } from '../../../sei-comum/src/armazenamento/area';
import { idDispositivo } from '../../../sei-comum/src/armazenamento/dispositivo';
import { obterPorPrefixo } from '../../../sei-comum/src/armazenamento/colecao';
import { indiceEntre, indiceValido } from '../../../sei-comum/src/ordem/indice';
import { restaurar as tirarDaLixeira } from '../../../favoritos/src/modelo/operacoes';
import type { Favorito } from '../../../favoritos/src/modelo/tipos';
import { chaveNota, idNotaValido, LIMITES_NOTAS, normalizarNota, prefixoNotas, type NotaLocal } from './notas';
import { normalizar, type Preferencias } from './preferencias';

export const TIPO_BACKUP = 'sei-pro-max/backup';
export const VERSAO_BACKUP = 1;
/** Maior arquivo aceito (caracteres ou bytes): folgado para as 1.000 notas e milhares de favoritos. */
export const MAX_BACKUP = 20 * 1024 * 1024;
const MAX_FAVORITOS = 20_000;

export const BACKUP_SEM_USUARIO = 'Backup desligado: o SEI Pro Max não identificou o seu usuário nesta tela do SEI.';

type FavoritoNoArquivo = Pick<Favorito, 'id' | 'protocolo' | 'titulo' | 'tipo' | 'especificacao' | 'nota' | 'fixado' | 'ordem' | 'criadoEm' | 'atualizadoEm'> & {
  /** `pessoal` ou `u:<id da unidade>`, como na chave do módulo Favoritos. */
  lista: string;
};

export interface ConteudoBackup {
  criadoEm: number;
  notas: Map<string, NotaLocal>;
  favoritos: FavoritoNoArquivo[];
  preferencias: Preferencias | null;
  /** Registros do arquivo que não puderam ser lidos. */
  invalidos: number;
}

export interface ArquivoSalvo {
  nome: string;
  texto: string;
  notas: number;
  favoritos: number;
  /** Favoritos e notas que ficaram de fora por serem de processo sigiloso. */
  sigilosos: number;
}

/** O que restaurar faria agora. */
export interface PlanoBackup {
  notasNovas: number;
  notasIguais: number;
  /** Já existe aqui uma nota com outro texto. */
  notasDiferentes: number;
  /** Não cabem no limite de notas. */
  notasSemLugar: number;
  favoritosNovos: number;
  favoritosIguais: number;
}

export type CodigoErroBackup = 'BACKUP_ARQUIVO' | 'BACKUP_VERSAO' | 'BACKUP_OUTRO' | 'BACKUP_USUARIO' | 'BACKUP_ARMAZENAMENTO';

/** A mensagem é para o usuário e não cita conteúdo do arquivo. */
export class ErroBackup extends Error {
  constructor(
    readonly codigo: CodigoErroBackup,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroBackup';
  }
}

export interface ArmazemBackup {
  readonly disponivel: boolean;
  exportar(prefs: Preferencias, sigiloso?: (id: string) => boolean): Promise<ArquivoSalvo>;
  /** Lê e valida o texto do arquivo. Não grava nada. */
  ler(texto: string): ConteudoBackup;
  planejar(c: ConteudoBackup, sigiloso?: (id: string) => boolean): Promise<PlanoBackup>;
  /** Grava notas e favoritos de uma vez (ou tudo, ou nada). As preferências ficam com quem chama. */
  restaurar(c: ConteudoBackup, o: { substituirNotas: boolean }, sigiloso?: (id: string) => boolean): Promise<PlanoBackup>;
}

type Obj = Record<string, unknown>;
const objeto = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const texto = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const instante = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const LISTA = /^(pessoal|u:[A-Za-z0-9_-]{1,40})$/;

/** Registro do módulo ou do arquivo → só os campos que o backup leva; `null` se inválido, na lixeira ou sigiloso. */
function lerFavorito(bruto: unknown, lista: unknown): FavoritoNoArquivo | null {
  const f = objeto(bruto);
  const id = texto(f?.id, 41);
  const protocolo = texto(f?.protocolo, 60);
  if (!f || !id || !idNotaValido(id) || !protocolo || typeof lista !== 'string' || !LISTA.test(lista)) return null;
  if (f.sigiloso === true || f.sigiloAConfirmar === true || f.removidoEm !== undefined || f.resumido === true) return null;
  const titulo = texto(f.titulo, 500);
  const tipo = texto(f.tipo, 250);
  const especificacao = texto(f.especificacao, 500);
  const nota = texto(f.nota, LIMITES_NOTAS.texto);
  return {
    lista,
    id,
    protocolo,
    ...(titulo ? { titulo } : {}),
    ...(tipo ? { tipo } : {}),
    ...(especificacao ? { especificacao } : {}),
    ...(nota ? { nota } : {}),
    ...(f.fixado === true ? { fixado: true as const } : {}),
    ordem: typeof f.ordem === 'string' && f.ordem.length <= 200 && indiceValido(f.ordem) ? f.ordem : indiceEntre(null, null),
    criadoEm: instante(f.criadoEm),
    atualizadoEm: instante(f.atualizadoEm),
  };
}

/** `sei-pro-max-backup-2026-12-22.json`, com a data do computador. */
function nomeDoArquivo(quando: number): string {
  const d = new Date(quando);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `sei-pro-max-backup-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.json`;
}

const ninguem = () => false;

export function criarArmazemBackup(area: Area, host: string, loginDaTela: string, agora: () => number = () => Date.now()): ArmazemBackup {
  const login = loginDaTela.trim().toLowerCase();
  const disponivel = !!host && !!login;
  const daNota = prefixoNotas(host, login);
  const doFavorito = `favoritos/${host}|${login}|`;
  const exigirUsuario = () => {
    if (!disponivel) throw new ErroBackup('BACKUP_USUARIO', BACKUP_SEM_USUARIO);
  };

  /** Todos os registros de favorito deste SEI e usuário, com a lista de cada um (a lixeira vem junto). */
  async function favoritosDaqui(): Promise<Array<{ chave: string; lista: string; valor: unknown }>> {
    return Object.entries(await obterPorPrefixo(area, doFavorito)).flatMap(([chave, valor]) => {
      const m = /^([^/]+)\/f\/[^/]+$/.exec(chave.slice(doFavorito.length));
      return m ? [{ chave, lista: m[1]!, valor }] : [];
    });
  }

  async function notasDaqui(): Promise<Map<string, NotaLocal>> {
    const notas = new Map<string, NotaLocal>();
    for (const [chave, valor] of Object.entries(await obterPorPrefixo(area, daNota))) {
      const id = chave.slice(daNota.length);
      const nota = normalizarNota(valor);
      if (nota && idNotaValido(id)) notas.set(id, nota);
    }
    return notas;
  }

  async function calcular(c: ConteudoBackup, substituir: boolean, sigiloso: (id: string) => boolean, dispositivo = '') {
    exigirUsuario();
    const itens: Record<string, unknown> = {};
    const plano: PlanoBackup = { notasNovas: 0, notasIguais: 0, notasDiferentes: 0, notasSemLugar: 0, favoritosNovos: 0, favoritosIguais: 0 };

    const minhas = await notasDaqui();
    let vagas = LIMITES_NOTAS.quantidade - minhas.size;
    // As mais recentes primeiro: se não couberem todas, ficam de fora as mais antigas.
    for (const [id, nota] of [...c.notas].sort((a, b) => b[1].atualizadoEm - a[1].atualizadoEm)) {
      if (sigiloso(id)) continue;
      const atual = minhas.get(id);
      if (atual?.texto === nota.texto) plano.notasIguais += 1;
      else if (atual) {
        plano.notasDiferentes += 1;
        if (substituir) itens[chaveNota(host, login, id)] = nota;
      } else if (vagas > 0) {
        vagas -= 1;
        plano.notasNovas += 1;
        itens[chaveNota(host, login, id)] = nota;
      } else plano.notasSemLugar += 1;
    }

    const existentes = new Map((await favoritosDaqui()).map((f) => [f.chave, objeto(f.valor)]));
    const ativo = (f: Obj | null | undefined) => !!f && f.removidoEm === undefined;
    for (const { lista, ...f } of c.favoritos) {
      if (sigiloso(f.id)) continue;
      const chave = `${doFavorito}${lista}/f/${f.id}`;
      const atual = existentes.get(chave);
      // Já favorito nesta lista ou na Pessoal (que vale em todas as unidades): fica como está.
      if (ativo(atual) || ativo(existentes.get(`${doFavorito}pessoal/f/${f.id}`))) {
        plano.favoritosIguais += 1;
        continue;
      }
      // Já se sabe aqui que é sigiloso (mesmo na lixeira): não volta com os dados de quando não era.
      if (atual?.sigiloso === true) continue;
      plano.favoritosNovos += 1;
      const base = { ...f, etiquetas: [], dispositivo } as Favorito;
      // Estava na lixeira: a volta é uma edição de agora, com o que a lixeira guardava.
      itens[chave] = atual && atual.resumido !== true ? tirarDaLixeira({ ...base, ...(atual as unknown as Favorito) }, { agora: agora(), dispositivo }) : base;
    }
    return { itens, plano };
  }

  return {
    disponivel,

    async exportar(prefs, sigiloso = ninguem) {
      exigirUsuario();
      let sigilosos = 0;
      const notas: Array<{ id: string } & NotaLocal> = [];
      for (const [id, nota] of await notasDaqui()) {
        if (sigiloso(id)) sigilosos += 1;
        else notas.push({ id, ...nota });
      }
      const favoritos: FavoritoNoArquivo[] = [];
      for (const { lista, valor } of await favoritosDaqui()) {
        const bruto = objeto(valor);
        if (!bruto || bruto.removidoEm !== undefined) continue;
        if (bruto.sigiloso === true || bruto.sigiloAConfirmar === true || sigiloso(String(bruto.id))) {
          sigilosos += 1;
          continue;
        }
        const f = lerFavorito(bruto, lista);
        if (f) favoritos.push(f);
      }
      const criadoEm = agora();
      // As marcações do roteiro de teste são deste navegador: não vão.
      const { roteiro: _, ...preferencias } = prefs;
      const arquivo = { tipo: TIPO_BACKUP, versao: VERSAO_BACKUP, criadoEm, host, login, notas, favoritos, preferencias };
      return { nome: nomeDoArquivo(criadoEm), texto: JSON.stringify(arquivo, null, 1), notas: notas.length, favoritos: favoritos.length, sigilosos };
    },

    ler(conteudo) {
      exigirUsuario();
      const naoEhBackup = () => new ErroBackup('BACKUP_ARQUIVO', 'Este arquivo não é um backup do SEI Pro Max, ou está danificado. Nada foi mudado.');
      if (conteudo.length > MAX_BACKUP) throw naoEhBackup();
      let bruto: Obj | null = null;
      try {
        bruto = objeto(JSON.parse(conteudo.replace(/^\uFEFF/, '')));
      } catch {
        throw naoEhBackup();
      }
      if (bruto?.tipo !== TIPO_BACKUP || !Array.isArray(bruto.notas) || !Array.isArray(bruto.favoritos)) throw naoEhBackup();
      if (bruto.versao !== VERSAO_BACKUP) {
        throw new ErroBackup('BACKUP_VERSAO', 'Este backup foi feito por outra versão do SEI Pro Max. Atualize a extensão e tente de novo. Nada foi mudado.');
      }
      if (bruto.host !== host) throw new ErroBackup('BACKUP_OUTRO', 'Este backup é de outro SEI: os processos não são os mesmos daqui. Nada foi mudado.');
      if (bruto.login !== login) throw new ErroBackup('BACKUP_OUTRO', 'Este backup é de outro usuário do SEI. Nada foi mudado.');

      let invalidos = 0;
      const notas = new Map<string, NotaLocal>();
      for (const n of bruto.notas) {
        const id = objeto(n)?.id;
        const nota = normalizarNota(n);
        if (nota && typeof id === 'string' && idNotaValido(id)) notas.set(id, nota);
        else invalidos += 1;
      }
      const favoritos = new Map<string, FavoritoNoArquivo>();
      for (const x of bruto.favoritos.slice(0, MAX_FAVORITOS)) {
        const f = lerFavorito(x, objeto(x)?.lista);
        if (f) favoritos.set(`${f.lista}/${f.id}`, f);
        else invalidos += 1;
      }
      invalidos += Math.max(0, bruto.favoritos.length - MAX_FAVORITOS);
      return {
        criadoEm: instante(bruto.criadoEm),
        notas,
        favoritos: [...favoritos.values()],
        preferencias: objeto(bruto.preferencias) ? normalizar(bruto.preferencias) : null,
        invalidos,
      };
    },

    planejar: async (c, sigiloso = ninguem) => (await calcular(c, false, sigiloso)).plano,

    async restaurar(c, o, sigiloso = ninguem) {
      exigirUsuario();
      try {
        const { itens, plano } = await calcular(c, o.substituirNotas, sigiloso, c.favoritos.length ? await idDispositivo(area) : '');
        if (Object.keys(itens).length) await area.gravar(itens);
        return plano;
      } catch {
        throw new ErroBackup('BACKUP_ARMAZENAMENTO', 'Não foi possível gravar neste navegador (armazenamento cheio ou indisponível). Nada foi restaurado.');
      }
    },
  };
}
