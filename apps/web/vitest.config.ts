import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    environmentOptions: { jsdom: { url: 'http://localhost:5173' } },
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
