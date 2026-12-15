import { resolve4 } from 'node:dns/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync, mkdirSync } from 'node:fs';
import https from 'node:https';
import os from 'node:os';

const origin = process.env.BASE_URL;
const runId = process.argv[2] || new Date().toISOString().replace(/[^0-9]/g, '') + '-preflight';
if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error('Nombre de evidencia inválido');
if (!origin) throw new Error('BASE_URL requerido');
const url = new URL(origin);
const result = {
  origin: url.origin,
  startedAtUtc: new Date().toISOString(),
  ipv4: await resolve4(url.hostname),
  connections: [],
  cacheProbes: [],
};
for (const ip of result.ipv4)
  for (let i = 0; i < 3; i++) {
    const format =
      '{"remoteIp":"%{remote_ip}","httpCode":"%{http_code}","connectSeconds":%{time_connect},"firstByteSeconds":%{time_starttransfer},"totalSeconds":%{time_total}}';
    let stdout,
      exitCode = 0,
      error = null;
    try {
      ({ stdout } = await promisify(execFile)(
        'curl.exe',
        [
          '--silent',
          '--show-error',
          '--output',
          os.devNull,
          '--connect-timeout',
          '5',
          '--max-time',
          '12',
          '--resolve',
          url.hostname + ':443:' + ip,
          '--write-out',
          format,
          url.origin + '/api/v1/catalog?page=1&pageSize=20',
        ],
        { encoding: 'utf8', windowsHide: true },
      ));
    } catch (e) {
      stdout = e.stdout;
      exitCode = e.code;
      error = e.stderr?.trim();
    }
    let timing;
    try {
      timing = JSON.parse(stdout);
    } catch {
      timing = { raw: stdout };
    }
    result.connections.push({ ip, attempt: i + 1, ...timing, exitCode, error });
  }
const reachable = result.connections.find((r) => r.httpCode === '200')?.ip;
if (reachable)
  for (const endpoint of ['catalog', 'tutoring/offers'])
    for (let attempt = 1; attempt <= 5; attempt++) {
      const start = performance.now();
      const row = await new Promise((fulfill, reject) => {
        const req = https.get(
          url.origin + '/api/v1/' + endpoint + '?page=1&pageSize=20',
          {
            agent: false,
            headers: { Accept: 'application/json', 'User-Agent': 'UniMarket-k6-preflight/1.0' },
            lookup: (_, options, callback) =>
              options.all
                ? callback(null, [{ address: reachable, family: 4 }])
                : callback(null, reachable, 4),
          },
          (response) => {
            let body = '';
            response.on('data', (c) => (body += c));
            response.on('end', () => {
              let data;
              try {
                data = JSON.parse(body);
              } catch {}
              fulfill({
                endpoint,
                attempt,
                status: response.statusCode,
                totalMs: performance.now() - start,
                edgeCache: response.headers['x-edge-cache'],
                cacheControl: response.headers['cache-control'],
                cfRay: response.headers['cf-ray'],
                itemCount: data?.items?.length,
                bodyBytes: Buffer.byteLength(body),
                valid: Array.isArray(data?.items) && !!data?.pagination,
              });
            });
          },
        );
        req.on('error', (error) =>
          fulfill({
            endpoint,
            attempt,
            status: 0,
            totalMs: performance.now() - start,
            error: String(error),
          }),
        );
        req.setTimeout(12000, () => req.destroy(new Error('timeout')));
      });
      result.cacheProbes.push(row);
    }
result.reachableIp = reachable ?? null;
result.finishedAtUtc = new Date().toISOString();
mkdirSync('docs/k6-results', { recursive: true });
writeFileSync('docs/k6-results/' + runId + '.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
