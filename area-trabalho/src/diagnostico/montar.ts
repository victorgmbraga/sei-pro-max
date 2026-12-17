/**
 * Diagnóstico para relatar problemas: um texto curto que a pessoa copia e cola onde quiser.
 *
 * REGRA: nada aqui pode identificar processo, documento, pessoa, unidade ou órgão. Entram só versões, presença de
 * estruturas da tela, contagens, estados e códigos de erro (nunca a mensagem, que pode citar o processo). Endereço do
 * SEI, unidade, usuário, números, tipos, especificações, títulos e textos do SEI ficam de fora. O teste
 * `diagnostico.test.ts` confere isso com os dados da demonstração.
 */
import type { FonteDados } from '../adaptadores/fonte';
import type { EstadoWorkspace } from '../estado/workspace';
import type { FalhaRegistrada } from '../seguranca/registro';
import { contadoresDaSessao } from './contadores';
import { linhaRoteiro } from '../dominio/roteiro';
import { linhaAutoteste, ultimoAutoteste } from './autoteste';

export interface AmbienteDiagnostico {
  /** `version_name` (ou `version`) do manifesto. */
  extensao?: string;
  /** Ex.: "Brave 142 · Chromium 142". */
  navegador?: string;
  /** Ex.: "Windows". */
  plataforma?: string;
  tela?: { largura: number; altura: number; escala: number };
  agora: Date;
}

const sim = (v: boolean) => (v ? 'sim' : 'não');
const doisDigitos = (n: number) => String(n).padStart(2, '0');
const dataHora = (d: Date) => `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()} ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
const minutosSegundos = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${doisDigitos(Math.floor(s / 60))}:${doisDigitos(s % 60)}`;
};
/** Rótulos internos (formatos, códigos): só passam se tiverem cara de identificador. */
const identificador = (v: string, padrao = 'outro') => (/^[A-Za-z][A-Za-z0-9_.-]{0,40}$/.test(v) ? v : padrao);

function contar<T>(itens: Iterable<T>, chave: (i: T) => string): string {
  const m = new Map<string, number>();
  for (const i of itens) {
    const k = chave(i);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => `${k} ${n}`).join(', ') || '—';
}

export function montarDiagnostico(s: EstadoWorkspace, fonte: FonteDados, falhas: readonly FalhaRegistrada[], amb: AmbienteDiagnostico): string {
  const l: string[] = [];
  const c = s.contexto;
  l.push('SEI Pro Max — diagnóstico (sem processos, documentos, pessoas, unidade ou endereço do SEI)');
  l.push(`Gerado: ${dataHora(amb.agora)}`);
  l.push(`Extensão: ${amb.extensao ?? 'não informada'}`);
  l.push(`Navegador: ${amb.navegador ?? 'não informado'}${amb.plataforma ? ` · ${amb.plataforma}` : ''}`);
  if (amb.tela) l.push(`Janela: ${amb.tela.largura}×${amb.tela.altura} @${amb.tela.escala}x`);
  l.push(`SEI: ${c.demo ? 'demonstração (dados fictícios)' : c.versao ? (/^\d{1,3}(\.\d{1,4}){0,3}$/.test(c.versao) ? c.versao : 'formato inesperado') : 'versão não informada pela tela'}`);

  if (!c.demo) {
    const sd = fonte.sondas();
    l.push('', '## Tela do SEI');
    l.push(`Estruturas: ${Object.entries(sd.estruturas).map(([k, v]) => `${k} ${sim(v)}`).join(', ') || '—'}`);
    if (sd.visaoControle) l.push(`Visão do Controle: ${identificador(sd.visaoControle)}`);
    l.push(`Contagens: ${Object.entries(sd.contagens).map(([k, v]) => `${k} ${v}`).join(', ') || '—'}`);
    l.push(`Links do menu: ${Object.entries(sd.linksMenu).map(([k, v]) => `${k} ${sim(v)}`).join(', ') || '—'}`);
    // Só se foi lido, nunca o valor (as notas locais e "novos" dependem disso para separar por usuário e unidade).
    l.push(`Usuário identificado: ${sim(!!c.usuario.login.trim())}; unidade identificada: ${sim(!!c.unidade.id.trim())}`);
  }

  const cg = s.carga;
  l.push('', '## Carga da caixa');
  l.push(`Estado: ${cg.estado}; lidos ${cg.carregados} de ${cg.total}; completa ${sim(cg.completo)}; aviso ${sim(!!cg.aviso)}; erro ${sim(!!cg.erro)}`);
  l.push(`Sessão expirada: ${sim(s.sessaoExpirada)}`);
  // Fase 2 · C: só contagem e presença, nunca ids nem instantes.
  l.push(`Idade: ${s.novidades.ativo ? `registros ${s.novidades.registros}, visita anterior ${sim(s.novidades.visitaAnterior !== undefined)}` : 'desligada'}`);

  const ps = s.processos;
  const n = (f: (p: (typeof ps)[number]) => boolean) => ps.filter(f).length;
  l.push('', `## Campos lidos (de ${ps.length} processos)`);
  l.push(
    [
      `recebidos ${n((p) => p.grupo === 'recebidos')}`,
      `gerados ${n((p) => p.grupo === 'gerados')}`,
      `com link ${n((p) => !!p.link)}`,
      `tipo ${n((p) => !!p.tipo)}`,
      `especificação ${n((p) => !!p.especificacao)}`,
      `marcadores ${n((p) => p.marcadores.length > 0)}`,
      `anotação ${n((p) => !!p.anotacao)}`,
      `prazo ${n((p) => !!p.prazo)}`,
      `atribuição ${n((p) => !!p.atribuicao)}`,
      `última mov. ${n((p) => !!p.ultimaMov)}`,
      `retornos ${n((p) => p.retornos.length > 0)}`,
      `não visualizados ${n((p) => p.naoVisualizado)}`,
      `documento novo ${n((p) => p.documentoNovo)}`,
      `urgentes ${n((p) => !!p.urgente)}`,
      `sigilosos ${n((p) => p.sigiloso)}`,
      `fora da página atual ${n((p) => !p.naPaginaAtual)}`,
    ].join(', '),
  );

  const detalhes = Object.values(s.detalhes);
  const prontos = detalhes.flatMap((d) => (d.estado === 'pronto' && d.dados ? [d.dados] : []));
  const docs = prontos.flatMap((d) => d.documentos);
  l.push('', `## Painel (processos abertos agora no painel: ${detalhes.length})`);
  l.push(`Detalhe: ${contar(detalhes, (d) => (d.estado === 'erro' ? `erro ${identificador(d.codigo ?? '')}` : d.estado))}`);
  l.push(`Documentos: ${docs.length}; formato: ${contar(docs, (d) => identificador(d.formato))}`);
  l.push(
    `Leitor: ${contar(docs, (d) => {
      const v = fonte.conteudo(d);
      return v.tipo === 'quadro' ? (v.sandbox ? 'quadro sem scripts' : 'quadro do navegador') : v.tipo === 'html' ? 'html da demonstração' : v.tipo === 'anexo' ? (v.automatico ? 'planilha ou texto' : 'planilha ou texto se pedido') : 'indisponível';
    })}`,
  );
  l.push(`Cancelados ${docs.filter((d) => d.cancelado).length}; em pastas ${docs.filter((d) => !!d.pasta).length}; externos ${docs.filter((d) => d.externo).length}; assinados ${docs.filter((d) => d.assinado).length}; relacionados ${prontos.reduce((t, d) => t + d.relacionados.length, 0)}`);
  // Por processo aberto, sem identificar qual: quantos documentos e em quantas pastas distintas.
  if (prontos.length) l.push(`Por processo aberto: ${prontos.map((d, i) => `${i + 1}) ${d.documentos.length} doc., ${new Set(d.documentos.flatMap((x) => (x.pasta ? [x.pasta] : []))).size} pastas`).join('; ')}`);
  // Que ações a árvore oferece (contagem por tipo, sem dizer em qual processo): mostra o que o SEI desta instalação tem.
  l.push(`Ações oferecidas pela árvore: ${contar(prontos.flatMap((d) => [...Object.entries(d.acoes).flatMap(([k, v]) => (v ? [identificador(k)] : [])), ...(d.pdf ? ['pdf'] : [])]), (k) => k)}; sem nenhuma ${prontos.filter((d) => !Object.values(d.acoes).some(Boolean)).length}`);
  const ands = Object.values(s.andamentos);
  l.push(`Tramitações: ${contar(ands, (a) => (a.estado === 'erro' ? `erro ${identificador(a.codigo ?? '')}` : a.estado))}; andamentos lidos ${ands.reduce((t, a) => t + (a.dados?.itens.length ?? 0), 0)}`);
  const dados = Object.values(s.dados);
  l.push(`Dados do processo: ${contar(dados, (d) => (d.estado === 'erro' ? `erro ${identificador(d.codigo ?? '')}` : d.estado))}; com assuntos ${dados.filter((d) => (d.dados?.assuntos.length ?? 0) > 0).length}; com interessados ${dados.filter((d) => (d.dados?.interessados.length ?? 0) > 0).length}; com autuação ${dados.filter((d) => !!d.dados?.autuacao).length}; editáveis ${dados.filter((d) => d.dados?.editavel).length}`);
  const ext = Object.entries(s.externos);
  // Acompanhamento: quantos processos lidos e, quando a origem diz, lidos/total de acompanhamentos. Nunca números ou grupos.
  if (ext.length)
    l.push(
      `Listas externas (favoritos, histórico, acompanhamento): ${ext
        .map(([k, r]) => `${k} ${r?.estado === 'erro' ? `erro ${identificador(r.codigo ?? '')}` : `${r?.estado} ${r?.dados?.length ?? 0}${r?.total !== undefined && r.lidos !== undefined && r.lidos < r.total ? ` (${r.lidos} de ${r.total})` : ''}`}`)
        .join(', ')}`,
    );
  // Fase 2 · B: só contagens. O texto das notas locais nunca entra aqui.
  l.push(`Notas locais: ${!s.notasDisponiveis ? 'desligadas (usuário não identificado)' : s.notasCarregadas ? s.notas.size : 'não carregadas'}; favoritos (estrelas) ${s.favoritos.size}`);

  const cs = contadoresDaSessao();
  const lidas = (m: ReadonlyMap<string, number>) => [...m].map(([k, n]) => `${identificador(k)} ${n}`).join(', ') || '—';
  l.push('', '## Leituras desde que a página do SEI abriu (inclui processos já fechados)');
  l.push(`Detalhe: ${lidas(cs.leituras.detalhe)}; tramitações: ${lidas(cs.leituras.tramitacoes)}; dados do processo: ${lidas(cs.leituras.dados)}`);
  const cd = cs.camposDados;
  l.push(`Dados do processo com: assuntos ${cd.assuntos}, interessados ${cd.interessados}, observações ${cd.observacoes}, autuação ${cd.autuacao}, editáveis ${cd.editaveis}`);
  // Ações: tipo, etapa (prévia/gravação) e resultado. Nada do que foi escrito, nem de qual processo.
  l.push(`Ações no processo: ${[...cs.acoes].map(([k, n]) => `${k.split(' ').map((x) => identificador(x)).join(' ')} ${n}`).join(', ') || '—'}`);
  l.push(`PDF do processo: ${lidas(cs.pdfs)}`); // Entrega 3 · A: só resultado e código, nunca link ou nome
  // Listas de apoio dos formulários: estado e quantas opções (marcadores: quantos com cor). Nunca os nomes.
  const listas = Object.entries(s.opcoesAcao).map(([k, r]) => {
    if (!r) return `${identificador(k)} —`;
    if (r.estado === 'erro') return `${identificador(k)} erro ${identificador(r.codigo ?? '')}`;
    const ops = r.dados ?? [];
    return `${identificador(k)} ${r.estado} ${ops.length}${k === 'marcadores' ? ` (com cor ${ops.filter((o) => !!o.cor).length})` : ''}`;
  });
  l.push(`Listas dos formulários: ${listas.join(', ') || '—'}`);
  l.push(`Candidatas do envio: ${cs.candidatas.vezes ? `${cs.candidatas.vezes} vez(es), até ${cs.candidatas.maxOpcoes} opções` : '—'}`);
  if (s.acao) l.push(`Ação em curso agora: ${identificador(s.acao.acao.tipo)} ${identificador(s.acao.fase)}${s.acao.codigo ? ` ${identificador(s.acao.codigo)}` : ''}`);

  const p = s.prefs;
  l.push('', '## Preferências');
  l.push(`Visão atual ${s.visao}; visão inicial ${p.visaoInicial}; modo ${p.modoLista}; densidade ${p.densidade}; tema ${p.tema}; abrir automaticamente ${sim(p.abrirAutomaticamente)}`);
  l.push(`Colunas: ${p.colunas.join(', ') || '—'}; filtros salvos ${p.filtrosSalvos.length}`);

  // Roteiro de teste no SEI 5: só número do passo e a marcação (Configurações → Roteiro de teste).
  const roteiro = linhaRoteiro(p.roteiro);
  if (roteiro) l.push('', '## Roteiro de teste (docs/ROTEIRO-SEI5.md)', roteiro);
  const auto = ultimoAutoteste();
  if (auto) l.push('', '## Autoteste de leitura (nesta aba)', linhaAutoteste(auto, (v) => identificador(v)));

  l.push('', `## Falhas registradas nesta aba (${falhas.length}; só códigos)`);
  for (const f of falhas) l.push(`+${minutosSegundos(f.t)} ${identificador(f.onde)}: ${identificador(f.codigo)}`);
  if (!falhas.length) l.push('nenhuma');
  return l.join('\n');
}
