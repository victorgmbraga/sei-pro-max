/**
 * Dados FICTÍCIOS para a demonstração e os testes de interface. Nada aqui veio de um SEI real: órgão "00001",
 * unidades e pessoas inventadas, textos genéricos. Geração determinística (mesma semente = mesmos dados).
 */
import type { AcoesOferecidas } from '../../dominio/acoes';
import type { AndamentoProcesso, DadosProcesso, DetalheProcesso, DocumentoProcesso } from '../../dominio/detalhe';
import type { MarcadorLinha, Processo } from '../../dominio/processos';

/** PRNG pequeno e determinístico (mulberry32). */
export function sorteador(semente: number) {
  let s = semente >>> 0;
  const proximo = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    numero: proximo,
    inteiro: (min: number, max: number) => min + Math.floor(proximo() * (max - min + 1)),
    item: <T,>(lista: readonly T[]): T => lista[Math.floor(proximo() * lista.length)]!,
    chance: (p: number) => proximo() < p,
  };
}

export const UNIDADE_DEMO = { id: '900001', sigla: 'DEMO-CTI', nome: 'Coordenação de Tecnologia da Informação (fictícia)' };
export const USUARIO_DEMO = { nome: 'Usuária Demonstração', login: 'usuario.demo' };

const TIPOS = [
  'Contratação: Serviços de Tecnologia da Informação',
  'Aquisição: Bens Permanentes',
  'Gestão de Contrato: Acompanhamento e Fiscalização',
  'Pagamento: Notas Fiscais',
  'Licitação: Pregão Eletrônico',
  'Comunicação: Ofício',
  'Pessoal: Férias',
  'Pessoal: Capacitação',
  'Viagem: Diárias e Passagens',
  'Ouvidoria: Manifestação',
  'Acesso à Informação: Pedido',
  'Patrimônio: Baixa de Bens',
  'Orçamento: Crédito Adicional',
  'Planejamento: Plano Anual',
  'Convênio: Celebração',
];
const OBJETOS = [
  'licenças de software de escritório',
  'manutenção de rede lógica',
  'computadores para o setor de atendimento',
  'serviço de impressão corporativa',
  'renovação do contrato de suporte',
  'capacitação em gestão de projetos',
  'reforma da sala de reuniões',
  'aquisição de nobreaks',
  'serviço de computação em nuvem',
  'plano de dados móveis',
  'mobiliário para o arquivo',
  'consultoria em segurança da informação',
  'certificados digitais',
  'monitores para estações de trabalho',
  'serviço de limpeza e conservação',
  'sistema de gestão de documentos',
];
export const MARCADORES: ReadonlyArray<Omit<MarcadorLinha, 'texto'>> = [
  { nome: 'Urgente', cor: 'vermelho' },
  { nome: 'Aguardando assinatura', cor: 'azul' },
  { nome: 'Em análise', cor: 'amarelo' },
  { nome: 'Aguardando resposta', cor: 'laranja' },
  { nome: 'Pronto para envio', cor: 'verde' },
  { nome: 'Arquivar', cor: 'cinza' },
  { nome: 'Pendência documental', cor: 'roxo' },
];
export const PESSOAS: ReadonlyArray<{ sigla: string; nome: string }> = [
  { sigla: 'ana.lima', nome: 'Ana Lima' },
  { sigla: 'bruno.costa', nome: 'Bruno Costa' },
  { sigla: 'carla.dias', nome: 'Carla Dias' },
  { sigla: 'davi.rocha', nome: 'Davi Rocha' },
  { sigla: 'elisa.prado', nome: 'Elisa Prado' },
  { sigla: USUARIO_DEMO.login, nome: USUARIO_DEMO.nome },
];
const UNIDADES = ['DEMO-GAB', 'DEMO-CTI', 'DEMO-CGL', 'DEMO-DOF', 'DEMO-CGP', 'DEMO-AJU'];
/**
 * Unidades fictícias para onde a demonstração "envia" processos. Três começam com "DEMO-CG" de propósito: digitar só
 * o começo da sigla é ambíguo, como acontece no SEI real.
 */
export const UNIDADES_ENVIO: ReadonlyArray<{ sigla: string; nome: string }> = [
  { sigla: 'DEMO-GAB', nome: 'Gabinete (fictício)' },
  { sigla: 'DEMO-CTI', nome: UNIDADE_DEMO.nome },
  { sigla: 'DEMO-CGL', nome: 'Coordenação-Geral de Licitações (fictícia)' },
  { sigla: 'DEMO-CGP', nome: 'Coordenação-Geral de Pessoas (fictícia)' },
  { sigla: 'DEMO-CGO', nome: 'Coordenação-Geral de Orçamento (fictícia)' },
  { sigla: 'DEMO-DOF', nome: 'Divisão de Orçamento e Finanças (fictícia)' },
  { sigla: 'DEMO-AJU', nome: 'Assessoria Jurídica (fictícia)' },
  { sigla: 'DEMO-PROT', nome: 'Protocolo (fictício)' },
];
/** Grupos de acompanhamento especial fictícios da unidade. */
export const GRUPOS_ACOMPANHAMENTO: ReadonlyArray<string> = ['Contratos estratégicos', 'Prioridades da chefia (fictício)', 'Prazos legais (fictício)'];

/** Tudo o que a demonstração simula num processo aberto na unidade. */
export const ACOES_ABERTO: AcoesOferecidas = { anotacao: true, andamento: true, atribuir: true, acompanhamento: true, marcador: true, enviar: true, concluir: true, incluirDocumento: true }; // Entrega 3 · B: incluirDocumento
/** Processo fechado (concluído) na unidade: só reabrir e o acompanhamento especial. */
export const ACOES_FECHADO: AcoesOferecidas = { reabrir: true, acompanhamento: true };

/**
 * Ações que o SEI fictício oferece num processo. Semente própria (não muda os dados já gerados): a maioria tem todas;
 * cerca de 8% estão como se tivessem sido concluídos na unidade; sigiloso não tem nenhuma.
 */
export function acoesDemo(id: string, sigiloso: boolean, semente = 20261207): AcoesOferecidas {
  if (sigiloso) return {};
  const r = sorteador((semente ^ 0x5bd1e995) ^ Math.imul(Number(id.replace(/\D/g, '')) || 0, 0x2c1b3c6d));
  return r.chance(0.08) ? ACOES_FECHADO : ACOES_ABERTO;
}

/** Rótulos da barra do processo (só informativos), coerentes com as ações oferecidas. */
export function rotulosDasAcoes(a: AcoesOferecidas): string[] {
  if (a.reabrir) return ['Reabrir Processo', 'Acompanhamento Especial', 'Consultar Andamento'];
  if (!Object.keys(a).length) return [];
  return ['Incluir Documento', 'Enviar Processo', 'Atualizar Andamento', 'Atribuir Processo', 'Gerenciar Marcador', 'Anotações', 'Acompanhamento Especial', 'Concluir Processo'];
}
const DOCUMENTOS: Array<{ titulo: string; formato: string; externo: boolean }> = [
  { titulo: 'Documento de Formalização da Demanda', formato: 'interno', externo: false },
  { titulo: 'Estudo Técnico Preliminar', formato: 'interno', externo: false },
  { titulo: 'Termo de Referência', formato: 'interno', externo: false },
  { titulo: 'Despacho', formato: 'interno', externo: false },
  { titulo: 'Nota Técnica', formato: 'interno', externo: false },
  { titulo: 'Ofício', formato: 'interno', externo: false },
  { titulo: 'Parecer', formato: 'interno', externo: false },
  { titulo: 'Proposta Comercial', formato: 'docx', externo: true },
  { titulo: 'Nota Fiscal', formato: 'pdf', externo: true },
  { titulo: 'Planilha de Custos', formato: 'planilha', externo: true },
  { titulo: 'Contrato', formato: 'interno', externo: false },
  { titulo: 'Certidão', formato: 'pdf', externo: true },
];
const ANDAMENTOS = [
  'Processo recebido na unidade',
  'Processo remetido pela unidade {u}',
  'Gerado documento público {n} ({d})',
  'Assinado documento {n} ({d})',
  'Atribuído para {p}',
  'Processo enviado para a unidade {u}',
  'Conclusão do processo na unidade',
  'Reabertura do processo na unidade',
];

const pad = (n: number, t: number) => String(n).padStart(t, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;
const somar = (d: Date, dias: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias);
const br = (d: Date) => `${pad(d.getDate(), 2)}/${pad(d.getMonth() + 1, 2)}/${d.getFullYear()}`;

export function protocoloDemo(n: number): string {
  const seq = pad(n, 6);
  const dv = pad((n * 7 + 11) % 97, 2);
  return `00001.${seq}/2026-${dv}`;
}

export interface BaseDemo {
  processos: Processo[];
  detalhes: Map<string, DetalheProcesso>;
  andamentos: Map<string, AndamentoProcesso[]>;
}

export function gerarDemo(quantidade = 1200, hoje = new Date(), semente = 20261207): BaseDemo {
  const r = sorteador(semente);
  const processos: Processo[] = [];
  const detalhes = new Map<string, DetalheProcesso>();
  const andamentos = new Map<string, AndamentoProcesso[]>();
  let numeroDoc = 1000100;
  for (let i = 1; i <= quantidade; i += 1) {
    const id = String(700000 + i);
    const tipo = r.item(TIPOS);
    const objeto = r.item(OBJETOS);
    const sigiloso = r.chance(0.025);
    const marcadores: MarcadorLinha[] = [];
    if (r.chance(0.55)) {
      const m = r.item(MARCADORES);
      marcadores.push({ ...m, texto: r.chance(0.3) ? 'Ver anotação da chefia' : '' });
      if (r.chance(0.15)) {
        const m2 = r.item(MARCADORES);
        if (m2.nome !== m.nome) marcadores.push({ ...m2, texto: '' });
      }
    }
    const pessoa = r.chance(0.7) ? r.item(PESSOAS) : undefined;
    const p: Processo = {
      id,
      protocolo: protocoloDemo(i),
      grupo: r.chance(0.72) ? 'recebidos' : 'gerados',
      tipo,
      especificacao: sigiloso ? '' : `${tipo.split(':')[0]} de ${objeto}`,
      sigiloso,
      naoVisualizado: r.chance(0.14),
      marcadores,
      retornos: [],
      acompanhamentoEspecial: r.chance(0.08),
      documentoNovo: r.chance(0.1),
      pagina: 0,
      naPaginaAtual: false,
      link: `#processo-${id}`,
      ...(pessoa ? { atribuicao: { sigla: pessoa.sigla, nome: pessoa.nome } } : {}),
      ...(r.chance(0.03) ? { urgente: true } : {}),
    };
    if (p.acompanhamentoEspecial && r.chance(0.5)) p.acompanhamentoGrupo = 'Contratos estratégicos';
    if (p.documentoNovo) p.documentoNovoDica = 'Um documento foi incluído ou assinado neste processo';
    if (r.chance(0.22)) {
      const venc = somar(hoje, r.inteiro(-6, 30));
      p.prazo = { idProcedimento: id, origem: 'nativo', vencimento: iso(venc) };
    }
    if (r.chance(0.05)) {
      const atrasado = r.chance(0.4);
      p.retornos.push({ tipo: 'programado', descricao: `Retorno programado para ${br(somar(hoje, atrasado ? -2 : 5))}`, atrasado });
    }
    if (r.chance(0.18)) {
      p.anotacao = {
        texto: r.item(['Verificar disponibilidade orçamentária.', 'Aguardar manifestação da área técnica.', 'Prioridade da chefia: concluir esta semana.', 'Conferir assinaturas antes de enviar.']),
        autor: `${r.item(PESSOAS).sigla} em ${br(somar(hoje, -r.inteiro(1, 40)))} 10:${pad(r.inteiro(0, 59), 2)}`,
        prioridade: r.chance(0.3),
      };
    }
    processos.push(p);

    // Árvore e histórico (gerados já aqui para serem estáveis).
    const nDocs = r.inteiro(2, 12);
    const documentos: DocumentoProcesso[] = [];
    for (let d = 0; d < nDocs; d += 1) {
      const modelo = d === 0 ? DOCUMENTOS[0]! : r.item(DOCUMENTOS);
      numeroDoc += r.inteiro(1, 40);
      const assinado = !modelo.externo && r.chance(0.75);
      const cancelado = r.chance(0.02);
      const assinante = r.item(PESSOAS);
      documentos.push({
        id: `${id}-${d}`,
        numero: pad(numeroDoc, 7),
        titulo: modelo.titulo,
        pasta: nDocs > 10 ? `PASTA${Math.floor(d / 6) + 1}` : null,
        formato: modelo.formato,
        externo: modelo.externo,
        nivel: r.chance(0.08) ? 'restrito' : 'publico',
        assinado,
        assinaturas: assinado ? [`${assinante.nome}, Servidor(a)`, `em ${br(somar(hoje, -r.inteiro(1, 60)))}`] : [],
        cancelado,
        unidadeGeradora: r.item(UNIDADES),
        linkConteudo: `#documento-${id}-${d}`,
      });
    }
    detalhes.set(id, {
      id,
      protocolo: p.protocolo,
      tipo,
      nivel: sigiloso ? 'sigiloso' : r.chance(0.1) ? 'restrito' : 'publico',
      marcadores: marcadores.map((m) => m.nome),
      documentos,
      relacionados: r.chance(0.2) ? [{ protocolo: protocoloDemo(r.inteiro(1, quantidade)), tipo: 'Relacionado', descricao: `${r.item(TIPOS)}` }] : [],
      acoesDisponiveis: rotulosDasAcoes(acoesDemo(id, sigiloso, semente)),
      acoes: acoesDemo(id, sigiloso, semente),
      temHistorico: true,
    });
    const nAnd = r.inteiro(3, 14);
    const lista: AndamentoProcesso[] = [];
    let quando = somar(hoje, -r.inteiro(nAnd, nAnd + 90));
    for (let a = 0; a < nAnd; a += 1) {
      quando = somar(quando, r.inteiro(0, 6));
      if (quando > hoje) quando = somar(hoje, 0);
      const doc = documentos[Math.min(a, documentos.length - 1)]!;
      const u = r.item(UNIDADES);
      const pes = r.item(PESSOAS);
      const descricao = r
        .item(ANDAMENTOS)
        .replace('{u}', r.item(UNIDADES))
        .replace('{n}', doc.numero)
        .replace('{d}', doc.titulo)
        .replace('{p}', pes.sigla);
      lista.push({
        data: `${br(quando)} ${pad(r.inteiro(8, 18), 2)}:${pad(r.inteiro(0, 59), 2)}`,
        dataISO: iso(quando),
        unidade: u,
        unidadeNome: `Unidade fictícia ${u.replace('DEMO-', '')}`,
        usuario: pes.sigla,
        usuarioNome: pes.nome,
        descricao,
      });
    }
    lista.reverse();
    if (lista[0]) {
      lista[0].aberto = true;
      p.ultimaMov = lista[0].dataISO;
    }
    andamentos.set(id, lista);
  }
  return { processos, detalhes, andamentos };
}

/** Assuntos por categoria do tipo (rótulos genéricos de classificação arquivística, sem dado de órgão real). */
const ASSUNTOS: Record<string, string[]> = {
  Contratação: ['024.1 - Contratação de prestação de serviços', '024.12 - Serviços de tecnologia da informação'],
  Aquisição: ['031.1 - Aquisição de material permanente', '031.2 - Aquisição de material de consumo'],
  'Gestão de Contrato': ['024.3 - Acompanhamento e fiscalização de contratos'],
  Pagamento: ['052.2 - Execução financeira: pagamentos'],
  Licitação: ['033.1 - Licitação: pregão', '024.1 - Contratação de prestação de serviços'],
  Comunicação: ['019.1 - Comunicação institucional'],
  Pessoal: ['023.2 - Férias', '022.1 - Capacitação de servidores'],
  Viagem: ['029.2 - Diárias e passagens'],
  Ouvidoria: ['018.3 - Manifestações de ouvidoria'],
  'Acesso à Informação': ['018.4 - Pedidos de acesso à informação'],
  Patrimônio: ['034.4 - Baixa de bens patrimoniais'],
  Orçamento: ['051.2 - Créditos adicionais'],
  Planejamento: ['011.1 - Planejamento institucional'],
  Convênio: ['055.1 - Convênios e instrumentos congêneres'],
};
/** Interessados claramente fictícios (nada de nome ou CNPJ real). */
const INTERESSADOS = [
  'Empresa Fictícia Alfa Ltda.',
  'Fornecedora Exemplo S.A.',
  'Cooperativa Imaginária de Serviços',
  'Fulana de Tal (pessoa fictícia)',
  'Beltrano Exemplo (pessoa fictícia)',
  'Associação Demonstrativa',
];
const OBSERVACOES = [
  'Acompanhar a vigência do contrato.',
  'Aguardando a dotação orçamentária do exercício.',
  'Processo prioritário no plano anual da unidade.',
  'Conferir a documentação de habilitação antes de prosseguir.',
];
const HIPOTESES = [
  'Informação Pessoal (Art. 31 da Lei nº 12.527/2011)',
  'Documento Preparatório (Art. 7º, § 3º, da Lei nº 12.527/2011)',
  'Sigilo Empresarial (Art. 5º, II, do Decreto nº 7.724/2012)',
];

/**
 * "Consultar/Alterar Processo" fictício. Determinístico por processo (semente própria: não muda os dados já gerados).
 * A autuação é o dia do andamento mais antigo; restritos trazem a hipótese legal; quase todos são editáveis.
 */
export function dadosDemo(p: Pick<Processo, 'id' | 'tipo' | 'especificacao'>, detalhe: DetalheProcesso | undefined, andamentos: readonly AndamentoProcesso[], semente = 20261207): DadosProcesso {
  const r = sorteador(semente ^ Math.imul(Number(p.id.replace(/\D/g, '')) || 0, 0x9e3779b1));
  const categoria = p.tipo.split(':')[0] ?? '';
  const opcoes = ASSUNTOS[categoria] ?? ['019.1 - Comunicação institucional'];
  const assuntos = opcoes.slice(0, r.inteiro(1, opcoes.length));
  const interessados: string[] = r.chance(0.5) ? [UNIDADE_DEMO.nome] : [];
  const nInt = r.inteiro(interessados.length ? 0 : 1, 2) - (r.chance(0.08) ? 2 : 0);
  for (let i = 0; i < nInt; i += 1) {
    const x = r.item(INTERESSADOS);
    if (!interessados.includes(x)) interessados.push(x);
  }
  const nivel = detalhe?.nivel ?? 'publico';
  const maisAntigo = andamentos[andamentos.length - 1];
  const autuacao = maisAntigo?.data.slice(0, 10);
  const observacoesOutras = r.chance(0.3) ? [{ unidade: r.item(UNIDADES.filter((u) => u !== UNIDADE_DEMO.sigla)), observacao: r.item(OBSERVACOES) }] : [];
  if (observacoesOutras.length && r.chance(0.3)) observacoesOutras.push({ unidade: 'DEMO-GAB', observacao: 'Ciência do gabinete.' });
  return {
    tipo: p.tipo,
    especificacao: p.especificacao,
    assuntos,
    interessados,
    observacoes: r.chance(0.35) ? r.item(OBSERVACOES) : '',
    observacoesOutras,
    nivel,
    ...(nivel === 'restrito' ? { hipotese: detalhe?.hipotese ?? r.item(HIPOTESES) } : {}),
    ...(autuacao ? { autuacao } : {}),
    editavel: !!detalhe && r.chance(0.9),
  };
}

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** HTML fictício de um documento (todo texto escapado; vai em quadro `sandbox` sem scripts). */
export function htmlDoDocumento(p: Pick<Processo, 'protocolo' | 'tipo' | 'especificacao'>, d: DocumentoProcesso): string {
  const corpo = d.externo
    ? `<p class="aviso">Documento externo fictício (${escapar(d.formato.toUpperCase())}). Na demonstração não há arquivo real.</p>`
    : `<h2>1. Objeto</h2><p>${escapar(p.especificacao || p.tipo)}. Texto fictício gerado para a demonstração do SEI Pro Max; não corresponde a nenhum processo real.</p>
<h2>2. Justificativa</h2><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer posuere erat a ante venenatis dapibus posuere velit aliquet. Cras mattis consectetur purus sit amet fermentum.</p>
<h2>3. Encaminhamento</h2><p>Encaminhe-se à unidade competente para conhecimento e providências.</p>`;
  const assinatura = d.assinado ? `<div class="assinatura">Documento assinado eletronicamente por ${escapar(d.assinaturas.join(' '))}.</div>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(d.titulo)}</title>
<style>body{font:14px/1.6 Georgia,"Times New Roman",serif;color:#1d1d1f;background:#fff;max-width:720px;margin:32px auto;padding:0 32px}
header{text-align:center;border-bottom:1px solid #ddd;margin-bottom:24px;padding-bottom:12px}
header small{display:block;color:#666;font:12px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}
h1{font-size:18px;margin:8px 0 0}h2{font-size:14px;text-transform:uppercase;margin-top:24px}
.aviso{padding:12px;border:1px dashed #bbb;color:#555;font-family:system-ui,sans-serif}
.assinatura{margin-top:40px;padding:12px;border:1px solid #cfd8dc;background:#f5f7f8;font:12px system-ui,sans-serif;color:#37474f}
.meta{font:12px system-ui,sans-serif;color:#666}</style></head><body>
<header><small>Órgão fictício · demonstração</small><h1>${escapar(d.titulo.toUpperCase())}</h1>
<div class="meta">Processo ${escapar(p.protocolo)} · Documento SEI nº ${escapar(d.numero)}</div></header>
${corpo}${assinatura}</body></html>`;
}
