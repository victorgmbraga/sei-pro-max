#!/usr/bin/env node
/**
 * Pacote instalável "SEI Modern" (descompactado, para o modo desenvolvedor do Brave/Chrome/Edge) a partir de `../dist`.
 *
 * É a mesma extensão do SEI Pro Lab, com o SEI Modern incluso, e só o manifesto renomeado para não ser confundida com
 * o SEI Pro instalado da loja. Licença (AGPL-3.0), autoria e créditos do SEI Pro ficam como estão, e LICENSE.txt e
 * CREDITOS.md vão junto. Nada é publicado: a saída fica em `sei-modern/build/` (ignorada pelo git).
 *
 * Saída:
 *   build/sei-modern-extensao/      -> "Carregar sem compactação" no navegador
 *   build/sei-modern-<versao>.zip   -> o mesmo, compactado (se houver `zip` ou `7z` no sistema)
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const DIST = join(RAIZ, 'dist');
const SAIDA = resolve(AQUI, '../build');
const PASTA = join(SAIDA, 'sei-modern-extensao');
const versaoModern = JSON.parse(readFileSync(resolve(AQUI, '../package.json'), 'utf8')).version;

for (const f of ['manifest.json', 'js/init_sei_modern.js', 'js/sei-modern/demo.js', 'html/sei-modern-demo.html']) {
  if (!existsSync(join(DIST, f))) {
    console.error(`Falta dist/${f}: rode "npm run build" no sei-modern antes.`);
    process.exit(1);
  }
}

rmSync(PASTA, { recursive: true, force: true });
cpSync(DIST, PASTA, { recursive: true, filter: (origem) => !/[\\/]manifest_[^\\/]*\.json$/.test(origem) });
for (const f of ['LICENSE.txt', 'CREDITOS.md']) cpSync(join(RAIZ, f), join(PASTA, f));

const caminhoManifesto = join(PASTA, 'manifest.json');
const m = JSON.parse(readFileSync(caminhoManifesto, 'utf8'));
if (!m.content_scripts.some((c) => c.js?.includes('js/init_sei_modern.js'))) {
  console.error('dist/manifest.json não carrega js/init_sei_modern.js.');
  process.exit(1);
}
m.name = 'SEI Modern';
m.short_name = 'SEI Modern';
m.description = 'Área de trabalho moderna para o SEI (experimental), sobre o SEI Pro. AGPL-3.0.';
m.version_name = `${m.version} + SEI Modern ${versaoModern}`;
if (m.action) m.action.default_title = 'SEI Modern';
writeFileSync(caminhoManifesto, `${JSON.stringify(m, null, 2)}\n`);

const zip = join(SAIDA, `sei-modern-${versaoModern}.zip`);
rmSync(zip, { force: true });
const tentativas = [
  ['zip', ['-qr', zip, '.']],
  ['7z', ['a', '-tzip', '-bso0', '-bsp0', zip, '.']],
];
let zipado = false;
for (const [cmd, args] of tentativas) {
  const r = spawnSync(cmd, args, { cwd: PASTA, stdio: 'inherit' });
  if (r.status === 0) {
    zipado = true;
    break;
  }
}
console.log(`SEI Modern: ${PASTA}`);
console.log(zipado ? `SEI Modern: ${zip}` : 'SEI Modern: sem "zip" nem "7z" no sistema; o .zip não foi gerado (a pasta basta).');
console.log('Instale pelo modo desenvolvedor (brave://extensions ou chrome://extensions > "Carregar sem compactação").');
console.log('Não instale junto com o SEI Pro da loja: as duas extensões agiriam na mesma tela.');
