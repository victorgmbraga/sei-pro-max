/** Uma tela do menu do SEI, em outra aba, pelo link que o próprio menu traz; sem o link, o botão avisa. */
import type { ComponentChildren } from 'preact';
import type { DestinoNativo } from '../../adaptadores/fonte';
import { AbrirNoSei, Botao } from '../componentes/basicos';
import { useWorkspace } from '../contexto';

/** `nome`: o da tela no menu do SEI. */
export function TelaDoSei({ destino, nome, pequeno, children = 'Abrir no SEI' }: { destino: DestinoNativo; nome: string; pequeno?: boolean; children?: ComponentChildren }) {
  const ws = useWorkspace();
  const link = ws.fonte.linkNativo(destino);
  if (link)
    return (
      <AbrirNoSei link={link} pequeno={pequeno} oque={`a tela ${nome}`}>
        {children}
      </AbrirNoSei>
    );
  return (
    <Botao pequeno={pequeno} icone="externo" onClick={() => ws.avisar(`Esta tela do SEI não oferece o link de ${nome} no menu.`, 'erro')}>
      {children}
    </Botao>
  );
}
