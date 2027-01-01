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
      include: [
        'packages/core/srs.ts',
        'packages/core/quiz.ts',
        'packages/core/stats.ts',
        'packages/core/markdown.ts',
        'packages/core/sse.ts',
        'packages/core/sql.ts',
        'packages/core/sql-repository.ts',
        'packages/core/sql-seed.ts',
        'packages/core/services.ts',
        'server/ai-provider.ts',
        'server/db-core.ts',
        'server/services.ts',
        'server/app.ts',
      ],
      reporter: ['text', 'html'],
    },
  },
})
