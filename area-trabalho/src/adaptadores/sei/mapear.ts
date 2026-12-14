/**
 * Conversões puras do que o `sei-nucleo` lê do SEI para as formas do painel. Sem DOM e sem rede: testadas com as
 * telas reais (anonimizadas) de `sei-nucleo/tests/fixtures`.
 */
import { lerRelacionados } from '../../../../sei-nucleo/src/dominio/painelProcesso';
import { acaoNaArvore, type Arvore, type DocumentoArvore } from '../../../../sei-nucleo/src/dominio/arvore';
import { parametros } from '../../../../sei-nucleo/src/links/links';
import type { Andamento } from '../../../../sei-nucleo/src/dominio/historico';
import type { MetadadosProcesso } from '../../../../sei-nucleo/src/dominio/processo';
import type { AcoesOferecidas, TipoAcao } from '../../dominio/acoes';
import type { AndamentoProcesso, ConteudoDocumento, DadosProcesso, DetalheProcesso, DocumentoProcesso } from '../../dominio/detalhe';
import { linkMesmaOrigem } from '../../seguranca/urls';

export function documentoDe(d: DocumentoArvore, base: string): DocumentoProcesso {
  return {
    id: d.id,
    numero: d.numero,
    titulo: d.titulo,
    pasta: d.pasta,
    formato: d.formato,
    externo: d.externo,
    nivel: d.nivel,
    assinado: d.assinado,
    assinaturas: d.assinaturas,
    cancelado: d.cancelado,
    ...(d.unidadeGeradora ? { unidadeGeradora: d.unidadeGeradora } : {}),
    ...(linkMesmaOrigem(d.src, base) ? { linkConteudo: linkMesmaOrigem(d.src, base)! } : {}),
  };
}

/** Ação do painel -> `acao` do SEI que o núcleo procura na árvore (a mesma que a função de escrita abre). */
const ACAO_NA_ARVORE: Record<Exclude<TipoAcao, 'reabrir'>, string> = {
  anotacao: 'anotacao_registrar',
  andamento: 'procedimento_atualizar_andamento',
  atribuir: 'procedimento_atribuicao_cadastrar',
  acompanhamento: 'acompanhamento_gerenciar',
  marcador: 'andamento_marcador_gerenciar',
  enviar: 'procedimento_enviar',
  concluir: 'procedimento_concluir',
  incluirDocumento: 'documento_escolher_tipo', // Entrega 3 · B: o botão "Incluir Documento" da barra do processo
};

/**
 * Que ações o SEI oferece neste processo, só com o que o núcleo já lê da árvore (os links da barra do processo).
 * Reabrir não tem link na barra: o botão chama a função `reabrirProcesso()` da página, e o núcleo
 * (`reabrirProcesso`) só reabre o que não oferece "Concluir". Sigiloso: nenhuma.
 */
export function acoesDe(arv: Arvore): AcoesOferecidas {
  if (arv.nivel === 'sigiloso') return {};
  const r: Partial<Record<TipoAcao, boolean>> = {};
  for (const [tipo, acao] of Object.entries(ACAO_NA_ARVORE) as Array<[Exclude<TipoAcao, 'reabrir'>, string]>) {
    r[tipo] = !!acaoNaArvore(arv, acao);
  }
  r.reabrir = !r.concluir && (arv.funcoesProcesso ?? []).includes('reabrirProcesso');
  return r;
}

/**
 * A árvore tem o link "Gerar PDF" do processo inteiro (sem `id_documento`, que é o PDF de um documento só). Mesma regra
 * do `gerarPdfDocumentos` do `sei-nucleo` (`linkPdfDoProcesso`, não exportada): sem o link, gerar daria erro depois de
 * a pessoa escolher os documentos, então o modo nem aparece.
 */
export function oferecePdf(arv: Arvore): boolean {
  if (arv.nivel === 'sigiloso') return false;
  const l = acaoNaArvore(arv, 'procedimento_gerar_pdf');
  if (l && !parametros(l).has('id_documento')) return true;
  return [...arv.acoesProcesso, ...arv.links].some((x) => {
    const p = parametros(x);
    return p.get('acao') === 'procedimento_gerar_pdf' && !p.has('id_documento') && p.get('id_procedimento') === arv.idProcedimento;
  });
}

export function detalheDe(arv: Arvore, base: string): DetalheProcesso {
  let relacionados: DetalheProcesso['relacionados'] = [];
  try {
    relacionados = lerRelacionados(arv).map((r) => ({
      protocolo: r.protocolo,
      tipo: r.tipo,
      ...(r.descricao ? { descricao: r.descricao } : {}),
      ...(linkMesmaOrigem(r.link, base) ? { link: linkMesmaOrigem(r.link, base)! } : {}),
    }));
  } catch {
    // Relacionados é complemento: a árvore sem o quadro (ou num formato novo) não impede o resto.
  }
  return {
    id: arv.idProcedimento,
    protocolo: arv.protocolo,
    tipo: arv.tipo,
    nivel: arv.nivel,
    ...(arv.hipotese ? { hipotese: arv.hipotese } : {}),
    marcadores: arv.marcadores,
    documentos: arv.documentos.map((d) => documentoDe(d, base)),
    relacionados,
    acoesDisponiveis: [...new Set(arv.botoesProcesso.map((b) => b.trim()).filter(Boolean))],
    acoes: acoesDe(arv),
    pdf: oferecePdf(arv), // Entrega 3 · A
    temHistorico: arv.nivel !== 'sigiloso' && /procedimento_consultar_historico/.test(arv.links.join(' ') + arv.acoesProcesso.join(' ')),
  };
}

const aparar = (t: string | undefined): string => (t ?? '').trim();
const textos = (l: string[]): string[] => l.map(aparar).filter(Boolean);

/**
 * Dados do processo (tela Consultar/Alterar Processo, lida pelo `sei-nucleo`) na forma do painel. Só o que o contrato
 * pede: os ids das lupas (`idTipo`, `assuntosItens`, `interessadosItens`) servem à escrita e ficam de fora.
 */
export function dadosDe(m: MetadadosProcesso): DadosProcesso {
  const hipotese = aparar(m.hipotese);
  const autuacao = aparar(m.autuacao);
  return {
    tipo: aparar(m.tipo),
    especificacao: aparar(m.especificacao),
    assuntos: textos(m.assuntos),
    interessados: textos(m.interessados),
    observacoes: aparar(m.observacoes),
    observacoesOutras: m.observacoesOutras
      .map((o) => ({ unidade: aparar(o.unidade), observacao: aparar(o.observacao) }))
      .filter((o) => o.unidade),
    nivel: m.nivel,
    ...(hipotese && m.nivel !== 'publico' ? { hipotese } : {}),
    ...(autuacao ? { autuacao } : {}),
    editavel: m.editavel,
  };
}

export function andamentoDe(a: Andamento): AndamentoProcesso {
  return {
    data: a.data,
    ...(a.dataISO ? { dataISO: a.dataISO } : {}),
    unidade: a.unidade,
    ...(a.unidadeNome ? { unidadeNome: a.unidadeNome } : {}),
    usuario: a.usuario,
    ...(a.usuarioNome ? { usuarioNome: a.usuarioNome } : {}),
    descricao: a.descricao,
    ...(a.aberto ? { aberto: true } : {}),
  };
}

/** Formatos que o navegador mostra com segurança num quadro (o resto o SEI entrega para baixar). */
const FORMATOS_NO_QUADRO = new Set(['interno', 'html', 'pdf', 'imagem', 'formulario', 'email']);

/**
 * Como mostrar o documento. Documento gerado no SEI (HTML) vai num quadro SEM scripts (`sandbox`); PDF precisa do
 * leitor do navegador, que não roda em quadro `sandbox`, então vai sem ele — é o mesmo endereço que o próprio SEI
 * põe no quadro da árvore (`#ifrArvoreHtml`). Cancelado, sigiloso sem link, ou formato que só baixa: abre pelo SEI.
 * Só o documento gerado no SEI acompanha o tema escuro: um externo (imagem, HTML de terceiros) fica como veio.
 */
export function conteudoDe(d: DocumentoProcesso): ConteudoDocumento {
  if (!d.linkConteudo) return { tipo: 'indisponivel', motivo: 'O SEI não oferece a visualização deste documento para o seu usuário.' };
  if (d.cancelado) return { tipo: 'indisponivel', motivo: 'Documento cancelado.', url: d.linkConteudo };
  if (d.formato === 'pdf') return { tipo: 'quadro', url: d.linkConteudo, sandbox: false };
  if (!d.externo) return { tipo: 'quadro', url: d.linkConteudo, sandbox: true, escurecivel: true };
  if (FORMATOS_NO_QUADRO.has(d.formato)) return { tipo: 'quadro', url: d.linkConteudo, sandbox: true };
  return { tipo: 'indisponivel', motivo: 'Este formato não tem visualização no navegador. Baixe pelo SEI.', url: d.linkConteudo };
}
