/**
 * Botão flutuante "SEI Modern" na interface original (canto inferior esquerdo, em Shadow DOM próprio para o CSS do
 * SEI não o alcançar). Fica escondido enquanto o workspace está aberto.
 */
export interface BotaoAlternar {
  definirAtivo(ativo: boolean): void;
  avisar(texto: string): void;
  remover(): void;
}

const CSS = `
:host { all: initial; }
button {
  all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px;
  height: 32px; padding: 0 12px 0 6px; border-radius: 999px; cursor: pointer;
  font: 600 12px/1 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  color: #ffffff; background: #4f46e5; box-shadow: 0 4px 14px -2px rgb(16 24 40 / 35%);
}
button:hover { background: #4338ca; }
button:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
.logo { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: #ffffff; color: #4f46e5; font-weight: 700; }
.dica { position: absolute; left: 0; bottom: 40px; max-width: 280px; padding: 8px 10px; border-radius: 8px; background: #16181d; color: #fff; font: 12px/1.4 system-ui, sans-serif; }
`;

export function instalarBotao(doc: Document, aoClicar: () => void): BotaoAlternar {
  doc.getElementById('sei-modern-botao')?.remove();
  const host = doc.createElement('div');
  host.id = 'sei-modern-botao';
  host.style.setProperty('position', 'fixed', 'important');
  host.style.setProperty('left', '12px', 'important');
  host.style.setProperty('bottom', '12px', 'important');
  host.style.setProperty('z-index', '2147482999', 'important');
  const raiz = host.attachShadow({ mode: 'open' });
  const estilo = doc.createElement('style');
  estilo.textContent = CSS;
  const botao = doc.createElement('button');
  botao.type = 'button';
  botao.title = 'Abrir o SEI Modern (Alt+Shift+M)';
  botao.setAttribute('aria-label', 'Abrir o SEI Modern (Alt+Shift+M)');
  const logo = doc.createElement('span');
  logo.className = 'logo';
  logo.textContent = 'S';
  logo.setAttribute('aria-hidden', 'true');
  botao.append(logo, doc.createTextNode('SEI Modern'));
  botao.addEventListener('click', aoClicar);
  raiz.append(estilo, botao);
  doc.documentElement.append(host);
  let relogio: ReturnType<typeof setTimeout> | null = null;
  return {
    definirAtivo(ativo) {
      host.style.setProperty('display', ativo ? 'none' : 'block', 'important');
    },
    avisar(texto) {
      raiz.querySelector('.dica')?.remove();
      const dica = doc.createElement('div');
      dica.className = 'dica';
      dica.setAttribute('role', 'status');
      dica.textContent = texto;
      raiz.append(dica);
      if (relogio) clearTimeout(relogio);
      relogio = setTimeout(() => dica.remove(), 4000);
    },
    remover() {
      host.remove();
    },
  };
}
