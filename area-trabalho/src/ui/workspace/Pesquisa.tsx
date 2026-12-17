/**
 * Pesquisa: localizar processo ou documento pelo número (pesquisa rápida do SEI, com as permissões do usuário) e
 * atalho para a pesquisa avançada da interface original. A busca de texto livre na caixa é o campo do topo.
 */
import { useState } from 'preact/hooks';
import { useStore } from '../../estado/store';
import { AbrirNoSei, Alerta, Botao, Carregando } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { I } from '../icones';

export function Pesquisa() {
  const ws = useWorkspace();
  const localizando = useStore(ws.store, (e) => e.localizando);
  const demo = useStore(ws.store, (e) => e.contexto.demo);
  const [ref, setRef] = useState('');
  const avancada = ws.fonte.linkNativo('pesquisa');
  return (
    <div class="sm-pagina">
      <h1>Pesquisa</h1>
      <section>
        <h2>Localizar processo ou documento</h2>
        <p class="ajuda">
          Digite o número do processo ou o número SEI de um documento. O SEI Pro Max usa a pesquisa rápida do próprio SEI, que respeita as suas permissões, e
          abre o resultado no painel. Abrir o processo registra a visualização no SEI, como na interface original.
        </p>
        <form
          style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
          onSubmit={(e) => {
            e.preventDefault();
            void ws.localizar(ref);
          }}
        >
          <label class="sm-so-leitor" for="sm-localizar">
            Número do processo ou do documento
          </label>
          <input
            id="sm-localizar"
            class="sm-entrada sm-mono"
            style={{ flex: '1 1 260px' }}
            placeholder={demo ? 'Ex.: 00001.000010/2026-11' : 'Ex.: 12345.000123/2026-45 ou 0103947'}
            value={ref}
            onInput={(e) => setRef((e.currentTarget as HTMLInputElement).value)}
            autocomplete="off"
          />
          <Botao variante="primario" icone="busca" type="submit" disabled={!ref.trim() || localizando?.estado === 'carregando'}>
            Localizar
          </Botao>
        </form>
        <div style={{ marginTop: '12px' }} aria-live="polite">
          {localizando?.estado === 'carregando' && <Carregando texto="Localizando no SEI…" />}
          {localizando?.estado === 'erro' && <Alerta tom="perigo">{localizando.erro}</Alerta>}
        </div>
      </section>
      <section>
        <h2>Filtrar a caixa</h2>
        <p class="ajuda">
          O campo de busca do topo filtra na hora os processos carregados, combinando texto livre e operadores:
        </p>
        <table class="sm-tabela-simples">
          <tbody>
            {[
              ['resp:eu', 'atribuídos a mim (resp:sem = sem responsável)'],
              ['tipo:"ofício circular"', 'tipo do processo (aspas para mais de uma palavra)'],
              ['marcador:urgente', 'marcador (marcador:sem = sem marcador)'],
              ['prazo:<7d', 'vencidos ou vencendo em 7 dias (prazo:atrasado, prazo:hoje)'],
              ['novo:sim', 'não visualizados'],
              ['anot:com', 'com anotação (anot:prioridade)'],
              ['grupo:gerados', 'só gerados (ou recebidos)'],
              ['-tipo:memorando', 'o sinal de menos exclui'],
            ].map(([op, desc]) => (
              <tr key={op}>
                <td>
                  <button type="button" class="sm-termo" style={{ border: 0, cursor: 'pointer' }} onClick={() => ws.alternarFiltro(op!)} title="Aplicar">
                    {op}
                  </button>
                </td>
                <td>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2>Pesquisa avançada do SEI</h2>
        <p class="ajuda">Pesquisa por interessado, assunto, período, unidade e conteúdo, na interface original, em outra aba.</p>
        {avancada ? (
          <AbrirNoSei link={avancada} oque="a pesquisa">
            Abrir a pesquisa do SEI
          </AbrirNoSei>
        ) : (
          <>
            <Botao icone="externo" disabled>
              Abrir a pesquisa do SEI
            </Botao>
            <p class="sm-fraco" style={{ fontSize: '12px' }}>
              <I n="info" t={12} /> {demo ? 'Indisponível na demonstração.' : 'Esta tela do SEI não oferece o link da pesquisa no menu.'}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
