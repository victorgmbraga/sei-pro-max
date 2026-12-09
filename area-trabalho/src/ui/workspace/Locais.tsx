/**
 * Fase 2 · B: interface das notas locais e dos favoritos.
 *
 * - `NotaLocalProcesso`: seção "Nota local (só neste navegador)" nos Detalhes do painel e na coluna de dados da tela
 *   cheia. Salvar é explícito (botão ou Ctrl+Enter); Esc descarta a edição. O rascunho não salvo fica só em memória,
 *   nesta página. Processo sigiloso não tem nota.
 * - `BotaoFavorito`: estrela do cabeçalho do processo (alterna, `aria-pressed`).
 * - `EstrelaFavorito` e `IndicadorNota`: sinais só de leitura na linha da lista (não são botões: o clique continua sendo
 *   da linha).
 * - `SecaoNotasLocais`: contagem e "Apagar todas as notas" (com confirmação) nas Configurações.
 * - `useComandosLocais`: entradas da paleta de comandos.
 *
 * Todo texto da nota passa pelo Preact (escapado); nada de HTML montado com ela.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import type { Processo } from '../../dominio/processos';
import { useStore } from '../../estado/store';
import { LIMITES_NOTAS, NOTAS_SEM_USUARIO } from '../../persistencia/notas';
import { Botao, BotaoIcone } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { numero } from '../formato';
import { I, type Icone } from '../icones';

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const quando = (ms: number) => {
  const d = new Date(ms);
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()} às ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
};

/** Começo da nota para dicas (`title`): uma linha, no máximo `max` caracteres. */
export function inicioDaNota(texto: string, max = 140): string {
  const uma = texto.replace(/\s+/g, ' ').trim();
  return uma.length > max ? `${uma.slice(0, max - 1)}…` : uma;
}

/**
 * Rascunhos ainda não salvos, por workspace e processo. SÓ em memória (somem ao sair da página): servem para a edição
 * sobreviver à troca entre painel e tela cheia, que remonta a seção, e à volta a um processo.
 */
const rascunhosPorWorkspace = new WeakMap<object, Map<string, string>>();
function rascunhosDe(ws: object): Map<string, string> {
  let m = rascunhosPorWorkspace.get(ws);
  if (!m) rascunhosPorWorkspace.set(ws, (m = new Map()));
  return m;
}

export function NotaLocalProcesso({ p }: { p: Processo }) {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ nota: e.notas.get(p.id), carregadas: e.notasCarregadas, disponivel: e.notasDisponiveis, focar: e.focarNota === p.id }));
  const rascunhos = rascunhosDe(ws);
  // `null`: sem edição (a área mostra a nota salva).
  const [rascunho, setRascunhoEstado] = useState<string | null>(() => rascunhos.get(p.id) ?? null);
  const setRascunho = (v: string | null) => {
    if (v === null) rascunhos.delete(p.id);
    else rascunhos.set(p.id, v);
    setRascunhoEstado(v);
  };
  const [salvando, setSalvando] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const salvo = s.nota?.texto ?? '';
  const valor = rascunho ?? salvo;
  const alterado = rascunho !== null && rascunho !== salvo;
  const excedido = valor.length > LIMITES_NOTAS.texto;

  // Outro processo no mesmo componente: mostra o rascunho dele. Durante o render (não num efeito, que roda depois da
  // pintura e poderia apagar o que já tivesse sido digitado logo depois de montar).
  const idAnterior = useRef(p.id);
  if (idAnterior.current !== p.id) {
    idAnterior.current = p.id;
    setRascunhoEstado(rascunhos.get(p.id) ?? null);
  }
  useEffect(() => {
    if (!s.focar) return;
    area.current?.focus();
    ws.notaFocada();
  }, [s.focar]);

  if (p.sigiloso) return null;
  if (!s.disponivel)
    return (
      <section class="sm-secao sm-nota-local" aria-labelledby={`${id}-t`}>
        <h3 id={`${id}-t`}>
          <I n="caneta" t={13} /> Nota local
        </h3>
        <p class="sm-fraco" style={{ margin: 0, fontSize: 'var(--sm-texto-sm)' }}>
          {NOTAS_SEM_USUARIO}
        </p>
      </section>
    );

  const salvar = async () => {
    if (!alterado || excedido || salvando) return;
    setSalvando(true);
    const ok = await ws.salvarNota(p.id, rascunho ?? '');
    setSalvando(false);
    if (ok) setRascunho(null);
  };
  const descartar = () => setRascunho(null);
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.stopPropagation();
      void salvar();
    } else if (e.key === 'Escape' && alterado) {
      // Esc descarta a edição (sem fechar o painel); sem edição, o Esc segue para o workspace.
      e.preventDefault();
      e.stopPropagation();
      descartar();
    }
  };

  return (
    <section class="sm-secao sm-nota-local" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>
        <I n="caneta" t={13} /> Nota local <span class="sm-nota-local-onde">(só neste navegador)</span>
      </h3>
      <textarea
        ref={area}
        id={`${id}-texto`}
        class="sm-entrada area"
        rows={3}
        maxLength={LIMITES_NOTAS.texto}
        value={valor}
        disabled={!s.carregadas || salvando}
        placeholder={s.carregadas ? 'Uma anotação pessoal sobre este processo. Não vai para o SEI.' : 'Carregando…'}
        aria-label="Nota local do processo (só neste navegador)"
        aria-describedby={`${id}-ajuda`}
        onInput={(e) => setRascunho((e.currentTarget as HTMLTextAreaElement).value)}
        onKeyDown={teclas}
      />
      <div class="sm-nota-local-rodape">
        <span id={`${id}-ajuda`} class="sm-fraco">
          {alterado ? 'Ctrl+Enter salva · Esc descarta' : s.nota ? (s.nota.atualizadoEm ? `Salva em ${quando(s.nota.atualizadoEm)}` : 'Salva') : 'Fica só neste navegador, para este SEI e usuário.'}
        </span>
        <span class={`sm-contador${excedido ? ' excedido' : ''}`} aria-live={valor.length > LIMITES_NOTAS.texto * 0.9 ? 'polite' : 'off'}>
          {numero(valor.length)}/{numero(LIMITES_NOTAS.texto)}
        </span>
      </div>
      <div class="sm-nota-local-acoes">
        <Botao pequeno variante="primario" icone="salvar" disabled={!alterado || excedido || salvando} onClick={() => void salvar()}>
          Salvar nota
        </Botao>
        {alterado && (
          <Botao pequeno variante="fantasma" onClick={descartar}>
            Descartar
          </Botao>
        )}
        {!alterado && s.nota && (
          <Botao pequeno variante="fantasma" icone="fechar" onClick={() => void ws.apagarNota(p.id)}>
            Apagar nota
          </Botao>
        )}
      </div>
    </section>
  );
}

export function BotaoFavorito({ p }: { p: Processo }) {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ fav: e.favoritos.has(p.id), ocupado: e.favoritando.has(p.id) }));
  if (!ws.podeFavoritar()) return null;
  return (
    <BotaoIcone
      icone="estrela"
      rotulo={s.fav ? 'Remover dos favoritos' : 'Favoritar'}
      pequeno
      class="sm-favorito"
      aria-pressed={s.fav}
      aria-busy={s.ocupado ? 'true' : undefined}
      disabled={s.ocupado}
      data-favorito=""
      onClick={() => void ws.alternarFavorito(p.id)}
    />
  );
}

/** Estrela de estado na linha (só leitura). */
export function EstrelaFavorito({ id }: { id: string }) {
  const ws = useWorkspace();
  const fav = useStore(ws.store, (e) => e.favoritos.has(id));
  if (!fav) return null;
  return (
    <span class="sm-estrela-linha" title="Favorito (SEI Pro)">
      <I n="estrela" t={12} rotulo="Favorito" />
    </span>
  );
}

/** Indicador de nota local na linha (só leitura), com o começo da nota na dica. */
export function IndicadorNota({ id }: { id: string }) {
  const ws = useWorkspace();
  const texto = useStore(ws.store, (e) => e.notas.get(id)?.texto);
  if (!texto) return null;
  return (
    <span class="sm-nota-linha" title={`Nota local: ${inicioDaNota(texto)}`}>
      <I n="caneta" t={13} rotulo="Tem nota local" />
    </span>
  );
}

export function SecaoNotasLocais() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ n: e.notas.size, carregadas: e.notasCarregadas, disponivel: e.notasDisponiveis }));
  const [confirmando, setConfirmando] = useState(false);
  const confirmar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmando) confirmar.current?.focus();
  }, [confirmando]);
  return (
    <section aria-labelledby="sm-cfg-notas">
      <h2 id="sm-cfg-notas">
        <I n="caneta" t={16} /> Notas locais
      </h2>
      <p class="ajuda">
        Notas pessoais por processo. Ficam só neste navegador, separadas por SEI e usuário; não vão para o SEI, para o diagnóstico nem para lugar nenhum. Limite de{' '}
        {numero(LIMITES_NOTAS.quantidade)} notas de até {numero(LIMITES_NOTAS.texto)} caracteres.
      </p>
      {!s.disponivel && <p class="ajuda">{NOTAS_SEM_USUARIO}</p>}
      <div class="sm-campo">
        <div class="textos">
          <span>Notas locais: {s.carregadas ? numero(s.n) : '…'}</span>
          <span>Para escrever: aba Detalhes do processo, ou “Nota local do processo” na paleta (Ctrl+K).</span>
        </div>
        {!confirmando && (
          <Botao icone="fechar" disabled={!s.n} onClick={() => setConfirmando(true)}>
            Apagar todas as notas
          </Botao>
        )}
      </div>
      {confirmando && (
        <div class="sm-alerta perigo" role="alertdialog" aria-labelledby="sm-cfg-notas-conf">
          <I n="alerta" t={16} />
          <div class="texto" id="sm-cfg-notas-conf">
            Apagar {s.n === 1 ? 'a nota local' : `as ${numero(s.n)} notas locais`} deste SEI e usuário? Não dá para desfazer.
          </div>
          <div class="acoes">
            <button
              ref={confirmar}
              type="button"
              class="sm-botao pequeno primario perigo"
              onClick={() => {
                setConfirmando(false);
                void ws.apagarTodasNotas();
              }}
            >
              Apagar todas
            </button>
            <Botao pequeno variante="fantasma" onClick={() => setConfirmando(false)}>
              Cancelar
            </Botao>
          </div>
        </div>
      )}
    </section>
  );
}

export interface ComandoLocal {
  id: string;
  grupo: string;
  rotulo: string;
  sub?: string;
  icone: Icone;
  chaves: string;
  executar(): void;
}

/** Entradas da paleta: nota e favorito do processo aberto; favoritar a seleção. */
export function useComandosLocais(fechar: () => void): { processo: ComandoLocal[]; outros: ComandoLocal[] } {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ aberto: e.aberto, porId: e.porId, favoritos: e.favoritos, selecao: e.selecao }));
  return useMemo(() => {
    const processo: ComandoLocal[] = [];
    const outros: ComandoLocal[] = [];
    const p = s.aberto ? s.porId.get(s.aberto) : undefined;
    if (p && !p.sigiloso) {
      processo.push({
        id: 'b:nota',
        grupo: 'Processo aberto',
        rotulo: 'Nota local do processo',
        sub: p.protocolo,
        icone: 'caneta',
        chaves: 'nota local anotacao pessoal lembrete processo aberto escrever',
        executar: () => {
          fechar();
          ws.editarNota(p.id);
        },
      });
    }
    if (p && ws.podeFavoritar()) {
      const fav = s.favoritos.has(p.id);
      processo.push({
        id: 'b:favorito',
        grupo: 'Processo aberto',
        rotulo: fav ? 'Remover dos favoritos' : 'Favoritar',
        sub: p.protocolo,
        icone: 'estrela',
        chaves: `${fav ? 'remover desfavoritar' : 'favoritar adicionar'} favoritos estrela processo aberto`,
        executar: () => {
          fechar();
          void ws.alternarFavorito(p.id, !fav);
        },
      });
    }
    if (s.selecao.size > 0 && ws.podeFavoritar()) {
      outros.push({
        id: 'b:favoritar-selecao',
        grupo: 'Ações',
        rotulo: 'Favoritar selecionados',
        sub: `${numero(s.selecao.size)} ${s.selecao.size === 1 ? 'processo' : 'processos'}`,
        icone: 'estrela',
        chaves: 'favoritar selecionados selecao favoritos estrela varios',
        executar: () => {
          fechar();
          void ws.favoritarVarios([...s.selecao]);
        },
      });
    }
    return { processo, outros };
  }, [s.aberto, s.porId, s.favoritos, s.selecao]);
}
