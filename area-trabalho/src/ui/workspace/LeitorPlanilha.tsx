/**
 * Planilha .xlsx no leitor (aberta por `LeitorAnexo.tsx`): as abas e uma tabela com as células. Texto puro pelo Preact:
 * nada do arquivo vira HTML, link ou script. Só leitura; fórmulas mostram o valor que o arquivo guardou.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Aba, Celula, Planilha } from '../../dominio/ooxml/grade';
import { registrarFalha } from '../../seguranca/registro';
import { Botao, Carregando, Vazio } from '../componentes/basicos';
import { textoSobre } from '../contraste';
import { numero, plural } from '../formato';
import { BotaoBaixar, mensagemDoAnexo, type Leitura } from './anexo';

/** Células desenhadas por vez: uma tabela com dezenas de milhares travaria a tela. */
const CELULAS_POR_LOTE = 6000;
const CARACTERE = 7;
const LARGURA_INDICE = 48;

function TdCelula({ c }: { c: Celula | null }) {
  if (!c) return <td />;
  const estilo: JSX.CSSProperties = c.fundo ? { background: c.fundo, color: textoSobre(c.fundo) } : {};
  const classe = [c.alinhar, c.numero && 'numero', c.negrito && 'negrito', c.italico && 'italico'].filter(Boolean).join(' ');
  return (
    <td class={classe} colSpan={c.colunas} rowSpan={c.linhas} style={estilo} title={c.formula ? `=${c.formula}` : undefined}>
      {c.texto}
    </td>
  );
}

function Tabela({ aba, nome }: { aba: Aba; nome: string }) {
  const lote = Math.max(20, Math.floor(CELULAS_POR_LOTE / Math.max(1, aba.colunas.length)));
  const [limite, setLimite] = useState(lote);
  const larguras = aba.colunas.map((c) => Math.round(c.largura * CARACTERE) + 12);
  const mostradas = useMemo(() => aba.linhas.slice(0, limite), [aba, limite]);
  const faltam = aba.linhas.length - mostradas.length;
  if (!aba.linhas.length) return <Vazio icone="tabela" titulo="Aba sem dados" />;
  const avisos = [
    aba.linhasCortadas && `O painel lê só o começo da aba (até a linha ${numero(aba.linhas.at(-1)!.n)}). Baixe pelo SEI para ver tudo.`,
    aba.colunasCortadas && 'Há mais colunas à direita do que o painel mostra. Baixe pelo SEI para ver tudo.',
    aba.linhasOcultas > 0 && `${plural(aba.linhasOcultas, 'linha oculta', 'linhas ocultas')} na planilha.`,
    aba.colunasOcultas > 0 && `${plural(aba.colunasOcultas, 'coluna oculta', 'colunas ocultas')} na planilha.`,
    aba.temDesenho && 'Imagens e gráficos não aparecem aqui.',
  ].filter((x): x is string => !!x);
  return (
    <>
      {avisos.length > 0 && (
        <p class="avisos" role="note">
          {avisos.join(' ')}
        </p>
      )}
      <div class="rolagem" role="region" aria-label={`Células da aba ${nome}`} tabIndex={0}>
        <table style={{ width: LARGURA_INDICE + larguras.reduce((s, l) => s + l, 0) }}>
          <colgroup>
            <col style={{ width: LARGURA_INDICE }} />
            {larguras.map((l, i) => (
              <col key={i} style={{ width: l }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {aba.colunas.map((c) => (
                <th key={c.letra} scope="col">
                  {c.letra}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mostradas.map((l) => (
              <tr key={l.n}>
                <th scope="row">{l.n}</th>
                {l.celulas.map((c, i) => (c === undefined ? null : <TdCelula key={i} c={c} />))}
              </tr>
            ))}
          </tbody>
        </table>
        {faltam > 0 && (
          <div class="mais">
            <Botao pequeno onClick={() => setLimite((x) => x + lote)}>
              Mostrar mais {numero(Math.min(lote, faltam))} de {plural(faltam, 'linha restante', 'linhas restantes')}
            </Botao>
          </div>
        )}
      </div>
    </>
  );
}

function Abas({ nomes, atual, escolher }: { nomes: string[]; atual: number; escolher: (i: number) => void }) {
  const teclas = (e: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
    const i = { ArrowRight: (atual + 1) % nomes.length, ArrowLeft: (atual + nomes.length - 1) % nomes.length, Home: 0, End: nomes.length - 1 }[e.key];
    if (i === undefined) return;
    e.preventDefault();
    escolher(i);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[i]?.focus();
  };
  return (
    <div class="sm-abas" role="tablist" aria-label="Abas da planilha" onKeyDown={teclas}>
      {nomes.map((nome, i) => (
        <button key={i} type="button" role="tab" class="sm-aba" id={`sm-planilha-aba-${i}`} aria-selected={i === atual} aria-controls="sm-planilha-celulas" tabIndex={i === atual ? 0 : -1} onClick={() => escolher(i)}>
          {nome}
        </button>
      ))}
    </div>
  );
}

/** Use com uma `key` por documento: cada um começa do zero. */
export function LeitorPlanilha({ planilha, url }: { planilha: Planilha; url?: string }) {
  const [indice, setIndice] = useState(0);
  const [lida, setLida] = useState<{ i: number; aba: Leitura<Aba> }>({ i: 0, aba: { estado: 'lendo' } });
  // Trocou de aba: a leitura anterior não vale para a nova nem por um instante.
  const aba: Leitura<Aba> = lida.i === indice ? lida.aba : { estado: 'lendo' };

  useEffect(() => {
    let vale = true;
    planilha.lerAba(indice).then(
      (dados) => vale && setLida({ i: indice, aba: { estado: 'pronto', dados } }),
      (e: unknown) => {
        if (!vale) return;
        registrarFalha('planilha', e);
        setLida({ i: indice, aba: { estado: 'erro', mensagem: mensagemDoAnexo(e) } });
      },
    );
    return () => {
      vale = false;
    };
  }, [planilha, indice]);

  const { abas, abasOcultas } = planilha;
  return (
    <div class="sm-planilha">
      <Abas nomes={abas} atual={indice} escolher={setIndice} />
      <div id="sm-planilha-celulas" class="celulas" role="tabpanel" aria-labelledby={`sm-planilha-aba-${indice}`}>
        {aba.estado === 'pronto' ? (
          <Tabela key={indice} aba={aba.dados} nome={abas[indice]!} />
        ) : aba.estado === 'erro' ? (
          <Vazio icone="alerta" titulo="Não foi possível ler esta aba" acoes={<BotaoBaixar url={url} />}>
            {aba.mensagem}
          </Vazio>
        ) : (
          <div class="sm-vazio">
            <Carregando texto="Lendo a aba…" />
          </div>
        )}
      </div>
      {abasOcultas > 0 && <p class="avisos">{plural(abasOcultas, 'aba oculta', 'abas ocultas')} na planilha.</p>}
    </div>
  );
}
