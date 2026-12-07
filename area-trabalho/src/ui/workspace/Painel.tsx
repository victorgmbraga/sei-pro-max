/**
 * Coluna da direita: o processo aberto, com abas internas (vários processos), documentos com leitor integrado,
 * tramitações (histórico resumido do SEI) e detalhes.
 *
 * Leitor: o documento abre no MESMO endereço que o SEI usa no quadro da árvore (`#ifrArvoreHtml`). Documento HTML
 * gerado no SEI vai num quadro `sandbox` sem scripts; PDF usa o leitor do navegador. Nada é copiado nem guardado.
 * Ações de escrita (assinar, editar, enviar...) continuam na interface original: "Abrir no SEI".
 */
import { useEffect, useMemo } from 'preact/hooks';
import type { ConteudoDocumento, DetalheProcesso, DocumentoProcesso } from '../../dominio/detalhe';
import type { Processo } from '../../dominio/processos';
import { useStore } from '../../estado/store';
import type { AbaPainel } from '../../estado/workspace';
import { Alerta, Botao, BotaoIcone, Esqueleto, Marcador, Selo, Vazio } from '../componentes/basicos';
import { useDerivados, useWorkspace } from '../contexto';
import { numero, plural, prazoDe, ROTULO_NIVEL } from '../formato';
import { I, type Icone } from '../icones';

function iconeDoDocumento(d: DocumentoProcesso): Icone {
  if (d.formato === 'imagem') return 'imagem';
  if (!d.externo) return 'documento';
  return 'arquivo';
}

function rotuloPasta(id: string): string {
  const n = /(\d+)$/.exec(id)?.[1];
  return n ? `Pasta ${n}` : 'Pasta';
}

function AbasProcessos() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ abas: e.abas, aberto: e.aberto, porId: e.porId }));
  if (s.abas.length < 2) return null;
  return (
    <div class="sm-abas-proc" role="tablist" aria-label="Processos abertos">
      {s.abas.map((id) => {
        const p = s.porId.get(id);
        return (
          <button
            key={id}
            type="button"
            role="tab"
            class="sm-aba-proc"
            aria-selected={s.aberto === id}
            title={p ? `${p.protocolo} — ${p.tipo}` : id}
            onClick={() => ws.abrir(id)}
            onAuxClick={(e) => {
              if (e.button === 1) ws.fecharAba(id);
            }}
          >
            <span class="sm-trunca">{p?.protocolo ?? id}</span>
            <span
              class="fechar"
              role="button"
              aria-label={`Fechar ${p?.protocolo ?? id}`}
              onClick={(e) => {
                e.stopPropagation();
                ws.fecharAba(id);
              }}
            >
              <I n="fechar" t={12} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Cabecalho({ p, detalhe }: { p: Processo; detalhe?: DetalheProcesso }) {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  const s = useStore(ws.store, (e) => ({ fora: e.foraDaCaixa.has(p.id), maximizado: e.leitorMaximizado, estado: e.detalhes[p.id]?.estado }));
  const link = ws.fonte.linkProcesso(p);
  const pr = prazoDe(p, ctx);
  return (
    <div class="sm-painel-cab">
      <div class="sobre">
        <span>Processo</span>
        <span class="sm-mono" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '12px', color: 'var(--sm-texto-suave)' }}>
          {p.protocolo}
        </span>
        <BotaoIcone icone="copiar" rotulo="Copiar número do processo" pequeno onClick={() => ws.copiar(p.protocolo, 'Número do processo')} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: '2px' }}>
          <BotaoIcone icone="recarregar" rotulo="Recarregar do SEI" pequeno onClick={() => ws.recarregarDetalhe(p.id)} disabled={s.estado === 'carregando'} />
          <BotaoIcone icone={s.maximizado ? 'minimizar' : 'maximizar'} rotulo={s.maximizado ? 'Restaurar painel' : 'Maximizar painel'} pequeno onClick={() => ws.alternarLeitorMaximizado()} />
          <BotaoIcone icone="fechar" rotulo="Fechar painel (Esc)" pequeno onClick={() => ws.fecharAba(p.id)} />
        </span>
      </div>
      <h2>{p.sigiloso ? 'Processo sigiloso' : p.especificacao || p.tipo || p.protocolo}</h2>
      {!p.sigiloso && p.especificacao && <div class="tipo">{p.tipo || detalhe?.tipo}</div>}
      <div class="selos">
        {p.sigiloso && <Selo tom="perigo" icone="cadeado">Sigiloso</Selo>}
        {detalhe && !p.sigiloso && detalhe.nivel !== 'publico' && <Selo tom="aviso" icone="cadeado" dica={detalhe.hipotese}>{ROTULO_NIVEL[detalhe.nivel]}</Selo>}
        {p.naoVisualizado && <Selo tom="acento">Não visualizado</Selo>}
        {p.urgente && <Selo tom="perigo" icone="raio">Urgente</Selo>}
        {pr && <Selo tom={pr.tom} icone="relogio" dica={pr.dica}>{pr.texto}</Selo>}
        {p.atribuicao && <Selo icone="usuario" dica={p.atribuicao.nome}>{p.atribuicao.sigla}</Selo>}
        {s.fora ? <Selo dica="Veio de favoritos, histórico ou pesquisa">fora da caixa</Selo> : <Selo>{p.grupo === 'gerados' ? 'Gerado' : 'Recebido'}</Selo>}
        {p.marcadores.map((m) => (
          <Marcador key={m.nome} nome={m.nome} cor={m.cor} dica={m.texto ? `${m.nome}: ${m.texto}` : m.nome} />
        ))}
      </div>
      <div class="acoes">
        {link ? (
          <>
            <Botao pequeno variante="primario" icone="externo" title="Abre o processo na interface original do SEI, nesta aba" onClick={() => ws.sairParaOriginal(link)}>
              Abrir no SEI
            </Botao>
            <a class="sm-botao pequeno" href={link} target="_blank" rel="noopener noreferrer" title="Abre o processo do SEI em outra aba do navegador">
              <I n="externo" t={14} /> Nova aba
            </a>
          </>
        ) : (
          <span class="sm-fraco" style={{ fontSize: '12px' }}>
            Para editar, assinar ou enviar, abra o processo pela pesquisa do SEI.
          </span>
        )}
      </div>
    </div>
  );
}

function Quadro({ conteudo, titulo }: { conteudo: ConteudoDocumento; titulo: string }) {
  if (conteudo.tipo === 'indisponivel') {
    return (
      <Vazio
        icone="arquivo"
        titulo="Sem visualização no painel"
        acoes={
          conteudo.url ? (
            <a class="sm-botao" href={conteudo.url} target="_blank" rel="noopener noreferrer">
              <I n="baixar" t={14} /> Abrir ou baixar pelo SEI
            </a>
          ) : undefined
        }
      >
        {conteudo.motivo}
      </Vazio>
    );
  }
  if (conteudo.tipo === 'html') {
    // Demonstração: HTML fictício, num quadro sem scripts e sem a origem da página.
    return <iframe title={titulo} sandbox="" srcDoc={conteudo.html} referrerpolicy="no-referrer" />;
  }
  return conteudo.sandbox ? (
    <iframe title={titulo} src={conteudo.url} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads" referrerpolicy="same-origin" />
  ) : (
    <iframe title={titulo} src={conteudo.url} referrerpolicy="same-origin" />
  );
}

function Leitor({ idProcesso, documentos, idDoc }: { idProcesso: string; documentos: DocumentoProcesso[]; idDoc: string }) {
  const ws = useWorkspace();
  const i = documentos.findIndex((d) => d.id === idDoc);
  const d = documentos[i];
  if (!d) return null;
  const conteudo = ws.fonte.conteudo(d);
  const urlNova = conteudo.tipo === 'quadro' ? conteudo.url : conteudo.tipo === 'indisponivel' ? conteudo.url : undefined;
  return (
    <section class="sm-leitor" aria-label={`Documento ${d.titulo}`}>
      <div class="sm-leitor-cab">
        <I n={iconeDoDocumento(d)} t={15} />
        <span class="tit sm-trunca" title={`${d.titulo} (${d.numero})`}>
          {d.titulo} <span class="sm-mono sm-fraco" style={{ fontSize: '11px' }}>{d.numero}</span>
        </span>
        {d.assinado && <Selo tom="ok" icone="assinado" dica={d.assinaturas.join('\n')}>assinado</Selo>}
        <BotaoIcone icone="cima" rotulo="Documento anterior ([)" pequeno disabled={i <= 0} onClick={() => ws.documentoVizinho(-1)} />
        <BotaoIcone icone="baixo" rotulo="Próximo documento (])" pequeno disabled={i >= documentos.length - 1} onClick={() => ws.documentoVizinho(1)} />
        {urlNova && (
          <a class="sm-botao-icone pequeno" href={urlNova} target="_blank" rel="noopener noreferrer" title="Abrir o documento em outra aba" aria-label="Abrir o documento em outra aba">
            <I n="externo" t={14} />
          </a>
        )}
        <BotaoIcone icone="fechar" rotulo="Fechar documento" pequeno onClick={() => ws.abrirDocumento(idProcesso, null)} />
      </div>
      <Quadro conteudo={conteudo} titulo={d.titulo} />
    </section>
  );
}

function Documentos({ p, detalhe }: { p: Processo; detalhe: DetalheProcesso }) {
  const ws = useWorkspace();
  const idDoc = useStore(ws.store, (e) => e.documento[p.id] ?? null);
  const docs = detalhe.documentos;
  const temPastas = docs.some((d) => d.pasta);
  if (!docs.length) return <Vazio icone="documento" titulo="Processo sem documentos" />;
  let pastaAtual: string | null = null;
  const itens = [];
  for (const d of docs) {
    if (temPastas && d.pasta && d.pasta !== pastaAtual) {
      pastaAtual = d.pasta;
      itens.push(
        <li class="pasta" key={`pasta-${d.pasta}`} aria-hidden="true">
          {rotuloPasta(d.pasta)}
        </li>,
      );
    }
    itens.push(
      <li key={d.id}>
        <button type="button" class={`sm-doc${d.cancelado ? ' cancelado' : ''}`} aria-current={idDoc === d.id ? 'true' : undefined} onClick={() => ws.abrirDocumento(p.id, d.id)}>
          <span class="tipo-doc">
            <I n={iconeDoDocumento(d)} t={15} />
          </span>
          <span class="tit">
            <span title={d.titulo}>{d.titulo}</span>
            <span class="num">
              {d.numero}
              {d.unidadeGeradora ? ` · ${d.unidadeGeradora}` : ''}
              {d.cancelado ? ' · cancelado' : ''}
            </span>
          </span>
          {d.nivel !== 'publico' && <I n="cadeado" t={12} rotulo={ROTULO_NIVEL[d.nivel]} />}
          {d.assinado && (
            <span style={{ color: 'var(--sm-ok)', display: 'inline-flex' }} title={d.assinaturas.join('\n') || 'Assinado'}>
              <I n="assinado" t={14} rotulo="Assinado" />
            </span>
          )}
        </button>
      </li>,
    );
  }
  return (
    <div class={`sm-painel-corpo${idDoc ? ' sm-docs-recolhidos' : ''}`}>
      <ul class="sm-docs sm-rolagem" aria-label="Documentos do processo" style={idDoc ? undefined : { flex: 1 }}>
        {itens}
      </ul>
      {idDoc && <Leitor idProcesso={p.id} documentos={docs} idDoc={idDoc} />}
    </div>
  );
}

function Tramitacoes({ p }: { p: Processo }) {
  const ws = useWorkspace();
  const r = useStore(ws.store, (e) => e.andamentos[p.id]);
  useEffect(() => {
    ws.carregarAndamentos(p.id);
  }, [p.id]);
  if (!r || r.estado === 'carregando')
    return (
      <div style={{ padding: '16px 20px', display: 'grid', gap: '18px' }} aria-busy="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} style={{ display: 'grid', gap: '6px' }}>
            <Esqueleto largura="40%" altura={10} />
            <Esqueleto largura="85%" altura={12} />
          </div>
        ))}
      </div>
    );
  if (r.estado === 'erro')
    return (
      <div style={{ padding: '16px' }}>
        <Alerta tom="perigo" acoes={<Botao pequeno onClick={() => ws.carregarAndamentos(p.id, true)}>Tentar de novo</Botao>}>
          {r.erro}
        </Alerta>
      </div>
    );
  const itens = r.dados?.itens ?? [];
  return (
    <div class="sm-rolagem" style={{ flex: 1 }}>
      <div class="sm-fraco" style={{ padding: '12px 20px 0', fontSize: '12px' }}>
        Histórico resumido do SEI: {plural(itens.length, 'andamento', 'andamentos')}
        {r.dados && r.dados.total > itens.length ? ` de ${numero(r.dados.total)}` : ''}, do mais recente ao mais antigo.
      </div>
      <ol class="sm-linha-tempo">
        {itens.map((a, i) => (
          <li key={i} class={a.aberto ? 'aberto' : ''}>
            <div class="quando">
              <span class="sm-mono">{a.data}</span>
              <span title={a.unidadeNome}>{a.unidade}</span>
              {a.usuario && <span title={a.usuarioNome}>· {a.usuario}</span>}
              {a.aberto && <Selo tom="acento">aberto na unidade</Selo>}
            </div>
            <div class="desc">{a.descricao}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Detalhes({ p, detalhe }: { p: Processo; detalhe?: DetalheProcesso }) {
  const ws = useWorkspace();
  const { ctx } = useDerivados();
  const pr = prazoDe(p, ctx);
  return (
    <div class="sm-rolagem" style={{ flex: 1 }}>
      <dl class="sm-ficha-tecnica">
        <dt>Processo</dt>
        <dd class="sm-mono">{p.protocolo}</dd>
        <dt>Tipo</dt>
        <dd>{p.tipo || detalhe?.tipo || '—'}</dd>
        {!p.sigiloso && (
          <>
            <dt>Especificação</dt>
            <dd>{p.especificacao || '—'}</dd>
          </>
        )}
        <dt>Nível de acesso</dt>
        <dd>
          {detalhe ? ROTULO_NIVEL[detalhe.nivel] : p.sigiloso ? 'Sigiloso' : '—'}
          {detalhe?.hipotese && <span class="sm-fraco"> · {detalhe.hipotese}</span>}
        </dd>
        <dt>Na caixa</dt>
        <dd>{ws.store.get().foraDaCaixa.has(p.id) ? 'Não (fora da caixa da unidade)' : p.grupo === 'gerados' ? 'Gerado na unidade' : 'Recebido na unidade'}</dd>
        <dt>Responsável</dt>
        <dd>{p.atribuicao ? `${p.atribuicao.nome}${p.atribuicao.nome !== p.atribuicao.sigla ? ` (${p.atribuicao.sigla})` : ''}` : 'Sem atribuição'}</dd>
        {pr && (
          <>
            <dt>Prazo</dt>
            <dd>
              <Selo tom={pr.tom}>{pr.texto}</Selo>
              <span class="sm-fraco" style={{ fontSize: '12px' }}>{pr.dica}</span>
            </dd>
          </>
        )}
        {p.retornos.length > 0 && (
          <>
            <dt>Retorno programado</dt>
            <dd>{p.retornos.map((r) => r.descricao).join('; ')}</dd>
          </>
        )}
        {p.acompanhamentoEspecial && (
          <>
            <dt>Acompanhamento especial</dt>
            <dd>{p.acompanhamentoGrupo || 'Sim'}</dd>
          </>
        )}
        {p.interessados && (
          <>
            <dt>Interessados</dt>
            <dd>{p.interessados}</dd>
          </>
        )}
        {p.prioridade && (
          <>
            <dt>Prioridade</dt>
            <dd>{p.prioridade}</dd>
          </>
        )}
      </dl>
      {p.anotacao && (
        <section class="sm-secao">
          <h3>Anotação da unidade</h3>
          <div class={`sm-anotacao${p.anotacao.prioridade ? ' prioridade' : ''}`}>{p.anotacao.texto}</div>
          <div class="sm-fraco" style={{ fontSize: '12px', marginTop: '6px' }}>
            {p.anotacao.prioridade ? 'Prioritária · ' : ''}
            {p.anotacao.autor}
          </div>
        </section>
      )}
      {(p.marcadores.length > 0 || (detalhe?.marcadores.length ?? 0) > 0) && (
        <section class="sm-secao">
          <h3>Marcadores</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {p.marcadores.length
              ? p.marcadores.map((m) => <Marcador key={m.nome} nome={m.nome} cor={m.cor} dica={m.texto ? `${m.nome}: ${m.texto}` : m.nome} />)
              : detalhe!.marcadores.map((m) => <Selo key={m} icone="etiqueta">{m}</Selo>)}
          </div>
          {p.marcadores.some((m) => m.texto) && (
            <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '12px' }} class="sm-suave">
              {p.marcadores.filter((m) => m.texto).map((m) => (
                <li key={m.nome}>
                  <strong>{m.nome}:</strong> {m.texto}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {detalhe && detalhe.relacionados.length > 0 && (
        <section class="sm-secao">
          <h3>Processos relacionados</h3>
          <ul class="sm-lista-simples" style={{ margin: '0 -20px' }}>
            {detalhe.relacionados.map((r) => (
              <li key={r.protocolo}>
                <button type="button" onClick={() => void ws.localizar(r.protocolo)} title="Abrir no painel (pesquisa rápida do SEI)">
                  <I n="vinculo" t={14} />
                  <span class="sm-mono" style={{ fontSize: '12px' }}>{r.protocolo}</span>
                  <span class="sm-trunca sm-suave" style={{ flex: 1 }}>{r.descricao || r.tipo}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {detalhe && detalhe.acoesDisponiveis.length > 0 && (
        <section class="sm-secao">
          <h3>Ações que o SEI oferece neste processo</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {detalhe.acoesDisponiveis.slice(0, 40).map((a) => (
              <Selo key={a}>{a}</Selo>
            ))}
          </div>
          <p class="sm-fraco" style={{ fontSize: '12px', margin: '8px 0 0' }}>
            Nesta versão do SEI Pro Max, as ações de escrita são feitas na interface original (botão "Abrir no SEI").
          </p>
        </section>
      )}
    </div>
  );
}

export function Painel() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({
    aberto: e.aberto,
    aba: e.abaPainel,
    largura: e.prefs.larguraPainel,
    maximizado: e.leitorMaximizado,
    porId: e.porId,
    detalhes: e.detalhes,
  }));
  const p = s.aberto ? s.porId.get(s.aberto) : undefined;
  const r = s.aberto ? s.detalhes[s.aberto] : undefined;
  const nDocs = r?.dados?.documentos.length;
  const abas: Array<{ id: AbaPainel; rotulo: string; n?: number }> = useMemo(
    () => [
      { id: 'documentos', rotulo: 'Documentos', ...(nDocs !== undefined ? { n: nDocs } : {}) },
      { id: 'tramitacoes', rotulo: 'Tramitações' },
      { id: 'detalhes', rotulo: 'Detalhes' },
    ],
    [nDocs],
  );
  if (!p) return null;
  const teclasAbas = (e: KeyboardEvent) => {
    const i = abas.findIndex((a) => a.id === s.aba);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prox = abas[(i + (e.key === 'ArrowRight' ? 1 : abas.length - 1)) % abas.length]!;
      ws.definirAbaPainel(prox.id);
      ((e.currentTarget as HTMLElement).querySelector(`#sm-aba-${prox.id}`) as HTMLElement | null)?.focus();
    }
  };
  let corpo;
  if (s.aba === 'detalhes') corpo = <Detalhes p={p} detalhe={r?.dados} />;
  else if (p.sigiloso)
    corpo = (
      <Vazio
        icone="cadeado"
        titulo="Processo sigiloso"
        acoes={
          ws.fonte.linkProcesso(p) ? (
            <Botao variante="primario" icone="externo" onClick={() => ws.sairParaOriginal(ws.fonte.linkProcesso(p))}>
              Abrir no SEI
            </Botao>
          ) : undefined
        }
      >
        O SEI Pro Max não abre processos sigilosos no painel: a interface original aplica as regras de credencial de acesso.
      </Vazio>
    );
  else if (s.aba === 'tramitacoes') corpo = <Tramitacoes p={p} />;
  else if (!r || (r.estado === 'carregando' && !r.dados))
    corpo = (
      <div style={{ padding: '12px 16px', display: 'grid', gap: '14px' }} aria-busy="true" aria-label="Carregando documentos">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <Esqueleto largura={16} altura={16} />
            <Esqueleto largura={`${45 + ((i * 13) % 40)}%`} altura={12} />
          </div>
        ))}
      </div>
    );
  else if (r.estado === 'erro')
    corpo = (
      <div style={{ padding: '16px' }}>
        <Alerta
          tom="perigo"
          acoes={
            <>
              <Botao pequeno onClick={() => ws.recarregarDetalhe(p.id)}>
                Tentar de novo
              </Botao>
              {ws.fonte.linkProcesso(p) && (
                <Botao pequeno icone="externo" onClick={() => ws.sairParaOriginal(ws.fonte.linkProcesso(p))}>
                  Abrir no SEI
                </Botao>
              )}
            </>
          }
        >
          {r.erro}
        </Alerta>
      </div>
    );
  else corpo = <Documentos p={p} detalhe={r.dados!} />;

  return (
    <aside class={`sm-painel${s.maximizado ? ' maximizado' : ''}`} style={{ width: s.largura }} aria-label={`Processo ${p.protocolo}`}>
      <AbasProcessos />
      <Cabecalho p={p} detalhe={r?.dados} />
      <div class="sm-abas" role="tablist" aria-label="Seções do processo" onKeyDown={teclasAbas}>
        {abas.map((a) => (
          <button
            key={a.id}
            id={`sm-aba-${a.id}`}
            type="button"
            role="tab"
            class="sm-aba"
            aria-selected={s.aba === a.id}
            aria-controls="sm-painel-conteudo"
            tabIndex={s.aba === a.id ? 0 : -1}
            onClick={() => ws.definirAbaPainel(a.id)}
          >
            {a.rotulo}
            {a.n !== undefined && <span class="n">{a.n}</span>}
          </button>
        ))}
      </div>
      <div id="sm-painel-conteudo" role="tabpanel" aria-labelledby={`sm-aba-${s.aba}`} class="sm-painel-corpo">
        {corpo}
      </div>
    </aside>
  );
}
