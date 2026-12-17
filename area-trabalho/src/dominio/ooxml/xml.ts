/**
 * Varredura de XML em sequência, só o necessário para as partes de um .xlsx, .docx, .ods ou .odt. Não monta árvore (uma aba grande tem
 * centenas de milhares de elementos), não resolve DTD nem entidade externa (só as cinco do XML e as numéricas) e
 * ignora prefixo de espaço de nomes (`x:row` = `row`: alguns geradores usam).
 */
export interface Visitante {
  abre?(nome: string, atributos: Record<string, string>): void;
  fecha?(nome: string): void;
  texto?(t: string): void;
  /** Consultado a cada elemento: `true` para a varredura. */
  parar?(): boolean;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodificar(t: string): string {
  if (!t.includes('&')) return t;
  return t.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (tudo, hex?: string, dec?: string, nome?: string) => {
    if (nome) return ENTIDADES[nome] ?? tudo;
    const n = hex ? parseInt(hex, 16) : Number(dec);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

const semPrefixo = (nome: string): string => nome.slice(nome.indexOf(':') + 1);

/** O `>` que fecha a marca aberta em `i`, sem contar os que estão dentro de aspas. */
function fimDaMarca(xml: string, i: number): number {
  let aspas = 0;
  for (let j = i; j < xml.length; j += 1) {
    const c = xml.charCodeAt(j);
    if (aspas) {
      if (c === aspas) aspas = 0;
    } else if (c === 34 || c === 39) aspas = c;
    else if (c === 62) return j;
  }
  return -1;
}

function lerAtributos(marca: string): Record<string, string> {
  const r: Record<string, string> = {};
  for (const m of marca.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const valor = decodificar(m[2] ?? m[3] ?? '');
    r[m[1]!] = valor;
    // `r:id` também por `id`, sem tomar o lugar de um atributo sem prefixo.
    r[semPrefixo(m[1]!)] ??= valor;
  }
  return r;
}

/** Percorre `xml` a partir de `inicio`. XML cortado no meio: para no último elemento inteiro. */
export function percorrerXml(xml: string, v: Visitante, inicio = 0): void {
  let i = inicio;
  while (i < xml.length) {
    const a = xml.indexOf('<', i);
    if (a < 0) return;
    if (a > i) v.texto?.(decodificar(xml.slice(i, a)));
    if (xml.startsWith('<!--', a)) {
      const f = xml.indexOf('-->', a + 4);
      if (f < 0) return;
      i = f + 3;
      continue;
    }
    if (xml.startsWith('<![CDATA[', a)) {
      const f = xml.indexOf(']]>', a + 9);
      if (f < 0) return;
      v.texto?.(xml.slice(a + 9, f));
      i = f + 3;
      continue;
    }
    const f = fimDaMarca(xml, a + 1);
    if (f < 0) return;
    i = f + 1;
    const c = xml[a + 1];
    if (c === '?' || c === '!') continue;
    if (c === '/') v.fecha?.(semPrefixo(xml.slice(a + 2, f).trim()));
    else {
      const vazio = xml[f - 1] === '/';
      const marca = xml.slice(a + 1, vazio ? f - 1 : f);
      const corte = marca.search(/\s/);
      const nome = semPrefixo(corte < 0 ? marca : marca.slice(0, corte));
      v.abre?.(nome, corte < 0 ? {} : lerAtributos(marca.slice(corte)));
      if (vazio) v.fecha?.(nome);
    }
    if (v.parar?.()) return;
  }
}
