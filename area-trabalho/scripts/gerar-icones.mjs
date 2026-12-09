#!/usr/bin/env node
/**
 * Gera os PNG do ícone do SEI Pro Max a partir dos SVG de `icones/` (desenho próprio do projeto).
 *
 *   icones/icone-16.svg -> icones/png/icon-16.png   (barra do navegador)
 *   icones/icone-32.svg -> icones/png/icon-32.png   (barra em tela de alta densidade, página de opções)
 *   icones/icone.svg    -> icones/png/icon-48.png e icon-128.png (página de extensões)
 *
 * Os PNG são versionados; rode só ao mudar um SVG (`npm run icones`). O pacote (`npm run empacotar`) os copia para
 * `icons/max/` e aponta o manifesto para eles. O `dist/` não muda: lá a extensão continua sendo o SEI Pro Lab.
 * Usa o Chromium do Playwright, com fundo transparente.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PASTA = resolve(dirname(fileURLToPath(import.meta.url)), '../icones');
const SAIDA = join(PASTA, 'png');
const ALVOS = [
  ['icone-16.svg', 16],
  ['icone-32.svg', 32],
  ['icone.svg', 48],
  ['icone.svg', 128],
];

mkdirSync(SAIDA, { recursive: true });
const navegador = await chromium.launch();
try {
  for (const [svg, t] of ALVOS) {
    const pagina = await navegador.newPage({ viewport: { width: t, height: t }, deviceScaleFactor: 1 });
    const fonte = readFileSync(join(PASTA, svg), 'utf8').replace('<svg ', `<svg width="${t}" height="${t}" `);
    await pagina.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${fonte}`);
    await pagina.screenshot({ path: join(SAIDA, `icon-${t}.png`), omitBackground: true, clip: { x: 0, y: 0, width: t, height: t } });
    await pagina.close();
    console.log(`SEI Pro Max: icones/png/icon-${t}.png`);
  }
} finally {
  await navegador.close();
}
