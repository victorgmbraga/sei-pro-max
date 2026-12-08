/**
 * Paleta de comandos (Ctrl+K): ir para visões, abrir processos carregados, localizar no SEI por número, filtros
 * salvos e ações de tela. E o diálogo de atalhos (?).
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { normalizarTexto } from '../../../../sei-comum/src/texto';
import { ROTULO_ACAO } from '../../dominio/acoes';
import { VISAO_CONFIGURACOES, VISOES } from '../../dominio/visoes';
import { useStore } from '../../estado/store';
import { BotaoIcone, Kbd } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { acoesDoProcesso } from '../formularioAcao';
import { I, type Icone } from '../icones';
import { ICONE_ACAO, useAcoes } from './Acoes';

interface Comando {
  id: string;
  grupo: string;
  rotulo: string;
  sub?: string;
  icone: Icone;
  chaves: string;
  executar(): void;
}

const pareceNumero = (q: string) => (q.replace(/\D/g, '').length >= 5 ? q.trim() : '');

export function Paleta() {
  const ws = useWorkspace();
  const acoesProcesso = useAcoes();
  const s = useStore(ws.store, (e) => ({
    porId: e.porId,
    filtros: e.prefs.filtrosSalvos,
    prefs: e.prefs,
    localizando: e.localizando,
    busca: e.busca,
    aberto: e.aberto,
    telaCheia: e.leitorMaximizado,
    detalheAberto: e.aberto ? e.detalhes[e.aberto]?.dados : undefined,
  }));
  const [q, setQ] = useState('');
  const [ativo, setAtivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => entrada.current?.focus(), []);

  const fechar = () => ws.abrirPaleta(false);
  const comandos = useMemo<Comando[]>(() => {
    const base: Comando[] = [];
    // Ações do processo aberto: só abrem o diálogo (formulário → prévia → confirmação). Nada é gravado daqui.
    const pAberto = s.aberto ? s.porId.get(s.aberto) : undefined;
    if (pAberto) {
      for (const t of acoesDoProcesso(pAberto, s.detalheAberto)) {
        base.push({
          id: `acao:${t}`,
          grupo: 'Processo aberto',
          rotulo: `${ROTULO_ACAO[t]}…`,
          sub: pAberto.protocolo,
          icone: ICONE_ACAO[t],
          chaves: `${ROTULO_ACAO[t]} acao processo aberto ${t}`,
          executar: () => {
            fechar();
            acoesProcesso.abrir(t, pAberto.id);
          },
        });
      }
    }
    for (const v of [...VISOES, VISAO_CONFIGURACOES]) {
      base.push({ id: `v:${v.id}`, grupo: 'Ir para', rotulo: v.rotulo, sub: v.tipo === 'nativo' ? 'interface original' : undefined, icone: v.icone, chaves: `${v.rotulo} ${v.dica}`, executar: () => { ws.definirVisao(v.id); fechar(); } });
    }
    for (const f of s.filtros) {
      base.push({ id: `f:${f.id}`, grupo: 'Filtros salvos', rotulo: f.nome, sub: f.busca, icone: 'filtro', chaves: `${f.nome} ${f.busca}`, executar: () => ws.aplicarFiltro(f.id) });
    }
    const acoes: Array<[string, Icone, string, () => void]> = [
      ['Tema claro', 'sol', 'tema claro aparencia', () => ws.mudarPrefs({ tema: 'claro' })],
      ['Tema escuro', 'lua', 'tema escuro noturno aparencia', () => ws.mudarPrefs({ tema: 'escuro' })],
      ['Tema automático (sistema)', 'monitor', 'tema automatico sistema', () => ws.mudarPrefs({ tema: 'auto' })],
      [s.prefs.densidade === 'compacta' ? 'Densidade confortável' : 'Densidade compacta', 'linhas', 'densidade compacta confortavel linhas', () => ws.mudarPrefs({ densidade: s.prefs.densidade === 'compacta' ? 'confortavel' : 'compacta' })],
      ['Exibir como tabela', 'tabela', 'modo tabela', () => ws.mudarPrefs({ modoLista: 'tabela' })],
      ['Exibir como lista compacta', 'lista', 'modo lista compacta', () => ws.mudarPrefs({ modoLista: 'compacta' })],
      ['Exibir como quadro (Kanban)', 'quadro', 'modo quadro kanban', () => ws.mudarPrefs({ modoLista: 'quadro' })],
      ['Recarregar a caixa do SEI', 'recarregar', 'recarregar atualizar caixa', () => void ws.carregar()],
      ['Limpar filtros', 'fechar', 'limpar filtro busca', () => ws.definirBusca('')],
      // Fase 2 · C
      ['Novos desde a última visita', 'caixa', 'novos novidades chegaram visita recebidos', () => { ws.definirVisao('recebidos'); ws.definirBusca('novo:visita'); }],
      ['Marcar todos como vistos', 'ok', 'marcar todos vistos novos zerar visita', () => ws.marcarTodosVistos()],
      [s.prefs.previaConteudo ? 'Desligar a prévia do conteúdo' : 'Ligar a prévia do conteúdo', 'documento', 'previa conteudo documento passar mouse trecho', () => ws.mudarPrefs({ previaConteudo: !s.prefs.previaConteudo })],
      ['Atalhos de teclado', 'teclado', 'atalhos teclado ajuda', () => ws.abrirAjuda(true)],
      ['Voltar à interface original', 'voltar', 'interface original sei voltar sair', () => ws.sairParaOriginal()],
    ];
    if (s.aberto) {
      acoes.unshift(
        s.telaCheia
          ? ['Sair da tela cheia do processo', 'minimizar', 'sair tela cheia restaurar painel maximizar', () => ws.alternarLeitorMaximizado()]
          : ['Tela cheia do processo', 'maximizar', 'tela cheia maximizar ler leitura documentos processo aberto', () => ws.alternarLeitorMaximizado()],
      );
    }
    if (s.busca.trim()) {
      acoes.unshift([
        'Salvar o filtro atual',
        'salvar',
        'salvar filtro',
        () => {
          const nome = prompt('Nome do filtro salvo:', '');
          if (nome) ws.salvarFiltro(nome);
        },
      ]);
    }
    for (const [rotulo, icone, chaves, f] of acoes) {
      base.push({ id: `a:${rotulo}`, grupo: 'Ações', rotulo, icone, chaves: `${rotulo} ${chaves}`, executar: () => { f(); if (!/Atalhos/.test(rotulo)) fechar(); } });
    }
    return base;
  }, [s.filtros, s.prefs.densidade, s.prefs.previaConteudo, s.busca, s.aberto, s.telaCheia, s.detalheAberto, s.porId]); // previaConteudo: Fase 2 · C

  const visiveis = useMemo<Comando[]>(() => {
    const termo = normalizarTexto(q.trim());
    const partes = termo.split(' ').filter(Boolean);
    const casa = (texto: string) => partes.every((p) => texto.includes(p));
    const saida: Comando[] = [];
    const numero = pareceNumero(q);
    if (numero) {
      saida.push({ id: 'localizar', grupo: 'Localizar no SEI', rotulo: `Localizar "${numero}" no SEI`, sub: 'processo ou documento, pela pesquisa rápida do SEI', icone: 'busca', chaves: '', executar: () => void ws.localizar(numero) });
    }
    // Comandos cujo NOME casa vêm antes dos processos; os que só casam pela descrição, depois. Prefixo antes de trecho.
    const peloNome = termo ? comandos.filter((c) => casa(normalizarTexto(c.rotulo))) : [];
    peloNome.sort((a, b) => Number(!normalizarTexto(a.rotulo).startsWith(termo)) - Number(!normalizarTexto(b.rotulo).startsWith(termo)));
    const usados = new Set(peloNome.map((c) => c.id));
    saida.push(...peloNome.map((c) => ({ ...c, grupo: 'Melhores resultados' })));
    if (termo) {
      const digitos = termo.replace(/\D/g, '');
      let n = 0;
      for (const p of s.porId.values()) {
        if (n >= 8) break;
        const texto = normalizarTexto(`${p.protocolo} ${p.tipo} ${p.sigiloso ? '' : p.especificacao}`);
        if (casa(texto) || (digitos.length >= 3 && p.protocolo.replace(/\D/g, '').includes(digitos))) {
          saida.push({ id: `p:${p.id}`, grupo: 'Processos carregados', rotulo: p.protocolo, sub: p.sigiloso ? 'Sigiloso' : p.especificacao || p.tipo, icone: 'documento', chaves: '', executar: () => { ws.abrir(p.id); fechar(); } });
          n += 1;
        }
      }
    }
    saida.push(...comandos.filter((c) => !usados.has(c.id) && (!termo || casa(normalizarTexto(c.chaves)))));
    return saida;
  }, [q, comandos, s.porId]);

  useEffect(() => setAtivo(0), [q]);
  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-i="${ativo}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [ativo]);

  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') setAtivo((a) => Math.min(visiveis.length - 1, a + 1));
    else if (e.key === 'ArrowUp') setAtivo((a) => Math.max(0, a - 1));
    else if (e.key === 'Enter') visiveis[ativo]?.executar();
    else if (e.key === 'Escape') fechar();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  let grupoAnterior = '';
  return (
    <div class="sm-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div class="sm-paleta" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
        <div class="entrada">
          <I n="busca" t={18} />
          <input
            ref={entrada}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="sm-paleta-lista"
            aria-activedescendant={visiveis[ativo] ? `sm-cmd-${ativo}` : undefined}
            placeholder="Ir para, abrir processo, localizar número no SEI, ações…"
            value={q}
            onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={teclas}
          />
          <Kbd>Esc</Kbd>
        </div>
        {s.localizando?.estado === 'erro' && (
          <div style={{ padding: '8px 12px 0' }}>
            <div class="sm-alerta perigo" role="alert">
              <I n="alerta" t={15} />
              <div class="texto">{s.localizando.erro}</div>
            </div>
          </div>
        )}
        <ul id="sm-paleta-lista" role="listbox" ref={lista} aria-label="Comandos">
          {visiveis.map((c, i) => {
            const cab = c.grupo !== grupoAnterior;
            grupoAnterior = c.grupo;
            return [
              cab ? (
                <li class="grupo" role="presentation" key={`g:${c.grupo}`}>
                  {c.grupo}
                </li>
              ) : null,
              <li key={c.id} id={`sm-cmd-${i}`} data-i={i} role="option" aria-selected={i === ativo} onMouseMove={() => setAtivo(i)} onClick={() => c.executar()}>
                <I n={c.icone} t={15} />
                <span class="sm-trunca">{c.rotulo}</span>
                {c.sub && <span class="sub">{c.sub}</span>}
              </li>,
            ];
          })}
          {!visiveis.length && <li class="grupo">Nada encontrado.</li>}
        </ul>
        <footer>
          <span><Kbd>↑</Kbd><Kbd>↓</Kbd> navegar</span>
          <span><Kbd>Enter</Kbd> executar</span>
          <span><Kbd>Esc</Kbd> fechar</span>
        </footer>
      </div>
    </div>
  );
}

export const ATALHOS: ReadonlyArray<[string[], string]> = [
  [['Ctrl', 'K'], 'Paleta de comandos'],
  [['/'], 'Ir para a busca'],
  [['J'], 'Próximo processo'],
  [['K'], 'Processo anterior'],
  [['↑', '↓'], 'Mover na lista (com a lista em foco)'],
  [['Enter'], 'Abrir o processo em foco no painel'],
  [['O'], 'Abrir o processo em foco'],
  [['Espaço'], 'Selecionar o processo em foco (com a lista em foco)'],
  [['X'], 'Selecionar o processo em foco'],
  [['Shift', 'clique'], 'Selecionar intervalo'],
  [['Ctrl', 'clique'], 'Somar à seleção'],
  [['Ctrl', 'A'], 'Selecionar todos os filtrados (com a lista em foco)'],
  [['['], 'Documento anterior'],
  [[']'], 'Próximo documento'],
  [['F'], 'Tela cheia do processo aberto (entrar e sair)'],
  [['A'], 'Ações do processo aberto (anotação, atribuir, enviar…), sempre com prévia antes de gravar'],
  [['1'], 'Modo tabela'],
  [['2'], 'Modo lista compacta'],
  [['3'], 'Modo quadro'],
  [['Esc'], 'Fechar diálogo, limpar seleção, sair da tela cheia ou fechar o painel'],
  [['Alt', 'Shift', 'M'], 'Alternar entre o SEI Pro Max e a interface original'],
  [['?'], 'Esta ajuda'],
];

export function Ajuda() {
  const ws = useWorkspace();
  const fechar = () => ws.abrirAjuda(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div class="sm-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div class="sm-dialogo" role="dialog" aria-modal="true" aria-labelledby="sm-ajuda-titulo" tabIndex={-1} ref={ref} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } }}>
        <header>
          <h2 id="sm-ajuda-titulo">Atalhos de teclado</h2>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={fechar} />
        </header>
        <table class="sm-tabela-simples">
          <tbody>
            {ATALHOS.map(([teclas, desc]) => (
              <tr key={desc}>
                <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: '4px' }}>
                  {teclas.map((t) => (
                    <Kbd key={t}>{t}</Kbd>
                  ))}
                </td>
                <td>{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="sm-fraco" style={{ fontSize: '12px' }}>
          Os atalhos de letra não funcionam enquanto o cursor está num campo de texto.
        </p>
      </div>
    </div>
  );
}
