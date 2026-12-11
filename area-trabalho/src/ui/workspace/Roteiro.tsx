/**
 * Configurações: roteiro de teste no SEI 5 real (`dominio/roteiro.ts`, docs/ROTEIRO-SEI5.md). Quem testa marca cada
 * passo; o "Copiar diagnóstico" leva só o número do passo e a marcação. Sem campo de texto livre de propósito: o que a
 * tela do SEI disse pode ter número de processo ou nome, e isso não deve ir no diagnóstico.
 */
import { useState } from 'preact/hooks';
import { useStore } from '../../estado/store';
import { PASSOS, ROTEIRO, ROTULO_MARCA, type MarcaPasso } from '../../dominio/roteiro';
import { autotestarLeitura, CONFERENCIAS, EXPLICACAO, ultimoAutoteste, type Conferencia, type ResultadoConferencia } from '../../diagnostico/autoteste';
import { registrarFalha } from '../../seguranca/registro';
import { Botao, Selo } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { I } from '../icones';

const MARCAS: readonly MarcaPasso[] = ['certo', 'errado', 'naoFiz'];

const SELO: Record<ResultadoConferencia, { tom: 'ok' | 'perigo' | 'aviso' | 'info'; texto: string }> = {
  certo: { tom: 'ok', texto: 'Certo' },
  errado: { tom: 'perigo', texto: 'Errado' },
  pendente: { tom: 'aviso', texto: 'Pendente' },
  pulado: { tom: 'info', texto: 'Não se aplica' },
};

/** Autoteste do bloco A (`diagnostico/autoteste.ts`): roda no processo aberto no painel e marca os passos 1, 2, 4 e 5. */
function Autoteste() {
  const ws = useWorkspace();
  const aberto = useStore(ws.store, (e) => (e.aberto ? !e.porId.get(e.aberto)?.sigiloso : false));
  const [rodando, setRodando] = useState(false);
  const [feitas, setFeitas] = useState<Conferencia[]>(() => ultimoAutoteste()?.conferencias ?? []);
  const rodar = async () => {
    setRodando(true);
    setFeitas([]);
    try {
      const r = await autotestarLeitura(ws, { aoConferir: (c) => setFeitas((xs) => [...xs, c]) });
      setFeitas(r.conferencias);
      const errados = r.conferencias.filter((c) => c.resultado === 'errado').length;
      ws.avisar(errados ? `Autoteste: ${errados} conferência(s) com erro. Copie o diagnóstico.` : 'Autoteste concluído. Copie o diagnóstico.', errados ? 'erro' : 'ok');
    } catch (e) {
      registrarFalha('autoteste', e);
      ws.avisar('O autoteste parou com erro. Copie o diagnóstico.', 'erro');
    } finally {
      setRodando(false);
    }
  };
  return (
    <div class="sm-autoteste">
      <h3>Testar a leitura automaticamente</h3>
      <p class="ajuda">
        Confere sozinho os passos 1, 2, 4 e 5 e parte do 3, e marca os passos 1, 2, 4 e 5 abaixo. Usa o processo de teste {aberto ? 'aberto no painel' : '(abra-o no painel antes)'}: relê
        tramitações e detalhes e o trecho de um documento HTML (o SEI pode registrar o acesso, como ao abrir). Neste navegador, põe e tira a estrela e
        escreve e apaga uma nota local (se o processo já tiver estrela ou nota, não mexe). Nada é gravado no SEI. Os passos 3 (interface original), 6 e 7
        continuam à mão.
      </p>
      <Botao icone={rodando ? 'carregando' : 'ok'} variante="primario" disabled={rodando} onClick={() => void rodar()}>
        {rodando ? 'Testando…' : feitas.length ? 'Testar de novo' : 'Testar a leitura'}
      </Botao>
      {feitas.length > 0 && (
        <ul class="sm-autoteste-lista" aria-live="polite">
          {feitas.map((c) => {
            const def = CONFERENCIAS.find((x) => x.id === c.id)!;
            const explicacao = c.codigo ? EXPLICACAO[c.codigo] : undefined;
            return (
              <li key={c.id} data-conferencia={c.id} data-resultado={c.resultado}>
                <span class="passo">{def.passo}</span>
                <span class="titulo">{def.titulo}</span>
                <Selo tom={SELO[c.resultado].tom}>{SELO[c.resultado].texto}</Selo>
                {c.codigo && <span class="codigo">{explicacao ?? c.codigo}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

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
      <Autoteste />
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
