/** Configurações → Backup: salvar notas, favoritos e preferências num arquivo e restaurar dele (com conferência antes). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { BACKUP_SEM_USUARIO, MAX_BACKUP, type ConteudoBackup, type PlanoBackup } from '../../persistencia/backup';
import { Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';
import { plural } from '../formato';
import { I } from '../icones';

/** Entrega o texto como arquivo baixado pelo navegador (link `blob:` da própria página; nenhuma requisição). */
function baixar(nome: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const contar = (notas: number, favoritos: number) => `${plural(notas, 'nota', 'notas')} e ${plural(favoritos, 'favorito', 'favoritos')}`;

export function SecaoBackup() {
  const ws = useWorkspace();
  const demo = ws.store.get().contexto.demo;
  const [lido, setLido] = useState<{ conteudo: ConteudoBackup; plano: PlanoBackup } | null>(null);
  const [substituirNotas, setSubstituir] = useState(false);
  const [preferencias, setPreferencias] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const escolher = useRef<HTMLDivElement>(null);
  const acoes = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (lido) acoes.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [lido]);

  // Fechada a conferência, o foco volta ao botão que a abriu, depois do render (antes ele ainda está desabilitado).
  const devolverFoco = useRef(false);
  useEffect(() => {
    if (lido || ocupado || !devolverFoco.current) return;
    devolverFoco.current = false;
    escolher.current?.querySelector<HTMLElement>('[data-restaurar]')?.focus();
  }, [lido, ocupado]);
  const fechar = () => {
    devolverFoco.current = true;
    setLido(null);
  };
  const salvar = async () => {
    setOcupado(true);
    const a = await ws.backup.exportar();
    setOcupado(false);
    if (!a) return;
    baixar(a.nome, a.texto);
    ws.avisar(`Backup salvo: ${contar(a.notas, a.favoritos)}.${a.sigilosos ? ` De fora, por sigilo: ${a.sigilosos}.` : ''}`, 'ok');
  };
  const abrir = async (f: File | undefined) => {
    if (!f) return;
    setLido(null);
    if (f.size > MAX_BACKUP) return ws.avisar('Arquivo grande demais para ser um backup do SEI Pro Max. Nada foi mudado.', 'erro');
    setOcupado(true);
    const r = await ws.backup.conferir(await f.text().catch(() => ''));
    setOcupado(false);
    setSubstituir(false);
    setPreferencias(false);
    setLido(r);
  };
  const restaurar = async () => {
    if (!lido) return;
    setOcupado(true);
    const ok = await ws.backup.restaurar(lido.conteudo, { substituirNotas, preferencias });
    setOcupado(false);
    if (ok) fechar();
  };

  const p = lido?.plano;
  const nada = !!p && !p.notasNovas && !p.favoritosNovos && !(substituirNotas && p.notasDiferentes) && !preferencias;
  const iguais = p ? p.notasIguais + p.favoritosIguais : 0;
  return (
    <section aria-labelledby="sm-cfg-backup">
      <h2 id="sm-cfg-backup">
        <I n="salvar" t={16} /> Backup
      </h2>
      <p class="ajuda">
        Guarda num arquivo, no seu computador, as notas locais, os favoritos (de todas as unidades) e as preferências deste SEI e usuário, para trocar de navegador ou de
        computador. O histórico, os “novos” e o que é de processo sigiloso não entram. <strong>O arquivo não tem senha</strong>: leva o texto das suas notas, os seus filtros e o
        número e a especificação dos favoritos. Guarde-o num lugar seguro.
      </p>
      {!ws.backup.disponivel ? (
        <p class="ajuda">{BACKUP_SEM_USUARIO}</p>
      ) : (
        <>
          <div class="sm-campo" ref={escolher}>
            <div class="textos">
              <span>Salvar ou restaurar</span>
              <span>{demo ? 'Na demonstração, só notas e preferências: os favoritos dela não são gravados.' : 'Restaurar soma ao que já existe aqui: nada é apagado.'}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: '1 0 auto', maxWidth: '100%', justifyContent: 'flex-end' }}>
              <Botao icone="baixar" disabled={ocupado} onClick={() => void salvar()}>
                Salvar backup
              </Botao>
              <Botao icone="pasta" disabled={ocupado} data-restaurar="" onClick={() => arquivo.current?.click()}>
                Restaurar de um arquivo…
              </Botao>
            </div>
            <input
              ref={arquivo}
              type="file"
              hidden
              accept=".json,application/json"
              aria-label="Arquivo do backup"
              onChange={(e) => {
                const campo = e.currentTarget as HTMLInputElement;
                const f = campo.files?.[0];
                void abrir(f);
                campo.value = ''; // escolher o mesmo arquivo de novo também conta
              }}
            />
          </div>
          {lido && p && (
            <div class="sm-alerta info" role="alertdialog" aria-labelledby="sm-cfg-backup-titulo" aria-describedby="sm-cfg-backup-resumo">
              <I n="info" t={16} />
              <div class="texto sm-backup">
                <strong id="sm-cfg-backup-titulo">
                  Backup{lido.conteudo.criadoEm ? ` de ${new Date(lido.conteudo.criadoEm).toLocaleDateString('pt-BR')}` : ''}: {contar(lido.conteudo.notas.size, lido.conteudo.favoritos.length)}
                </strong>
                <ul id="sm-cfg-backup-resumo">
                  <li>{p.notasNovas || p.favoritosNovos ? `Entram: ${contar(p.notasNovas, p.favoritosNovos)}.` : 'Nenhuma nota ou favorito novo.'}</li>
                  {iguais > 0 && <li>Já estão aqui: {contar(p.notasIguais, p.favoritosIguais)}.</li>}
                  {p.notasSemLugar > 0 && <li>Não cabem no limite de notas: {plural(p.notasSemLugar, 'nota', 'notas')} (as mais antigas).</li>}
                  {lido.conteudo.invalidos > 0 && <li>Ignorados por não dar para ler: {plural(lido.conteudo.invalidos, 'registro', 'registros')}.</li>}
                </ul>
                {p.notasDiferentes > 0 && (
                  <label>
                    <input type="checkbox" checked={substituirNotas} onChange={() => setSubstituir(!substituirNotas)} />
                    {p.notasDiferentes === 1 ? 'Trocar 1 nota que está diferente aqui' : `Trocar ${plural(p.notasDiferentes, 'nota', 'notas')} que estão diferentes aqui`} (o texto daqui se perde)
                  </label>
                )}
                {lido.conteudo.preferencias && (
                  <label>
                    <input type="checkbox" checked={preferencias} onChange={() => setPreferencias(!preferencias)} />
                    Usar também as preferências do arquivo (tema, colunas, filtros salvos, atalhos), no lugar das daqui
                  </label>
                )}
              </div>
              <div class="acoes" ref={acoes}>
                <button type="button" class="sm-botao pequeno primario" disabled={ocupado || nada} onClick={() => void restaurar()}>
                  Restaurar
                </button>
                <Botao pequeno variante="fantasma" onClick={fechar}>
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
