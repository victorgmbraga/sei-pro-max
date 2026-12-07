import { defineConfig } from '@playwright/test';

/**
 * Ponta a ponta: a extensão de verdade (`../dist`, SEI Pro Lab + SEI Pro Max) no Chromium, contra o "SEI falso"
 * (telas reais anonimizadas do upstream) e contra a página de demonstração (dados fictícios).
 */
export const PORTA = Number(process.env.SEI_FALSO_PORTA ?? 8765);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  outputDir: 'test-results',
  webServer: {
    command: `node scripts/servidor-sei-falso.mjs ${PORTA}`,
    url: `http://127.0.0.1:${PORTA}/sei/controlador.php?acao=procedimento_controlar`,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
  },
});
