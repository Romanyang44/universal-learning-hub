import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'dist/**'],
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: {
      provider: 'v8',
      include: ['src/lib/learning.ts', 'src/lib/markdown.ts', 'server/ai.ts', 'server/db-core.ts', 'server/app.ts'],
      reporter: ['text', 'html'],
    },
  },
})
