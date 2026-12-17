/**
 * Códigos de formato de número do Excel (`#,##0.00`, `dd/mm/yyyy`, `000"."000-00`) escritos como o Excel em português
 * os mostra. Cobre o que aparece em planilha de escritório; o que não cobre (frações, calendários asiáticos) cai no
 * número simples, nunca num valor errado.
 */

/** Formatos que o arquivo cita só pelo número (ECMA-376, 18.8.30), com a data e a moeda do Brasil. */
const EMBUTIDOS: Record<number, string> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00',
  5: '"R$" #,##0;-"R$" #,##0', 6: '"R$" #,##0;-"R$" #,##0', 7: '"R$" #,##0.00;-"R$" #,##0.00', 8: '"R$" #,##0.00;-"R$" #,##0.00',
  9: '0%', 10: '0.00%', 11: '0.00E+00',
  14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'hh:mm', 21: 'hh:mm:ss', 22: 'dd/mm/yyyy hh:mm',
  37: '#,##0;-#,##0', 38: '#,##0;-#,##0', 39: '#,##0.00;-#,##0.00', 40: '#,##0.00;-#,##0.00',
  41: '#,##0;-#,##0;"-"', 42: '"R$" #,##0;-"R$" #,##0;"R$ -"', 43: '#,##0.00;-#,##0.00;"-"', 44: '"R$" #,##0.00;-"R$" #,##0.00;"R$ -"',
  45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 48: '##0.0E+0',
};

export function codigoDoFormato(id: number, proprios: ReadonlyMap<number, string>): string {
  return EMBUTIDOS[id] ?? proprios.get(id) ?? '';
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

type Ficha = { tipo: 'literal' | 'codigo' | 'decorrido'; t: string };
interface Secao {
  fichas: Ficha[];
  condicao?: { op: string; n: number };
}

/** Separa o código em seções (`;`) e cada seção em literais e códigos. Cores e espaçamentos (`_x`, `*x`) somem. */
function separar(codigo: string): Secao[] {
  const secoes: Secao[] = [{ fichas: [] }];
  let i = 0;
  const por = (tipo: Ficha['tipo'], t: string) => secoes.at(-1)!.fichas.push({ tipo, t });
  while (i < codigo.length) {
    const c = codigo[i]!;
    if (c === ';') secoes.push({ fichas: [] });
    else if (c === '"') {
      const f = codigo.indexOf('"', i + 1);
      const fim = f < 0 ? codigo.length : f;
      por('literal', codigo.slice(i + 1, fim));
      i = fim;
    } else if (c === '\\') por('literal', codigo[(i += 1)] ?? '');
    else if (c === '_') i += 1;
    else if (c === '*') {
      i += 1;
      por('literal', ' ');
    } else if (c === '[') {
      const f = codigo.indexOf(']', i);
      const fim = f < 0 ? codigo.length : f;
      const dentro = codigo.slice(i + 1, fim);
      const cond = /^(<=|>=|<>|<|>|=)\s*(-?[\d.]+)$/.exec(dentro);
      if (/^(h+|m+|s+)$/i.test(dentro)) por('decorrido', dentro.toLowerCase());
      else if (dentro.startsWith('$')) por('literal', dentro.slice(1).replace(/-[0-9a-f]*$/i, ''));
      else if (cond) secoes.at(-1)!.condicao = { op: cond[1]!, n: Number(cond[2]) };
      i = fim;
    } else {
      const m = /^(AM\/PM|A\/P|E[+-]|y+|m+|d+|h+|s+)/i.exec(codigo.slice(i, i + 12));
      const t = m?.[0] ?? c;
      por(m || /[0#?.,%/]/.test(c) ? 'codigo' : 'literal', t);
      i += t.length - 1;
    }
    i += 1;
  }
  return secoes;
}

const COMPARA: Record<string, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '<>': (a, b) => a !== b,
};

/** A seção que vale para `v`, e se o sinal de menos ainda precisa ser escrito (a seção dos negativos já o traz). */
function escolher(secoes: Secao[], v: number): { secao: Secao; sinal: boolean } {
  if (secoes.some((s) => s.condicao)) {
    const secao = secoes.slice(0, 3).find((s) => !s.condicao || COMPARA[s.condicao.op]!(v, s.condicao.n)) ?? secoes[0]!;
    return { secao, sinal: v < 0 };
  }
  if (v < 0 && secoes.length > 1) return { secao: secoes[1]!, sinal: false };
  if (v === 0 && secoes.length > 2) return { secao: secoes[2]!, sinal: false };
  return { secao: secoes[0]!, sinal: v < 0 };
}

/** Número sem formato ("Geral"): até 15 algarismos inteiros e 10 casas, com vírgula. */
export function numeroGeral(v: number): string {
  if (!Number.isFinite(v)) return '';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e15 || a < 1e-9)) return v.toExponential(5).replace(/\.?0+e/, 'e').replace('.', ',').replace('e', 'E');
  return String(Number(v.toPrecision(15)).toFixed(10)).replace(/\.?0+$/, '').replace('.', ',').replace(/^-0$/, '0');
}

/** Arredonda "para cima no meio", como o Excel (`toFixed` daria 1.00 para 1.005). */
function fixar(a: number, casas: number): string {
  const n = Number(a.toPrecision(15));
  const r = Number(`${Math.round(Number(`${n}e${casas}`))}e-${casas}`);
  return (Number.isFinite(r) ? r : n).toFixed(casas);
}

function formatarNumero(v: number, fichas: Ficha[]): string | null {
  const codigos = fichas.filter((f) => f.tipo === 'codigo').map((f) => f.t);
  if (codigos.includes('/')) return null; // fração
  if (!codigos.some((c) => /[0#?]/.test(c))) return fichas.map((f) => (f.tipo === 'literal' || f.t === '%' ? f.t : '')).join('');
  let a = Math.abs(v) * 100 ** codigos.filter((c) => c === '%').length;
  const marca = (f: Ficha) => f.tipo === 'codigo' && /^[0#?]$/.test(f.t);
  const cientifico = fichas.findIndex((f) => f.tipo === 'codigo' && /^E[+-]$/i.test(f.t));
  const base = cientifico < 0 ? fichas : fichas.slice(0, cientifico);
  const ponto = base.findIndex((f) => f.tipo === 'codigo' && f.t === '.');
  const inteiras = ponto < 0 ? base : base.slice(0, ponto);
  const decimais = ponto < 0 ? [] : base.slice(ponto + 1);
  const casas = Math.min(15, decimais.filter(marca).length);

  if (cientifico >= 0) {
    const [m, e] = a.toExponential(casas).split('e') as [string, string];
    const digitos = Math.max(1, fichas.slice(cientifico).filter(marca).length);
    const expoente = `${e[0] === '-' ? '-' : fichas[cientifico]!.t[1] === '+' ? '+' : ''}${e.slice(1).padStart(digitos, '0')}`;
    return `${m.replace('.', ',')}E${expoente}`;
  }

  // Vírgula entre algarismos: separador de milhar. Depois do último algarismo: divide por mil (cada uma).
  let ultima = inteiras.length - 1;
  while (ultima >= 0 && !marca(inteiras[ultima]!)) ultima -= 1;
  const milhares = inteiras.slice(0, Math.max(0, ultima)).some((f) => f.tipo === 'codigo' && f.t === ',');
  const virgulas = (fs: Ficha[]) => fs.filter((f) => f.tipo === 'codigo' && f.t === ',').length;
  a /= 1000 ** (virgulas(inteiras.slice(ultima + 1)) + virgulas(decimais));
  if (a >= 1e21) return null;

  const [int, dec = ''] = fixar(a, casas).split('.') as [string, string?];
  // Os algarismos entram da direita para a esquerda (é o que faz `000"."000"."000-00` funcionar).
  let restantes = int === '0' ? '' : int;
  let escritos = 0;
  let saida = '';
  const primeira = inteiras.findIndex(marca);
  const escrever = (d: string) => {
    if (milhares && escritos && escritos % 3 === 0) saida = `.${saida}`;
    saida = d + saida;
    escritos += 1;
  };
  for (let i = inteiras.length - 1; i >= 0; i -= 1) {
    const f = inteiras[i]!;
    if (marca(f)) {
      if (restantes) {
        escrever(restantes.at(-1)!);
        restantes = restantes.slice(0, -1);
      } else if (f.t === '0') escrever('0');
      if (i === primeira)
        for (; restantes; restantes = restantes.slice(0, -1)) escrever(restantes.at(-1)!);
    } else if (f.tipo === 'literal' || f.t === '%') saida = f.t + saida;
  }
  // Código sem algarismo antes da vírgula (`.00`): o inteiro sai assim mesmo, se houver.
  if (primeira < 0) saida += restantes;

  let obrigatorias = 0;
  decimais.filter(marca).forEach((f, i) => {
    if (f.t === '0') obrigatorias = i + 1;
  });
  let visiveis = dec;
  while (visiveis.length > obrigatorias && visiveis.endsWith('0')) visiveis = visiveis.slice(0, -1);
  let k = 0;
  let depois = '';
  for (const f of decimais) {
    if (marca(f)) depois += visiveis[k++] ?? '';
    else if (f.tipo === 'literal' || f.t === '%') depois += f.t;
  }
  return saida + (visiveis ? ',' : '') + depois;
}

const par = (n: number) => String(n).padStart(2, '0');

function formatarData(v: number, fichas: Ficha[], data1904: boolean): string | null {
  if (v < 0 || v > 2_958_466) return null; // depois de 31/12/9999
  const segundos = Math.round(v * 86_400);
  const dia = Math.floor(segundos / 86_400);
  // O Excel conta um 29/02/1900 que não existiu: antes dele, a base é um dia depois.
  const base = data1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, dia < 60 ? 31 : 30);
  const d = new Date(base + segundos * 1000);
  const doze = fichas.some((f) => f.tipo === 'codigo' && /^(AM\/PM|A\/P)$/i.test(f.t));
  const partes = fichas.map((f, i) => ({ f, i })).filter(({ f }) => f.tipo === 'decorrido' || (f.tipo === 'codigo' && /^[ymdhs]/i.test(f.t)));
  return fichas
    .map((f, i) => {
      if (f.tipo === 'literal') return f.t;
      const t = f.t.toLowerCase();
      if (f.tipo === 'decorrido') {
        const n = Math.floor(segundos / (t[0] === 'h' ? 3600 : t[0] === 'm' ? 60 : 1));
        return String(n).padStart(t.length, '0');
      }
      if (t === 'am/pm' || t === 'a/p') return d.getUTCHours() < 12 ? 'AM' : 'PM';
      const dois = t.length > 1;
      switch (t[0]) {
        case 'y':
          return t.length > 2 ? String(d.getUTCFullYear()) : par(d.getUTCFullYear() % 100);
        case 'd':
          return t.length > 3 ? DIAS[d.getUTCDay()]! : t.length === 3 ? DIAS[d.getUTCDay()]!.slice(0, 3) : dois ? par(d.getUTCDate()) : String(d.getUTCDate());
        case 'h': {
          const h = doze ? d.getUTCHours() % 12 || 12 : d.getUTCHours();
          return dois ? par(h) : String(h);
        }
        case 's':
          return dois ? par(d.getUTCSeconds()) : String(d.getUTCSeconds());
        case 'm': {
          // `m` é minuto logo depois da hora ou logo antes dos segundos; senão, mês.
          const k = partes.findIndex((p) => p.i === i);
          if (t.length < 3 && (partes[k - 1]?.f.t[0]?.toLowerCase() === 'h' || partes[k + 1]?.f.t[0]?.toLowerCase() === 's')) return dois ? par(d.getUTCMinutes()) : String(d.getUTCMinutes());
          const mes = MESES[d.getUTCMonth()]!;
          return t.length === 5 ? mes[0]!.toUpperCase() : t.length > 3 ? mes : t.length === 3 ? mes.slice(0, 3) : dois ? par(d.getUTCMonth() + 1) : String(d.getUTCMonth() + 1);
        }
        default:
          // `.000` depois dos segundos é fração (não mostrada); `.` sozinho é separador (`dd.mm.yyyy`).
          return /[0#?]/.test(t) || (t === '.' && /^[0#?]$/.test(fichas[i + 1]?.t ?? '')) ? '' : t;
      }
    })
    .join('');
}

/** Marca interna de "Geral" no meio de uma seção (uso privado do Unicode: não aparece em planilha). */
const GERAL = '\ue000';
const MAX_SEPARADOS = 500;
const separados = new Map<string, Secao[]>();

/** O número `v` como a célula o mostra. */
export function formatar(v: number, codigo: string, data1904 = false): string {
  if (!codigo || codigo === '@' || /^(general|geral|standard)$/i.test(codigo)) return numeroGeral(v);
  // `[$-F800]` é a data por extenso do sistema: o código que vem junto é só um exemplo em inglês.
  const efetivo = /\[\$-F800\]/i.test(codigo) ? 'dddd, d "de" mmmm "de" yyyy' : codigo.replace(/"[^"]*"|general|geral/gi, (t) => (t[0] === '"' ? t : GERAL));
  let secoes = separados.get(efetivo);
  if (!secoes) {
    if (separados.size >= MAX_SEPARADOS) separados.clear();
    separados.set(efetivo, (secoes = separar(efetivo)));
  }
  const { secao, sinal } = escolher(secoes, v);
  const { fichas } = secao;
  // "Geral" dentro de uma seção, com texto em volta (`Geral" un."`).
  if (fichas.some((f) => f.t === GERAL))
    return (sinal ? '-' : '') + fichas.map((f) => (f.t === GERAL ? numeroGeral(Math.abs(v)) : f.tipo === 'literal' ? f.t : '')).join('');
  const data = fichas.some((f) => f.tipo === 'decorrido' || (f.tipo === 'codigo' && /^[ymdhs]/i.test(f.t)));
  if (data) return formatarData(v, fichas, data1904) ?? numeroGeral(v);
  const t = formatarNumero(v, fichas);
  if (t === null) return numeroGeral(v);
  const limpo = t.trim().replace(/ {2,}/g, ' ');
  // Arredondou para zero: sem "-0,00".
  return sinal && (/[1-9]/.test(limpo) || !/0/.test(limpo)) ? `-${limpo}` : limpo;
}
