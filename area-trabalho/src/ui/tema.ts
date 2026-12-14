/** Tema efetivo do workspace: a preferência, ou o do sistema operacional quando ela é "automático". */
import { useEffect, useState } from 'preact/hooks';
import type { Tema } from '../persistencia/preferencias';

export function usePrefereEscuro(): boolean {
  const consulta = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const [escuro, setEscuro] = useState(!!consulta?.matches);
  useEffect(() => {
    if (!consulta) return;
    const f = () => setEscuro(consulta.matches);
    consulta.addEventListener('change', f);
    return () => consulta.removeEventListener('change', f);
  }, []);
  return escuro;
}

export const temaEfetivo = (tema: Tema, escuroSistema: boolean): 'claro' | 'escuro' => (tema === 'auto' ? (escuroSistema ? 'escuro' : 'claro') : tema);
