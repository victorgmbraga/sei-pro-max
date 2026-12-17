/**
 * Apresentação (.pptx, .odp) no leitor (aberta por `LeitorAnexo.tsx`): os slides um abaixo do outro, cada um do tamanho que
 * cabe no painel. Um slide só é lido do arquivo quando chega perto da tela. Texto puro pelo Preact e formas em SVG feito de
 * números: nada do arquivo vira HTML, link ou script. As cores são as do arquivo nos dois temas, como num PDF.
 */
import type { JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Apresentacao, CaixaDeTexto, Elemento, Forma, Preenchimento, Slide, TabelaDoSlide, Traco } from '../../dominio/ooxml/slides';
import { registrarFalha } from '../../seguranca/registro';
import { Carregando } from '../componentes/basicos';
import { textoSobre } from '../contraste';
import { numero, plural } from '../formato';
import { mensagemDoAnexo, type Leitura } from './anexo';
import { Blocos, LerImagem, useImagem } from './LeitorTexto';

const VERTICAL = { topo: 'flex-start', meio: 'center', base: 'flex-end' } as const;
const ALTURA_MINIMA = 360;

function ImagemDeFundo({ nome }: { nome: string }) {
  const { url } = useImagem(nome);
  return url ? <img class="preenche" src={url} alt="" /> : null;
}

function ImagemDoSlide({ e }: { e: Elemento & { tipo: 'imagem' } }) {
  const { url, falhou, falhar } = useImagem(e.imagem);
  if (falhou) return <span class="sem-imagem">[imagem{e.alt ? `: ${e.alt}` : ''}]</span>;
  if (!url) return null;
  const [cima, direita, baixo, esquerda] = e.recorte ?? [0, 0, 0, 0];
  const largura = 1 / (1 - direita - esquerda);
  const altura = 1 / (1 - cima - baixo);
  const pc = (v: number) => `${(v * 100).toFixed(3)}%`;
  return (
    <div class="preenche" style={e.espelhoH || e.espelhoV ? { transform: `scale(${e.espelhoH ? -1 : 1}, ${e.espelhoV ? -1 : 1})` } : undefined}>
      <img src={url} alt={e.alt || 'Imagem do slide'} style={{ left: pc(-esquerda * largura), top: pc(-cima * altura), width: pc(largura), height: pc(altura), objectFit: e.cobrir ? 'cover' : 'fill' }} onError={falhar} />
    </div>
  );
}

function Degrade({ id, g }: { id: string; g: NonNullable<Preenchimento['gradiente']> }) {
  return (
    <defs>
      <linearGradient id={id} gradientTransform={`rotate(${g.angulo} .5 .5)`}>
        {g.paradas.map((p, i) => (
          <stop key={i} offset={p.em} stop-color={p.cor} />
        ))}
      </linearGradient>
    </defs>
  );
}

function Contorno({ forma, fundo, traco, e }: { forma: Forma; fundo?: Preenchimento; traco?: Traco; e: Elemento }) {
  const id = useId();
  const [, , w, h] = forma.caixa;
  // Com a caixa na mesma medida não é preciso `viewBox`, que apagaria a linha reta (largura ou altura zero).
  const mesma = w === e.largura && h === e.altura;
  const pintura = forma.aberta || !fundo ? 'none' : fundo.gradiente ? `url(#${id})` : (fundo.cor ?? 'none');
  return (
    <svg
      aria-hidden="true"
      width={Math.max(e.largura, 1)}
      height={Math.max(e.altura, 1)}
      {...(mesma ? {} : { viewBox: forma.caixa.join(' '), preserveAspectRatio: 'none' })}
      style={e.espelhoH || e.espelhoV ? { transformOrigin: `${e.largura / 2}px ${e.altura / 2}px`, transform: `scale(${e.espelhoH ? -1 : 1}, ${e.espelhoV ? -1 : 1})` } : undefined}
    >
      {fundo?.gradiente && <Degrade id={id} g={fundo.gradiente} />}
      <path
        d={forma.d}
        fill={pintura}
        fill-rule="evenodd"
        fill-opacity={fundo?.opacidade}
        stroke={traco?.cor ?? 'none'}
        stroke-width={traco?.largura}
        stroke-dasharray={traco?.tracejado ? `${traco.largura * 4} ${traco.largura * 3}` : undefined}
        vector-effect={mesma ? undefined : 'non-scaling-stroke'}
      />
      {forma.pontas && traco && <path d={forma.pontas} fill={traco.cor} />}
    </svg>
  );
}

function Texto({ t, cor }: { t: CaixaDeTexto; cor: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const miolo = useRef<HTMLDivElement>(null);
  // O programa de origem já diminuiu a letra para caber, mas com a fonte dele; com a que houver aqui, pode ainda sobrar.
  useLayoutEffect(() => {
    const [c, m] = [caixa.current, miolo.current];
    if (!t.encolher || !c || !m) return;
    c.style.justifyContent = 'flex-start'; // centralizado, o que sobra para cima não conta em `scrollHeight`
    let z = 1;
    while (z > 0.4 && c.scrollHeight > c.clientHeight + 2) m.style.setProperty('zoom', String((z -= 0.05)));
    c.style.justifyContent = VERTICAL[t.vertical];
  }, [t]);
  const estilo: JSX.CSSProperties = {
    color: cor,
    justifyContent: VERTICAL[t.vertical],
    padding: t.margens.map((m) => `${m}px`).join(' '),
    ...(t.deitado ? { writingMode: 'vertical-rl', ...(t.deitado === 'sobe' ? { transform: 'rotate(180deg)' } : {}) } : {}),
  };
  return (
    <div ref={caixa} class={`texto${t.semQuebra ? ' sem-quebra' : ''}${t.centrado ? ' centrado' : ''}`} style={estilo}>
      <div ref={miolo} style={t.colunas ? { columnCount: t.colunas } : undefined}>
        <Blocos blocos={t.blocos} />
      </div>
    </div>
  );
}

function Tabela({ t, cor }: { t: TabelaDoSlide; cor: string }) {
  const lado = (b: Traco | undefined) => (b ? `${b.largura}px ${b.tracejado ? 'dashed' : 'solid'} ${b.cor}` : undefined);
  return (
    <table style={{ width: t.larguras.reduce((s, l) => s + l, 0) || '100%' }}>
      <colgroup>
        {t.larguras.map((l, i) => (
          <col key={i} style={{ width: l }} />
        ))}
      </colgroup>
      <tbody>
        {t.linhas.map((l, i) => (
          <tr key={i} style={{ height: l.altura }}>
            {l.celulas.map((c, k) => (
              <td
                key={k}
                colSpan={c.colunas > 1 ? c.colunas : undefined}
                rowSpan={c.linhas > 1 ? c.linhas : undefined}
                style={{
                  color: c.fundo ? textoSobre(c.fundo) : cor,
                  background: c.fundo,
                  verticalAlign: { topo: 'top', meio: 'middle', base: 'bottom' }[c.vertical],
                  borderTop: lado(c.bordas[0]),
                  borderRight: lado(c.bordas[1]),
                  borderBottom: lado(c.bordas[2]),
                  borderLeft: lado(c.bordas[3]),
                }}
              >
                <Blocos blocos={c.blocos} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ElementoDoSlide({ e, cor }: { e: Elemento; cor: string }) {
  const lugar: JSX.CSSProperties = { left: e.x, top: e.y, width: e.largura, height: e.altura, ...(e.giro ? { transform: `rotate(${e.giro}deg)` } : {}) };
  if (e.tipo === 'ausente')
    return (
      <div class="el ausente" style={lugar}>
        {e.nome}: só no arquivo original
      </div>
    );
  return (
    <div class="el" style={lugar}>
      {e.tipo === 'imagem' && <ImagemDoSlide e={e} />}
      {e.tipo === 'tabela' && <Tabela t={e.tabela} cor={cor} />}
      {e.tipo === 'forma' && (
        <>
          {e.fundo?.imagem && <ImagemDeFundo nome={e.fundo.imagem} />}
          {e.forma && (e.fundo || e.traco) && <Contorno forma={e.forma} fundo={e.fundo} traco={e.traco} e={e} />}
          {e.texto && <Texto t={e.texto} cor={e.fundo?.cor && (e.fundo.opacidade ?? 1) > 0.5 ? textoSobre(e.fundo.cor) : cor} />}
        </>
      )}
    </div>
  );
}

function Pagina({ ap, s, escala }: { ap: Apresentacao; s: Slide; escala: number }) {
  const g = s.fundo?.gradiente;
  const fundo: JSX.CSSProperties = g ? { background: `linear-gradient(${g.angulo + 90}deg, ${g.paradas.map((p) => `${p.cor} ${(p.em * 100).toFixed(1)}%`).join(', ')})` } : { background: s.fundo?.cor ?? '#ffffff' };
  const cor = textoSobre(s.fundo?.cor ?? '#ffffff');
  return (
    <div class="slide" style={{ width: ap.largura, height: ap.altura, transform: `scale(${escala})`, color: cor, ...fundo }}>
      {s.fundo?.imagem && <ImagemDeFundo nome={s.fundo.imagem} />}
      {s.elementos.map((e, i) => (
        <ElementoDoSlide key={i} e={e} cor={cor} />
      ))}
    </div>
  );
}

function SlideDoLeitor({ ap, i, escala, rolagem }: { ap: Apresentacao; i: number; escala: number; rolagem: HTMLElement }) {
  const secao = useRef<HTMLElement>(null);
  const [perto, setPerto] = useState(false);
  const [slide, setSlide] = useState<Leitura<Slide>>({ estado: 'lendo' });
  useEffect(() => {
    const o = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && setPerto(true), { root: rolagem, rootMargin: '800px 0px' });
    o.observe(secao.current!);
    return () => o.disconnect();
  }, [rolagem]);
  useEffect(() => {
    if (!perto) return;
    let vale = true;
    ap.lerSlide(i).then(
      (dados) => vale && setSlide({ estado: 'pronto', dados }),
      (e: unknown) => {
        if (!vale) return;
        registrarFalha('slide', e);
        setSlide({ estado: 'erro', mensagem: mensagemDoAnexo(e) });
      },
    );
    return () => {
      vale = false;
    };
  }, [ap, i, perto]);

  const n = ap.slides[i]!;
  const pronto = slide.estado === 'pronto' ? slide.dados : null;
  const notas = (pronto?.anotacoes ?? []).flatMap((b) => (b.tipo === 'p' ? [b.itens.map((x) => ('texto' in x ? x.texto : '')).join('')] : []));
  return (
    <section ref={secao} aria-label={`Slide ${n}${pronto?.titulo ? `: ${pronto.titulo}` : ''}`} style={{ width: ap.largura * escala }}>
      <p class="legenda">
        Slide {numero(n)}
        {pronto?.temComentarios ? ' · tem comentários, que não aparecem aqui' : ''}
      </p>
      <div class={`moldura${pronto ? '' : ' espera'}`} style={{ height: ap.altura * escala }}>
        {pronto ? <Pagina ap={ap} s={pronto} escala={escala} /> : slide.estado === 'erro' ? <p>{slide.mensagem}</p> : perto ? <Carregando texto="Lendo o slide…" /> : null}
      </div>
      {notas.length > 0 && (
        <details>
          <summary>Anotações do apresentador</summary>
          {notas.map((t, k) => (
            <p key={k}>{t}</p>
          ))}
        </details>
      )}
    </section>
  );
}

/** Use com uma `key` por documento: cada um começa do zero. */
export function LeitorSlides({ apresentacao: ap }: { apresentacao: Apresentacao }) {
  const [rolagem, setRolagem] = useState<HTMLElement | null>(null);
  const [escala, setEscala] = useState(0);
  useLayoutEffect(() => {
    if (!rolagem) return;
    const medir = () => {
      const s = getComputedStyle(rolagem);
      const largura = rolagem.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      // O slide inteiro à vista, quando a altura do painel permite.
      const altura = Math.max(ALTURA_MINIMA, rolagem.clientHeight - 60);
      setEscala(Math.max(0.05, Math.min(largura / ap.largura, altura / ap.altura)));
    };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(rolagem);
    return () => o.disconnect();
  }, [rolagem, ap]);
  const avisos = [
    ap.cortada && 'A apresentação é muito grande: o painel mostra só o começo. Baixe pelo SEI para ver tudo.',
    ap.ocultos > 0 && `${plural(ap.ocultos, 'slide oculto', 'slides ocultos')} na apresentação.`,
  ].filter((x): x is string => !!x);
  return (
    <div class="sm-slides">
      {avisos.length > 0 && (
        <p class="avisos" role="note">
          {avisos.join(' ')}
        </p>
      )}
      <div ref={setRolagem} class="rolagem" role="region" aria-label="Slides da apresentação" tabIndex={0}>
        <LerImagem.Provider value={ap.imagem}>{rolagem && escala > 0 && ap.slides.map((_, i) => <SlideDoLeitor key={i} ap={ap} i={i} escala={escala} rolagem={rolagem} />)}</LerImagem.Provider>
      </div>
    </div>
  );
}
