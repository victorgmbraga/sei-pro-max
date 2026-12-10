/**
 * Build do SEI Pro Max. Gera, dentro de ../dist (a extensão MV3 independente do SEI Pro Max):
 *  - js/init_area_trabalho.js      content script (mundo isolado) que monta o workspace nas telas do SEI;
 *  - js/area-trabalho/demo.js      página de demonstração com dados fictícios (dev/testes; excluída do .zip);
 *  - html/area-trabalho-demo.html  a página que carrega o demo.js;
 *  - icons/max/icon-*.png          ícones da extensão;
 *  - js/area-trabalho/LICENCAS-TERCEIROS.txt  avisos de licença do que vai dentro dos bundles (Preact, MIT; traços
 *    de ícones do Lucide, ISC; fractional-indexing, CC0-1.0).
 * Os bundles saem em ASCII puro; os avisos ficam no arquivo acima.
 */
import { build, transform } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const raiz = (p) => fileURLToPath(new URL(p, import.meta.url));
const minificar = !process.env.SEI_PRO_MAX_DEV;
const cssMinificado = {
  name: 'css-minificado',
  setup(b) {
    b.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const bruto = await readFile(path, 'utf8');
      const { code } = await transform(bruto, { loader: 'css', minify: minificar, charset: 'ascii' });
      return { contents: code, loader: 'text' };
    });
  },
};
const comum = {
  bundle: true,
  minify: minificar,
  sourcemap: false,
  format: 'iife',
  target: ['chrome116', 'firefox115'],
  charset: 'ascii',
  legalComments: 'none',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  plugins: [cssMinificado],
  logLevel: 'warning',
  // O repositório do módulo Favoritos usa `fractional-indexing` via sei-comum e o alias `@comum/*` de `tsconfig.json`.
  tsconfig: raiz('tsconfig.json'),
  nodePaths: [fileURLToPath(new URL('node_modules', import.meta.url))],
};

const saidas = [
  { entrada: 'src/conteudo/main.ts', saida: '../dist/js/init_area_trabalho.js', banner: '/* GERADO por area-trabalho/build.mjs. NAO EDITE. Rode: npm run build (em area-trabalho/) */' },
  { entrada: 'src/demo/main.tsx', saida: '../dist/js/area-trabalho/demo.js', banner: '/* GERADO por area-trabalho/build.mjs (demonstracao com dados ficticios). NAO EDITE. */' },
];

for (const s of saidas) {
  await build({ ...comum, entryPoints: [raiz(s.entrada)], outfile: raiz(s.saida), banner: { js: s.banner } });
  const bytes = await readFile(raiz(s.saida));
  if (bytes.some((b) => b > 127)) throw new Error(`Bundle com bytes nao ASCII: ${s.saida}`);
  console.log(`SEI Pro Max: ${s.saida.replace('../dist/', 'dist/')} (${(bytes.length / 1024).toFixed(1)} KB)`);
}
await mkdir(raiz('../dist/html'), { recursive: true });
await copyFile(raiz('estatico/area-trabalho-demo.html'), raiz('../dist/html/area-trabalho-demo.html'));
console.log('SEI Pro Max: dist/html/area-trabalho-demo.html');

await mkdir(raiz('../dist/icons/max'), { recursive: true });
for (const t of ['16', '32', '48', '128']) {
  await copyFile(raiz(`icones/png/icon-${t}.png`), raiz(`../dist/icons/max/icon-${t}.png`));
}
console.log('SEI Pro Max: dist/icons/max/icon-{16,32,48,128}.png');

const LUCIDE = `Lucide (tracos de icones copiados para src/ui/icones.tsx) - https://lucide.dev
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright
(c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby
granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
`;
const preact = await readFile(raiz('node_modules/preact/LICENSE'), 'utf8');
const versaoPreact = JSON.parse(await readFile(raiz('node_modules/preact/package.json'), 'utf8')).version;
const avisos = `SEI Pro Max - avisos de licenca de terceiros incluidos em js/init_area_trabalho.js e js/area-trabalho/demo.js
O SEI Pro Max em si e parte do SEI Pro, licenciado sob AGPL-3.0 (LICENSE.txt na raiz do repositorio).

==============================================================================
Preact ${versaoPreact} - https://preactjs.com
==============================================================================
${preact.trim()}

==============================================================================
${LUCIDE}`;
await mkdir(raiz('../dist/js/area-trabalho'), { recursive: true });
await writeFile(raiz('../dist/js/area-trabalho/LICENCAS-TERCEIROS.txt'), avisos.replace(/[^\x00-\x7f]/g, '?'));
console.log('SEI Pro Max: dist/js/area-trabalho/LICENCAS-TERCEIROS.txt');
