/** O que .ods, .odt e .odp dividem (OpenDocument): medidas, cores, espaços em branco e estilos com herança. */
import { arvore, filho, type No } from './arvore';
import { lerParte, type Pacote } from './pacote';

const PX_POR: Record<string, number> = { in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16, px: 1 };

/** "2.5cm", "12pt" -> px. Porcentagem e o que não for medida: `undefined`. */
export function medida(v: string | undefined): number | undefined {
  const m = /^\s*(-?(?:\d+\.?\d*|\.\d+))(in|cm|mm|pt|pc|px)\s*$/.exec(v ?? '');
  return m ? Math.round(Number(m[1]) * PX_POR[m[2]!]! * 10) / 10 : undefined;
}

export const porcento = (v: string | undefined): number | undefined => {
  const m = /^\s*(\d+(?:\.\d+)?)%\s*$/.exec(v ?? '');
  return m ? Number(m[1]) / 100 : undefined;
};

export const corOdf = (v: string | undefined): string | undefined => (/^#[0-9a-f]{6}$/i.test(v ?? '') ? v!.toLowerCase() : undefined);
/** Fundo branco ou transparente é o mesmo que nenhum. */
export const fundoOdf = (v: string | undefined): string | undefined => {
  const c = corOdf(v);
  return c === '#ffffff' ? undefined : c;
};

export const negritoOdf = (v: string): boolean => v === 'bold' || Number(v) >= 600;

/** `number-columns-repeated` e parecidos: ao menos 1. */
export const vezes = (v: string | undefined): number => Math.max(1, Math.floor(Number(v)) || 1);

/**
 * No ODF, brancos seguidos valem um só e os do começo do parágrafo não contam; os que contam vêm em `text:s`.
 * `aposEspaco`: o que veio antes terminou em branco, ou nada veio.
 */
export function juntarBrancos(t: string, aposEspaco: boolean): string {
  const s = t.replace(/[ \t\r\n]+/g, ' ');
  return aposEspaco && s.startsWith(' ') ? s.slice(1) : s;
}

export const espacos = (c: string | undefined): string => ' '.repeat(Math.min(500, vezes(c)));

export interface EstiloOdf {
  no: No;
  /** Criado pelo programa para a formatação direta, não um estilo com nome escolhido por alguém. */
  automatico: boolean;
}

export interface EstilosOdf {
  /** `styles.xml`, ou um elemento vazio. */
  raiz: No;
  /** Do estilo mais geral ao pedido, sem o padrão da família. */
  cadeia(familia: string, nome: string | undefined): EstiloOdf[];
  padrao(familia: string): No | undefined;
  /** Outras definições com nome (listas, páginas, fontes). */
  definicao(tipo: string, nome: string | undefined): No | undefined;
  /** Os mesmos estilos, com os automáticos de `styles.xml` (cabeçalho e rodapé) no lugar dos do conteúdo. */
  daPagina(): EstilosOdf;
}

export async function lerEstilosOdf({ zip, xml }: Pacote): Promise<EstilosOdf> {
  const raiz = zip.tem('styles.xml') ? arvore(await lerParte(zip, 'styles.xml'), true).raiz : { nome: '', a: {}, filhos: [], texto: '' };
  // Os estilos automáticos vêm antes do corpo, que aqui não interessa.
  const corpo = xml.search(/<(?:\w+:)?body[\s>]/);
  const conteudo = arvore(corpo < 0 ? xml : xml.slice(0, corpo)).raiz;

  const montar = (automaticos: No): EstilosOdf => {
    const nos = new Map<string, EstiloOdf>();
    const padroes = new Map<string, No>();
    const outras = new Map<string, No>();
    const guardar = (grupo: No | undefined, automatico: boolean) => {
      for (const s of grupo?.filhos ?? []) {
        if (s.nome === 'style') nos.set(`${s.a.family}:${s.a['style:name'] ?? ''}`, { no: s, automatico });
        else if (s.nome === 'default-style') padroes.set(s.a.family ?? '', s);
        else {
          // A numeração dos títulos é uma só, e nos arquivos antigos não tem nome.
          const nome = s.a['style:name'] ?? s.a['draw:name'] ?? (s.nome === 'outline-style' ? 'Outline' : '');
          if (nome) outras.set(`${s.nome}:${nome}`, s);
        }
      }
    };
    guardar(filho(raiz, 'font-face-decls'), false);
    guardar(filho(automaticos, 'font-face-decls'), false);
    guardar(filho(raiz, 'styles'), false);
    guardar(filho(raiz, 'master-styles'), false);
    guardar(filho(automaticos, 'automatic-styles'), true);
    return {
      raiz,
      cadeia(familia, nome) {
        const r: EstiloOdf[] = [];
        // Estilo que herda de si mesmo (arquivo malfeito) ou cadeia longa demais: para aí.
        for (let e = nos.get(`${familia}:${nome ?? ''}`); e && !r.includes(e) && r.length < 50; e = nos.get(`${familia}:${e.no.a['parent-style-name'] ?? ''}`)) r.push(e);
        return r.reverse();
      },
      padrao: (familia) => padroes.get(familia),
      definicao: (tipo, nome) => outras.get(`${tipo}:${nome ?? ''}`),
      daPagina: () => montar(raiz),
    };
  };
  return montar(conteudo);
}
