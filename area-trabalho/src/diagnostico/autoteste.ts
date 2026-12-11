/**
 * Autoteste de leitura: roda no navegador de quem testa, sobre o SEI real, as conferências do bloco A do roteiro
 * ([docs/ROTEIRO-SEI5.md](../../../docs/ROTEIRO-SEI5.md)) que não pedem sair da página nem sair do SEI.
 *
 * - Nada é gravado no SEI. Lê só o que a pessoa já leria à mão: a caixa já carregada, o processo de teste que ELA abriu
 *   no painel (árvore, tramitações, dados) e o trecho de um documento HTML dele (o SEI pode registrar o acesso, como
 *   ao abrir o documento).
 * - No navegador, põe e tira a estrela e escreve e apaga uma nota local, só se o processo ainda não tinha estrela ou
 *   nota (as da pessoa ficam como estão).
 * - Sem processo aberto no painel, ou com processo sigiloso, as conferências do processo ficam pendentes: o autoteste
 *   não escolhe processo sozinho (abrir registra a visualização no SEI).
 * - O resultado é só código fixo por conferência (como o diagnóstico): nada do processo, da unidade ou do texto.
 * - Troca de unidade (passo 6), sessão expirada (7) e o processo aberto na interface original (parte do 3) continuam
 *   à mão: pedem sair da página ou do SEI.
 */
import type { DocumentoProcesso } from '../dominio/detalhe';
import type { MarcaPasso, MarcasRoteiro } from '../dominio/roteiro';
import type { Workspace } from '../estado/workspace';
import { codigoDoErro } from '../seguranca/registro';

export type IdConferencia =
  | 'usuario'
  | 'unidade'
  | 'caixa'
  | 'links'
  | 'novos'
  | 'processo'
  | 'documentos'
  | 'acoes'
  | 'tramitacoes'
  | 'detalhes'
  | 'favorito'
  | 'historico'
  | 'nota'
  | 'previa';

/** `pendente`: falta algo de quem testa (abrir o processo, voltar mais tarde); `pulado`: não se aplica (não conta). */
export type ResultadoConferencia = 'certo' | 'errado' | 'pendente' | 'pulado';

export interface Conferencia {
  id: IdConferencia;
  passo: number;
  resultado: ResultadoConferencia;
  /** Código fixo (deste módulo ou do erro): nunca texto do SEI. */
  codigo?: string;
}

export interface ResultadoAutoteste {
  conferencias: Conferencia[];
  /** Marcações que o autoteste deu ao roteiro (só passos inteiramente automáticos). */
  marcas: MarcasRoteiro;
  duracaoMs: number;
}

/** Título e passo de cada conferência, na ordem em que rodam. */
export const CONFERENCIAS: ReadonlyArray<{ id: IdConferencia; passo: number; titulo: string }> = [
  { id: 'usuario', passo: 1, titulo: 'Usuário identificado' },
  { id: 'unidade', passo: 1, titulo: 'Unidade identificada' },
  { id: 'caixa', passo: 1, titulo: 'Caixa da unidade carregada' },
  { id: 'links', passo: 1, titulo: 'Todo processo não sigiloso com link' },
  { id: 'novos', passo: 1, titulo: 'Novos desde a visita anterior' },
  { id: 'processo', passo: 2, titulo: 'Árvore do processo lida' },
  { id: 'documentos', passo: 2, titulo: 'Documentos na árvore' },
  { id: 'acoes', passo: 2, titulo: 'Ações oferecidas pela árvore' },
  { id: 'tramitacoes', passo: 2, titulo: 'Tramitações' },
  { id: 'detalhes', passo: 2, titulo: 'Detalhes (dados do processo)' },
  { id: 'favorito', passo: 3, titulo: 'Estrela: põe, aparece nos favoritos, tira' },
  { id: 'historico', passo: 3, titulo: 'Processo no Histórico' },
  { id: 'nota', passo: 4, titulo: 'Nota local gravada e apagada' },
  { id: 'previa', passo: 5, titulo: 'Trecho de um documento HTML' },
];

/** O que fazer quando a conferência fica pendente ou é pulada (texto fixo, mostrado na tela). */
export const EXPLICACAO: Readonly<Record<string, string>> = {
  SEM_PROCESSO: 'Abra o processo de teste no painel e rode de novo.',
  SIGILOSO: 'O processo aberto é sigiloso: o SEI Pro Max não o lê. Abra outro.',
  PRIMEIRA_VISITA: 'Primeira visita registrada. Feche e abra a página do SEI daqui a alguns minutos e rode de novo.',
  JA_FAVORITO: 'O processo já tem estrela: o teste não mexe nela.',
  JA_TEM_NOTA: 'O processo já tem nota local: o teste só conferiu que ela está gravada.',
  HISTORICO_DESLIGADO: '“Registrar o histórico” está desligado nas Configurações.',
  SEM_DOCUMENTO_HTML: 'O processo não tem documento HTML para a prévia.',
  SEM_FAVORITOS: 'Esta página não sabe favoritar.',
  IDADE_DESLIGADA: 'A tela não deu o id da unidade: o contador de novos fica desligado.',
  SEM_USUARIO: 'A tela não deu o usuário: notas locais e histórico ficam desligados.',
  SEM_UNIDADE: 'A tela não deu a unidade.',
};

const ESPERA_MS = 90_000;
const PASSOS_AUTOMATICOS = [1, 2, 4, 5] as const;

let ultimo: ResultadoAutoteste | null = null;
/** O último autoteste desta aba (para o diagnóstico). Só em memória. */
export const ultimoAutoteste = (): ResultadoAutoteste | null => ultimo;
/** Só para testes. */
export function esquecerAutoteste(): void {
  ultimo = null;
}

function esperar<S>(ws: Workspace, pronto: (s: ReturnType<Workspace['store']['get']>) => S | undefined, ms = ESPERA_MS): Promise<S | undefined> {
  return new Promise((resolve) => {
    const agora = pronto(ws.store.get());
    if (agora !== undefined) return resolve(agora);
    let parar = () => {};
    const tempo = setTimeout(() => {
      parar();
      resolve(undefined);
    }, ms);
    parar = ws.store.subscribe((s) => {
      const v = pronto(s);
      if (v === undefined) return;
      clearTimeout(tempo);
      parar();
      resolve(v);
    });
  });
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Marcação de um passo: errado se alguma conferência deu errado; certo se todas deram certo; senão, sem marca. */
function marcaDoPasso(cs: readonly Conferencia[], passo: number): MarcaPasso | undefined {
  const doPasso = cs.filter((c) => c.passo === passo);
  if (!doPasso.length) return undefined;
  if (doPasso.some((c) => c.resultado === 'errado')) return 'errado';
  return doPasso.every((c) => c.resultado === 'certo') ? 'certo' : undefined;
}

export interface OpcoesAutoteste {
  /** Chamado a cada conferência concluída (progresso na tela). */
  aoConferir?(c: Conferencia): void;
  /** Tempo máximo de cada espera (testes). */
  esperaMs?: number;
}

export async function autotestarLeitura(ws: Workspace, o: OpcoesAutoteste = {}): Promise<ResultadoAutoteste> {
  const inicio = Date.now();
  const espera = o.esperaMs ?? ESPERA_MS;
  const cs: Conferencia[] = [];
  const conferir = (id: IdConferencia, resultado: ResultadoConferencia, codigo?: string) => {
    const c: Conferencia = { id, passo: CONFERENCIAS.find((x) => x.id === id)!.passo, resultado, ...(codigo ? { codigo } : {}) };
    cs.push(c);
    o.aoConferir?.(c);
  };
  const erro = (id: IdConferencia, e: unknown) => conferir(id, 'errado', codigoDoErro(e));

  // ---- Passo 1: lista e novos.
  const s0 = ws.store.get();
  conferir('usuario', s0.contexto.usuario.login.trim() ? 'certo' : 'errado', s0.contexto.usuario.login.trim() ? undefined : 'SEM_USUARIO');
  conferir('unidade', s0.contexto.unidade.id.trim() ? 'certo' : 'errado', s0.contexto.unidade.id.trim() ? undefined : 'SEM_UNIDADE');
  const carga = await esperar(ws, (s) => (s.carga.estado === 'pronto' || s.carga.estado === 'erro' ? s.carga : undefined), espera);
  const s1 = ws.store.get();
  if (!carga) conferir('caixa', 'errado', 'TEMPO_ESGOTADO');
  else if (carga.estado === 'erro') conferir('caixa', 'errado', s1.sessaoExpirada ? 'SEI_SESSAO_EXPIRADA' : 'ERRO_NA_CARGA');
  else conferir('caixa', s1.processos.length ? 'certo' : 'errado', s1.processos.length ? undefined : 'CAIXA_VAZIA');
  const semLink = s1.processos.filter((p) => !p.sigiloso && !p.link).length;
  if (s1.processos.length) conferir('links', semLink ? 'errado' : 'certo', semLink ? 'SEM_LINK' : undefined);
  const nv = s1.novidades;
  conferir('novos', !nv.ativo ? 'errado' : nv.visitaAnterior !== undefined ? 'certo' : 'pendente', !nv.ativo ? 'IDADE_DESLIGADA' : nv.visitaAnterior !== undefined ? undefined : 'PRIMEIRA_VISITA');

  // ---- Passos 2 a 5: o processo de teste aberto no painel.
  const id = ws.store.get().aberto;
  const p = id ? ws.store.get().porId.get(id) : undefined;
  if (!id || !p || p.sigiloso) {
    const codigo = p?.sigiloso ? 'SIGILOSO' : 'SEM_PROCESSO';
    for (const c of CONFERENCIAS) if (c.passo >= 2) conferir(c.id, 'pendente', codigo);
    return concluir(ws, cs, inicio);
  }

  // Passo 2: árvore (já lida ao abrir; só relê se tinha dado erro), tramitações e dados.
  const d0 = ws.store.get().detalhes[id];
  if (!d0 || d0.estado === 'erro') ws.recarregarDetalhe(id);
  const det = await esperar(ws, (s) => {
    const r = s.detalhes[id];
    return r && r.estado !== 'carregando' ? r : undefined;
  }, espera);
  const detalhe = det?.estado === 'pronto' ? det.dados : undefined;
  if (!det) conferir('processo', 'errado', 'TEMPO_ESGOTADO');
  else if (!detalhe) conferir('processo', 'errado', det.codigo ?? 'ERRO');
  else conferir('processo', 'certo');
  if (detalhe) {
    conferir('documentos', detalhe.documentos.length ? 'certo' : 'errado', detalhe.documentos.length ? undefined : 'SEM_DOCUMENTOS');
    const acoes = Object.values(detalhe.acoes).some(Boolean);
    conferir('acoes', acoes ? 'certo' : 'errado', acoes ? undefined : 'SEM_ACOES');
  } else {
    conferir('documentos', 'errado', 'SEM_ARVORE');
    conferir('acoes', 'errado', 'SEM_ARVORE');
  }

  ws.carregarAndamentos(id);
  const and = await esperar(ws, (s) => {
    const r = s.andamentos[id];
    return r && r.estado !== 'carregando' ? r : undefined;
  }, espera);
  if (!and) conferir('tramitacoes', 'errado', 'TEMPO_ESGOTADO');
  else if (and.estado !== 'pronto') conferir('tramitacoes', 'errado', and.codigo ?? 'ERRO');
  else conferir('tramitacoes', and.dados?.itens.length ? 'certo' : 'errado', and.dados?.itens.length ? undefined : 'SEM_ANDAMENTOS');

  ws.carregarDados(id);
  const dad = await esperar(ws, (s) => {
    const r = s.dados[id];
    return r && r.estado !== 'carregando' ? r : undefined;
  }, espera);
  if (!dad) conferir('detalhes', 'errado', 'TEMPO_ESGOTADO');
  else conferir('detalhes', dad.estado === 'pronto' ? 'certo' : 'errado', dad.estado === 'pronto' ? undefined : (dad.codigo ?? 'ERRO'));

  // Passo 3 (a parte automática): estrela e Histórico.
  if (!ws.podeFavoritar()) conferir('favorito', 'errado', 'SEM_FAVORITOS');
  else if (ws.store.get().favoritos.has(id)) conferir('favorito', 'pulado', 'JA_FAVORITO');
  else {
    try {
      await ws.alternarFavorito(id, true);
      const pos = ws.store.get().favoritos.has(id);
      await ws.alternarFavorito(id, false);
      const tirou = !ws.store.get().favoritos.has(id);
      conferir('favorito', pos && tirou ? 'certo' : 'errado', !pos ? 'NAO_FAVORITOU' : tirou ? undefined : 'NAO_TIROU');
    } catch (e) {
      erro('favorito', e);
    }
  }

  const sh = ws.store.get();
  if (!sh.historicoLocal.disponivel) conferir('historico', 'errado', 'SEM_USUARIO');
  else if (!sh.prefs.registrarHistorico) conferir('historico', 'pulado', 'HISTORICO_DESLIGADO');
  else {
    // A visita é gravada sem esperar a árvore terminar de chegar à tela: algumas tentativas curtas.
    let achou = false;
    let codigo: string | undefined;
    for (let i = 0; i < 5 && !achou; i += 1) {
      if (i) await pausa(400);
      ws.carregarExternos('historico', true);
      const h = await esperar(ws, (s) => {
        const r = s.externos.historico;
        return r && r.estado !== 'carregando' ? r : undefined;
      }, espera);
      codigo = !h ? 'TEMPO_ESGOTADO' : h.estado === 'erro' ? (h.codigo ?? 'ERRO') : undefined;
      achou = !!h?.dados?.some((x) => x.id === id);
    }
    conferir('historico', achou ? 'certo' : 'errado', achou ? undefined : (codigo ?? 'NAO_REGISTRADO'));
  }

  // Passo 4: nota local, conferida no armazenamento (não só na memória).
  const sn = ws.store.get();
  if (!sn.notasDisponiveis) conferir('nota', 'errado', 'SEM_USUARIO');
  else {
    try {
      const existente = sn.notas.get(id);
      if (existente) {
        const gravada = (await ws.relerNotas()).get(id);
        conferir('nota', gravada?.texto === existente.texto ? 'pulado' : 'errado', gravada?.texto === existente.texto ? 'JA_TEM_NOTA' : 'NAO_GRAVADA');
      } else {
        const texto = `Teste automático do SEI Pro Max (${new Date().toLocaleString('pt-BR')}). Pode apagar.`;
        const salvou = await ws.salvarNota(id, texto);
        const gravada = salvou ? (await ws.relerNotas()).get(id) : undefined;
        const apagou = salvou ? await ws.apagarNota(id) : false;
        const sumiu = apagou && !(await ws.relerNotas()).has(id);
        conferir('nota', gravada?.texto === texto && sumiu ? 'certo' : 'errado', !salvou ? 'NAO_SALVOU' : gravada?.texto !== texto ? 'NAO_GRAVADA' : sumiu ? undefined : 'NAO_APAGOU');
      }
    } catch (e) {
      erro('nota', e);
    }
  }

  // Passo 5: trecho do primeiro documento HTML (sem depender da preferência da prévia).
  const doc: DocumentoProcesso | undefined = detalhe?.documentos.find((d) => ws.previas.suporta(d));
  if (!detalhe) conferir('previa', 'errado', 'SEM_ARVORE');
  else if (!doc || !ws.fonte.trecho) conferir('previa', 'pulado', 'SEM_DOCUMENTO_HTML');
  else {
    const controle = new AbortController();
    const tempo = setTimeout(() => controle.abort(), espera);
    try {
      const texto = await ws.fonte.trecho(doc, controle.signal);
      conferir('previa', texto.trim() ? 'certo' : 'errado', texto.trim() ? undefined : 'TRECHO_VAZIO');
    } catch (e) {
      conferir('previa', 'errado', controle.signal.aborted ? 'TEMPO_ESGOTADO' : codigoDoErro(e));
    } finally {
      clearTimeout(tempo);
    }
  }

  return concluir(ws, cs, inicio);
}

function concluir(ws: Workspace, cs: Conferencia[], inicio: number): ResultadoAutoteste {
  const marcas: Record<string, MarcaPasso> = {};
  for (const n of PASSOS_AUTOMATICOS) {
    const m = marcaDoPasso(cs, n);
    if (m) marcas[String(n)] = m;
  }
  if (Object.keys(marcas).length) ws.mudarPrefs({ roteiro: { ...ws.store.get().prefs.roteiro, ...marcas } });
  ultimo = { conferencias: cs, marcas, duracaoMs: Date.now() - inicio };
  return ultimo;
}

/** Linha do diagnóstico: "passo 1: usuario certo, …; passo 2: …". Só ids, resultados e códigos. */
export function linhaAutoteste(r: ResultadoAutoteste, identificador: (v: string) => string): string {
  const passos = [...new Set(r.conferencias.map((c) => c.passo))];
  const partes = passos.map((n) => `passo ${n}: ${r.conferencias.filter((c) => c.passo === n).map((c) => `${c.id} ${c.resultado}${c.codigo ? ` ${identificador(c.codigo)}` : ''}`).join(', ')}`);
  return `${partes.join('; ')} (${Math.round(r.duracaoMs / 1000)} s)`;
}
