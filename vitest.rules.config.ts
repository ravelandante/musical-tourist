import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Security-rules tests. They need the Firestore emulator: run with `npm run test:rules`.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    // Tests share one emulator and clear it between tests.
    fileParallelism: false,
    testTimeout: 15000,
  },
})
