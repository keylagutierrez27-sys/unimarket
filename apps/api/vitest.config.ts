import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  test: {
    // D1/R2 integration files boot real Workers; bound concurrency on laptops and CI.
    maxWorkers: 2,
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/domain/**/*.test.ts', 'tests/architecture/**/*.test.ts'],
        },
      },
      {
        plugins: [
          cloudflareTest(async () => ({
            main: './src/index.ts',
            miniflare: {
              compatibilityDate: '2026-12-06',
              compatibilityFlags: ['nodejs_compat'],
              d1Databases: ['DB'],
              r2Buckets: ['MEDIA'],
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations(
                  fileURLToPath(new URL('./migrations', import.meta.url)),
                ),
              },
            },
          })),
        ],
        test: {
          name: 'workers',
          // Real password derivation, D1 batches and R2 inspection run in Workers.
          testTimeout: 15000,
          deps: {
            optimizer: {
              ssr: {
                enabled: true,
                include: [
                  'jsonschema',
                  'pdf-lib',
                  'pako',
                  '@pdf-lib/standard-fonts',
                  '@pdf-lib/upng',
                ],
              },
            },
          },
          include: ['tests/integration/**/*.test.ts', 'tests/contracts/**/*.test.ts'],
          setupFiles: ['./tests/setup.ts'],
        },
      },
    ],
  },
});
