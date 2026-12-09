/**
 * Incluir documento (Entrega 3 · B): a ação "Incluir documento" do painel sobre o `criarDocumento` do `sei-nucleo`.
 *
 * Prévia (`aplicar: false`): o núcleo abre a tela real "Escolher Tipo do Documento" (GET e, quando ela vem só com os
 * tipos mais usados, o POST de navegação que lista todos), confere o tipo e devolve "Vai criar …". Nenhum cadastro.
 * Gravação (`aplicar: true`): POST da escolha do tipo (abre o formulário de cadastro: navegação, nada é criado) e POST
 * do cadastro (cria o documento). O texto do documento continua no editor do SEI: aqui não se abre editor nenhum.
 *
 * O que se sabe de um erro na gravação (pelo `acompanharCadastro` do núcleo):
 * - antes do POST do cadastro, ou recusa de validação do SEI nele: nada foi criado (`marcarNadaGravado`);
 * - depois de o SEI confirmar o cadastro (só a releitura da árvore falhou): o documento existe, e o resultado é sucesso;
 * - no meio (sem resposta do POST): o documento PODE ter sido criado, e o erro manda conferir no SEI.
 */
import { criarDocumento, type NovoDocumento } from '../../../../sei-nucleo/src/dominio/documento';
import { NIVEIS, NOME_NIVEL, type OpcoesEscrita, type ResultadoEscrita } from '../../../../sei-nucleo/src/dominio/escrita';
import type { Sei } from '../../../../sei-nucleo/src/sei';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { LIMITE_DOCUMENTO, marcarNadaGravado, type IncluirDocumento, type MudancaAcao } from '../../dominio/acoes';

const invalido = (m: string) => new ErroSei('ARGUMENTO_INVALIDO', m);

/** Nº SEI do documento modelo: só dígitos (pontos e espaços digitados são tirados). Vazio: sem modelo. */
export function numeroDoModelo(texto: string | undefined): string {
  return (texto ?? '').replace(/[\s.\-/]/g, '');
}

/**
 * Validação ANTES de qualquer requisição: o que o contrato exige e o SEI recusaria de qualquer jeito.
 * `ARGUMENTO_INVALIDO` com o que corrigir.
 */
export function validarIncluirDocumento(a: IncluirDocumento): void {
  if (!a.tipoDocumento?.id || a.tipoDocumento.id === '-1') throw invalido('Escolha o tipo do documento na lista.');
  if ((a.descricao ?? '').length > LIMITE_DOCUMENTO.descricao) throw invalido(`A descrição passa de ${LIMITE_DOCUMENTO.descricao} caracteres.`);
  if ((a.nomeArvore ?? '').length > LIMITE_DOCUMENTO.nomeArvore) throw invalido(`O nome na árvore passa de ${LIMITE_DOCUMENTO.nomeArvore} caracteres.`);
  if ((a.numero ?? '').length > LIMITE_DOCUMENTO.numero) throw invalido(`O número passa de ${LIMITE_DOCUMENTO.numero} caracteres.`);
  if (a.nivel !== 'publico' && a.nivel !== 'restrito') throw invalido('Escolha o nível de acesso: público ou restrito.');
  if (a.nivel === 'restrito' && !a.hipotese?.id) throw invalido('Documento restrito exige hipótese legal: escolha a hipótese na lista.');
  const modelo = numeroDoModelo(a.documentoModelo);
  if (modelo && !/^\d{1,20}$/.test(modelo)) throw invalido('Documento modelo: informe o número SEI do documento (só algarismos).');
}

/** O que o painel mostra do documento novo: o que o núcleo devolve e, no fim, o que o usuário escolheu e o núcleo não lista. */
function mudancasExtras(a: IncluirDocumento): MudancaAcao[] {
  const m: MudancaAcao[] = [];
  if (a.nivel === 'restrito' && a.hipotese) m.push({ campo: 'Hipótese legal', antes: '', depois: a.hipotese.nome });
  const modelo = numeroDoModelo(a.documentoModelo);
  if (modelo) m.push({ campo: 'Texto inicial', antes: '', depois: `Cópia do documento ${modelo}` });
  return m;
}

/** O documento novo nas linhas da prévia, sem o núcleo (para o caso "criado, mas a árvore não foi relida"). */
function mudancasDe(a: IncluirDocumento): MudancaAcao[] {
  const nome = [a.tipoDocumento.nome, a.numero, a.nomeArvore].filter(Boolean).join(' ');
  return [
    { campo: 'Documento', antes: '', depois: nome },
    ...(a.descricao ? [{ campo: 'Descrição', antes: '', depois: a.descricao }] : []),
    { campo: 'Nível de acesso', antes: '', depois: NOME_NIVEL[NIVEIS[a.nivel] ?? ''] ?? a.nivel },
  ];
}

export async function incluirDocumentoNoSei(sei: Sei, referencia: string, a: IncluirDocumento, op: OpcoesEscrita): Promise<ResultadoEscrita> {
  validarIncluirDocumento(a);
  let fase: 'antes' | 'enviando' | 'enviado' = 'antes';
  const modelo = numeroDoModelo(a.documentoModelo);
  const novo: NovoDocumento = {
    // Id exato: id fora da lista da unidade é recusado pelo núcleo (o nome não salva).
    tipo: a.tipoDocumento.nome,
    tipoId: a.tipoDocumento.id,
    ...(a.descricao ? { descricao: a.descricao } : {}),
    ...(a.nomeArvore ? { nomeArvore: a.nomeArvore } : {}),
    ...(a.numero ? { numero: a.numero } : {}),
    nivel: a.nivel,
    // Pelo NOME: a lista vem da tela do processo e o formulário do documento tem a sua; o id só valeria se as duas
    // coincidissem, e o casamento do núcleo por trecho de nome aceitaria um id que aparece no meio de outro nome.
    ...(a.nivel === 'restrito' && a.hipotese ? { hipotese: a.hipotese.nome } : {}),
    ...(modelo ? { documentoModelo: modelo } : {}),
    // Na mesma tela da criação: o id escolhido precisa continuar com o mesmo nome (a lista pode ter mudado).
    conferirTipos: (tipos) => {
      const t = tipos.find((x) => x.id === a.tipoDocumento.id);
      if (!t) throw new ErroSei('SEI_ACAO_INDISPONIVEL', `O tipo “${a.tipoDocumento.nome}” não está disponível para esta unidade neste processo.`);
      if (normalizarTexto(t.nome) !== normalizarTexto(a.tipoDocumento.nome)) {
        throw new ErroSei('ARGUMENTO_INVALIDO', `A lista de tipos do SEI mudou (“${a.tipoDocumento.nome}” agora é “${t.nome}”). Escolha o tipo de novo.`);
      }
    },
    acompanharCadastro: (f) => {
      fase = f.fase;
    },
  };
  try {
    const r = await criarDocumento(sei, referencia, novo, op);
    const numero = typeof r.dados?.numero === 'string' ? r.dados.numero : '';
    const resumo = op.aplicar && !numero ? `${a.tipoDocumento.nome} criado no processo ${r.alvo}. O número aparece na árvore do processo.` : r.resumo;
    return { ...r, mudancas: [...r.mudancas, ...mudancasExtras(a)], resumo };
  } catch (e) {
    if (!op.aplicar) throw e;
    if (fase === 'antes') throw marcarNadaGravado(e);
    // Recusa de validação do SEI na resposta do cadastro: o SEI não criou (a tela voltou com a mensagem).
    if (fase === 'enviando' && e instanceof ErroSei && e.codigo === 'SEI_VALIDACAO') throw marcarNadaGravado(e);
    if (fase === 'enviado') {
      // O SEI confirmou o cadastro; só a releitura da árvore (para achar o número) falhou.
      return {
        alvo: referencia,
        mudancas: [...mudancasDe(a), ...mudancasExtras(a)],
        aplicado: true,
        resumo: `${a.tipoDocumento.nome} criado no processo ${referencia}. O número aparece na árvore do processo.`,
      };
    }
    throw e;
  }
}
