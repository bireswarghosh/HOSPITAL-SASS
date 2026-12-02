import path from 'node:path'
import { defineConfig } from 'vitest/config'

/**
 * §43 automated suite. Unit tests run with zero infrastructure: `server-only`
 * is stubbed (it throws outside react-server conditions) and `@/lib/prisma`
 * is replaced by a throwing proxy, so any test that accidentally touches the
 * database fails loudly instead of hitting Postgres. Live-server security
 * tests additionally gate on TEST_LIVE_BASE_URL and skip otherwise.
 */
export default defineConfig({
  resolve: {
    alias: [
      { find: '@/lib/prisma', replacement: path.resolve(__dirname, 'tests/stubs/prisma.ts') },
      { find: '@', replacement: path.resolve(__dirname, 'src') },
      { find: 'server-only', replacement: path.resolve(__dirname, 'tests/stubs/server-only.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 15000,
  },
})
