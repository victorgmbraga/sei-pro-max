/** Configurações: aparência, lista, comportamento, filtros salvos, privacidade e compatibilidade. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { ambienteAtual } from '../../diagnostico/ambiente';
import { montarDiagnostico } from '../../diagnostico/montar';
import { falhasRecentes } from '../../seguranca/registro';
import { VISOES } from '../../dominio/visoes';
import { COLUNAS_TABELA } from '../../persistencia/preferencias';
import { useStore } from '../../estado/store';
import { Botao, BotaoIcone, Selecao, Selo } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { numero } from '../formato';
import { I } from '../icones';
import { SecaoAtalhos, useTeclas } from './Atalhos'; // Fase 2 · A
import { SecaoFiltrosPorVisao } from './FiltrosVisao'; // Fase 2 · A
import { SecaoNotasLocais } from './Locais'; // Fase 2 · B
import { SecaoBackup } from './SecaoBackup';
import { SecaoHistorico } from './SecaoHistorico';
import { SecoesNovidadesPrevia } from './SecoesNovidadesPrevia'; // Fase 2 · C
import { SecaoRoteiro } from './Roteiro';

function Segmentado<T extends string>({ rotulo, valor, opcoes, aoMudar }: { rotulo: string; valor: T; opcoes: Array<[T, string]>; aoMudar: (v: T) => void }) {
  return (
    <div class="sm-segmentado" role="radiogroup" aria-label={rotulo}>
      {opcoes.map(([v, r]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => aoMudar(v)}>
          {r}
        </button>
      ))}
    </div>
  );
}

function Campo({ titulo, ajuda, children }: { titulo: string; ajuda: string; children: ComponentChildren }) {
  return (
    <div class="sm-campo">
      <div class="textos">
        <span>{titulo}</span>
        <span>{ajuda}</span>
      </div>
      {children}
    </div>
  );
}

export function Configuracoes() {
  const ws = useWorkspace();
  const s = useStore(ws.store, (e) => ({ prefs: e.prefs, contexto: e.contexto, carga: e.carga, n: e.processos.length }));
  const p = s.prefs;
  const c = s.contexto;
  // Foco atual: SEI 5 ou mais novo (lido com telas reais anonimizadas nos testes, ainda em validação num SEI real).
  const versaoEmTeste = c.maior >= 5;
  const [diagnostico, setDiagnostico] = useState<string | null>(null);
  const teclas = useTeclas(); // Fase 2 · A
  const gerarDiagnostico = () => montarDiagnostico(ws.store.get(), ws.fonte, falhasRecentes(), ambienteAtual());
  return (
    <div class="sm-pagina">
      <h1>Configurações</h1>
      <section>
        <h2>Aparência</h2>
        <p class="ajuda">Valem para este SEI e este usuário, neste navegador.</p>
        <Campo titulo="Tema" ajuda="Automático acompanha o tema do sistema operacional.">
          <Segmentado rotulo="Tema" valor={p.tema} opcoes={[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']]} aoMudar={(tema) => ws.mudarPrefs({ tema })} />
        </Campo>
        <Campo titulo="Documentos no tema escuro" ajuda="No tema escuro, os documentos gerados no SEI também ficam escuros no leitor; imagens mantêm as cores. Desligado, aparecem como no SEI.">
          <input type="checkbox" checked={p.documentosEscuros} onChange={() => ws.mudarPrefs({ documentosEscuros: !p.documentosEscuros })} aria-label="Documentos no tema escuro" />
        </Campo>
        <Campo titulo="Ferramentas do PDF" ajuda="Mostra a barra do leitor de PDF do navegador: número da página, miniaturas, girar, imprimir e baixar. Desligado, o PDF ocupa todo o leitor.">
          <input type="checkbox" checked={p.ferramentasPdf} onChange={() => ws.mudarPrefs({ ferramentasPdf: !p.ferramentasPdf })} aria-label="Ferramentas do PDF" />
        </Campo>
        <Campo titulo="Densidade" ajuda="Compacta mostra mais processos por tela.">
          <Segmentado rotulo="Densidade" valor={p.densidade} opcoes={[['confortavel', 'Confortável'], ['compacta', 'Compacta']]} aoMudar={(densidade) => ws.mudarPrefs({ densidade })} />
        </Campo>
      </section>
      <section>
        <h2>Lista de processos</h2>
        <Campo titulo="Modo" ajuda={`Também pelas teclas ${teclas.modoTabela}, ${teclas.modoCompacta} e ${teclas.modoQuadro}.`}>
          <Segmentado rotulo="Modo da lista" valor={p.modoLista} opcoes={[['tabela', 'Tabela'], ['compacta', 'Lista'], ['quadro', 'Quadro']]} aoMudar={(modoLista) => ws.mudarPrefs({ modoLista })} />
        </Campo>
        <div class="sm-campo" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
          <div class="textos">
            <span>Colunas da tabela</span>
            <span>O número do processo sempre aparece.</span>
          </div>
          <div class="sm-checks">
            {COLUNAS_TABELA.map((col) => (
              <label key={col.id}>
                <input type="checkbox" checked={p.colunas.includes(col.id)} onChange={() => ws.alternarColuna(col.id)} />
                {col.rotulo}
              </label>
            ))}
          </div>
        </div>
        <Campo titulo="Visão inicial" ajuda="O que abre primeiro ao entrar no SEI Pro Max.">
          <Selecao value={p.visaoInicial} onChange={(e) => ws.mudarPrefs({ visaoInicial: (e.currentTarget as HTMLSelectElement).value as typeof p.visaoInicial })} aria-label="Visão inicial">
            {VISOES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.rotulo}
              </option>
            ))}
          </Selecao>
        </Campo>
      </section>
      {/* Fase 2 · A */}
      <SecaoFiltrosPorVisao />
      <SecaoAtalhos />
      {!c.demo && (
        <section>
          <h2>Comportamento</h2>
          <Campo titulo="Abrir automaticamente" ajuda="Ao abrir a página inicial do SEI ou o Controle de Processos, entrar direto no SEI Pro Max (Alt+Shift+M alterna).">
            <input type="checkbox" checked={p.abrirAutomaticamente} onChange={() => ws.mudarPrefs({ abrirAutomaticamente: !p.abrirAutomaticamente })} aria-label="Abrir automaticamente" />
          </Campo>
        </section>
      )}
      <SecoesNovidadesPrevia /> {/* Fase 2 · C */}
      {p.filtrosSalvos.length > 0 && (
        <section>
          <h2>Filtros salvos</h2>
          <table class="sm-tabela-simples">
            <tbody>
              {p.filtrosSalvos.map((f) => (
                <tr key={f.id}>
                  <td>{f.nome}</td>
                  <td class="sm-mono sm-suave">{f.busca}</td>
                  <td style={{ width: 32 }}>
                    <BotaoIcone icone="fechar" rotulo={`Excluir o filtro ${f.nome}`} pequeno onClick={() => ws.excluirFiltro(f.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <SecaoNotasLocais /> {/* Fase 2 · B */}
      <SecaoHistorico />
      <SecaoBackup />
      <section>
        <h2>
          <I n="escudo" t={16} /> Privacidade
        </h2>
        <ul class="sm-suave" style={{ paddingLeft: '18px', fontSize: '13px', margin: 0, display: 'grid', gap: '4px' }}>
          <li>O SEI Pro Max lê o SEI com a sua sessão, no seu navegador. Nada é enviado a servidores externos e não há telemetria. O backup é um arquivo que só você salva e guarda.</li>
          <li>
            Ficam guardados neste navegador, separados por SEI e usuário: as preferências desta tela (tema, colunas, larguras, filtros salvos, filtros por visão sem texto livre,
            atalhos), as notas locais que você salvar, o histórico dos processos que você abre (com o registro ligado) e, por unidade, o registro de “novos” (só o
            número interno de cada processo e quando ele foi visto).
          </li>
          {/* Fase 2 · B */}
          <li>Os favoritos também ficam só neste navegador, no formato do módulo Favoritos do SEI Pro (os que você já tinha continuam).</li>
          <li>Documentos são exibidos direto do SEI, sem cópia. Lista, árvores e tramitações ficam só na memória da aba e somem ao fechá-la.</li>
          <li>
            Processos sigilosos não são abertos no painel. As ações do botão “Ações” mostram a prévia do SEI e só gravam com o seu clique em “Confirmar e gravar no SEI”;
            assinar e editar documentos continuam na interface original.
          </li>
        </ul>
      </section>
      <section>
        <h2>Compatibilidade</h2>
        <table class="sm-tabela-simples">
          <tbody>
            <tr>
              <th>SEI</th>
              <td>
                {c.demo ? 'Demonstração (dados fictícios)' : c.versao ? `versão ${c.versao}` : 'versão não informada pela tela'}{' '}
                {!c.demo && (versaoEmTeste ? <Selo tom="info">experimental</Selo> : <Selo tom="aviso">não suportada (por ora, só SEI 5 ou mais novo)</Selo>)}
              </td>
            </tr>
            <tr>
              <th>Endereço</th>
              <td class="sm-mono">{c.host}</td>
            </tr>
            <tr>
              <th>Unidade</th>
              <td>
                {c.unidade.sigla} {c.unidade.nome && <span class="sm-fraco">— {c.unidade.nome}</span>}
              </td>
            </tr>
            <tr>
              <th>Processos lidos</th>
              <td>
                {numero(s.n)}
                {s.carga.total ? ` de ${numero(s.carga.total)}` : ''} {s.carga.completo ? <Selo tom="ok">caixa completa</Selo> : s.carga.estado === 'carregando' ? <Selo>carregando</Selo> : null}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <section>
        <h2>Diagnóstico</h2>
        <p class="ajuda">
          Para relatar um problema: um resumo técnico do que o SEI Pro Max encontrou nesta tela (versões, estruturas, contagens e códigos de erro). Não inclui
          número de processo ou documento, nomes, unidade nem o endereço do SEI. Confira o texto antes de enviar.
        </p>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Botao icone="copiar" onClick={() => ws.copiar(gerarDiagnostico(), 'Diagnóstico')}>
            Copiar diagnóstico
          </Botao>
          <Botao onClick={() => setDiagnostico(diagnostico === null ? gerarDiagnostico() : null)} aria-expanded={diagnostico !== null} aria-controls="sm-diagnostico">
            {diagnostico === null ? 'Ver o texto' : 'Esconder o texto'}
          </Botao>
        </div>
        {diagnostico !== null && (
          <pre id="sm-diagnostico" class="sm-diagnostico" tabIndex={0} aria-label="Texto do diagnóstico">
            {diagnostico}
          </pre>
        )}
      </section>
      <SecaoRoteiro />
      <section style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <Botao icone="recarregar" onClick={() => ws.restaurarPadroes()}>
          Restaurar preferências
        </Botao>
        <Botao icone="voltar" onClick={() => ws.sairParaOriginal()}>
          Voltar à interface original
        </Botao>
      </section>
      <p class="sm-fraco" style={{ fontSize: '12px' }}>
        SEI Pro Max é parte desta versão do SEI Pro (AGPL-3.0). Créditos do SEI Pro: Pedro Henrique Soares e colaboradores. Ícones: Lucide (ISC).
      </p>
    </div>
  );
}
