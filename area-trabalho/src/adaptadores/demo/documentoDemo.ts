/**
 * Incluir documento na DEMONSTRAÇÃO (Entrega 3 · B): tipos e hipóteses fictícios e o documento novo (minuta, sem
 * assinatura) que a gravação acrescenta à árvore fictícia. Funções puras: a fonte (`fonteDemo.ts`) aplica o plano.
 */
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { LIMITE_DOCUMENTO, type IncluirDocumento, type MudancaAcao } from '../../dominio/acoes';
import type { DocumentoProcesso } from '../../dominio/detalhe';
import type { Processo } from '../../dominio/processos';
import { UNIDADE_DEMO } from './gerador';

/** Tipos de documento fictícios que a unidade da demonstração pode gerar (a lista do SEI real é longa). */
export const TIPOS_DOCUMENTO_DEMO = [
  'Ata de Reunião',
  'Certidão',
  'Comunicação Interna',
  'Declaração',
  'Despacho',
  'Estudo Técnico Preliminar',
  'Informação',
  'Memorando',
  'Memorando-Circular',
  'Nota Técnica',
  'Ofício',
  'Ofício-Circular',
  'Parecer',
  'Portaria',
  'Relatório',
  'Requerimento',
  'Termo de Referência',
].map((nome, i) => ({ id: `td-${i + 1}`, nome }));

/** Hipóteses legais fictícias (o SEI real lê as do órgão). */
export const HIPOTESES_DEMO = [
  'Documento preparatório (fictícia)',
  'Informação pessoal (fictícia)',
  'Sigilo empresarial (fictícia)',
].map((nome, i) => ({ id: `hl-${i + 1}`, nome }));

export interface PlanoDocumentoDemo {
  mudancas: MudancaAcao[];
  resumo: string;
  feito: string;
  documento: DocumentoProcesso;
}

const invalido = (m: string) => new ErroSei('ARGUMENTO_INVALIDO', m);
const NOME_NIVEL = { publico: 'Público', restrito: 'Restrito' } as const;

/**
 * Prévia e documento novo. `numero`: nº SEI que a demonstração dá ao documento; `existe`: se um nº SEI existe na
 * demonstração (documento modelo). Lança `ARGUMENTO_INVALIDO` como o SEI real recusaria.
 */
export function planejarDocumentoDemo(p: Processo, a: IncluirDocumento, o: { numero: string; id: string; existe: (numero: string) => boolean }): PlanoDocumentoDemo {
  const tipo = TIPOS_DOCUMENTO_DEMO.find((t) => t.id === a.tipoDocumento.id);
  if (!tipo) throw new ErroSei('SEI_ACAO_INDISPONIVEL', `O tipo "${a.tipoDocumento.nome}" não está disponível para esta unidade.`);
  const descricao = (a.descricao ?? '').trim();
  const nomeArvore = (a.nomeArvore ?? '').trim();
  const numero = (a.numero ?? '').trim();
  if (descricao.length > LIMITE_DOCUMENTO.descricao) throw invalido(`A descrição tem ${descricao.length} caracteres; o limite é ${LIMITE_DOCUMENTO.descricao}.`);
  if (nomeArvore.length > LIMITE_DOCUMENTO.nomeArvore) throw invalido(`O nome na árvore tem ${nomeArvore.length} caracteres; o limite é ${LIMITE_DOCUMENTO.nomeArvore}.`);
  if (numero.length > LIMITE_DOCUMENTO.numero) throw invalido(`O número tem ${numero.length} caracteres; o limite é ${LIMITE_DOCUMENTO.numero}.`);
  let hipotese: string | undefined;
  if (a.nivel === 'restrito') {
    const h = a.hipotese && HIPOTESES_DEMO.find((x) => x.id === a.hipotese!.id);
    if (!h) throw invalido('Documento restrito exige hipótese legal. Escolha a hipótese na lista.');
    hipotese = h.nome;
  }
  const modelo = (a.documentoModelo ?? '').replace(/[\s.\-/]/g, '');
  if (modelo && (!/^\d+$/.test(modelo) || !o.existe(modelo))) throw invalido(`Documento modelo ${modelo} não encontrado (ou você não tem acesso a ele).`);

  const titulo = [tipo.nome, numero, nomeArvore].filter(Boolean).join(' ');
  const mudancas: MudancaAcao[] = [{ campo: 'Documento', antes: '', depois: titulo }];
  if (descricao) mudancas.push({ campo: 'Descrição', antes: '', depois: descricao });
  mudancas.push({ campo: 'Nível de acesso', antes: '', depois: NOME_NIVEL[a.nivel] });
  if (hipotese) mudancas.push({ campo: 'Hipótese legal', antes: '', depois: hipotese });
  if (modelo) mudancas.push({ campo: 'Texto inicial', antes: '', depois: `Cópia do documento ${modelo}` });
  return {
    mudancas,
    resumo: `Vai criar ${tipo.nome} no processo ${p.protocolo}.`,
    feito: `${tipo.nome} ${o.numero} criado no processo ${p.protocolo}.`,
    documento: {
      id: o.id,
      numero: o.numero,
      titulo,
      pasta: null,
      formato: 'interno',
      externo: false,
      nivel: a.nivel,
      assinado: false,
      assinaturas: [],
      cancelado: false,
      unidadeGeradora: UNIDADE_DEMO.sigla,
      linkConteudo: `#documento-${o.id}`,
    },
  };
}

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** HTML fictício do documento recém-criado (todo texto escapado; vai em quadro `sandbox` sem scripts). */
export function htmlDocumentoNovo(p: Pick<Processo, 'protocolo'>, d: DocumentoProcesso): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapar(d.titulo)}</title>
<style>body{font:14px/1.6 system-ui,sans-serif;color:#1d1d1f;background:#fff;max-width:720px;margin:32px auto;padding:0 32px}
.aviso{padding:12px;border:1px dashed #bbb;color:#555}</style></head><body>
<h1>${escapar(d.titulo)}</h1>
<p>Processo ${escapar(p.protocolo)} · Documento SEI nº ${escapar(d.numero)}</p>
<p class="aviso">Documento criado na demonstração, ainda sem texto e sem assinatura. No SEI real, o texto se escreve no editor do SEI.</p>
</body></html>`;
}
