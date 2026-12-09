/**
 * Configurações: roteiro de teste no SEI 5 real (`dominio/roteiro.ts`, docs/ROTEIRO-SEI5.md). Quem testa marca cada
 * passo; o "Copiar diagnóstico" leva só o número do passo e a marcação. Sem campo de texto livre de propósito: o que a
 * tela do SEI disse pode ter número de processo ou nome, e isso não deve ir no diagnóstico.
 */
import { useState } from 'preact/hooks';
import { useStore } from '../../estado/store';
import { PASSOS, ROTEIRO, ROTULO_MARCA, type MarcaPasso } from '../../dominio/roteiro';
import { Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { I } from '../icones';

const MARCAS: readonly MarcaPasso[] = ['certo', 'errado', 'naoFiz'];

export function SecaoRoteiro() {
  const ws = useWorkspace();
  const marcas = useStore(ws.store, (e) => e.prefs.roteiro);
  const n = Object.keys(marcas).length;
  // Abre sozinho quando já há marcações; depois de abrir ou fechar (inclusive sozinho), vale a última escolha, e
  // "Limpar marcações" não fecha a lista na mão de quem está usando.
  const [aberto, setAberto] = useState<boolean | null>(null);
  const marcar = (passo: number, m: MarcaPasso) => ws.mudarPrefs({ roteiro: { ...marcas, [String(passo)]: m } });
  return (
    <section aria-labelledby="sm-cfg-roteiro">
      <h2 id="sm-cfg-roteiro">
        <I n="ok" t={16} /> Roteiro de teste no SEI 5
      </h2>
      <p class="ajuda">
        Para quem está testando o SEI Pro Max num SEI 5 real. Use um processo de teste, siga os passos na ordem (pare no primeiro bloco que der errado) e
        marque cada um. O “Copiar diagnóstico” acima leva só o número de cada passo e a marcação. Se algo der errado, conte o que a tela disse sem números
        de processo, nomes ou unidades. Detalhes de cada passo: docs/ROTEIRO-SEI5.md, no repositório do SEI Pro Max.
      </p>
      <details class="sm-roteiro" open={aberto ?? n > 0} onToggle={(e) => setAberto((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>{n ? `${n} de ${PASSOS.length} passos marcados` : `Mostrar os ${PASSOS.length} passos`}</summary>
        {ROTEIRO.map((b) => (
          <div key={b.id} class="sm-roteiro-bloco">
            <h3>
              Bloco {b.id}: {b.titulo}
            </h3>
            {b.passos.map((p) => (
              <fieldset key={p.n} class="sm-grupo-form sm-passo" data-passo={p.n}>
                <legend>
                  {p.n}. {p.titulo}
                </legend>
                <p class="ajuda">{p.confira}</p>
                <div class="sm-opcoes-linha">
                  {MARCAS.map((m) => (
                    <label key={m}>
                      <input type="radio" name={`sm-passo-${p.n}`} checked={marcas[String(p.n)] === m} onChange={() => marcar(p.n, m)} />
                      {ROTULO_MARCA[m]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        ))}
        <Botao icone="fechar" disabled={!n} onClick={() => ws.mudarPrefs({ roteiro: {} })}>
          Limpar marcações
        </Botao>
      </details>
    </section>
  );
}
