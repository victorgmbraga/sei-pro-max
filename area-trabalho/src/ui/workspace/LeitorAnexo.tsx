/**
 * Anexo que o navegador não mostra e o painel sabe ler: baixa o arquivo do SEI (o mesmo link do "baixar"), vê pelo
 * conteúdo se é .xlsx ou .docx e entrega ao leitor certo. Só em memória: fechar o documento descarta tudo.
 */
import { useEffect, useState } from 'preact/hooks';
import type { DocumentoProcesso } from '../../dominio/detalhe';
import { lerDocumento, type DocumentoTexto } from '../../dominio/ooxml/docx';
import { abrirPacote } from '../../dominio/ooxml/pacote';
import { lerPlanilha, type Planilha } from '../../dominio/ooxml/xlsx';
import { registrarFalha, sessaoExpirada } from '../../seguranca/registro';
import { Botao, Carregando, Vazio } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { BotaoBaixar, mensagemDoAnexo, type Leitura, type TipoAnexo } from './anexo';
import { LeitorPlanilha } from './LeitorPlanilha';
import { LeitorTexto } from './LeitorTexto';

type Arquivo = { tipo: 'planilha'; planilha: Planilha } | { tipo: 'texto'; documento: DocumentoTexto };

async function abrirArquivo(bytes: Uint8Array): Promise<Arquivo> {
  const pacote = await abrirPacote(bytes);
  return pacote.tipo === 'planilha' ? { tipo: 'planilha', planilha: await lerPlanilha(pacote) } : { tipo: 'texto', documento: await lerDocumento(pacote) };
}

/** Use com `key={d.id}`: cada documento começa do zero. */
export function LeitorAnexo({ d, automatico, url, escuro, aoIdentificar }: { d: DocumentoProcesso; automatico: boolean; url?: string; escuro: boolean; aoIdentificar: (tipo: TipoAnexo) => void }) {
  const ws = useWorkspace();
  const [pedido, setPedido] = useState(automatico);
  const [tentativa, setTentativa] = useState(0);
  const [arquivo, setArquivo] = useState<Leitura<Arquivo>>({ estado: 'lendo' });

  useEffect(() => {
    if (!pedido) return;
    const controle = new AbortController();
    setArquivo({ estado: 'lendo' });
    ws.fonte
      .baixarAnexo(d, controle.signal)
      .then(abrirArquivo)
      .then(
        (dados) => {
          if (controle.signal.aborted) return;
          aoIdentificar(dados.tipo);
          setArquivo({ estado: 'pronto', dados });
        },
        (e: unknown) => {
          if (controle.signal.aborted) return;
          if (sessaoExpirada(e)) ws.sessaoEncerrada('anexo');
          else registrarFalha('anexo', e);
          setArquivo({ estado: 'erro', mensagem: mensagemDoAnexo(e) });
        },
      );
    return () => controle.abort();
  }, [pedido, tentativa]);

  if (!pedido)
    return (
      <Vazio
        icone="arquivo"
        titulo="Sem visualização no painel"
        acoes={
          <>
            <Botao icone="olho" onClick={() => setPedido(true)}>
              Abrir no painel
            </Botao>
            <BotaoBaixar url={url} />
          </>
        }
      >
        O SEI não informa o tipo deste arquivo. Se for uma planilha .xlsx ou um documento .docx, dá para abrir aqui.
      </Vazio>
    );
  if (arquivo.estado === 'erro')
    return (
      <Vazio
        icone="alerta"
        titulo="Não foi possível abrir o arquivo"
        acoes={
          <>
            <Botao icone="recarregar" onClick={() => setTentativa((x) => x + 1)}>
              Tentar de novo
            </Botao>
            <BotaoBaixar url={url} />
          </>
        }
      >
        {arquivo.mensagem}
      </Vazio>
    );
  if (arquivo.estado === 'lendo')
    return (
      <div class="sm-vazio">
        <Carregando texto="Abrindo o arquivo…" />
      </div>
    );
  const { dados } = arquivo;
  return dados.tipo === 'planilha' ? <LeitorPlanilha planilha={dados.planilha} url={url} /> : <LeitorTexto documento={dados.documento} escuro={escuro} />;
}
