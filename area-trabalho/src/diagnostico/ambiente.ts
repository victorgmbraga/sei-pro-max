/** Versão da extensão, navegador e janela para o diagnóstico. Nada que identifique a pessoa ou o órgão. */
import type { AmbienteDiagnostico } from './montar';

interface MarcaUA {
  brand: string;
  version: string;
}

export function ambienteAtual(): AmbienteDiagnostico {
  const amb: AmbienteDiagnostico = { agora: new Date() };
  try {
    const m = chrome.runtime.getManifest();
    amb.extensao = m.version_name ?? m.version;
  } catch {
    /* fora da extensão (testes) */
  }
  const uad = (navigator as Navigator & { userAgentData?: { brands?: MarcaUA[]; platform?: string } }).userAgentData;
  const marcas = (uad?.brands ?? []).filter((b) => !/not.?a.?brand/i.test(b.brand));
  if (marcas.length) amb.navegador = marcas.map((b) => `${b.brand} ${b.version}`).join(' · ');
  else {
    // Sem userAgentData (página sem HTTPS, por exemplo): o agente de usuário. O Edge também diz "Chrome/", por isso vem antes.
    const ua = navigator.userAgent;
    const v = /Edg\/(\d+)/.exec(ua) ?? /Chrome\/(\d+)/.exec(ua) ?? /Firefox\/(\d+)/.exec(ua);
    if (v) amb.navegador = `${/Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome ou Brave' : 'Firefox'} ${v[1]}`;
  }
  if (uad?.platform) amb.plataforma = uad.platform;
  amb.tela = { largura: innerWidth, altura: innerHeight, escala: Math.round(devicePixelRatio * 100) / 100 };
  return amb;
}
