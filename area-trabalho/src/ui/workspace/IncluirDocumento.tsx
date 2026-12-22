/**
 * Formulário de "Incluir documento" (Entrega 3 · B), dentro do diálogo de ação (`Acoes.tsx`): tipo (lista longa, com
 * filtro por digitação), descrição, número, nome na árvore, nível de acesso (restrito pede a hipótese legal) e
 * documento modelo. O texto do documento continua no editor do SEI. O que se digita fica só no estado do diálogo.
 */
import { useEffect, useRef } from 'preact/hooks';
import { Selecao } from '../componentes/basicos';
import { LIMITE_DOCUMENTO, type ListaOpcoesAcao, type OpcaoAcao } from '../../dominio/acoes';
import type { Processo } from '../../dominio/processos';
import type { Remoto } from '../../estado/workspace';
import { useWorkspace } from '../contexto';
import { filtrarTipos, type ValoresDocumento } from '../formularioDocumento';
import { Campo, Contador, Opcoes } from './Acoes';

/** Quantas linhas a lista de tipos mostra de uma vez. */
const LINHAS_TIPOS = 7;

export function FormularioIncluirDocumento({
  p,
  v,
  mudar,
  opcoes,
}: {
  p: Processo;
  v: ValoresDocumento;
  mudar: (novo: ValoresDocumento) => void;
  opcoes: Partial<Record<ListaOpcoesAcao, Remoto<OpcaoAcao[]>>>;
}) {
  const ws = useWorkspace();
  const restrito = v.nivel === 'restrito';
  // Listas de apoio: os tipos ao abrir; as hipóteses só quando o usuário escolhe "Restrito".
  useEffect(() => {
    ws.carregarOpcoesAcao('tipos_documento', p.id);
  }, [p.id]);
  useEffect(() => {
    if (restrito) ws.carregarOpcoesAcao('hipoteses_legais', p.id);
  }, [restrito, p.id]);
  // Os tipos chegam depois de o diálogo pôr o foco no primeiro campo: se ninguém mexeu ainda, o foco vai ao filtro.
  const tiposProntos = opcoes.tipos_documento?.estado === 'pronto';
  const filtro = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = filtro.current;
    if (!tiposProntos || !el) return;
    const ativo = (el.getRootNode() as ShadowRoot | Document).activeElement;
    const form = el.closest('form');
    const intocado = !v.descricao && !v.numero && !v.nomeArvore && !v.documentoModelo;
    if (intocado && (!ativo || ativo === form?.closest('[role="dialog"]') || (ativo as HTMLElement).id === 'sm-doc-descricao')) el.focus();
  }, [tiposProntos]);

  const campo = <K extends keyof ValoresDocumento>(k: K, valor: ValoresDocumento[K]) => mudar({ ...v, [k]: valor });
  const texto = (e: Event) => (e.currentTarget as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;

  const rTipos = opcoes.tipos_documento;
  const tipos = rTipos?.dados ?? [];
  const filtrados = filtrarTipos(tipos, v.filtroTipo);
  const escolhido = tipos.find((t) => t.id === v.tipoId);
  const rHipoteses = opcoes.hipoteses_legais;

  // No filtro: Enter escolhe o primeiro da lista filtrada (sem enviar o formulário); seta para baixo vai à lista.
  const teclasFiltro = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const primeiro = filtrados[0];
      if (primeiro) mudar({ ...v, tipoId: primeiro.id });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const lista = (e.currentTarget as HTMLElement).closest('.sm-tipos-documento')?.querySelector<HTMLSelectElement>('select');
      lista?.focus();
      if (lista && !v.tipoId && filtrados[0]) mudar({ ...v, tipoId: filtrados[0].id });
    }
  };

  return (
    <>
      <fieldset class="sm-grupo-form sm-tipos-documento">
        <legend>Tipo do documento</legend>
        <Opcoes r={rTipos} aoTentar={() => ws.carregarOpcoesAcao('tipos_documento', p.id, true)} nome="os tipos de documento" />
        {rTipos?.estado === 'pronto' && (
          <>
            <input
              ref={filtro}
              id="sm-doc-filtro"
              class="sm-entrada"
              type="search"
              name="filtroTipo"
              autoComplete="off"
              spellcheck={false}
              aria-label="Filtrar tipos de documento"
              aria-controls="sm-doc-tipo"
              placeholder="Digite para filtrar (ex.: despacho, ofício)"
              value={v.filtroTipo}
              onInput={(e) => campo('filtroTipo', texto(e))}
              onKeyDown={teclasFiltro}
            />
            <select
              id="sm-doc-tipo"
              name="tipoDocumento"
              class="sm-entrada sm-lista-tipos"
              size={LINHAS_TIPOS}
              aria-label="Tipo do documento"
              aria-describedby="sm-doc-tipo-ajuda"
              value={v.tipoId}
              onChange={(e) => campo('tipoId', texto(e))}
            >
              {filtrados.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
            <p class="ajuda sm-suave" id="sm-doc-tipo-ajuda" aria-live="polite">
              {!filtrados.length
                ? 'Nenhum tipo com esse nome.'
                : escolhido
                  ? `Escolhido: ${escolhido.nome}.`
                  : `${filtrados.length} de ${tipos.length} tipos. Enter no filtro escolhe o primeiro.`}
            </p>
          </>
        )}
      </fieldset>
      <Campo
        rotulo="Descrição (opcional)"
        id="sm-doc-descricao"
        contador={<Contador n={v.descricao.trim().length} max={LIMITE_DOCUMENTO.descricao} />}
      >
        <input
          id="sm-doc-descricao"
          name="descricao"
          class="sm-entrada"
          type="text"
          maxLength={LIMITE_DOCUMENTO.descricao}
          value={v.descricao}
          onInput={(e) => campo('descricao', texto(e))}
        />
      </Campo>
      <div class="sm-campos-lado">
        <Campo rotulo="Número (opcional)" id="sm-doc-numero" ajuda="Só nos tipos numerados por quem cria.">
          <input
            id="sm-doc-numero"
            name="numero"
            class="sm-entrada"
            type="text"
            maxLength={LIMITE_DOCUMENTO.numero}
            value={v.numero}
            aria-describedby="sm-doc-numero-ajuda"
            onInput={(e) => campo('numero', texto(e))}
          />
        </Campo>
        <Campo rotulo="Nome na árvore (opcional)" id="sm-doc-nome-arvore">
          <input
            id="sm-doc-nome-arvore"
            name="nomeArvore"
            class="sm-entrada"
            type="text"
            maxLength={LIMITE_DOCUMENTO.nomeArvore}
            value={v.nomeArvore}
            onInput={(e) => campo('nomeArvore', texto(e))}
          />
        </Campo>
      </div>
      <fieldset class="sm-grupo-form">
        <legend>Nível de acesso</legend>
        <div class="sm-opcoes-linha">
          {(
            [
              ['publico', 'Público'],
              ['restrito', 'Restrito'],
            ] as const
          ).map(([valor, rotulo]) => (
            <label key={valor}>
              <input type="radio" name="nivel" value={valor} checked={v.nivel === valor} onChange={() => campo('nivel', valor)} />
              {rotulo}
            </label>
          ))}
        </div>
        {restrito && <Opcoes r={rHipoteses} aoTentar={() => ws.carregarOpcoesAcao('hipoteses_legais', p.id, true)} nome="as hipóteses legais" />}
        {restrito && rHipoteses?.estado === 'pronto' && (
          <Campo rotulo="Hipótese legal" id="sm-doc-hipotese">
            <Selecao id="sm-doc-hipotese" name="hipotese" value={v.hipoteseId} onChange={(e) => campo('hipoteseId', texto(e))}>
              <option value="">Escolha a hipótese legal…</option>
              {(rHipoteses.dados ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
        )}
      </fieldset>
      <Campo
        rotulo="Documento modelo (nº SEI, opcional)"
        id="sm-doc-modelo"
        ajuda="O texto do documento modelo vira o texto inicial. Em branco, o documento nasce sem texto. O texto se escreve depois, no editor do SEI."
      >
        <input
          id="sm-doc-modelo"
          name="documentoModelo"
          class="sm-entrada"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellcheck={false}
          placeholder="Ex.: 0123456"
          value={v.documentoModelo}
          aria-describedby="sm-doc-modelo-ajuda"
          onInput={(e) => campo('documentoModelo', texto(e))}
        />
      </Campo>
    </>
  );
}
