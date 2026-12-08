/**
 * "Selecionar para PDF" na lista de documentos (aba Documentos do painel e árvore da tela cheia). Entrega 3 · A.
 *
 * - Abrir o modo e marcar não fazem requisição: os documentos são os da árvore já em memória.
 * - "Gerar PDF (N)" só por clique, com N ≥ 1; durante a geração, indicador e "Cancelar".
 * - "Baixar PDF": `<a download>` com o link que o SEI entregou (mesma origem: o Chromium respeita `download` e o
 *   nome proposto; se o SEI mandar outro nome no `Content-Disposition`, vale o do SEI). "Abrir em nova aba": o mesmo
 *   link, para o leitor de PDF do navegador. Nenhum dos dois é pedido antes do clique do usuário.
 * - O que ficou de fora é listado com os títulos que a árvore já trouxe.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { DocumentoProcesso } from '../../dominio/detalhe';
import { idsNaOrdem, nomeDoArquivoPdf, podeIrParaPdf } from '../../dominio/pdf';
import type { Processo } from '../../dominio/processos';
import { useStore } from '../../estado/store';
import { Alerta, Botao, BotaoIcone, Carregando } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { plural } from '../formato';
import { I } from '../icones';

/** O modo de seleção para PDF está aberto neste processo? E o que está marcado. */
export function useSelecaoPdf(idProcesso: string): { ativo: boolean; marcados: ReadonlySet<string>; gerando: boolean } {
  const ws = useWorkspace();
  return useStore(ws.pdf.store, (e) => ({ ativo: e.idProcesso === idProcesso, marcados: e.marcados, gerando: e.fase === 'gerando' }));
}

/** Item da lista no modo de seleção: caixa de marcação com o mesmo conteúdo do item normal. */
export function ItemMarcavelPdf({ d, classe, marcado, gerando, children }: { d: DocumentoProcesso; classe: string; marcado: boolean; gerando: boolean; children: ComponentChildren }) {
  const ws = useWorkspace();
  const pode = podeIrParaPdf(d);
  return (
    <label class={`${classe} sm-doc-marcavel${pode ? '' : ' fora'}`} data-doc={d.id} title={pode ? undefined : d.cancelado ? 'Cancelado: não entra no PDF' : 'Sigiloso: não entra no PDF'}>
      <input type="checkbox" class="sm-marca-pdf" checked={marcado && pode} disabled={!pode || gerando} onChange={() => ws.pdf.alternar(d.id)} />
      {children}
    </label>
  );
}

export function BarraPdf({ p, docs }: { p: Processo; docs: DocumentoProcesso[] }) {
  const ws = useWorkspace();
  const ctl = ws.pdf;
  const s = useStore(ctl.store, (e) => e);
  const regiao = useRef<HTMLDivElement>(null);
  const ativo = s.idProcesso === p.id;
  const detalhe = useStore(ws.store, (e) => e.detalhes[p.id]?.dados);

  const focar = (sel: string) => {
    const el = regiao.current;
    if (!el) return;
    const dono = el.getRootNode() as ShadowRoot | Document;
    const atual = dono.activeElement as HTMLElement | null;
    // Só move o foco se ele estava na barra (ou se perdeu com o botão desabilitado): nunca o rouba de outro lugar.
    if (atual && atual !== el.ownerDocument.body && !el.contains(atual)) return;
    el.querySelector<HTMLElement>(sel)?.focus();
  };

  // Paleta ou botão: leva o foco à barra ao abrir o modo.
  useEffect(() => {
    if (ativo) regiao.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [ativo, s.pedidoFoco]);
  // O botão "Gerar" fica desabilitado durante a geração: o foco segue para o que faz sentido em cada fase.
  useEffect(() => {
    if (!ativo) return;
    if (s.fase === 'gerando') focar('[data-pdf-cancelar]');
    else if (s.fase === 'pronto') focar('[data-pdf-baixar]');
    else focar('[data-pdf-gerar]');
  }, [s.fase]);

  if (!ctl.disponivel(p, detalhe) || !docs.length) return null;
  if (!ativo) {
    return (
      <div class="sm-docs-barra">
        <Botao pequeno variante="fantasma" icone="arquivo" data-pdf-abrir="" title="Escolher documentos e gerar um PDF pelo SEI" onClick={() => ctl.abrir(p.id)}>
          Selecionar para PDF
        </Botao>
      </div>
    );
  }

  const oferecidos = docs.filter(podeIrParaPdf);
  const ids = idsNaOrdem(docs, s.marcados);
  const n = ids.length;
  const gerando = s.fase === 'gerando';
  const r = s.fase === 'pronto' ? s.resultado : undefined;
  const porId = new Map(docs.map((d) => [d.id, d]));
  const fora = r ? r.foraDoPdf.map((id) => porId.get(id)) : [];
  return (
    <div ref={regiao} class="sm-pdf" role="region" aria-label="Gerar PDF do processo">
      <div class="sm-docs-barra">
        <span class="sm-pdf-conta" aria-live="polite">
          {n} de {oferecidos.length}
        </span>
        <Botao pequeno variante="fantasma" disabled={gerando || n === oferecidos.length} onClick={() => ctl.marcar(oferecidos.map((d) => d.id))}>
          Todos
        </Botao>
        <Botao pequeno variante="fantasma" disabled={gerando || n === 0} onClick={() => ctl.limpar()}>
          Nenhum
        </Botao>
        <span class="sm-espaco" />
        <Botao
          pequeno
          variante="primario"
          icone="arquivo"
          data-pdf-gerar=""
          disabled={gerando || n === 0}
          title={n === 0 ? 'Marque ao menos um documento' : 'Gera o PDF no SEI (não altera o processo)'}
          onClick={() => void ctl.gerar(p, ids)}
        >
          {`Gerar PDF (${n})`}
        </Botao>
        <BotaoIcone icone="fechar" rotulo={gerando ? 'Cancelar e sair da seleção para PDF' : 'Sair da seleção para PDF'} pequeno
          onClick={(e) => {
            // O botão some com a barra: o foco volta a "Selecionar para PDF", para o teclado continuar no workspace.
            const dono = (e.currentTarget as HTMLElement).getRootNode() as ShadowRoot | Document;
            const lista = regiao.current?.parentElement ?? null;
            ctl.fechar();
            requestAnimationFrame(() => (lista ?? dono).querySelector<HTMLElement>('[data-pdf-abrir]')?.focus());
          }}
        />
      </div>
      {gerando && (
        <div class="sm-pdf-estado">
          <Carregando texto="Gerando o PDF no SEI…" t={14} />
          <Botao pequeno data-pdf-cancelar="" onClick={() => ctl.cancelar()}>
            Cancelar
          </Botao>
        </div>
      )}
      {s.fase === 'escolher' && s.aviso && (
        <p class="sm-pdf-estado sm-fraco" role="status">
          {s.aviso}
        </p>
      )}
      {s.fase === 'erro' && s.erro && (
        <div class="sm-pdf-estado">
          <Alerta tom="perigo">{s.erro}</Alerta>
        </div>
      )}
      {r && (
        <div class="sm-pdf-estado">
          <Alerta
            tom="ok"
            acoes={
              <>
                <a class="sm-botao primario pequeno" data-pdf-baixar="" href={r.link} download={nomeDoArquivoPdf(r.nome, p.protocolo)}>
                  <I n="baixar" t={14} /> Baixar PDF
                </a>
                <a class="sm-botao pequeno" href={r.link} target="_blank" rel="noopener noreferrer" title="Abre o PDF no leitor do navegador, em outra aba">
                  <I n="externo" t={14} /> Abrir em nova aba
                </a>
              </>
            }
          >
            <strong>PDF pronto</strong>: {plural(r.incluidos, 'documento', 'documentos')}.
            {fora.length > 0 && (
              <div class="sm-pdf-fora">
                {fora.length === 1 ? '1 documento ficou de fora' : `${fora.length} documentos ficaram de fora`} (sem PDF, cancelados ou sem acesso):
                <ul>
                  {fora.map((d, i) => (
                    <li key={d?.id ?? i}>{d ? `${d.titulo} (${d.numero})` : 'Documento que não está mais na árvore'}</li>
                  ))}
                </ul>
              </div>
            )}
          </Alerta>
        </div>
      )}
    </div>
  );
}
