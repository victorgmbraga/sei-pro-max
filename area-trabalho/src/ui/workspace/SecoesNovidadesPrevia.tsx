/** Seções das Configurações da Fase 2 · C: prévia dos documentos e "novos desde a última visita". */
import { useStore } from '../../estado/store';
import { Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { numero } from '../formato';

export function SecoesNovidadesPrevia() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ previa: e.prefs.previaConteudo, novidades: e.novidades }));
  return (
    <>
      <section>
        <h2>Prévia dos documentos</h2>
        <p class="ajuda">
          Parar o mouse sobre um documento (ou chegar nele pelo teclado) mostra um cartão com o que já está na tela: tipo, número, unidade, nível de acesso e
          assinaturas. Isso não faz nenhuma leitura no SEI.
        </p>
        <div class="sm-campo">
          <div class="textos">
            <span id="sm-previa-rotulo">Prévia do conteúdo ao passar o mouse</span>
            <span>
              Lê um trecho de até 500 caracteres de documentos gerados no SEI, pelo mesmo endereço do leitor, um de cada vez. Fica só na memória desta aba. PDF e
              documento externo mostram só os dados. Ler o trecho equivale a abrir o documento no leitor: o SEI pode registrar o acesso.
            </span>
          </div>
          <input type="checkbox" checked={s.previa} aria-labelledby="sm-previa-rotulo" onChange={() => ws.mudarPrefs({ previaConteudo: !s.previa })} />
        </div>
      </section>
      {s.novidades.ativo && (
        <section>
          <h2>Novos desde a última visita</h2>
          <p class="ajuda">
            O SEI não informa quando um processo chegou. O SEI Pro Max anota, neste navegador, quando viu cada processo pela primeira vez nesta unidade (só o
            número interno e o horário, nada do conteúdo) e compara com a sua visita anterior. Registros: {numero(s.novidades.registros)}.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Botao icone="ok" disabled={!s.novidades.pronto} onClick={() => ws.marcarTodosVistos()}>
              Marcar todos como vistos
            </Botao>
          </div>
        </section>
      )}
    </>
  );
}
