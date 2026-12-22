/** Barra do topo: marca, filtro da lista (tecla do filtro), busca global (a paleta, Ctrl+K), tema, interface original e usuário. */
import { useStore } from '../../estado/store';
import type { Tema } from '../../persistencia/preferencias';
import { BotaoIcone, Kbd } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { iniciais } from '../formato';
import { I } from '../icones';
import { useTeclas } from './Atalhos'; // Fase 2 · A

/** O primeiro clique sempre muda a aparência: a partir do automático, vai para o oposto do que o sistema usa. */
function proximoTema(t: Tema): Tema {
  const escuroNoSistema = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const ciclo: Tema[] = escuroNoSistema ? ['auto', 'claro', 'escuro'] : ['auto', 'escuro', 'claro'];
  return ciclo[(ciclo.indexOf(t) + 1) % ciclo.length]!;
}
const ICONE_TEMA = { auto: 'monitor', claro: 'sol', escuro: 'lua' } as const;
const ROTULO_TEMA: Record<Tema, string> = { auto: 'automático (sistema)', claro: 'claro', escuro: 'escuro' };

export function BarraTopo() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ busca: e.busca, tema: e.prefs.tema, carga: e.carga, contexto: e.contexto }));
  const teclas = useTeclas(); // Fase 2 · A
  const pct = s.carga.total ? Math.min(100, Math.round((s.carga.carregados / s.carga.total) * 100)) : 0;
  const usuario = s.contexto.usuario.nome || s.contexto.usuario.login || 'Usuário';
  return (
    <header class="sm-topo">
      <div class="sm-marca">
        {/* Mesmo desenho de icones/icone-32.svg (o ícone do pacote), com as cores do tema. */}
        <svg class="sm-logo" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="7" />
          <path d="M8.5 16.6 L16 9.1 L23.5 16.6" />
          <path class="atras" d="M8.5 23.6 L16 16.1 L23.5 23.6" />
        </svg>
        <span class="nome">SEI Pro Max</span>
        {s.contexto.demo && <span class="sm-selo acento demo">demonstração</span>}
      </div>
      <div class="sm-busca" role="search">
        <I n="filtro" t={15} />
        <label class="sm-so-leitor" for="sm-busca">
          Filtrar processos
        </label>
        <input
          id="sm-busca"
          type="search"
          autocomplete="off"
          spellcheck={false}
          placeholder="Filtrar processos (ex.: ofício resp:eu prazo:<7d)"
          value={s.busca}
          onInput={(e) => ws.definirBusca((e.currentTarget as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && s.busca) {
              e.preventDefault();
              ws.definirBusca('');
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              ((e.currentTarget as HTMLElement).getRootNode() as ShadowRoot).querySelector<HTMLElement>('.sm-lista')?.focus();
            }
          }}
        />
        {s.busca && <BotaoIcone class="limpar" icone="fechar" rotulo="Limpar filtro" pequeno onClick={() => ws.definirBusca('')} />}
        <span class="atalho" aria-hidden="true">
          <Kbd>{teclas.buscar}</Kbd>
        </span>
      </div>
      <div class="direita">
        {/* Fora da caixa de propósito: ela filtra a lista aberta; o Ctrl+K procura em tudo. */}
        <button
          type="button"
          class="sm-botao pequeno sm-busca-global"
          aria-keyshortcuts="Control+K"
          title="Busca global: processos, número no SEI, visões e comandos (Ctrl+K)"
          onClick={() => ws.abrirPaleta(true)}
        >
          <I n="busca" t={14} />
          <span class="texto">Busca global</span>
          <span class="teclas" aria-hidden="true">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
        <BotaoIcone
          icone={ICONE_TEMA[s.tema]}
          rotulo={`Tema ${ROTULO_TEMA[s.tema]} — alternar`}
          onClick={() => ws.mudarPrefs({ tema: proximoTema(s.tema) })}
        />
        <BotaoIcone icone="teclado" rotulo={`Atalhos de teclado (${teclas.ajuda})`} onClick={() => ws.abrirAjuda(true)} />
        <button type="button" class="sm-botao fantasma pequeno" title="Voltar à interface original do SEI (Alt+Shift+M)" onClick={() => ws.sairParaOriginal()}>
          <I n="voltar" t={14} />
          <span>Interface original</span>
        </button>
        <span class="sm-avatar" title={`${usuario}${s.contexto.unidade.sigla ? ` — ${s.contexto.unidade.sigla}` : ''}`} aria-label={`Usuário: ${usuario}`}>
          {iniciais(usuario)}
        </span>
      </div>
      {s.carga.estado === 'carregando' && (
        <div class={`sm-progresso${s.carga.total ? '' : ' indeterminado'}`} role="progressbar" aria-label="Carregando processos" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} />
        </div>
      )}
    </header>
  );
}
