/**
 * Anexos que o navegador não mostra (planilha, vídeo, .zip). Nesses, a árvore do SEI deixa `Nos[n].src` vazio e põe o
 * link assinado só no texto do nó: `Nos[n].html = 'Clique <a href="controlador.php?acao=documento_download_anexo...">
 * aqui</a> para visualizar o conteúdo deste documento (5.29 Kb).'` (visto em `sei41/arvore_completa.html`). O
 * `sei-nucleo` lê o `src`; aqui sai o link desse texto, da mesma página já lida (nenhuma requisição a mais).
 */
import type { Arvore } from '../../../../sei-nucleo/src/dominio/arvore';
import { acaoDe, linksAssinados } from '../../../../sei-nucleo/src/links/links';
import { decodificarLatin1 } from '../../../../sei-nucleo/src/sessao/codificacao';
import { analisarHtml } from '../../../../sei-nucleo/src/sessao/dom';
import { ErroSei } from '../../../../sei-nucleo/src/sessao/erros';
import { verificarPagina } from '../../../../sei-nucleo/src/sessao/http';
import { lerArgumentos, lerString, texto } from '../../../../sei-nucleo/src/sessao/literais';

export interface AnexoDaArvore {
  link: string;
  /** Bytes, como o SEI informa (arredondado). */
  tamanho?: number;
}

/** "5.29 Kb" -> 5417. */
function tamanhoDe(html: string): number | undefined {
  const m = /\(([\d.,]+)\s*(bytes?|[KMG]b)\)/i.exec(html);
  if (!m) return undefined;
  const n = Number(m[1]!.replace(',', '.'));
  const escala = { K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m[2]![0]!.toUpperCase()] ?? 1;
  return Number.isFinite(n) ? Math.round(n * escala) : undefined;
}

/** id_documento -> anexo, para os nós cujo texto traz o link de download. */
export function anexosDaArvore(arv: Pick<Arvore, 'pagina'>): Map<string, AnexoDaArvore> {
  const { html } = arv.pagina;
  const ids = new Map<string, string>();
  for (const m of html.matchAll(/Nos\[(\d+)\]\s*=\s*new\s+infraArvoreNo\(/g)) {
    const [args] = lerArgumentos(html, m.index + m[0].length);
    if (args[0] === 'DOCUMENTO') ids.set(m[1]!, texto(args[1]));
  }
  const anexos = new Map<string, AnexoDaArvore>();
  for (const m of html.matchAll(/Nos\[(\d+)\]\.html\s*=\s*(['"])/g)) {
    const id = ids.get(m[1]!);
    if (!id) continue;
    const [valor] = lerString(html, m.index + m[0].length - 1);
    const link = linksAssinados(valor).find((l) => acaoDe(l) === 'documento_download_anexo');
    const tamanho = tamanhoDe(valor);
    if (link) anexos.set(id, { link, ...(tamanho === undefined ? {} : { tamanho }) });
  }
  return anexos;
}

/**
 * Os bytes do anexo: um GET do link que o SEI entregou (já validado por quem chama; `buscar` só fala com a origem do
 * SEI). Não usa `Http.baixar` do núcleo por dois motivos: ele só sabe o tamanho depois de baixar tudo (o SEI aceita
 * anexos de centenas de MB), e falha quando o nome do arquivo tem "%" ("Desconto 50%.xlsx").
 */
export async function baixarAnexoDoSei(buscar: typeof fetch, link: string, max: number, sinal?: AbortSignal): Promise<Uint8Array> {
  const grande = () => new ErroSei('SEI_ACAO_INDISPONIVEL', 'O arquivo é grande demais para abrir no painel. Baixe-o pelo SEI.');
  const r = await buscar(link, { credentials: 'same-origin', redirect: 'follow', ...(sinal ? { signal: sinal } : {}) });
  const html = /^text\/html\b/i.test(r.headers.get('content-type') ?? '');
  const recusar = async (erro: ErroSei): Promise<never> => {
    await r.body?.cancel().catch(() => {});
    throw erro;
  };
  if (Number(r.headers.get('content-length')) > max) return recusar(grande());
  const partes: Uint8Array[] = [];
  let total = 0;
  const leitor = r.body?.getReader();
  while (leitor) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await leitor.cancel().catch(() => {});
      throw grande();
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    bytes.set(p, i);
    i += p.length;
  }
  // Página no lugar do arquivo: login, exceção ou validação do SEI viram o erro de sempre.
  const pagina = html ? decodificarLatin1(bytes) : '';
  verificarPagina({ url: r.url || link, status: r.status, html: pagina, get doc() { return analisarHtml(pagina); } });
  if (html || !r.ok) throw new ErroSei('SEI_RESPOSTA_INESPERADA', 'O SEI não entregou o arquivo deste documento.');
  return bytes;
}
