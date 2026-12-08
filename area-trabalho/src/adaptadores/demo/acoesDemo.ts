/**
 * Ações do processo na DEMONSTRAÇÃO: o "SEI fictício" calcula o antes → depois a partir do estado fictício atual e,
 * na gravação, devolve o estado novo para a fonte guardar em memória. Funções puras (sem rede, sem relógio implícito):
 * a fonte (`fonteDemo.ts`) só aplica o plano.
 *
 * As mensagens de erro seguem o que o SEI real faria: dizem o que corrigir. Nada aqui é dado real.
 */
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { comCandidatas } from '../../dominio/candidatas'; // Entrega 3 · C
import { ROTULO_ACAO, type AcaoProcesso, type AcoesOferecidas, type MudancaAcao } from '../../dominio/acoes';
import type { MarcadorLinha, Processo } from '../../dominio/processos';
import { ACOES_ABERTO, ACOES_FECHADO, GRUPOS_ACOMPANHAMENTO, MARCADORES, PESSOAS, UNIDADE_DEMO, UNIDADES_ENVIO } from './gerador';
import type { DocumentoProcesso } from '../../dominio/detalhe'; // Entrega 3 · B
import { HIPOTESES_DEMO, planejarDocumentoDemo, TIPOS_DOCUMENTO_DEMO } from './documentoDemo'; // Entrega 3 · B

/** Limites do contrato (`dominio/acoes.ts`). */
export const LIMITES_ACAO = { anotacao: 500, andamento: 4000, observacao: 500, marcador: 250 } as const;

export const NADA_A_ALTERAR = 'Nada a alterar: já está assim.';

export interface EstadoAcaoDemo {
  processo: Processo;
  acoes: AcoesOferecidas;
  /** Observação do acompanhamento especial (não aparece na linha da caixa). */
  observacaoAcompanhamento?: string;
}

export interface PlanoAcaoDemo {
  mudancas: MudancaAcao[];
  /** Resumo da prévia. */
  resumo: string;
  /** Resumo depois de gravar. */
  feito: string;
  /** Estado depois de gravar. */
  depois: EstadoAcaoDemo;
  /** Continua aberto na unidade (na caixa) depois de gravar. */
  naCaixa: boolean;
  /** Andamento que o SEI registraria no histórico, quando registra. */
  andamento?: string;
  // Entrega 3 · B
  /** Documento novo que a gravação acrescenta à árvore fictícia (incluir documento). */
  documento?: DocumentoProcesso;
}

const pad = (n: number) => String(n).padStart(2, '0');
const br = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const diaDe = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const invalido = (mensagem: string) => new ErroSei('ARGUMENTO_INVALIDO', mensagem);

/** Opções de lista da demonstração (o que o formulário do SEI fictício mostraria). */
export const OPCOES_DEMO = {
  usuarios: PESSOAS.map((p) => ({ id: p.sigla, nome: `${p.sigla} - ${p.nome}` })),
  marcadores: MARCADORES.map((m, i) => ({ id: `mc-${i + 1}`, nome: m.nome, cor: m.cor })), // cor: Entrega 3 · C
  grupos_acompanhamento: GRUPOS_ACOMPANHAMENTO.map((g, i) => ({ id: `ga-${i + 1}`, nome: g })),
  // Entrega 3 · B
  tipos_documento: TIPOS_DOCUMENTO_DEMO,
  hipoteses_legais: HIPOTESES_DEMO,
} as const;

/**
 * "dd/mm/aaaa" (futura) ou número de dias (1 a 365) → a data. Vazio: sem programação.
 * Erro `ARGUMENTO_INVALIDO` com a forma esperada.
 */
export function dataProgramada(valor: string | undefined, hoje: Date, oQue: string): Date | undefined {
  const v = (valor ?? '').trim();
  if (!v) return undefined;
  const h = diaDe(hoje);
  if (/^\d{1,3}$/.test(v)) {
    const n = Number(v);
    if (n < 1 || n > 365) throw invalido(`${oQue}: informe de 1 a 365 dias.`);
    return new Date(h.getFullYear(), h.getMonth(), h.getDate() + n);
  }
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) throw invalido(`${oQue}: a data ${v} não existe.`);
    if (d <= h) throw invalido(`${oQue}: escolha uma data depois de hoje (${br(h)}).`);
    return d;
  }
  throw invalido(`${oQue}: use uma data no formato dd/mm/aaaa ou um número de dias.`);
}

/**
 * Resolve as siglas digitadas para unidades fictícias. Só a sigla exata vale; começo de sigla ou trecho do nome que
 * casa com uma ou mais unidades é erro com as candidatas (quem escolhe é o usuário, como no SEI).
 */
export function resolverUnidades(siglas: readonly string[]): Array<{ sigla: string; nome: string }> {
  const pedidas = [...new Set(siglas.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (!pedidas.length) throw invalido('Informe a sigla de ao menos uma unidade de destino.');
  const saida: Array<{ sigla: string; nome: string }> = [];
  for (const pedida of pedidas) {
    const exata = UNIDADES_ENVIO.find((u) => u.sigla === pedida);
    if (exata) {
      if (exata.sigla === UNIDADE_DEMO.sigla) throw invalido(`O processo já está na ${exata.sigla}: escolha outra unidade de destino.`);
      saida.push(exata);
      continue;
    }
    const termo = normalizarTexto(pedida);
    const candidatas = UNIDADES_ENVIO.filter((u) => u.sigla !== UNIDADE_DEMO.sigla && (u.sigla.toLowerCase().includes(termo) || normalizarTexto(u.nome).includes(termo)));
    const lista = (us: typeof candidatas) => us.map((u) => `${u.sigla} (${u.nome})`).join(', ');
    // Entrega 3 · C: as candidatas vão também estruturadas ("SIGLA - Nome", como o SEI as mostra).
    const comOpcoes = (e: ErroSei) => comCandidatas(e, { termo: pedida, opcoes: candidatas.map((u) => `${u.sigla} - ${u.nome}`) });
    if (candidatas.length > 1) throw comOpcoes(invalido(`"${pedida}" corresponde a ${candidatas.length} unidades: ${lista(candidatas)}. Escreva a sigla completa da unidade desejada.`));
    if (candidatas.length === 1) throw comOpcoes(invalido(`"${pedida}" não é uma sigla completa. Você quis dizer ${lista(candidatas)}? Escreva a sigla completa.`));
    throw comOpcoes(invalido(`Unidade "${pedida}" não encontrada. Confira a sigla (exemplos nesta demonstração: DEMO-GAB, DEMO-CGL, DEMO-AJU).`));
  }
  return saida;
}

const textoAnotacao = (p: Processo) => p.anotacao?.texto ?? '';
const simNao = (b: boolean) => (b ? 'Sim' : 'Não');
const textoMarcador = (m: MarcadorLinha) => (m.texto ? `${m.nome}: ${m.texto}` : m.nome);

function semMudanca(e: EstadoAcaoDemo, naCaixa = true): PlanoAcaoDemo {
  return { mudancas: [], resumo: NADA_A_ALTERAR, feito: NADA_A_ALTERAR, depois: e, naCaixa };
}

/**
 * Calcula a ação sobre o estado fictício: o antes → depois (prévia) e o estado depois de gravar.
 * Lança `ErroSei` como o adaptador do SEI real: `SEI_SIGILOSO`, `SEI_ACAO_INDISPONIVEL` e `ARGUMENTO_INVALIDO`.
 */
export function planejarAcaoDemo(
  e: EstadoAcaoDemo,
  acao: AcaoProcesso,
  o: {
    hoje: Date;
    agora: Date;
    login: string;
    // Entrega 3 · B: nº SEI e id do documento novo, e se um nº SEI existe (documento modelo).
    documentoNovo?: { numero: string; id: string; existe: (numero: string) => boolean };
  },
): PlanoAcaoDemo {
  const p = e.processo;
  if (p.sigiloso) throw new ErroSei('SEI_SIGILOSO', 'Processo sigiloso: use a interface original.');
  if (!e.acoes[acao.tipo]) {
    const motivo = e.acoes.reabrir ? 'o processo não está aberto nesta unidade' : 'o SEI não oferece esta ação a você neste processo';
    throw new ErroSei('SEI_ACAO_INDISPONIVEL', `"${ROTULO_ACAO[acao.tipo]}" não está disponível: ${motivo}.`);
  }
  const quando = `${br(o.agora)} ${pad(o.agora.getHours())}:${pad(o.agora.getMinutes())}`;
  const naCaixa = !e.acoes.reabrir;
  switch (acao.tipo) {
    case 'anotacao': {
      const texto = acao.texto.trim();
      if (texto.length > LIMITES_ACAO.anotacao) throw invalido(`A anotação tem ${texto.length} caracteres; o limite é ${LIMITES_ACAO.anotacao}.`);
      const antes = textoAnotacao(p);
      const prioridadeAntes = !!p.anotacao?.prioridade;
      const mudancas: MudancaAcao[] = [];
      if (!texto) {
        if (!p.anotacao) return semMudanca(e);
        mudancas.push({ campo: 'Anotação', antes, depois: '' });
        if (prioridadeAntes) mudancas.push({ campo: 'Prioridade', antes: 'Sim', depois: 'Não' });
        const { anotacao: _, ...sem } = p;
        return { mudancas, resumo: 'A anotação da unidade será removida.', feito: `Anotação removida do processo ${p.protocolo}.`, depois: { ...e, processo: sem }, naCaixa };
      }
      if (texto !== antes) mudancas.push({ campo: 'Anotação', antes, depois: texto });
      if (acao.prioridade !== prioridadeAntes) mudancas.push({ campo: 'Prioridade', antes: simNao(prioridadeAntes), depois: simNao(acao.prioridade) });
      if (!mudancas.length) return semMudanca(e);
      const processo: Processo = { ...p, anotacao: { texto, autor: `${o.login} em ${quando}`, prioridade: acao.prioridade } };
      return { mudancas, resumo: p.anotacao ? 'A anotação da unidade será alterada.' : 'O processo vai ganhar uma anotação da unidade.', feito: `Anotação gravada no processo ${p.protocolo}.`, depois: { ...e, processo }, naCaixa };
    }
    case 'andamento': {
      const texto = acao.texto.trim();
      if (!texto) throw invalido('Escreva o texto do andamento.');
      if (texto.length > LIMITES_ACAO.andamento) throw invalido(`O andamento tem ${texto.length} caracteres; o limite é ${LIMITES_ACAO.andamento}.`);
      return {
        mudancas: [{ campo: 'Histórico do processo', antes: '', depois: texto }],
        resumo: 'Um andamento será registrado no histórico. Depois de gravado, não pode ser desfeito.',
        feito: `Andamento registrado no processo ${p.protocolo}.`,
        depois: { ...e, processo: { ...p, ultimaMov: isoDe(o.hoje) } },
        naCaixa,
        andamento: texto,
      };
    }
    case 'atribuir': {
      const antes = p.atribuicao ? `${p.atribuicao.sigla} - ${p.atribuicao.nome}` : '';
      if (!acao.usuario) {
        if (!p.atribuicao) return semMudanca(e);
        const { atribuicao: _, ...sem } = p;
        return { mudancas: [{ campo: 'Atribuído a', antes, depois: '' }], resumo: 'A atribuição será removida.', feito: `Atribuição removida do processo ${p.protocolo}.`, depois: { ...e, processo: sem }, naCaixa, andamento: 'Removida atribuição do processo' };
      }
      const usuario = acao.usuario;
      const pessoa = PESSOAS.find((x) => x.sigla === usuario.id);
      if (!pessoa) throw invalido('Usuário não encontrado entre os da unidade. Escolha um nome da lista.');
      if (p.atribuicao?.sigla === pessoa.sigla) return semMudanca(e);
      const depois = `${pessoa.sigla} - ${pessoa.nome}`;
      return {
        mudancas: [{ campo: 'Atribuído a', antes, depois }],
        resumo: p.atribuicao ? 'O processo passa para outra pessoa da unidade.' : 'O processo será atribuído.',
        feito: `Processo ${p.protocolo} atribuído a ${pessoa.nome}.`,
        depois: { ...e, processo: { ...p, atribuicao: { sigla: pessoa.sigla, nome: pessoa.nome }, ultimaMov: isoDe(o.hoje) } },
        naCaixa,
        andamento: `Processo atribuído para ${pessoa.sigla}`,
      };
    }
    case 'acompanhamento': {
      const obs = acao.observacao?.trim();
      if (obs && obs.length > LIMITES_ACAO.observacao) throw invalido(`A observação tem ${obs.length} caracteres; o limite é ${LIMITES_ACAO.observacao}.`);
      let grupo = p.acompanhamentoGrupo;
      if (acao.grupo !== undefined) {
        const g = acao.grupo;
        if (g && !OPCOES_DEMO.grupos_acompanhamento.some((x) => x.id === g.id)) throw invalido('Grupo de acompanhamento não encontrado. Escolha um grupo da lista.');
        grupo = g ? g.nome : undefined;
      }
      const mudancas: MudancaAcao[] = [];
      if (!p.acompanhamentoEspecial) mudancas.push({ campo: 'Acompanhamento especial', antes: 'Não', depois: 'Sim' });
      if ((grupo ?? '') !== (p.acompanhamentoGrupo ?? '')) mudancas.push({ campo: 'Grupo', antes: p.acompanhamentoGrupo ?? '', depois: grupo ?? '' });
      const obsAntes = e.observacaoAcompanhamento ?? '';
      if (obs !== undefined && obs !== '' && obs !== obsAntes) mudancas.push({ campo: 'Observação', antes: obsAntes, depois: obs });
      if (!mudancas.length) return semMudanca(e, naCaixa);
      const { acompanhamentoGrupo: _, ...sem } = p;
      const processo: Processo = { ...sem, acompanhamentoEspecial: true, ...(grupo ? { acompanhamentoGrupo: grupo } : {}) };
      return {
        mudancas,
        resumo: p.acompanhamentoEspecial ? 'O acompanhamento especial será alterado.' : 'O processo entra no acompanhamento especial da unidade.',
        feito: `Acompanhamento especial gravado no processo ${p.protocolo}.`,
        depois: { ...e, processo, ...(obs ? { observacaoAcompanhamento: obs } : {}) },
        naCaixa,
      };
    }
    case 'marcador': {
      const alvo = acao.marcador;
      const modelo = MARCADORES.find((m) => OPCOES_DEMO.marcadores.some((x) => x.id === alvo.id && x.nome === m.nome));
      const mesmo = (m: MarcadorLinha) => normalizarTexto(m.nome) === normalizarTexto(alvo.nome);
      const atual = p.marcadores.find(mesmo);
      if (acao.remover) {
        if (!atual) return semMudanca(e);
        return {
          mudancas: [{ campo: 'Marcador', antes: textoMarcador(atual), depois: '' }],
          resumo: `O marcador "${atual.nome}" será retirado do processo.`,
          feito: `Marcador "${atual.nome}" retirado do processo ${p.protocolo}.`,
          depois: { ...e, processo: { ...p, marcadores: p.marcadores.filter((m) => !mesmo(m)) } },
          naCaixa,
        };
      }
      if (!modelo) throw invalido('Marcador não encontrado entre os da unidade. Escolha um marcador da lista.');
      const texto = (acao.texto ?? atual?.texto ?? '').trim();
      if (texto.length > LIMITES_ACAO.marcador) throw invalido(`O texto do marcador tem ${texto.length} caracteres; o limite é ${LIMITES_ACAO.marcador}.`);
      const novo: MarcadorLinha = { nome: modelo.nome, cor: modelo.cor, texto };
      if (atual && atual.texto === texto) return semMudanca(e);
      return {
        mudancas: [{ campo: atual ? `Marcador "${modelo.nome}"` : 'Marcador', antes: atual ? textoMarcador(atual) : '', depois: textoMarcador(novo) }],
        resumo: atual ? `O texto do marcador "${modelo.nome}" será alterado.` : `O marcador "${modelo.nome}" será adicionado ao processo.`,
        feito: `Marcador "${modelo.nome}" gravado no processo ${p.protocolo}.`,
        depois: { ...e, processo: { ...p, marcadores: atual ? p.marcadores.map((m) => (mesmo(m) ? novo : m)) : [...p.marcadores, novo] } },
        naCaixa,
      };
    }
    case 'enviar': {
      const unidades = resolverUnidades(acao.unidades);
      const retorno = dataProgramada(acao.retornoEm, o.hoje, 'Retorno programado');
      const siglas = unidades.map((u) => u.sigla).join(', ');
      const mudancas: MudancaAcao[] = [
        { campo: 'Enviado para', antes: '', depois: unidades.map((u) => `${u.sigla} (${u.nome})`).join('; ') },
        { campo: `Situação na ${UNIDADE_DEMO.sigla}`, antes: 'Aberto', depois: acao.manterAberto ? 'Aberto (mantido)' : 'Fechado: sai da caixa' },
      ];
      let processo: Processo = { ...p, ultimaMov: isoDe(o.hoje) };
      if (acao.removerAnotacao && p.anotacao) {
        mudancas.push({ campo: 'Anotação', antes: p.anotacao.texto, depois: '' });
        const { anotacao: _, ...sem } = processo;
        processo = sem;
      }
      if (acao.enviarEmail) mudancas.push({ campo: 'Aviso por e-mail', antes: '', depois: 'Enviado às unidades de destino' });
      if (retorno) mudancas.push({ campo: 'Retorno programado', antes: '', depois: br(retorno) });
      return {
        mudancas,
        resumo: acao.manterAberto ? `O processo será enviado para ${siglas} e continuará aberto nesta unidade.` : `O processo será enviado para ${siglas} e sairá da caixa desta unidade.`,
        feito: `Processo ${p.protocolo} enviado para ${siglas}.`,
        depois: { ...e, processo, acoes: acao.manterAberto ? e.acoes : ACOES_FECHADO },
        naCaixa: acao.manterAberto,
        andamento: `Processo enviado para a unidade ${siglas}`,
      };
    }
    case 'concluir': {
      const reabre = dataProgramada(acao.reabrirEm, o.hoje, 'Reabertura programada');
      const mudancas: MudancaAcao[] = [{ campo: `Situação na ${UNIDADE_DEMO.sigla}`, antes: 'Aberto', depois: 'Concluído: sai da caixa' }];
      if (reabre) mudancas.push({ campo: 'Reabertura programada', antes: '', depois: br(reabre) });
      return {
        mudancas,
        resumo: 'O processo será concluído nesta unidade e sairá da caixa.',
        feito: `Processo ${p.protocolo} concluído na unidade.`,
        depois: { ...e, processo: { ...p, ultimaMov: isoDe(o.hoje) }, acoes: ACOES_FECHADO },
        naCaixa: false,
        andamento: 'Conclusão do processo na unidade',
      };
    }
    case 'reabrir':
      return {
        mudancas: [{ campo: `Situação na ${UNIDADE_DEMO.sigla}`, antes: 'Concluído', depois: 'Aberto: volta à caixa' }],
        resumo: 'O processo será reaberto nesta unidade e voltará para a caixa.',
        feito: `Processo ${p.protocolo} reaberto na unidade.`,
        depois: { ...e, processo: { ...p, ultimaMov: isoDe(o.hoje) }, acoes: ACOES_ABERTO },
        naCaixa: true,
        andamento: 'Reabertura do processo na unidade',
      };
    // Entrega 3 · B
    case 'incluirDocumento': {
      const plano = planejarDocumentoDemo(p, acao, o.documentoNovo ?? { numero: '', id: `${p.id}-novo`, existe: () => false });
      return { ...plano, depois: e, naCaixa };
    }
  }
}

function isoDe(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
