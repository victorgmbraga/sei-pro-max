/**
 * Build do SEI Modern. Gera, dentro de ../dist (a extensao descompactada do SEI Pro):
 *  - js/init_sei_modern.js      content script (mundo isolado) que monta o workspace nas telas do SEI;
 *  - js/sei-modern/demo.js      pagina de demonstracao com dados ficticios (pagina da propria extensao);
 *  - html/sei-modern-demo.html  a pagina que carrega o demo.js.
 *  - js/sei-modern/LICENCAS-TERCEIROS.txt  avisos de licenca do que vai dentro dos bundles (Preact, MIT; tracos
 *    de icones do Lucide, ISC), que as licencas pedem em toda copia.
 * Os bundles saem em ASCII puro (como os demais pacotes do SEI Pro); os avisos ficam no arquivo acima.
 */
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const raiz = (p) => fileURLToPath(new URL(p, import.meta.url));
const comum = {
  bundle: true,
  minify: process.env.SEI_MODERN_DEV ? false : true,
  sourcemap: false,
  format: 'iife',
  target: ['chrome116', 'firefox115'],
  charset: 'ascii',
  legalComments: 'none',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.css': 'text' },
  logLevel: 'warning',
};

const saidas = [
  { entrada: 'src/conteudo/main.ts', saida: '../dist/js/init_sei_modern.js', banner: '/* GERADO por sei-modern/build.mjs. NAO EDITE. Rode: npm run build (em sei-modern/) */' },
  { entrada: 'src/demo/main.tsx', saida: '../dist/js/sei-modern/demo.js', banner: '/* GERADO por sei-modern/build.mjs (demonstracao com dados ficticios). NAO EDITE. */' },
];

for (const s of saidas) {
  await build({ ...comum, entryPoints: [raiz(s.entrada)], outfile: raiz(s.saida), banner: { js: s.banner } });
  const bytes = await readFile(raiz(s.saida));
  if (bytes.some((b) => b > 127)) throw new Error(`Bundle com bytes nao ASCII: ${s.saida}`);
  console.log(`SEI Modern: ${s.saida.replace('../dist/', 'dist/')} (${(bytes.length / 1024).toFixed(1)} KB)`);
}
await mkdir(raiz('../dist/html'), { recursive: true });
await copyFile(raiz('estatico/sei-modern-demo.html'), raiz('../dist/html/sei-modern-demo.html'));
console.log('SEI Modern: dist/html/sei-modern-demo.html');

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
const avisos = `SEI Modern - avisos de licenca de terceiros incluidos em js/init_sei_modern.js e js/sei-modern/demo.js
O SEI Modern em si e parte do SEI Pro, licenciado sob AGPL-3.0 (LICENSE.txt na raiz do repositorio).

==============================================================================
Preact ${versaoPreact} - https://preactjs.com
==============================================================================
${preact.trim()}

==============================================================================
${LUCIDE}`;
await mkdir(raiz('../dist/js/sei-modern'), { recursive: true });
await writeFile(raiz('../dist/js/sei-modern/LICENCAS-TERCEIROS.txt'), avisos.replace(/[^\x00-\x7f]/g, '?'));
console.log('SEI Modern: dist/js/sei-modern/LICENCAS-TERCEIROS.txt');
