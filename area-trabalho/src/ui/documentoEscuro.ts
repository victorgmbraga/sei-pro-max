/**
 * Tema escuro nos documentos HTML gerados no SEI (os do editor: ofícios, despachos, formulários), no leitor do painel.
 *
 * Como: o QUADRO inteiro recebe um filtro que inverte as luminâncias e devolve os matizes (`FILTRO_DOCUMENTO_ESCURO`,
 * no CSS do workspace). Assim o papel branco fica escuro e o texto preto fica claro, e o que o documento pinta com
 * estilo próprio (tabela com fundo cinza, texto em vermelho, bordas) continua distinguível, sem reescrever nenhuma
 * regra do documento. Imagens (brasão, QR code, carimbo da assinatura) não podem ficar invertidas: dentro do
 * documento entra UMA folha de estilo constante (`CSS_DOCUMENTO_ESCURO`) que as inverte de volta.
 *
 * Segurança: nada do documento é lido, copiado nem alterado além desse `<style>` com texto fixo (sem script, sem
 * dado). Só alcança o quadro da mesma origem do SEI (`allow-same-origin`, sem `allow-scripts`). Se a folha não pegar
 * (CSP de estilo do SEI, documento de outra origem), o documento fica como o SEI o entrega: claro, nunca com as
 * imagens invertidas (`aplicarDocumentoEscuro` devolve `false` e o quadro tira o filtro).
 */

/** Filtro do quadro: 0,9 para o papel virar cinza-escuro (#1a1a1a) e o texto preto, cinza-claro, não branco puro. */
export const FILTRO_DOCUMENTO_ESCURO = 'invert(0.9) hue-rotate(180deg)';

/** Marca a folha injetada (para não duplicar e para tirar ao voltar ao claro) e a propriedade que prova que pegou. */
export const ID_FOLHA_ESCURA = 'sei-pro-max-documento-escuro';
const PROVA = '--sei-pro-max-documento-escuro';

/**
 * Dentro do documento: imagens e mídia voltam às cores originais (o filtro do quadro × este = contraste de 80%, que
 * ainda as suaviza no escuro). `object`/`embed`: anexos embutidos. A propriedade `PROVA` só serve para conferir que a
 * folha foi aplicada (uma CSP de estilo a bloquearia em silêncio).
 */
export const CSS_DOCUMENTO_ESCURO = `:root{${PROVA}:1}img,video,canvas,object,embed{filter:invert(1) hue-rotate(180deg)!important}`;

/**
 * Documento da demonstração (`srcdoc`, sem a origem do workspace, não dá para alcançá-lo): a mesma folha vai junto do
 * HTML, no fim (antes do `<!doctype>` deixaria o documento em modo de compatibilidade).
 */
export const comFolhaEscura = (html: string): string => `${html}<style id="${ID_FOLHA_ESCURA}">${CSS_DOCUMENTO_ESCURO}</style>`;

/**
 * Põe (ou tira) a folha no documento do quadro. Devolve se o documento ficou como pedido: `false` quando não dá para
 * alcançá-lo (outra origem) ou quando a folha foi posta mas não pegou. Quem chama, nesse caso, desiste do escuro.
 */
export function aplicarDocumentoEscuro(doc: Document | null | undefined, escuro: boolean): boolean {
  if (!doc?.documentElement) return !escuro;
  const existente = doc.getElementById(ID_FOLHA_ESCURA);
  if (!escuro) {
    existente?.remove();
    return true;
  }
  if (!existente) {
    const folha = doc.createElement('style');
    folha.id = ID_FOLHA_ESCURA;
    folha.textContent = CSS_DOCUMENTO_ESCURO;
    (doc.head ?? doc.documentElement).appendChild(folha);
  }
  return folhaPegou(doc);
}

/** A folha pegou se a propriedade de prova aparece no estilo calculado. Sem `getComputedStyle` (testes), confia. */
function folhaPegou(doc: Document): boolean {
  const janela = doc.defaultView;
  if (!janela || typeof janela.getComputedStyle !== 'function') return true;
  try {
    return janela.getComputedStyle(doc.documentElement).getPropertyValue(PROVA).trim() === '1';
  } catch {
    return false;
  }
}
