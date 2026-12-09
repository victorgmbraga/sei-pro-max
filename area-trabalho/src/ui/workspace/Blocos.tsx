/**
 * Blocos da unidade (de assinatura, de reunião ou internos), lidos da tela do SEI (todas as páginas, com o filtro de
 * estado que a tela do SEI guarda). Só leitura: o número abre o bloco na interface original, onde ficam assinar,
 * disponibilizar, concluir e as demais ações. A seta mostra os itens do bloco (documentos ou processos).
 */
import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { DESTINO_DO_BLOCO } from '../../adaptadores/fonte';
import { ESTADOS_BLOCO, filtrarBlocos, TIPOS_BLOCO, type Bloco, type ItemDoBloco, type TipoBloco, type UnidadeDoBloco } from '../../dominio/blocos';
import { useStore } from '../../estado/store';
import { Alerta, Botao, Carregando, Selo, Vazio } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { numero, plural } from '../formato';
import { I } from '../icones';

const TOM: Record<string, 'info' | 'aviso' | 'ok' | undefined> = { Disponibilizado: 'info', Recebido: 'aviso', Retornado: 'ok' };
const ICONE = { assinatura: 'caneta', reuniao: 'camadas', interno: 'pasta' } as const;

function Unidade({ u }: { u: UnidadeDoBloco }) {
  return (
    <abbr title={u.nome || undefined} class="sm-sigla">
      {u.sigla}
    </abbr>
  );
}

export function Blocos({ tipo }: { tipo: TipoBloco }) {
  const ws = useWorkspace();
  const blocos = useStore(ws.store, (e) => e.blocos[tipo]);
  const [busca, setBusca] = useState('');
  const [estados, setEstados] = useState<ReadonlySet<string>>(new Set());
  const nomes = TIPOS_BLOCO[tipo];
  const todos = blocos?.dados ?? [];
  const contagem = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of todos) m.set(b.estado, (m.get(b.estado) ?? 0) + 1);
    return m;
  }, [todos]);
  // Os estados do SEI na ordem dele; um estado que o SEI escreva diferente também aparece (nada é descartado).
  const opcoes = [...ESTADOS_BLOCO.filter((e) => contagem.has(e)), ...[...contagem.keys()].filter((e) => !(ESTADOS_BLOCO as readonly string[]).includes(e))];
  const visiveis = useMemo(() => filtrarBlocos(todos, busca, estados), [todos, busca, estados]);
  const abrirNoSei = () => ws.abrirTelaDoSei(DESTINO_DO_BLOCO[tipo], nomes.menu);
  const reler = () => ws.carregarBlocos(tipo, true);
  const alternar = (e: string) => {
    const novo = new Set(estados);
    if (novo.has(e)) novo.delete(e);
    else novo.add(e);
    setEstados(novo);
  };

  let corpo;
  if (!blocos || blocos.estado === 'carregando') corpo = <Vazio icone="carregando" titulo={`Lendo os ${nomes.titulo.toLowerCase()} do SEI…`} />;
  else if (blocos.estado === 'erro')
    corpo = (
      <Vazio
        icone="alerta"
        titulo={`Não foi possível ler os ${nomes.titulo.toLowerCase()}`}
        acoes={
          <>
            <Botao variante="primario" icone="recarregar" onClick={reler}>
              Tentar de novo
            </Botao>
            <Botao icone="voltar" onClick={abrirNoSei}>
              Abrir no SEI
            </Botao>
          </>
        }
      >
        {blocos.erro}
      </Vazio>
    );
  else if (!todos.length)
    corpo = (
      <Vazio icone={ICONE[tipo]} titulo="Nenhum bloco" acoes={<Botao icone="voltar" onClick={abrirNoSei}>Abrir no SEI</Botao>}>
        A tela de {nomes.menu} do SEI não trouxe nenhum bloco com o filtro de estado que ela guarda.
      </Vazio>
    );
  else corpo = <Tabela tipo={tipo} blocos={visiveis} />;

  const lendo = !!blocos?.lendo;
  const parcial = blocos?.estado === 'pronto' && !lendo && blocos.total !== undefined && blocos.lidos !== undefined && blocos.lidos < blocos.total;
  const porque =
    blocos?.motivo === 'falha' ? 'A leitura de uma das páginas falhou.' : blocos?.motivo === 'limite' ? 'Listas tão longas não são lidas inteiras aqui.' : 'A lista mudou no SEI durante a leitura.';

  return (
    <div class="sm-pagina sm-blocos">
      <div class="topo">
        <h1>{nomes.titulo}</h1>
        <div class="acoes">
          <Botao pequeno icone="recarregar" onClick={reler} disabled={!blocos || blocos.estado === 'carregando'}>
            Atualizar
          </Botao>
          <Botao pequeno icone="voltar" onClick={abrirNoSei}>
            Abrir no SEI
          </Botao>
        </div>
      </div>
      <p class="ajuda">
        Os blocos da unidade, como a tela do SEI os lista (com o filtro de estado que ela guarda). A seta mostra os {nomes.itens} do bloco.{' '}
        {tipo === 'assinatura' ? 'Assinar, disponibilizar e concluir continuam no SEI' : 'As ações do bloco continuam no SEI'}: o número abre o bloco lá.
      </p>
      {lendo && (
        <Alerta tom="info">
          Lendo as demais páginas dos {nomes.menu} no SEI ({numero(blocos.lidos ?? 0)} de {numero(blocos.total ?? 0)}).
        </Alerta>
      )}
      {parcial && (
        <Alerta
          tom="aviso"
          acoes={
            <>
              {blocos.motivo !== 'limite' && (
                <Botao pequeno icone="recarregar" onClick={reler}>
                  Ler de novo
                </Botao>
              )}
              <Botao pequeno icone="voltar" onClick={abrirNoSei}>
                Ver todos no SEI
              </Botao>
            </>
          }
        >
          O SEI informa {plural(blocos.total!, 'bloco', 'blocos')}; aqui estão {numero(blocos.lidos!)}. {porque}
        </Alerta>
      )}
      {todos.length > 0 && (
        <div class="filtros">
          <label class="sm-so-leitor" for="sm-blocos-busca">
            Filtrar blocos
          </label>
          <input
            id="sm-blocos-busca"
            class="sm-entrada"
            type="search"
            placeholder="Filtrar por número, descrição, unidade ou grupo"
            value={busca}
            onInput={(e) => setBusca((e.currentTarget as HTMLInputElement).value)}
            autocomplete="off"
          />
          <div class="sm-filtros" role="group" aria-label="Estado do bloco">
            {opcoes.map((e) => (
              <button key={e} type="button" class="sm-ficha" aria-pressed={estados.has(e)} onClick={() => alternar(e)}>
                {e} <span class="n">{numero(contagem.get(e) ?? 0)}</span>
              </button>
            ))}
          </div>
          <span class="resumo" aria-live="polite">
            {visiveis.length === todos.length ? plural(todos.length, 'bloco', 'blocos') : `${numero(visiveis.length)} de ${plural(todos.length, 'bloco', 'blocos')}`}
          </span>
        </div>
      )}
      {corpo}
    </div>
  );
}

function Tabela({ tipo, blocos }: { tipo: TipoBloco; blocos: readonly Bloco[] }) {
  const ws = useWorkspace();
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set());
  if (!blocos.length) return <Vazio icone="busca" titulo="Nenhum bloco com esse filtro" />;
  const itens = TIPOS_BLOCO[tipo].itens;
  const alternar = (b: Bloco) => {
    const novo = new Set(abertos);
    if (novo.has(b.id)) novo.delete(b.id);
    else {
      novo.add(b.id);
      ws.carregarItensDoBloco(tipo, b.id);
    }
    setAbertos(novo);
  };
  return (
    <div class="rolagem">
      <table class="sm-tabela-simples">
        <caption class="sm-so-leitor">{TIPOS_BLOCO[tipo].titulo}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span class="sm-so-leitor">{itens[0]!.toUpperCase() + itens.slice(1)}</span>
            </th>
            <th scope="col">Número</th>
            <th scope="col">Estado</th>
            <th scope="col">Descrição</th>
            <th scope="col">Geradora</th>
            <th scope="col">Disponibilizado para</th>
            <th scope="col">Grupo</th>
          </tr>
        </thead>
        <tbody>
          {blocos.map((b) => {
            const aberto = abertos.has(b.id);
            return (
              <Fragment key={b.id}>
                <tr class={aberto ? 'aberto' : undefined}>
                  <td class="expandir">
                    <button
                      type="button"
                      class="sm-botao-icone pequeno"
                      aria-expanded={aberto}
                      aria-controls={`sm-bloco-${b.id}`}
                      aria-label={`${itens[0]!.toUpperCase() + itens.slice(1)} do bloco ${b.numero}`}
                      title={aberto ? `Esconder os ${itens}` : `Mostrar os ${itens}`}
                      onClick={() => alternar(b)}
                    >
                      <I n={aberto ? 'baixo' : 'direita'} t={14} />
                    </button>
                  </td>
                  <th scope="row" class="sm-mono">
                    {b.link ? (
                      <button type="button" class="sm-link" title="Abrir o bloco no SEI" onClick={() => ws.sairParaOriginal(b.link)}>
                        {b.numero}
                      </button>
                    ) : (
                      b.numero
                    )}
                  </th>
                  <td>
                    <Selo tom={TOM[b.estado]}>{b.estado}</Selo>
                  </td>
                  <td class="descricao">{b.descricao || <span class="fraco">Sem descrição</span>}</td>
                  <td>
                    <Unidade u={b.geradora} />
                  </td>
                  <td>
                    {b.disponibilizado.length ? (
                      <span class="unidades">
                        {b.disponibilizado.map((u, i) => (
                          <Unidade key={`${u.sigla}-${i}`} u={u} />
                        ))}
                      </span>
                    ) : (
                      <span class="fraco">—</span>
                    )}
                  </td>
                  <td>{b.grupo || <span class="fraco">—</span>}</td>
                </tr>
                {aberto && (
                  <tr class="documentos" id={`sm-bloco-${b.id}`}>
                    <td colSpan={7}>
                      <Itens tipo={tipo} bloco={b} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Linhas({ textos, vazio }: { textos: readonly string[]; vazio: string }) {
  if (!textos.length) return <span class="fraco">{vazio}</span>;
  return (
    <ul class="sm-lista-curta">
      {textos.map((a, i) => (
        <li key={i}>{a}</li>
      ))}
    </ul>
  );
}

function Itens({ tipo, bloco }: { tipo: TipoBloco; bloco: Bloco }) {
  const ws = useWorkspace();
  const r = useStore(ws.store, (e) => e.itensBloco[`${tipo}:${bloco.id}`]);
  const assinatura = tipo === 'assinatura';
  const { itens: nome } = TIPOS_BLOCO[tipo];
  if (!r || r.estado === 'carregando') return <Carregando texto={`Lendo os ${nome} do bloco no SEI…`} />;
  if (r.estado === 'erro')
    return (
      <Alerta
        tom="perigo"
        acoes={
          <Botao pequeno icone="recarregar" onClick={() => ws.carregarItensDoBloco(tipo, bloco.id, true)}>
            Tentar de novo
          </Botao>
        }
      >
        {r.erro}
      </Alerta>
    );
  const { itens, total, incompleto } = r.dados!;
  const abrirBloco = bloco.link ? (
    <Botao pequeno icone={assinatura ? 'caneta' : 'voltar'} onClick={() => ws.sairParaOriginal(bloco.link)}>
      {assinatura ? 'Assinar no SEI' : 'Abrir no SEI'}
    </Botao>
  ) : null;
  return (
    <div class="sm-bloco-documentos">
      <div class="topo">
        <span>
          {plural(total, nome.slice(0, -1), nome)}
          {incompleto && ` (aqui, os da 1ª página da tela do SEI)`}
        </span>
        {abrirBloco}
      </div>
      {itens.length ? (
        <table class="sm-tabela-simples">
          <caption class="sm-so-leitor">
            {nome[0]!.toUpperCase() + nome.slice(1)} do bloco {bloco.numero}
          </caption>
          <thead>
            <tr>
              <th scope="col">Seq.</th>
              {assinatura && <th scope="col">Documento</th>}
              {assinatura ? <th scope="col">Tipo</th> : <th scope="col">Processo</th>}
              {assinatura ? <th scope="col">Processo</th> : <th scope="col">Tipo</th>}
              {assinatura && <th scope="col">Assinaturas</th>}
              <th scope="col">Anotações</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((d: ItemDoBloco) => {
              const processo = (
                <button type="button" class="sm-link sm-mono" title={assinatura ? 'Abrir o processo no painel, neste documento' : 'Abrir o processo no painel'} onClick={() => ws.abrirItemDoBloco(d)}>
                  {d.processo.protocolo}
                </button>
              );
              return (
                <tr key={`${d.processo.id}-${d.documento?.id ?? ''}-${d.seq}`}>
                  <td>{d.seq}</td>
                  {assinatura ? (
                    <>
                      <th scope="row" class="sm-mono">
                        {d.documento!.numero}
                      </th>
                      <td>{d.tipo}</td>
                      <td>{processo}</td>
                      <td>
                        <Linhas textos={d.documento!.assinaturas} vazio="Nenhuma" />
                      </td>
                    </>
                  ) : (
                    <>
                      <th scope="row">{processo}</th>
                      <td>{d.tipo}</td>
                    </>
                  )}
                  <td>
                    <Linhas textos={d.anotacoes} vazio="—" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p class="fraco">O SEI não mostrou nenhum item neste bloco.</p>
      )}
    </div>
  );
}
