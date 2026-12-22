/**
 * Monta o workspace num Shadow DOM: o CSS do SEI (e do legado do SEI Pro) não entra, e o nosso não vaza. O hospedeiro
 * fica fora do `<body>` (filho do `<html>`), longe do `$.fn.moveTo` do legado, que clona formulários do corpo.
 */
import { render } from 'preact';
import type { Workspace } from '../estado/workspace';
import cssApp from './estilos/app.css';
import cssMovimento from './estilos/movimento.css';
import cssTokens from './estilos/tokens.css';
import { ID_HOSPEDEIRO } from './contexto';
import { App } from './workspace/App';

export { ID_HOSPEDEIRO };

export interface Montagem {
  host: HTMLElement;
  mostrar(visivel: boolean): void;
  visivel(): boolean;
  desmontar(): void;
}

export function montarWorkspace(doc: Document, ws: Workspace, pai: Element = doc.documentElement): Montagem {
  doc.getElementById(ID_HOSPEDEIRO)?.remove();
  const host = doc.createElement('div');
  host.id = ID_HOSPEDEIRO;
  const fixar = (prop: string, valor: string) => host.style.setProperty(prop, valor, 'important');
  fixar('all', 'initial');
  fixar('position', 'fixed');
  fixar('inset', '0');
  fixar('z-index', '2147483000');
  fixar('display', 'block');
  const raiz = host.attachShadow({ mode: 'open' });
  const estilo = doc.createElement('style');
  estilo.textContent = `${cssTokens}\n${cssApp}\n${cssMovimento}`;
  const conteiner = doc.createElement('div');
  raiz.append(estilo, conteiner);
  pai.append(host);
  render(<App ws={ws} />, conteiner);
  let visivel = true;
  return {
    host,
    mostrar(v) {
      visivel = v;
      fixar('display', v ? 'block' : 'none');
    },
    visivel: () => visivel,
    desmontar() {
      render(null, conteiner);
      host.remove();
    },
  };
}
