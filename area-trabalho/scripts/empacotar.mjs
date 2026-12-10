#!/usr/bin/env node
/**
 * Pacote instalável do "SEI Pro Max" (extensão MV3 independente, para o modo desenvolvedor do Brave/Chrome/Edge)
 * a partir de `../dist`.
 *
 * Copia apenas o necessário para rodar em produção (exclui os arquivos da página de demonstração, usados só em
 * desenvolvimento e testes), inclui `LICENSE.txt` e `CREDITOS.md` (AGPL-3.0) e grava `version_name` com o rótulo do
 * build. Nada é publicado: a saída fica em `area-trabalho/build/` (ignorada pelo git).
 *
 * Saída:
 *   build/sei-pro-max-extensao/      -> "Carregar sem compactação" no navegador
 *   build/sei-pro-max-<versao>.zip   -> o mesmo, compactado (se houver `zip` ou `7z` no sistema)
 *
 * `SEI_PRO_MAX_BUILD` (opcional, usado pelo CI, ex.: `build.29`) entra no `version_name` e no nome do .zip.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SOMENTE_DEV = new Set(['js/area-trabalho/demo.js', 'html/area-trabalho-demo.html']);

export function incluirNoPacote(caminhoRelativo) {
  const rel = caminhoRelativo.replaceAll('\\', '/');
  if (!rel) return true;
  if (SOMENTE_DEV.has(rel)) return false;
  return true;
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

  const obrigatorios = [
    'manifest.json',
    'js/init_area_trabalho.js',
    'js/area-trabalho/LICENCAS-TERCEIROS.txt',
    'icons/max/icon-16.png',
    'icons/max/icon-32.png',
    'icons/max/icon-48.png',
    'icons/max/icon-128.png',
  ];
  for (const f of obrigatorios) {
    if (!existsSync(join(DIST, f))) {
      console.error(`Falta dist/${f}: rode "npm run build" em area-trabalho/ antes.`);
      process.exit(1);
    }
  }

  rmSync(PASTA, { recursive: true, force: true });
  cpSync(DIST, PASTA, { recursive: true, filter: (origem) => incluirNoPacote(relative(DIST, origem)) });
  for (const f of ['LICENSE.txt', 'CREDITOS.md']) cpSync(join(RAIZ, f), join(PASTA, f));

  const caminhoManifesto = join(PASTA, 'manifest.json');
  const m = JSON.parse(readFileSync(caminhoManifesto, 'utf8'));
  if (!m.content_scripts?.some((c) => c.js?.includes('js/init_area_trabalho.js'))) {
    console.error('dist/manifest.json não carrega js/init_area_trabalho.js.');
    process.exit(1);
  }
  if (!m.key) {
    console.error('dist/manifest.json sem "key": o pacote teria um ID diferente a cada pasta.');
    process.exit(1);
  }
  m.version = versaoProMax;
  m.version_name = rotulo;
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
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  empacotar();
}
