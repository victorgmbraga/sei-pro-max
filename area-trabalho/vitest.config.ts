import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const aqui = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
  // Fase 2 · B: o código do módulo Favoritos importa `@comum/...` e, pelo sei-comum, `fractional-indexing`.
  resolve: {
    alias: {
      '@comum': aqui('../sei-comum/src'),
      'fractional-indexing': aqui('node_modules/fractional-indexing'),
    },
  },
  esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
});
