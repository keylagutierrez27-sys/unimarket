import https from 'node:https';
import { mkdirSync, writeFileSync } from 'node:fs';
const origin = process.env.BASE_URL;
const runId = process.argv[2];
if (!origin || !/^https?:\/\/[^/?#\s]+$/.test(origin) || !/^[a-zA-Z0-9_-]+$/.test(runId || ''))
  throw new Error('BASE_URL y nombre de evidencia requeridos');
const rows = [];
for (let attempt = 1; attempt <= 3; attempt++)
  for (const endpoint of ['catalog', 'tutoring/offers']) {
    const start = performance.now();
    const result = await new Promise((fulfill) => {
      const req = https.get(
        origin + '/api/v1/' + endpoint + '?page=1&pageSize=20',
        { headers: { Accept: 'application/json' } },
        (response) => {
          let body = '';
          response.on('data', (c) => (body += c));
          response.on('end', () => {
            let data;
            try {
              data = JSON.parse(body);
            } catch {
              /* Invalid response is recorded. */
            }
            fulfill({
              atUtc: new Date().toISOString(),
              attempt,
              endpoint,
              status: response.statusCode,
              totalMs: performance.now() - start,
              edgeCache: response.headers['x-edge-cache'],
              cfRay: response.headers['cf-ray'],
              error: data?.error ?? null,
              itemCount: data?.items?.length,
              valid: Array.isArray(data?.items) && !!data?.pagination,
            });
          });
        },
      );
      req.on('error', (e) =>
        fulfill({
          atUtc: new Date().toISOString(),
          attempt,
          endpoint,
          status: 0,
          totalMs: performance.now() - start,
          error: String(e),
          valid: false,
        }),
      );
      req.setTimeout(12000, () => req.destroy(new Error('timeout')));
    });
    rows.push(result);
  }
mkdirSync('docs/k6-results', { recursive: true });
writeFileSync('docs/k6-results/' + runId + '.json', JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows, null, 2));
if (rows.some((r) => r.status !== 200 || !r.valid)) process.exitCode = 1;
