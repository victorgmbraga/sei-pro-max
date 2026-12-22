/**
 * Página inicial do SEI (a que abre sem nenhum item do menu selecionado). Ela não tem a lista da unidade; por isso o
 * SEI Pro Max segue dela para o Controle de Processos, pelo link do menu do próprio SEI, e abre lá.
 *
 * Endereços: a raiz (`…/sei` ou `…/sei/`) e `controlador.php?acao=principal`, para onde o "Fechar" das telas reais do
 * SEI 5.0.4 leva (`sei-nucleo/tests/fixtures/sei5/acompanhamento_listar.html`).
 */
export function naPaginaInicial(url: string): boolean {
  const u = new URL(url);
  const acao = u.searchParams.get('acao');
  if (acao !== null) return acao === 'principal' && u.pathname.endsWith('/controlador.php');
  return /\/sei\/?$/.test(u.pathname);
}

const CHAVE_IDA = 'sei_pro_max_ida_controle';
const INTERVALO_MS = 15_000;

/**
 * Autoriza (e registra) a ida automática ao Controle. Se o SEI devolver a pessoa à página inicial logo depois, a
 * segunda ida é recusada, para as duas telas não ficarem se chamando sem fim. Sem armazenamento não há como perceber
 * a volta, então não vai.
 */
export function podeIrAoControle(aba: () => Storage, agora = Date.now()): boolean {
  try {
    const s = aba();
    const passou = agora - Number(s.getItem(CHAVE_IDA) ?? 0);
    if (passou >= 0 && passou < INTERVALO_MS) return false;
    s.setItem(CHAVE_IDA, String(agora));
    return true;
  } catch {
    return false;
  }
}

/** O workspace abriu no Controle: a ida deu certo e a próxima, mesmo logo em seguida, é livre. */
export function chegouAoControle(aba: () => Storage): void {
  try {
    aba().removeItem(CHAVE_IDA);
  } catch {
    /* sem storage */
  }
}
