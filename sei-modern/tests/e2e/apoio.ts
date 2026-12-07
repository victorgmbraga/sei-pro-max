import { chromium, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PORTA } from '../../playwright.config';

/** Pasta da extensão a testar: ../dist (padrão) ou o pacote (SEI_MODERN_EXTENSAO=build/sei-modern-extensao). */
export const DIST = resolve(import.meta.dirname, '../..', process.env.SEI_MODERN_EXTENSAO ?? '../dist');
export const HOST = 'sei.exemplo.gov.br';
export const CONTROLE_SEI5 = `http://${HOST}:${PORTA}/sei5/sei/controlador.php?acao=procedimento_controlar&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=0`;
export const CONTROLE = `http://${HOST}:${PORTA}/sei/controlador.php?acao=procedimento_controlar&infra_sistema=100000100&infra_unidade_atual=110000001&infra_hash=0`;

interface Extensao {
  contexto: BrowserContext;
  sw: Worker;
  id: string;
}

export const test = base.extend<{ ext: Extensao }>({
  // biome-ignore lint/correctness/noEmptyPattern: assinatura do Playwright
  ext: async ({}, use) => {
    const perfil = mkdtempSync(join(tmpdir(), 'sei-modern-e2e-'));
    const contexto = await chromium.launchPersistentContext(perfil, {
      channel: 'chromium',
      viewport: { width: 1440, height: 900 },
      args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, `--host-resolver-rules=MAP ${HOST} 127.0.0.1`],
    });
    let [sw] = contexto.serviceWorkers();
    sw ??= await contexto.waitForEvent('serviceworker');
    const id = new URL(sw.url()).host;
    await use({ contexto, sw, id });
    await contexto.close();
    rmSync(perfil, { recursive: true, force: true });
  },
});

export { expect } from '@playwright/test';

/** Liga (ou desliga) a opção "SEI Modern" como a página de opções do SEI Pro grava: `dataValues` no storage.sync. */
export async function definirOpcao(sw: Worker, valor: boolean): Promise<void> {
  await sw.evaluate(async (v) => {
    const atual = (await chrome.storage.sync.get('dataValues')).dataValues as string | undefined;
    let perfis: Array<{ configGeral?: Array<{ name: string; value: unknown }> }> = [];
    try {
      perfis = atual ? JSON.parse(atual) : [];
    } catch {
      perfis = [];
    }
    let geral = perfis.find((p) => Array.isArray(p.configGeral));
    if (!geral) {
      geral = { configGeral: [] };
      perfis.push(geral);
    }
    geral.configGeral = [...geral.configGeral!.filter((c) => c.name !== 'seimodern'), { name: 'seimodern', value: v }];
    await chrome.storage.sync.set({ dataValues: JSON.stringify(perfis) });
  }, valor);
}

/** Raiz do workspace (Shadow DOM aberto). Os seletores do Playwright atravessam Shadow DOM aberto. */
export const workspace = (p: Page) => p.locator('#sei-modern-host .sm-raiz');
export const botaoAlternar = (p: Page) => p.locator('#sei-modern-botao button');
