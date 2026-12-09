#!/usr/bin/env node
/**
 * Pacote instalável "SEI Pro Max" (descompactado, para o modo desenvolvedor do Brave/Chrome/Edge) a partir de `../dist`.
 *
 * É a mesma extensão do SEI Pro Lab, com o SEI Pro Max incluso, e só o manifesto renomeado (nome e ícone, de
 * `icones/png/`, copiado para `icons/max/`) para não ser confundida com o SEI Pro instalado da loja. Licença (AGPL-3.0), autoria e créditos do SEI Pro ficam como estão, e LICENSE.txt e
 * CREDITOS.md vão junto. Nada é publicado: a saída fica em `area-trabalho/build/` (ignorada pelo git).
 *
 * Saída:
 *   build/sei-pro-max-extensao/      -> "Carregar sem compactação" no navegador
 *   build/sei-pro-max-<versao>.zip   -> o mesmo, compactado (se houver `zip` ou `7z` no sistema)
 *
 * `SEI_PRO_MAX_BUILD` (opcional, usado pelo CI, ex.: `build.12`) entra no `version_name` e no nome do .zip.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * O que fica fora do pacote instalável (sem mexer no `dist/` do upstream):
 * - manifestos de outras marcas (`manifest_*.json`);
 * - formatos legados de webfonts (`.svg`, `.eot`, `.ttf`, `.woff`): Chromium moderno só usa `.woff2`;
 * - ícones de outros órgãos (`antt`, `antaq`, `cfq`, `conab`), não referenciados pelo SEI Pro Lab/Max;
 * - página de demonstração (`demo.js` e `area-trabalho-demo.html`), usada só nos testes e no dev local.
 */
const FONTE_LEGADA = /^webfonts\/.*\.(svg|eot|ttf|woff)$/i;
const ICONE_ORGAO = /^icons\/(antt|antaq|cfq|conab)(?:\/|$)/;
const SOMENTE_DEV = new Set(['js/area-trabalho/demo.js', 'html/area-trabalho-demo.html']);

export function incluirNoPacote(caminhoRelativo) {
  const rel = caminhoRelativo.replaceAll('\\', '/');
  if (!rel) return true;
  if (/^manifest_[^/]*\.json$/.test(rel)) return false;
  if (FONTE_LEGADA.test(rel)) return false;
  if (ICONE_ORGAO.test(rel)) return false;
  if (SOMENTE_DEV.has(rel)) return false;
  return true;
}

export function limparRecursosAcessiveis(recursos) {
  return recursos.filter((r) => !FONTE_LEGADA.test(r));
}

function empacotar() {
const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../..');
const DIST = join(RAIZ, 'dist');
const SAIDA = resolve(AQUI, '../build');
const PASTA = join(SAIDA, 'sei-pro-max-extensao');
const versaoProMax = JSON.parse(readFileSync(resolve(AQUI, '../package.json'), 'utf8')).version;
const build = (process.env.SEI_PRO_MAX_BUILD ?? '').trim();
if (build && !/^[0-9A-Za-z.+-]{1,40}$/.test(build)) {
  console.error('SEI_PRO_MAX_BUILD só aceita letras, números, ".", "+" e "-".');
  process.exit(1);
}
const rotulo = build ? `${versaoProMax}-${build}` : versaoProMax;

for (const f of ['manifest.json', 'js/init_area_trabalho.js', 'js/area-trabalho/LICENCAS-TERCEIROS.txt']) {
  if (!existsSync(join(DIST, f))) {
    console.error(`Falta dist/${f}: rode "npm run build" em area-trabalho/ antes.`);
    process.exit(1);
  }
}
const ICONES = resolve(AQUI, '../icones/png');
const TAMANHOS = ['16', '32', '48', '128'];
for (const t of TAMANHOS) {
  if (!existsSync(join(ICONES, `icon-${t}.png`))) {
    console.error(`Falta icones/png/icon-${t}.png: rode "npm run icones" em area-trabalho/.`);
    process.exit(1);
  }
}

rmSync(PASTA, { recursive: true, force: true });
cpSync(DIST, PASTA, { recursive: true, filter: (origem) => incluirNoPacote(relative(DIST, origem)) });
for (const f of ['LICENSE.txt', 'CREDITOS.md']) cpSync(join(RAIZ, f), join(PASTA, f));

const caminhoManifesto = join(PASTA, 'manifest.json');
const m = JSON.parse(readFileSync(caminhoManifesto, 'utf8'));
if (!m.content_scripts.some((c) => c.js?.includes('js/init_area_trabalho.js'))) {
  console.error('dist/manifest.json não carrega js/init_area_trabalho.js.');
  process.exit(1);
}
if (!m.key) {
  console.error('dist/manifest.json sem "key": o pacote teria um ID diferente a cada pasta.');
  process.exit(1);
}
m.name = 'SEI Pro Max';
m.short_name = 'SEI Pro Max';
m.description = 'Área de trabalho moderna para o SEI (experimental), sobre o SEI Pro. AGPL-3.0.';
m.version_name = `${m.version} + SEI Pro Max ${rotulo}`;
if (m.action) m.action.default_title = 'SEI Pro Max';
// Ícone próprio. O SEI Pro lê `icons` do manifesto (página de opções, ferramentas de PDF) e expõe o de 32 px às
// páginas do SEI; o novo de 32 px entra ao lado do antigo nos recursos acessíveis.
cpSync(ICONES, join(PASTA, 'icons/max'), { recursive: true });
m.icons = Object.fromEntries(TAMANHOS.map((t) => [t, `icons/max/icon-${t}.png`]));
for (const w of m.web_accessible_resources ?? []) {
  if (Array.isArray(w.resources)) {
    w.resources = limparRecursosAcessiveis(w.resources);
    if (w.resources.includes('icons/lab/icon-32.png')) w.resources.push('icons/max/icon-32.png');
  }
}
writeFileSync(caminhoManifesto, `${JSON.stringify(m, null, 2)}\n`);

const zip = join(SAIDA, `sei-pro-max-${rotulo}.zip`);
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
console.log(`SEI Pro Max: ${PASTA}`);
console.log(zipado ? `SEI Pro Max: ${zip}` : 'SEI Pro Max: sem "zip" nem "7z" no sistema; o .zip não foi gerado (a pasta basta).');
console.log('Instale pelo modo desenvolvedor (brave://extensions ou chrome://extensions > "Carregar sem compactação").');
console.log('Não instale junto com o SEI Pro da loja: as duas extensões agiriam na mesma tela.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  empacotar();
}
