/** Componentes básicos do design system do SEI Pro Max. Só tokens (ver estilos/tokens.css). */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ehTeclaDaPaleta } from '../../dominio/atalhos';
import { numero, plural } from '../formato';
import { I, type Icone } from '../icones';
import { animarSaida } from '../movimento';

type BotaoProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
  icone?: Icone;
  variante?: 'padrao' | 'primario' | 'fantasma';
  pequeno?: boolean;
  children?: ComponentChildren;
};

export function Botao({ icone, variante = 'padrao', pequeno, children, class: classe, ...resto }: BotaoProps) {
  const cls = ['sm-botao', variante !== 'padrao' ? variante : '', pequeno ? 'pequeno' : '', typeof classe === 'string' ? classe : ''].filter(Boolean).join(' ');
  return (
    <button type="button" class={cls} {...resto}>
      {icone && <I n={icone} t={pequeno ? 14 : 15} />}
      {children}
    </button>
  );
}

type AbrirNoSeiProps = { link: string; pequeno?: boolean; primario?: boolean; icone?: Icone; oque?: string; children?: ComponentChildren };

/**
 * Uma tela da interface original (`oque`: "o processo", "o bloco"…), sempre em outra aba do navegador: o workspace
 * continua como está. `link`: o que o SEI entregou.
 */
export function AbrirNoSei({ link, pequeno, primario, icone = 'externo', oque = 'o processo', children = 'Abrir no SEI' }: AbrirNoSeiProps) {
  return (
    <a
      class={`sm-botao${primario ? ' primario' : ''}${pequeno ? ' pequeno' : ''}`}
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title={`Abre ${oque} na interface original do SEI, em outra aba do navegador`}
    >
      <I n={icone} t={pequeno ? 14 : 15} />
      {children}
    </a>
  );
}

type BotaoIconeProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & { icone: Icone; rotulo: string; pequeno?: boolean; t?: number };

/** Botão só com ícone: o rótulo vira `aria-label` e dica (`title`). */
export function BotaoIcone({ icone, rotulo, pequeno, t, class: classe, ...resto }: BotaoIconeProps) {
  return (
    <button type="button" class={`sm-botao-icone${pequeno ? ' pequeno' : ''}${typeof classe === 'string' ? ` ${classe}` : ''}`} aria-label={rotulo} title={rotulo} {...resto}>
      <I n={icone} t={t ?? (pequeno ? 14 : 16)} />
    </button>
  );
}

export function Kbd({ children }: { children: ComponentChildren }) {
  return <kbd class="sm-kbd">{children}</kbd>;
}

export function Selo({ tom, icone, children, dica }: { tom?: 'perigo' | 'aviso' | 'ok' | 'info' | 'acento'; icone?: Icone; children: ComponentChildren; dica?: string }) {
  return (
    <span class={`sm-selo${tom ? ` ${tom}` : ''}`} title={dica}>
      {icone && <I n={icone} t={11} />}
      <span class="sm-trunca">{children}</span>
    </span>
  );
}

/** Cor do marcador do SEI (nome do SVG) para a variável de token; desconhecida cai no cinza. */
const CORES_CONHECIDAS = new Set([
  'amarelo', 'amarelo_claro', 'azul', 'azul_claro', 'azul_marinho', 'branco', 'cinza', 'cinza_escuro', 'laranja', 'marrom',
  'preto', 'rosa', 'roxo', 'verde', 'verde_claro', 'vermelho', 'ciano',
]);
export const corDoMarcador = (cor: string): string => (CORES_CONHECIDAS.has(cor) ? `var(--sm-mc-${cor})` : 'var(--sm-texto-fraco)');

export function Marcador({ nome, cor, dica }: { nome: string; cor: string; dica?: string }) {
  return (
    <span class="sm-marcador" title={dica ?? nome}>
      <i style={{ '--cor': corDoMarcador(cor) } as JSX.CSSProperties} />
      <span class="sm-trunca">{nome}</span>
    </span>
  );
}

export function Esqueleto({ largura = '100%', altura = 12, estilo }: { largura?: string | number; altura?: number; estilo?: JSX.CSSProperties }) {
  return <span class="sm-esqueleto" style={{ width: largura, height: altura, ...estilo }} aria-hidden="true" />;
}

export function Carregando({ texto = 'Carregando…', t = 16 }: { texto?: string; t?: number }) {
  return (
    <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <I n="carregando" t={t} classe="sm-gira" />
      <span>{texto}</span>
    </span>
  );
}

export function Vazio({ icone, titulo, children, acoes }: { icone: Icone; titulo: string; children?: ComponentChildren; acoes?: ComponentChildren }) {
  return (
    <div class="sm-vazio">
      <I n={icone} t={28} />
      <strong>{titulo}</strong>
      {children && <p>{children}</p>}
      {acoes && <div class="acoes">{acoes}</div>}
    </div>
  );
}

export function Alerta({ tom = 'info', icone, children, acoes }: { tom?: 'info' | 'perigo' | 'aviso' | 'ok' | 'neutro'; icone?: Icone; children: ComponentChildren; acoes?: ComponentChildren }) {
  return (
    <div class={`sm-alerta ${tom}`} role={tom === 'perigo' ? 'alert' : 'status'}>
      <I n={icone ?? (tom === 'perigo' ? 'alerta' : tom === 'ok' ? 'ok' : 'info')} t={16} />
      <div class="texto">{children}</div>
      {acoes && <div class="acoes">{acoes}</div>}
    </div>
  );
}

/** Avisos de carga progressiva e lista parcial das telas paginadas do SEI (acompanhamento e blocos). */
export function AvisoPaginacao({
  lendo,
  parcial,
  lidos = 0,
  total = 0,
  motivo,
  textoLendo,
  singular,
  pluralRotulo,
  aoReler,
  verTodos,
  estilo,
}: {
  lendo: boolean;
  parcial: boolean;
  lidos?: number;
  total?: number;
  motivo?: 'falha' | 'limite';
  textoLendo: string;
  singular: string;
  pluralRotulo: string;
  aoReler: () => void;
  /** O link para a lista na tela do SEI. */
  verTodos: ComponentChildren;
  estilo?: JSX.CSSProperties;
}) {
  if (!lendo && !parcial) return null;
  const porque =
    motivo === 'falha'
      ? 'A leitura de uma das páginas falhou.'
      : motivo === 'limite'
        ? 'Listas tão longas não são lidas inteiras aqui.'
        : 'A lista mudou no SEI durante a leitura.';
  const conteudo = lendo ? (
    <Alerta tom="info">
      {textoLendo} ({numero(lidos)} de {numero(total)}).
    </Alerta>
  ) : (
    <Alerta
      tom="aviso"
      acoes={
        <>
          {motivo !== 'limite' && (
            <Botao pequeno icone="recarregar" onClick={aoReler}>
              Ler de novo
            </Botao>
          )}
          {verTodos}
        </>
      }
    >
      O SEI informa {plural(total, singular, pluralRotulo)}; aqui estão {numero(lidos)}. {porque}
    </Alerta>
  );
  return estilo ? <div style={estilo}>{conteudo}</div> : conteudo;
}

/** Dentro de um menu, aviso ou véu de diálogo: ao ser retirado da tela, o elemento some com transição. */
export function Saida() {
  const marca = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const dono = marca.current?.parentElement ?? null;
    return () => animarSaida(dono); // roda antes de o Preact tirar o elemento
  }, []);
  return <span hidden ref={marca} />;
}

/**
 * `<select>` nativo com a lista no tema (`estilos/movimento.css`). Com a lista aberta, o foco fica numa `<option>`: as
 * teclas param aqui, senão Esc fecharia o diálogo em volta e as letras disparariam os atalhos.
 */
export function Selecao({ class: classe, children, ...resto }: JSX.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      class={`sm-entrada${typeof classe === 'string' ? ` ${classe}` : ''}`}
      {...resto}
      onKeyDown={(e) => {
        if ((e.target as Element).tagName === 'OPTION' && !ehTeclaDaPaleta(e)) e.stopPropagation();
      }}
    >
      {children}
    </select>
  );
}

/** Mecânica compartilhada dos menus suspensos no Shadow DOM: clique fora, foco inicial e navegação por teclado. */
export function useMenuSuspenso({
  aberto,
  aoFechar,
  pronto = aberto,
  seletorItens = '[role^="menuitem"]',
  seletorInicial,
}: {
  aberto: boolean;
  aoFechar: () => void;
  pronto?: boolean;
  seletorItens?: string;
  seletorInicial?: string;
}) {
  const ancora = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => {
      if (!e.composedPath().includes(ancora.current!)) aoFecharRef.current();
    };
    const raiz = ancora.current?.getRootNode() as Document | ShadowRoot;
    raiz.addEventListener('mousedown', fora as EventListener, true);
    return () => raiz.removeEventListener('mousedown', fora as EventListener, true);
  }, [aberto]);
  useEffect(() => {
    if (!pronto) return;
    const primeiro =
      (seletorInicial ? lista.current?.querySelector<HTMLElement>(seletorInicial) : null) ??
      lista.current?.querySelector<HTMLElement>(seletorItens);
    primeiro?.focus();
  }, [pronto]);
  const fechar = () => {
    aoFecharRef.current();
    botao.current?.focus();
  };
  const teclas = (e: KeyboardEvent) => {
    const itens = [...(lista.current?.querySelectorAll<HTMLElement>(seletorItens) ?? [])];
    const i = itens.indexOf(e.target as HTMLElement);
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowDown') itens[(i + 1) % itens.length]?.focus();
    else if (e.key === 'ArrowUp') itens[(i - 1 + itens.length) % itens.length]?.focus();
    else if (e.key === 'Home') itens[0]?.focus();
    else if (e.key === 'End') itens[itens.length - 1]?.focus();
    else if (e.key === 'Tab') return aoFecharRef.current();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return { ancora, botao, lista, fechar, teclas };
}

export interface OpcaoMenu<T extends string> {
  valor: T;
  rotulo: string;
  icone?: Icone;
  n?: number;
}

/**
 * Menu suspenso acessível (botão + lista de opções). Fecha com Esc, clique fora ou escolha; setas navegam entre as
 * opções e o foco volta ao botão ao fechar.
 */
export function MenuEscolha<T extends string>({
  rotulo,
  icone,
  valor,
  opcoes,
  aoEscolher,
  titulo,
  esquerda,
  multiplo,
  marcados,
}: {
  rotulo: string;
  icone?: Icone;
  valor?: T;
  opcoes: ReadonlyArray<OpcaoMenu<T>>;
  aoEscolher: (v: T) => void;
  titulo?: string;
  esquerda?: boolean;
  multiplo?: boolean;
  marcados?: ReadonlySet<string>;
}) {
  const [aberto, setAberto] = useState(false);
  const { ancora, botao, lista, fechar, teclas } = useMenuSuspenso({
    aberto,
    aoFechar: () => setAberto(false),
    seletorInicial: '[aria-checked="true"]',
  });
  return (
    <div class="sm-menu-ancora" ref={ancora}>
      <button type="button" ref={botao} class="sm-botao pequeno fantasma" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        {icone && <I n={icone} t={14} />}
        {rotulo}
        <I n="baixo" t={12} />
      </button>
      {aberto && (
        <div class={`sm-menu${esquerda ? ' esquerda' : ''}`} role="menu" aria-label={titulo ?? rotulo} ref={lista} onKeyDown={teclas}>
          <Saida />
          {titulo && <div class="titulo">{titulo}</div>}
          {opcoes.map((o) => {
            const marcado = multiplo ? !!marcados?.has(o.valor) : o.valor === valor;
            return (
              <button
                type="button"
                key={o.valor}
                role={multiplo ? 'menuitemcheckbox' : 'menuitemradio'}
                aria-checked={marcado}
                onClick={() => {
                  aoEscolher(o.valor);
                  if (!multiplo) fechar();
                }}
              >
                <span class="marca">{marcado && <I n="ok" t={14} />}</span>
                {o.icone && <I n={o.icone} t={14} />}
                <span class="sm-trunca">{o.rotulo}</span>
                {o.n !== undefined && <span class="n">{o.n}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Divisor arrastável entre colunas (mouse e teclado: setas ajustam 16 px; Home/End vão aos limites). */
export function Divisor({
  rotulo,
  valor,
  min,
  max,
  sentido,
  aoMudar,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  /** 1: arrastar para a direita aumenta (navegação); -1: diminui (painel à direita). */
  sentido: 1 | -1;
  aoMudar: (v: number) => void;
}) {
  const [arrastando, setArrastando] = useState(false);
  const limitar = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
  const iniciar = (e: PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const v0 = valor;
    const alvo = e.currentTarget as HTMLElement;
    alvo.setPointerCapture(e.pointerId);
    setArrastando(true);
    const mover = (ev: PointerEvent) => aoMudar(limitar(v0 + sentido * (ev.clientX - x0)));
    const soltar = () => {
      setArrastando(false);
      alvo.removeEventListener('pointermove', mover);
      alvo.removeEventListener('pointerup', soltar);
      alvo.removeEventListener('pointercancel', soltar);
    };
    alvo.addEventListener('pointermove', mover);
    alvo.addEventListener('pointerup', soltar);
    alvo.addEventListener('pointercancel', soltar);
  };
  const teclas = (e: KeyboardEvent) => {
    const passo = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft') aoMudar(limitar(valor - sentido * passo));
    else if (e.key === 'ArrowRight') aoMudar(limitar(valor + sentido * passo));
    else if (e.key === 'Home') aoMudar(min);
    else if (e.key === 'End') aoMudar(max);
    else return;
    e.preventDefault();
  };
  return (
    <div
      class="sm-divisor"
      role="separator"
      aria-orientation="vertical"
      aria-label={rotulo}
      aria-valuenow={valor}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      data-arrastando={arrastando ? '' : undefined}
      onPointerDown={iniciar}
      onKeyDown={teclas}
    />
  );
}
