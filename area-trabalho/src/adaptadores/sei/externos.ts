/**
 * Leitura das coleções do Favoritos e do Histórico no `chrome.storage.local`, no formato dos módulos do SEI Pro. O
 * Histórico é gravado pelo próprio SEI Pro Max ao abrir um processo (`persistencia/historico.ts`).
 *
 * As chaves vêm das funções dos próprios módulos (`chaveEscopo`), reaproveitadas sem cópia:
 *   favoritos/<host>|<login>|pessoal/f/<id>       e   favoritos/<host>|<login>|u:<idUnidade>/f/<id>
 *   historico/<host>|<login>/v/<id>
 * Registros apagados (lápide `removidoEm`) e registros sem id/protocolo são ignorados.
 */
import type { Area } from '../../../../sei-comum/src/armazenamento/area';
import { chaveEscopo as escopoFavoritos } from '../../../../favoritos/src/modelo/escopo';
import { chaveEscopo as escopoHistorico, prefixoVisitas } from '../../../../historico/src/modelo/constantes';
import type { ItemExterno } from '../../dominio/externos';

type Obj = Record<string, unknown>;
const objeto = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

async function chavesCom(area: Area, prefixos: string[]): Promise<Record<string, unknown>> {
  if (area.chaves) {
    const todas = await area.chaves();
    const minhas = todas.filter((k) => prefixos.some((p) => k.startsWith(p)));
    return minhas.length ? area.obter(minhas) : {};
  }
  const tudo = await area.obter(null);
  return Object.fromEntries(Object.entries(tudo).filter(([k]) => prefixos.some((p) => k.startsWith(p))));
}

export interface ContextoExternos {
  host: string;
  login: string;
  unidade: { id: string; sigla: string };
}

export async function lerFavoritos(area: Area, c: ContextoExternos): Promise<ItemExterno[]> {
  if (!c.host || !c.login) return [];
  const pessoal = `favoritos/${escopoFavoritos({ host: c.host, login: c.login, lista: 'pessoal' })}/f/`;
  const prefixos = [pessoal];
  const daUnidade = c.unidade.id
    ? `favoritos/${escopoFavoritos({ host: c.host, login: c.login, lista: 'unidade', unidade: { id: c.unidade.id, sigla: c.unidade.sigla } })}/f/`
    : '';
  if (daUnidade) prefixos.push(daUnidade);
  const registros = await chavesCom(area, prefixos);
  const saida: ItemExterno[] = [];
  for (const [chave, valor] of Object.entries(registros)) {
    const f = objeto(valor);
    if (!f || numero(f.removidoEm) !== undefined || f.resumido === true) continue;
    const id = texto(f.id);
    const protocolo = texto(f.protocolo);
    if (!id || !protocolo) continue;
    const sigiloso = f.sigiloso === true;
    saida.push({
      id,
      protocolo,
      ...(sigiloso ? { sigiloso: true } : { titulo: texto(f.titulo) ?? texto(f.especificacao) }),
      ...(texto(f.tipo) ? { tipo: texto(f.tipo) } : {}),
      ...(numero(f.atualizadoEm) !== undefined ? { quando: numero(f.atualizadoEm) } : {}),
      lista: chave.startsWith(pessoal) ? 'Pessoal' : c.unidade.sigla || 'Unidade',
    });
  }
  // Fixados e ordem manual são do módulo Favoritos; aqui, o mais recente primeiro.
  return saida.sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
}

export async function lerHistorico(area: Area, c: ContextoExternos, limite = 300): Promise<ItemExterno[]> {
  if (!c.host || !c.login) return [];
  const prefixo = prefixoVisitas(escopoHistorico(c.host, c.login));
  const registros = await chavesCom(area, [prefixo]);
  const saida: ItemExterno[] = [];
  for (const valor of Object.values(registros)) {
    const v = objeto(valor);
    const id = texto(v?.id);
    const protocolo = texto(v?.protocolo);
    if (!v || !id || !protocolo) continue;
    const sigiloso = v.nivel === 'sigiloso';
    saida.push({
      id,
      protocolo,
      ...(sigiloso ? { sigiloso: true } : texto(v.especificacao) ? { titulo: texto(v.especificacao) } : {}),
      ...(texto(v.tipo) ? { tipo: texto(v.tipo) } : {}),
      ...(numero(v.ultima) !== undefined ? { quando: numero(v.ultima) } : {}),
    });
  }
  return saida.sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0)).slice(0, limite);
}
