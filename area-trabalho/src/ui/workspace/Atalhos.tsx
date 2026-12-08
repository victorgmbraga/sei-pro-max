/**
 * Atalhos configuráveis na interface (Fase 2 · A): as teclas em uso (`useTeclas`) e a seção "Atalhos de teclado" das
 * Configurações. O registro e as regras ficam em `dominio/atalhos.ts`.
 */
import { useMemo, useRef, useState } from 'preact/hooks';
import { COMANDOS, definicaoComando, rotuloTecla, teclasEfetivas, trocarTecla, type IdComando } from '../../dominio/atalhos';
import { useStore } from '../../estado/store';
import { Botao, Kbd } from '../componentes/basicos';
import { useWorkspace } from '../contexto';

/** Tecla em uso de cada comando (já com as escolhas do usuário), no formato de exibição (`J`, `/`, `?`). */
export function useTeclas(): Record<IdComando, string> {
  const ws = useWorkspace();
  const escolhas = useStore(ws.store, (e) => e.prefs.atalhos);
  return useMemo(() => {
    const t = teclasEfetivas(escolhas);
    const saida = {} as Record<IdComando, string>;
    for (const c of COMANDOS) saida[c.id] = rotuloTecla(t[c.id]);
    return saida;
  }, [escolhas]);
}

/** Teclas que só modificam (ou ainda não formam caractere): a captura continua esperando. */
const SO_MODIFICADOR = /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|NumLock|Dead|Process|Unidentified)$/;

export function SecaoAtalhos() {
  const ws = useWorkspace();
  const escolhas = useStore(ws.store, (e) => e.prefs.atalhos);
  const teclas = useTeclas();
  const [capturando, setCapturando] = useState<IdComando | null>(null);
  const [mensagem, setMensagem] = useState('');
  const cancelado = useRef(false);

  const capturar = (id: IdComando) => (e: KeyboardEvent) => {
    if (e.key === 'Tab') return; // Tab segue o foco (e o blur cancela a captura): ninguém fica preso aqui.
    // Nada da captura chega aos atalhos do workspace nem ao SEI.
    e.preventDefault();
    e.stopPropagation();
    if (SO_MODIFICADOR.test(e.key)) return;
    const desc = definicaoComando(id).descricao;
    if (e.key === 'Escape') {
      cancelado.current = true;
      setCapturando(null);
      setMensagem(`Alteração cancelada. "${desc}" continua com ${teclas[id]}.`);
      return;
    }
    const r = trocarTecla(escolhas, id, e);
    if ('motivo' in r) {
      setMensagem(
        r.motivo === 'conflito' && r.outro
          ? `A tecla ${rotuloTecla(e.key)} já é de "${definicaoComando(r.outro).descricao}". Escolha outra ou altere aquela antes.`
          : r.motivo === 'modificador'
            ? 'Use uma tecla sozinha, sem Ctrl, Alt ou ⌘. Pressione outra tecla, ou Esc para cancelar.'
            : 'Esta tecla não pode ser atalho (Esc, Tab, Enter, espaço e setas são reservadas). Pressione uma letra, um número ou um sinal.',
      );
      return;
    }
    ws.mudarPrefs({ atalhos: r.escolhas });
    setCapturando(null);
    const nova = teclasEfetivas(r.escolhas)[id];
    setMensagem(`"${desc}" agora é ${rotuloTecla(nova)}.`);
  };

  const restaurar = (id: IdComando) => {
    const novas = { ...escolhas };
    delete novas[id];
    ws.mudarPrefs({ atalhos: novas });
    setMensagem(`"${definicaoComando(id).descricao}" voltou a ${rotuloTecla(definicaoComando(id).padrao)}.`);
  };

  const alterados = Object.keys(escolhas).length;
  return (
    <section aria-labelledby="sm-atalhos-titulo">
      <h2 id="sm-atalhos-titulo">Atalhos de teclado</h2>
      <p class="ajuda">
        Uma tecla por comando: letra, número ou sinal, sem Ctrl, Alt ou ⌘. Ctrl+K (paleta), Alt+Shift+M (sair), Esc, Tab, Enter, espaço e setas são fixos. Os atalhos de
        letra não agem enquanto o cursor está num campo de texto.
      </p>
      <table class="sm-tabela-simples sm-atalhos">
        <thead>
          <tr>
            <th scope="col">Comando</th>
            <th scope="col">Tecla</th>
            <th scope="col">
              <span class="sm-so-leitor">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {COMANDOS.map((c) => {
            const emCaptura = capturando === c.id;
            const alterado = escolhas[c.id] !== undefined;
            return (
              <tr key={c.id} data-comando={c.id}>
                <td>{c.descricao}</td>
                <td class="tecla">
                  <Kbd>{teclas[c.id]}</Kbd>
                  {alterado && <span class="sm-fraco"> (padrão {rotuloTecla(c.padrao)})</span>}
                </td>
                <td class="acoes">
                  <Botao
                    pequeno
                    variante={emCaptura ? 'primario' : 'padrao'}
                    aria-label={emCaptura ? `Pressione a nova tecla para ${c.descricao}; Esc cancela` : `Alterar a tecla de ${c.descricao}`}
                    aria-pressed={emCaptura}
                    onClick={() => {
                      cancelado.current = false;
                      setCapturando(emCaptura ? null : c.id);
                      setMensagem(emCaptura ? '' : `Pressione a nova tecla para "${c.descricao}". Esc cancela.`);
                    }}
                    onKeyDown={emCaptura ? capturar(c.id) : undefined}
                    onBlur={() => {
                      if (emCaptura) {
                        setCapturando(null);
                        if (!cancelado.current) setMensagem('');
                      }
                    }}
                  >
                    {emCaptura ? 'Pressione uma tecla…' : 'Alterar'}
                  </Botao>
                  <Botao pequeno variante="fantasma" disabled={!alterado} aria-label={`Restaurar a tecla padrão de ${c.descricao}`} onClick={() => restaurar(c.id)}>
                    Restaurar padrão
                  </Botao>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p class="sm-atalhos-mensagem" role="status" aria-live="polite">
        {mensagem}
      </p>
      <Botao
        icone="recarregar"
        disabled={!alterados}
        onClick={() => {
          ws.mudarPrefs({ atalhos: {} });
          setCapturando(null);
          setMensagem('Todos os atalhos voltaram ao padrão.');
        }}
      >
        Restaurar todos os atalhos
      </Botao>
    </section>
  );
}

/** Dica do leitor vazio com as teclas de documento anterior/próximo configuradas. */
export function DicaDocumentos() {
  const t = useTeclas();
  return (
    <>
      Escolha um documento na árvore. Com <Kbd>{t.documentoAnterior}</Kbd> e <Kbd>{t.documentoProximo}</Kbd> você passa de um documento a outro.
    </>
  );
}
