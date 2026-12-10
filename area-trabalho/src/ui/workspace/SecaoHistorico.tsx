/** Configurações → Histórico: registrar ou não os processos abertos, contagem e "Apagar o histórico" (com confirmação). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore } from '../../estado/store';
import { HISTORICO_SEM_USUARIO, LIMITE_HISTORICO } from '../../persistencia/historico';
import { Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { numero } from '../formato';
import { I } from '../icones';

export function SecaoHistorico() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ registrar: e.prefs.registrarHistorico, ...e.historicoLocal }));
  const [confirmando, setConfirmando] = useState(false);
  const confirmar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmando) confirmar.current?.focus();
  }, [confirmando]);
  const n = s.registros ?? 0;
  return (
    <section aria-labelledby="sm-cfg-historico">
      <h2 id="sm-cfg-historico">
        <I n="historico" t={16} /> Histórico
      </h2>
      <p class="ajuda">
        A visão Histórico lista os processos que você abriu, no painel ou na interface original do SEI: número, tipo, especificação, unidade e quando abriu, nunca o conteúdo. Processos sigilosos
        não entram. Fica só neste navegador, separado por SEI e usuário, até {numero(LIMITE_HISTORICO)} processos; passando disso, saem os abertos há mais tempo.
      </p>
      {!s.disponivel ? (
        <p class="ajuda">{HISTORICO_SEM_USUARIO}</p>
      ) : (
        <>
          <div class="sm-campo">
            <div class="textos">
              <span id="sm-historico-rotulo">Registrar os processos que abro</span>
              <span>Desligado, nada novo entra; o que já está no histórico continua lá.</span>
            </div>
            <input type="checkbox" checked={s.registrar} aria-labelledby="sm-historico-rotulo" onChange={() => ws.mudarPrefs({ registrarHistorico: !s.registrar })} />
          </div>
          <div class="sm-campo">
            <div class="textos">
              <span>Processos no histórico: {s.registros === null ? '…' : numero(n)}</span>
            </div>
            {!confirmando && (
              <Botao icone="fechar" disabled={!n} onClick={() => setConfirmando(true)}>
                Apagar o histórico
              </Botao>
            )}
          </div>
          {confirmando && (
            <div class="sm-alerta perigo" role="alertdialog" aria-labelledby="sm-cfg-historico-conf">
              <I n="alerta" t={16} />
              <div class="texto" id="sm-cfg-historico-conf">
                Apagar o histórico deste SEI e usuário ({n === 1 ? '1 processo' : `${numero(n)} processos`})? Não dá para desfazer. Nada muda no SEI.
              </div>
              <div class="acoes">
                <button
                  ref={confirmar}
                  type="button"
                  class="sm-botao pequeno primario perigo"
                  onClick={() => {
                    setConfirmando(false);
                    void ws.apagarHistorico();
                  }}
                >
                  Apagar o histórico
                </button>
                <Botao pequeno variante="fantasma" onClick={() => setConfirmando(false)}>
                  Cancelar
                </Botao>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
