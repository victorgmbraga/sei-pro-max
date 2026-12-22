import { chromium, test as base, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PORTA } from '../../playwright.config';

/** Pasta da extensão a testar: ../dist (padrão) ou o pacote (SEI_PRO_MAX_EXTENSAO=build/sei-pro-max-extensao). */
export const DIST = resolve(import.meta.dirname, '../..', process.env.SEI_PRO_MAX_EXTENSAO ?? '../dist');
export const HOST = 'sei.exemplo.gov.br';
/** ID fixo da extensão: vem da chave pública (`key`) do dist/manifest.json. */
export const ID_EXTENSAO = 'gamaejbebmlndaipifbmgedlmceoalki';
export const CONTROLE_SEI5 = `http://${HOST}:${PORTA}/sei5/sei/controlador.php?acao=procedimento_controlar&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=0`;
export const CONTROLE = `http://${HOST}:${PORTA}/sei/controlador.php?acao=procedimento_controlar&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=0`;

interface Extensao {
  contexto: BrowserContext;
  id: string;
}

export const test = base.extend<{ ext: Extensao }>({
  // biome-ignore lint/correctness/noEmptyPattern: assinatura do Playwright
  ext: async ({}, use) => {
    const perfil = mkdtempSync(join(tmpdir(), 'sei-pro-max-e2e-'));
    const contexto = await chromium.launchPersistentContext(perfil, {
      channel: 'chromium',
      viewport: { width: 1440, height: 900 },
      args: [
        `--disable-extensions-except=${DIST}`,
        `--load-extension=${DIST}`,
        `--host-resolver-rules=MAP ${HOST} 127.0.0.1`,
        // O SEI real é HTTPS: o SEI falso (HTTP) passa por origem segura, para valer o mesmo (área de transferência, userAgentData).
        `--unsafely-treat-insecure-origin-as-secure=http://${HOST}:${PORTA}`,
      ],
    });
    // Extensão MV3 independente sem service worker: confere que carregou no ID fixo da chave pública (`key`).
    const pag = await contexto.newPage();
    const resp = await pag.goto(`chrome-extension://${ID_EXTENSAO}/manifest.json`);
    if (!resp?.ok()) throw new Error(`Extensão não carregou no ID esperado (${ID_EXTENSAO}): status ${resp?.status() ?? 'sem resposta'}`);
    const id = new URL(pag.url()).host;
    await pag.close();
    await use({ contexto, id });
    await contexto.close();
    rmSync(perfil, { recursive: true, force: true });
  },
});

export { expect } from '@playwright/test';

/** Raiz do workspace (Shadow DOM aberto). Os seletores do Playwright atravessam Shadow DOM aberto. */
export const workspace = (p: Page) => p.locator('#sei-pro-max-host .sm-raiz');
export const botaoAlternar = (p: Page) => p.locator('#sei-pro-max-botao button');

/** Espera terminarem as animações do workspace que têm fim (as de carregamento não têm). */
export const semAnimacao = (p: Page) =>
  p.waitForFunction(() =>
    (document.getElementById('sei-pro-max-host')?.shadowRoot?.getAnimations() ?? []).every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity),
  );
