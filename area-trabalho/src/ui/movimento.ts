/**
 * Movimento e dicas da interface, por delegação na raiz do workspace: vale também para o que o Preact criar depois.
 *
 * - Ícones de botões se mexem ao passar o mouse ou receber foco pelo teclado, cada um a seu modo.
 * - O indicador da aba, do modo de exibição e da navegação desliza do item antigo para o novo.
 * - As dicas (`title`) aparecem num balão do tema, no lugar do balão do sistema.
 * - Menus, diálogos e avisos saem com transição (`animarSaida`): o Preact tira o elemento na hora, e uma cópia inerte
 *   some no lugar dele. Painel e leitor ficam de fora: copiar um quadro pediria o documento ao SEI outra vez.
 *
 * Só aparência: nada aqui muda estado, foco ou conteúdo. Com `prefers-reduced-motion`, nada se move (as dicas ficam).
 */
export const semMovimento = (): boolean => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export const CURVA = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

export function animar(el: Element | null | undefined, quadros: Keyframe[], opcoes: KeyframeAnimationOptions): Animation | undefined {
  if (!el || typeof el.animate !== 'function' || semMovimento()) return undefined;
  return el.animate(quadros, { easing: CURVA, ...opcoes });
}

// ---------- Ícones ----------

const passos = (...t: string[]): Keyframe[] => t.map((transform) => ({ transform }));
const PULSO = passos('scale(1)', 'scale(0.88)', 'scale(1.08)', 'scale(1)');
const GIRO = passos('rotate(0deg)', 'rotate(360deg)');
const BALANCO = passos('rotate(0deg)', 'rotate(-12deg)', 'rotate(9deg)', 'rotate(0deg)');
const desloca = (x: number, y: number) => passos('translate(0, 0)', `translate(${x}px, ${y}px)`, 'translate(0, 0)');

const MOVIMENTOS: Readonly<Record<string, Keyframe[]>> = {
  recarregar: GIRO,
  sol: passos('rotate(0deg)', 'rotate(45deg)'),
  lua: BALANCO,
  estrela: passos('scale(1) rotate(0deg)', 'scale(1.18) rotate(-14deg)', 'scale(1) rotate(0deg)'),
  engrenagem: passos('rotate(0deg)', 'rotate(60deg)'),
  etiqueta: BALANCO,
  caneta: BALANCO,
  busca: passos('translate(0, 0)', 'translate(-2px, -1px)', 'translate(1px, 1px)', 'translate(0, 0)'),
  fechar: passos('rotate(0deg)', 'rotate(90deg)'),
  baixar: desloca(0, 2.5),
  baixo: desloca(0, 2),
  cima: desloca(0, -2),
  direita: desloca(2, 0),
  voltar: desloca(-2.5, 0),
  externo: desloca(1.5, -1.5),
  enviados: desloca(2, -2),
  maximizar: passos('scale(1)', 'scale(1.16)', 'scale(1)'),
  minimizar: passos('scale(1)', 'scale(0.84)', 'scale(1)'),
};

const BOTAO = 'button, a.sm-botao, a.sm-botao-icone';
const correndo = new WeakMap<Element, Animation>();

function moverIcones(botao: Element) {
  for (const icone of botao.querySelectorAll(':scope > .sm-icone')) {
    // A seta de menu aberto e a do grupo já giram por CSS; mover por cima desfaria o giro.
    if (icone.matches('.sm-gira') || (botao.hasAttribute('aria-expanded') && icone.matches('[data-icone="baixo"], [data-icone="direita"]'))) continue;
    if (correndo.get(icone)?.playState === 'running') continue;
    const nome = icone.getAttribute('data-icone') ?? '';
    const a = animar(icone, MOVIMENTOS[nome] ?? PULSO, { duration: nome === 'recarregar' ? 600 : 420, easing: 'ease-in-out' });
    if (a) correndo.set(icone, a);
  }
}

// ---------- Indicador que desliza ----------

/** Grupo de itens -> pseudo-elemento que marca o atual. */
const INDICADORES: ReadonlyArray<{ item: string; grupo: string; pseudo: string; eixo: 'x' | 'y' }> = [
  { item: '.sm-aba', grupo: '.sm-abas', pseudo: '::after', eixo: 'x' },
  { item: '.sm-segmentado > button', grupo: '.sm-segmentado', pseudo: '::before', eixo: 'x' },
  { item: '.sm-nav-item', grupo: '.sm-nav', pseudo: '::before', eixo: 'y' },
];
const ehAtual = (el: Element) => ['aria-selected', 'aria-pressed', 'aria-checked'].some((a) => el.getAttribute(a) === 'true') || el.getAttribute('aria-current') === 'page';

function aoMudarAtual(registros: MutationRecord[]) {
  const alvos = new Set(registros.map((r) => r.target as Element));
  for (const novo of alvos) {
    if (!novo.isConnected || !ehAtual(novo)) continue;
    if (novo.matches('.sm-favorito')) {
      animar(novo.querySelector('.sm-icone'), passos('scale(0.6)', 'scale(1.35) rotate(-12deg)', 'scale(1)'), { duration: 380 });
      continue;
    }
    const tipo = INDICADORES.find((i) => novo.matches(i.item));
    const grupo = tipo && novo.closest(tipo.grupo);
    if (!tipo || !grupo) continue;
    const antigo = [...alvos].find((a) => a !== novo && a.matches(tipo.item) && a.closest(tipo.grupo) === grupo && !ehAtual(a));
    if (antigo) {
      const [de, para] = [antigo.getBoundingClientRect(), novo.getBoundingClientRect()];
      if (para.width)
        animar(
          novo,
          tipo.eixo === 'x'
            ? [{ transformOrigin: '0 50%', transform: `translateX(${de.left - para.left}px) scaleX(${de.width / para.width})` }, { transformOrigin: '0 50%', transform: 'none' }]
            : [{ transform: `translateY(${de.top - para.top}px)` }, { transform: 'none' }],
          { duration: 220, pseudoElement: tipo.pseudo },
        );
    }
    if (tipo.item === '.sm-aba') {
      const painel = (novo.getRootNode() as ShadowRoot).getElementById(novo.getAttribute('aria-controls') ?? '');
      animar(painel, [{ opacity: 0.2, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 180 });
    }
  }
}

// ---------- Saída ----------

/** Cópia inerte de `el` que some no lugar dele. Chamar enquanto `el` ainda está na tela. */
export function animarSaida(el: Element | null) {
  const camada = (el?.getRootNode() as ShadowRoot | undefined)?.querySelector?.('.sm-camada');
  if (!el || !camada || semMovimento() || el.querySelector('iframe')) return;
  const copia = el.cloneNode(true) as HTMLElement;
  // Sem id, papel nem nome: não confunde rótulos, grupos de rádio nem leitores de tela.
  for (const x of [copia, ...copia.querySelectorAll('*')]) for (const a of ['id', 'role', 'name', 'for', 'title', 'aria-label']) x.removeAttribute(a);
  const veu = el.matches('.sm-veu');
  if (!veu) {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    Object.assign(copia.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, right: 'auto', bottom: 'auto', width: `${r.width}px`, height: `${r.height}px`, maxWidth: 'none', margin: '0' });
  }
  copia.classList.add('saindo');
  copia.inert = true;
  camada.append(copia);
  copia.scrollTop = el.scrollTop;
  const fim = { duration: 130, easing: 'ease-in', fill: 'forwards' } as const;
  const some = animar(copia, veu ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: el.matches('.sm-aviso') ? 'translateY(8px)' : 'translateY(-4px)' }], fim);
  if (veu) animar(copia.lastElementChild, [{ transform: 'none' }, { transform: 'translateY(-6px) scale(0.985)' }], fim);
  if (some) some.onfinish = some.oncancel = () => copia.remove();
  else copia.remove();
}

// ---------- Dicas ----------

const ESPERA_DICA_MS = 350;

function instalarDicas(raiz: HTMLElement, camada: HTMLElement, sinal: AbortSignal) {
  let alvo: HTMLElement | null = null;
  let texto = '';
  let balao: HTMLElement | null = null;
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const esconder = () => {
    clearTimeout(relogio);
    balao?.remove();
    balao = null;
  };
  const largar = () => {
    esconder();
    // Devolve o `title` só se o componente não tiver posto outro nesse meio-tempo.
    if (alvo && texto && !alvo.hasAttribute('title')) alvo.setAttribute('title', texto);
    alvo = null;
    texto = '';
  };
  const mostrar = () => {
    const t = alvo?.getAttribute('title');
    if (!alvo?.isConnected || !t) return;
    texto = t;
    alvo.removeAttribute('title'); // senão o navegador mostraria também o balão dele
    balao = raiz.ownerDocument.createElement('div');
    balao.className = 'sm-dica';
    balao.dataset.texto = t;
    camada.append(balao);
    const [a, b] = [alvo.getBoundingClientRect(), balao.getBoundingClientRect()];
    const [w, h] = [raiz.clientWidth, raiz.clientHeight];
    const acima = a.bottom + 6 + b.height > h - 8 && a.top - 6 - b.height > 8;
    balao.style.left = `${Math.max(8, Math.min(a.left + a.width / 2 - b.width / 2, w - b.width - 8))}px`;
    balao.style.top = `${Math.max(8, acima ? a.top - 6 - b.height : Math.min(a.bottom + 6, h - b.height - 8))}px`;
    animar(balao, [{ opacity: 0, transform: `translateY(${acima ? 3 : -3}px)` }, { opacity: 1, transform: 'none' }], { duration: 120 });
  };
  const mirar = (el: Element | null | undefined) => {
    const novo = (el?.closest('[title]') as HTMLElement | null | undefined) ?? null;
    if (alvo && el && alvo.contains(el) && (!novo || novo === alvo || novo.contains(alvo))) return;
    largar();
    if (!novo) return;
    alvo = novo;
    relogio = setTimeout(mostrar, ESPERA_DICA_MS);
  };
  const o = { signal: sinal, capture: true, passive: true };
  raiz.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && mirar(e.target as Element), o);
  raiz.addEventListener('pointerleave', (e) => e.target === raiz && largar(), o);
  raiz.addEventListener('focusin', (e) => (e.target as Element).matches('.sm-botao-icone:focus-visible') && mirar(e.target as Element), o);
  raiz.addEventListener('focusout', largar, o);
  for (const evento of ['pointerdown', 'keydown', 'scroll', 'wheel'] as const) raiz.addEventListener(evento, esconder, o);
  sinal.addEventListener('abort', largar);
}

/** Liga tudo na raiz do workspace; devolve a função que desliga. `camada`: onde vão o balão e as cópias de saída. */
export function instalarMovimento(raiz: HTMLElement, camada: HTMLElement): () => void {
  const fim = new AbortController();
  const o = { signal: fim.signal, capture: true, passive: true };
  const botaoDe = (el: EventTarget | null) => (el instanceof Element ? el.closest(BOTAO) : null);
  raiz.addEventListener(
    'pointerover',
    (e) => {
      const b = e.pointerType === 'touch' ? null : botaoDe(e.target);
      if (b && b !== botaoDe(e.relatedTarget) && !b.matches(':disabled')) moverIcones(b);
    },
    o,
  );
  raiz.addEventListener('focusin', (e) => {
    const b = botaoDe(e.target);
    if (b?.matches(':focus-visible')) moverIcones(b);
  }, o);
  instalarDicas(raiz, camada, fim.signal);
  const vigia = new MutationObserver(aoMudarAtual);
  vigia.observe(raiz, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-pressed', 'aria-checked'] });
  return () => {
    fim.abort();
    vigia.disconnect();
  };
}
