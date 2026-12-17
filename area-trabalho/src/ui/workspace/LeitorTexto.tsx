/**
 * Documento de texto (.docx, .odt) no leitor (aberto por `LeitorAnexo.tsx`): uma folha clara com o texto corrido na largura do painel,
 * sem a paginação do programa de origem. Texto puro pelo Preact: nada do arquivo vira HTML, link ou script; as imagens vêm de dentro
 * do arquivo (`blob:`). No tema escuro, a folha leva o mesmo filtro dos documentos do SEI (`ui/documentoEscuro.ts`).
 */
import type { JSX } from 'preact';
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Bloco, DocumentoTexto, EstiloTexto, Imagem, Paragrafo, TabelaTexto, Trecho } from '../../dominio/ooxml/texto';
import { registrarFalha } from '../../seguranca/registro';
import { Botao } from '../componentes/basicos';
import { textoSobre } from '../contraste';
import { FILTRO_DOCUMENTO_ESCURO } from '../documentoEscuro';
import { numero } from '../formato';

/** Blocos desenhados por vez (parágrafos e tabelas do corpo). */
const BLOCOS_POR_LOTE = 300;
const ALINHAR = { esquerda: 'left', centro: 'center', direita: 'right', justificado: 'justify' } as const;

export const LerImagem = createContext<DocumentoTexto['imagem']>(async () => null);

function familia(fonte: string): string {
  const generica = /times|georgia|cambria|garamond|roman|book|serif/i.test(fonte) && !/sans/i.test(fonte) ? 'serif' : /courier|consol|mono/i.test(fonte) ? 'monospace' : 'sans-serif';
  return `"${fonte}", ${generica}`;
}

export function estiloDe(e: EstiloTexto): JSX.CSSProperties {
  const linha = [e.sublinhado && 'underline', e.riscado && 'line-through'].filter(Boolean).join(' ');
  const cor = e.cor ?? (e.realce ? textoSobre(e.realce) : undefined);
  return {
    ...(e.negrito === undefined ? {} : { fontWeight: e.negrito ? 700 : 400 }),
    ...(e.italico === undefined ? {} : { fontStyle: e.italico ? 'italic' : 'normal' }),
    ...(linha ? { textDecoration: linha } : {}),
    ...(e.maiusculas ? { textTransform: 'uppercase' } : {}),
    ...(cor ? { color: cor } : {}),
    ...(e.realce ? { background: e.realce } : {}),
    ...(e.tamanho ? { fontSize: e.tamanho } : {}),
    ...(e.fonte ? { fontFamily: familia(e.fonte) } : {}),
  };
}

/** Endereço `blob:` de uma imagem de dentro do arquivo, que vale enquanto quem pediu estiver na tela. */
export function useImagem(nome: string): { url: string | null; falhou: boolean; falhar: () => void } {
  const ler = useContext(LerImagem);
  const [url, setUrl] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vale = true;
    let criada: string | null = null;
    ler(nome).then(
      (b) => {
        if (!vale) return;
        if (b) setUrl((criada = URL.createObjectURL(b)));
        else setFalhou(true);
      },
      (e: unknown) => {
        if (!vale) return;
        registrarFalha('imagem do anexo', e);
        setFalhou(true);
      },
    );
    return () => {
      vale = false;
      if (criada) URL.revokeObjectURL(criada);
    };
  }, [nome, ler]);
  return { url, falhou, falhar: () => setFalhou(true) };
}

function ImagemDoArquivo({ i }: { i: Imagem }) {
  const { url, falhou, falhar } = useImagem(i.imagem);
  if (falhou) return <span class="sem-imagem">[imagem{i.alt ? `: ${i.alt}` : ''}]</span>;
  if (!url) return null;
  return <img src={url} alt={i.alt || 'Imagem do documento'} width={i.largura || undefined} onError={falhar} />;
}

function TrechoDoTexto({ t }: { t: Trecho }) {
  const estilo = estiloDe(t);
  if (t.posicao === 'sup') return <sup style={estilo}>{t.texto}</sup>;
  if (t.posicao === 'sub') return <sub style={estilo}>{t.texto}</sub>;
  return (
    <span style={estilo} title={t.dica}>
      {t.texto}
    </span>
  );
}

function ParagrafoDoTexto({ p }: { p: Paragrafo }) {
  const deslocado = p.marcador && (p.primeira ?? 0) < 0 ? -p.primeira! : 0;
  // Recuo deslocado maior que o da esquerda puxaria o texto para fora da folha.
  const primeira = Math.max(p.primeira ?? 0, -(p.esquerda ?? 0));
  const estilo: JSX.CSSProperties = {
    ...(p.estilo ? estiloDe(p.estilo) : {}),
    marginTop: p.antes ?? 0,
    marginBottom: p.depois ?? 0,
    ...(p.alinhar ? { textAlign: ALINHAR[p.alinhar] } : {}),
    ...(p.esquerda ? { paddingLeft: p.esquerda } : {}),
    ...(p.direita ? { paddingRight: p.direita } : {}),
    ...(primeira ? { textIndent: primeira } : {}),
    ...(p.entrelinha ? { lineHeight: Math.round(p.entrelinha * 120) / 100 } : {}),
    ...(p.fundo ? { background: p.fundo, color: textoSobre(p.fundo) } : {}),
  };
  const dentro = (
    <>
      {p.marcador && (
        <span class="marcador" style={{ ...(p.estiloMarcador ? estiloDe(p.estiloMarcador) : {}), minWidth: Math.max(deslocado, 14) }}>
          {p.marcador}
        </span>
      )}
      {p.itens.map((i, k) => ('imagem' in i ? <ImagemDoArquivo key={k} i={i} /> : <TrechoDoTexto key={k} t={i} />))}
    </>
  );
  const vazio = !p.marcador && !p.itens.length;
  if (p.titulo && !vazio) {
    // O painel já usa h1 e h2: os títulos do documento vêm abaixo deles.
    const H = `h${Math.min(6, p.titulo + 2)}` as 'h3';
    return <H style={estilo}>{dentro}</H>;
  }
  return <p style={estilo}>{vazio ? <br /> : dentro}</p>;
}

function TabelaDoTexto({ t }: { t: TabelaTexto }) {
  return (
    <div class="tabela">
      <table class={t.bordas ? 'bordas' : undefined} style={t.larguras.length ? { width: '100%' } : undefined}>
        {t.larguras.length > 0 && (
          <colgroup>
            {t.larguras.map((l, i) => (
              <col key={i} style={{ width: `${(l * 100).toFixed(2)}%` }} />
            ))}
          </colgroup>
        )}
        <tbody>
          {t.linhas.map((l, i) => (
            <tr key={i}>
              {l.map((c, k) => (
                <td key={k} colSpan={c.colunas > 1 ? c.colunas : undefined} rowSpan={c.linhas > 1 ? c.linhas : undefined} style={c.fundo ? { background: c.fundo, color: textoSobre(c.fundo) } : undefined}>
                  <Blocos blocos={c.blocos} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Blocos({ blocos }: { blocos: Bloco[] }) {
  return (
    <>
      {blocos.map((b, i) =>
        b.tipo === 'p' ? (
          <ParagrafoDoTexto key={i} p={b} />
        ) : b.tipo === 'tabela' ? (
          <TabelaDoTexto key={i} t={b} />
        ) : b.tipo === 'caixa' ? (
          <div key={i} class="caixa">
            <Blocos blocos={b.blocos} />
          </div>
        ) : (
          <hr key={i} class="quebra" />
        ),
      )}
    </>
  );
}

export function LeitorTexto({ documento: d, escuro }: { documento: DocumentoTexto; escuro: boolean }) {
  const [limite, setLimite] = useState(BLOCOS_POR_LOTE);
  const faltam = Math.max(0, d.blocos.length - limite);
  const avisos = [
    d.cortado && 'O documento é muito grande: o painel mostra só o começo. Baixe pelo SEI para ver tudo.',
    d.temAlteracoes && 'O documento tem alterações controladas: aqui elas aparecem como aceitas.',
    d.temComentarios && 'Os comentários do documento não aparecem aqui.',
  ].filter((x): x is string => !!x);
  return (
    <div class="sm-texto">
      {avisos.length > 0 && (
        <p class="avisos" role="note">
          {avisos.join(' ')}
        </p>
      )}
      <div class="rolagem" role="region" aria-label="Texto do documento" tabIndex={0}>
        <LerImagem.Provider value={d.imagem}>
          <div
            class="folha"
            data-escuro={escuro ? '' : undefined}
            style={{ ...estiloDe(d.base), maxWidth: d.largura, '--margem': `${d.margem}px`, ...(escuro ? { filter: FILTRO_DOCUMENTO_ESCURO } : {}) } as JSX.CSSProperties}
          >
            {d.cabecalho.length > 0 && (
              <div class="ponta cabecalho">
                <Blocos blocos={d.cabecalho} />
              </div>
            )}
            <Blocos blocos={faltam ? d.blocos.slice(0, limite) : d.blocos} />
            {!faltam && d.notas.length > 0 && (
              <div class="notas" role="group" aria-label="Notas do documento">
                {d.notas.map((n) => (
                  <div key={n.n} class="nota">
                    <span class="n">{n.n}</span>
                    <div>
                      <Blocos blocos={n.blocos} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!faltam && d.rodape.length > 0 && (
              <div class="ponta rodape">
                <Blocos blocos={d.rodape} />
              </div>
            )}
          </div>
        </LerImagem.Provider>
        {faltam > 0 && (
          <div class="mais">
            <Botao pequeno onClick={() => setLimite((x) => x + BLOCOS_POR_LOTE)}>
              Mostrar mais (faltam {numero(faltam)} parágrafos ou tabelas)
            </Botao>
          </div>
        )}
      </div>
    </div>
  );
}
