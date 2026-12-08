/**
 * Entrega 3 · C: unidades candidatas do envio, como botões, no erro de prévia de "Enviar processo".
 *
 * Clicar numa candidata só troca a sigla no formulário (nada é enviado): o usuário revisa de novo para ver a prévia.
 * Sem candidatas (unidade inexistente), nada aparece além da mensagem do erro.
 */
import { siglaDaCandidata, type CandidatasUnidade as Candidatas } from '../../dominio/candidatas';
import { separarSiglas } from '../formularioAcao';

/** Troca, nas siglas digitadas, o termo ambíguo pela sigla escolhida (sem repetir; se o termo sumiu, acrescenta). */
export function trocarSigla(unidades: string, termo: string, sigla: string): string {
  const alvo = termo.trim().toUpperCase();
  const nova = sigla.trim().toUpperCase();
  const siglas = separarSiglas(unidades);
  const i = siglas.indexOf(alvo);
  if (i >= 0) siglas[i] = nova;
  else siglas.push(nova);
  return [...new Set(siglas)].join(', ');
}

export function CandidatasUnidade({ c, aoEscolher }: { c: Candidatas; aoEscolher: (sigla: string) => void }) {
  const opcoes = c.opcoes.map((o) => ({ texto: o, sigla: siglaDaCandidata(o) })).filter((o) => o.sigla);
  if (!opcoes.length) return null;
  return (
    <div class="sm-candidatas" role="group" aria-labelledby="sm-candidatas-titulo">
      <p id="sm-candidatas-titulo" class="sm-suave">
        Unidades que correspondem a “{c.termo}”. Escolha uma para trocar no formulário (nada é enviado):
      </p>
      <ul>
        {opcoes.map((o) => {
          const nome = o.texto.slice(o.texto.indexOf(o.sigla) + o.sigla.length).replace(/^\s*-\s*/, '');
          return (
            <li key={o.texto}>
              <button type="button" class="sm-botao pequeno" title={o.texto} aria-label={`Usar ${o.texto}`} onClick={() => aoEscolher(o.sigla)}>
                <strong class="sm-mono">{o.sigla}</strong>
                {nome && <span class="sm-trunca sm-suave">{nome}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
