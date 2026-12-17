/**
 * Preferências do SEI Pro Max: só aparência e organização da tela. Nada de dado processual (nem número de processo),
 * nada que altere o SEI. Ficam no `chrome.storage.local`, numa chave POR INSTÂNCIA E USUÁRIO
 * (`seipromax/<host>|<login>/preferencias`), para não vazar entre SEIs nem entre pessoas que dividem o computador.
 *
 * Tudo que é lido passa por `normalizar`: valor velho, corrompido ou de outra versão vira o padrão, campo a campo.
 */
import type { Area } from '../../../sei-comum/src/armazenamento/area';
import type { AgruparPor, CampoOrdem, CriterioOrdem } from '../dominio/processos';
import { VISOES, type IdVisao } from '../dominio/visoes';
// Fase 2 · A
import { normalizarAtalhos, type EscolhasAtalhos } from '../dominio/atalhos';
import { MAX_CRITERIOS, type PorVisao } from '../dominio/filtrosVisao';
import { normalizarPorVisao } from './porVisao';
import { normalizarMarcas, type MarcasRoteiro } from '../dominio/roteiro';

export type Tema = 'auto' | 'claro' | 'escuro';
export type Densidade = 'confortavel' | 'compacta';
export type ModoLista = 'tabela' | 'compacta' | 'quadro';
export type ColunasQuadro = 'marcador' | 'responsavel' | 'tipo' | 'prazo';
export type ColunaTabela = 'tipo' | 'especificacao' | 'responsavel' | 'marcadores' | 'prazo' | 'movimentacao' | 'anotacao' | 'sinais'
  | 'caixa'; // Fase 2 · C

export const COLUNAS_TABELA: ReadonlyArray<{ id: ColunaTabela; rotulo: string }> = [
  { id: 'tipo', rotulo: 'Tipo' },
  { id: 'especificacao', rotulo: 'Especificação' },
  { id: 'responsavel', rotulo: 'Responsável' },
  { id: 'marcadores', rotulo: 'Marcadores' },
  { id: 'prazo', rotulo: 'Prazo' },
  { id: 'movimentacao', rotulo: 'Última mov.' },
  { id: 'anotacao', rotulo: 'Anotação' },
  { id: 'sinais', rotulo: 'Sinais' },
  { id: 'caixa', rotulo: 'Na caixa' }, // Fase 2 · C
];

export interface FiltroSalvo {
  id: string;
  nome: string;
  visao: IdVisao;
  busca: string;
}

export interface Preferencias {
  versao: 1;
  tema: Tema;
  densidade: Densidade;
  modoLista: ModoLista;
  colunasQuadro: ColunasQuadro;
  colunas: ColunaTabela[];
  visaoInicial: IdVisao;
  agrupar: AgruparPor;
  ordem: CriterioOrdem[];
  larguraNavegacao: number;
  larguraPainel: number;
  navegacaoRecolhida: boolean;
  filtrosSalvos: FiltroSalvo[];
  /** Ao abrir o Controle de Processos, entrar direto no SEI Pro Max (lembrado por instância/usuário). */
  abrirAutomaticamente: boolean;
  // Fase 2 · A
  /** Cada visão de lista com a sua busca, ordem e agrupamento. Desligado: tudo compartilhado (como antes). */
  lembrarPorVisao: boolean;
  /** Por visão: ordem, agrupamento e só os FILTROS da busca (ver `dominio/filtrosVisao.ts`). Sem a visão: `ordem`/`agrupar` globais. */
  porVisao: PorVisao;
  /** Teclas escolhidas pelo usuário (só as que diferem do padrão; ver `dominio/atalhos.ts`). */
  atalhos: EscolhasAtalhos;
  // Fase 2 · C
  /** Ler um trecho do documento ao parar o mouse sobre ele na lista de documentos. Desligado por padrão. */
  previaConteudo: boolean;
  /** Marcações do roteiro de teste no SEI 5 (`dominio/roteiro.ts`): só número do passo e certo/errado/não fiz. */
  roteiro: MarcasRoteiro;
  /** Gravar no Histórico os processos abertos, no painel e na interface original (`persistencia/historico.ts`). Ligado por padrão. */
  registrarHistorico: boolean;
  /** No tema escuro, escurecer também os documentos gerados no SEI abertos no leitor (`ui/documentoEscuro.ts`). Ligado por padrão. */
  documentosEscuros: boolean;
  /** Mostrar a barra do leitor de PDF do navegador (`ui/leitorPdf.ts`). Desligado por padrão. */
  ferramentasPdf: boolean;
}

export const LIMITES = {
  navegacao: { min: 180, max: 340, padrao: 232 },
  painel: { min: 340, max: 1100, padrao: 520 },
  filtros: 30,
  nomeFiltro: 40,
} as const;

export function preferenciasPadrao(): Preferencias {
  return {
    versao: 1,
    tema: 'auto',
    densidade: 'confortavel',
    modoLista: 'tabela',
    colunasQuadro: 'marcador',
    colunas: ['tipo', 'especificacao', 'responsavel', 'marcadores', 'prazo'],
    visaoInicial: 'recebidos',
    agrupar: 'nenhum',
    ordem: [],
    larguraNavegacao: LIMITES.navegacao.padrao,
    larguraPainel: LIMITES.painel.padrao,
    navegacaoRecolhida: false,
    filtrosSalvos: [],
    abrirAutomaticamente: true,
    // Fase 2 · A
    lembrarPorVisao: true,
    porVisao: {},
    atalhos: {},
    previaConteudo: false, // Fase 2 · C
    roteiro: {},
    registrarHistorico: true,
    documentosEscuros: true,
    ferramentasPdf: false,
  };
}

const AGRUPAMENTOS: readonly AgruparPor[] = ['nenhum', 'responsavel', 'tipo', 'marcador', 'prazo', 'grupo', 'anotacao', 'acompanhamento', 'retorno'];
const CAMPOS_ORDEM: readonly CampoOrdem[] = ['protocolo', 'tipo', 'responsavel', 'marcador', 'prazo', 'caixa', 'parado', 'novo'];
const IDS_VISAO = new Set<string>(VISOES.map((v) => v.id));

const umDe = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T => (opcoes.includes(v as T) ? (v as T) : padrao);
const limitar = (v: unknown, min: number, max: number, padrao: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : padrao;

export function normalizar(bruto: unknown): Preferencias {
  const p = preferenciasPadrao();
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return p;
  const b = bruto as Record<string, unknown>;
  const colunas = Array.isArray(b.colunas)
    ? [...new Set(b.colunas.filter((c): c is ColunaTabela => COLUNAS_TABELA.some((x) => x.id === c)))]
    : p.colunas;
  const ordem = normalizarOrdem(b.ordem) ?? p.ordem; // Fase 2 · A: mesma regra, reaproveitada por visão
  const filtrosSalvos = Array.isArray(b.filtrosSalvos)
    ? b.filtrosSalvos
        .filter((f): f is FiltroSalvo => !!f && typeof f === 'object' && typeof (f as FiltroSalvo).id === 'string' && typeof (f as FiltroSalvo).busca === 'string')
        .map((f) => ({
          id: f.id.slice(0, 40),
          nome: String(f.nome ?? '').trim().slice(0, LIMITES.nomeFiltro) || 'Filtro',
          visao: IDS_VISAO.has(f.visao) ? f.visao : 'recebidos',
          busca: f.busca.slice(0, 500),
        }))
        .slice(0, LIMITES.filtros)
    : p.filtrosSalvos;
  return {
    versao: 1,
    tema: umDe(b.tema, ['auto', 'claro', 'escuro'] as const, p.tema),
    densidade: umDe(b.densidade, ['confortavel', 'compacta'] as const, p.densidade),
    modoLista: umDe(b.modoLista, ['tabela', 'compacta', 'quadro'] as const, p.modoLista),
    colunasQuadro: umDe(b.colunasQuadro, ['marcador', 'responsavel', 'tipo', 'prazo'] as const, p.colunasQuadro),
    colunas: colunas.length ? colunas : p.colunas,
    visaoInicial: typeof b.visaoInicial === 'string' && IDS_VISAO.has(b.visaoInicial) ? (b.visaoInicial as IdVisao) : p.visaoInicial,
    agrupar: umDe(b.agrupar, AGRUPAMENTOS, p.agrupar),
    ordem,
    larguraNavegacao: limitar(b.larguraNavegacao, LIMITES.navegacao.min, LIMITES.navegacao.max, p.larguraNavegacao),
    larguraPainel: limitar(b.larguraPainel, LIMITES.painel.min, LIMITES.painel.max, p.larguraPainel),
    navegacaoRecolhida: b.navegacaoRecolhida === true,
    filtrosSalvos,
    abrirAutomaticamente: b.abrirAutomaticamente !== false,
    // Fase 2 · A
    lembrarPorVisao: b.lembrarPorVisao !== false,
    porVisao: normalizarPorVisao(b.porVisao, { ordem: normalizarOrdem, agrupar: (v) => (AGRUPAMENTOS.includes(v as AgruparPor) ? (v as AgruparPor) : undefined) }),
    atalhos: normalizarAtalhos(b.atalhos),
    previaConteudo: b.previaConteudo === true, // Fase 2 · C
    roteiro: normalizarMarcas(b.roteiro),
    registrarHistorico: b.registrarHistorico !== false,
    documentosEscuros: b.documentosEscuros !== false,
    ferramentasPdf: b.ferramentasPdf === true,
  };
}

// Fase 2 · A
function normalizarOrdem(v: unknown): CriterioOrdem[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v
    .filter((c): c is CriterioOrdem => !!c && typeof c === 'object' && CAMPOS_ORDEM.includes((c as CriterioOrdem).campo))
    .map((c) => ({ campo: c.campo, decrescente: c.decrescente === true }))
    .slice(0, MAX_CRITERIOS);
}

/** Chave por instância e usuário. Login em minúsculas (o SEI muda a caixa do login conforme a versão). */
export function chavePreferencias(host: string, login: string): string {
  return `seipromax/${host}|${login.trim().toLowerCase() || 'anonimo'}/preferencias`;
}

export interface ArmazemPreferencias {
  carregar(): Promise<Preferencias>;
  /** Grava com atraso (agrupa mudanças seguidas, como arrastar o divisor). */
  gravar(p: Preferencias): void;
  /** Grava o que estiver pendente agora (ao sair da tela). */
  descarregar(): Promise<void>;
}

export function criarArmazemPreferencias(area: Area | null, host: string, login: string, atrasoMs = 400): ArmazemPreferencias {
  const chave = chavePreferencias(host, login);
  let pendente: Preferencias | null = null;
  let relogio: ReturnType<typeof setTimeout> | null = null;
  const escrever = async () => {
    if (!area || !pendente) return;
    const p = pendente;
    pendente = null;
    try {
      await area.gravar({ [chave]: p });
    } catch {
      // Sem cota ou sem storage: as preferências valem até fechar a aba.
    }
  };
  return {
    async carregar() {
      if (!area) return preferenciasPadrao();
      try {
        const itens = await area.obter(chave);
        return normalizar(itens[chave]);
      } catch {
        return preferenciasPadrao();
      }
    },
    gravar(p) {
      pendente = p;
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
