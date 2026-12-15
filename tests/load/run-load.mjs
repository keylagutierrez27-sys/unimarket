import { spawn, execFile, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, createWriteStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import os from 'node:os';
import { isIP } from 'node:net';

// One explicit run; escalation is deliberately decided after reviewing its results.
const args = process.argv.slice(2);
const argument = (key, fallback) => {
  const i = args.indexOf('--' + key);
  return i < 0 ? fallback : args[i + 1];
};
const base = process.env.BASE_URL;
if (!base || !/^https?:\/\/[^/?#\s]+$/.test(base))
  throw new Error('Define BASE_URL explícitamente (origen sin /api/v1).');
const targetIp = argument('target-ip', '');
if (targetIp && isIP(targetIp) !== 4) throw new Error('target-ip debe ser IPv4 válida.');
const dnsPolicy = argument('dns-policy', 'preferIPv4');
if (!['preferIPv4', 'preferIPv6', 'onlyIPv4', 'onlyIPv6', 'any'].includes(dnsPolicy))
  throw new Error('dns-policy inválida');
const smoke = args.includes('--smoke');
const budget = args.includes('--budget');
const mixed = budget || args.includes('--mixed');
const vus = smoke ? (mixed ? 20 : 2) : Number(argument('vus', '50'));
if (!Number.isInteger(vus) || vus < 2 || vus > 10000 || vus % 2)
  throw new Error('VUs pares entre 2 y 10000.');
if (budget && (smoke || ![5000, 10000].includes(vus)))
  throw new Error('Perfil budget: solo 5000 o 10000 VUs, sin smoke.');
const runId = argument('run-id', new Date().toISOString().replace(/[^0-9]/g, '') + '-vus' + vus);
if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error('RUN_ID inválido');
const directory = resolve('docs/k6-results');
mkdirSync(directory, { recursive: true });
const prefix = resolve(directory, runId);
if (
  ['.execution.json', '.summary.json', '.console.txt'].some((suffix) => existsSync(prefix + suffix))
)
  throw new Error('RUN_ID ya existe: preservar evidencia y usar identificador nuevo.');
const ramp = argument('ramp-up', budget ? '15s' : mixed ? '2m' : '1m'),
  hold = argument('hold', budget ? '15s' : '2m'),
  down = argument('ramp-down', budget ? '5s' : '30s');
const command = [
  'run',
  '--no-usage-report',
  '--quiet',
  '--dns',
  'ttl=1m,select=roundRobin,policy=' + dnsPolicy,
  '--address',
  '127.0.0.1:6573',
  '-e',
  'TARGET_IP=' + targetIp,
  '-e',
  'BASE_URL=' + base,
  '-e',
  'VUS=' + vus,
  '-e',
  'SMOKE=' + (smoke ? '1' : '0'),
  '-e',
  'PROFILE=' + (budget ? 'budget-v3' : 'mixed-v2'),
  '-e',
  'RUN_ID=' + runId,
  '-e',
  'RESULTS_DIR=docs/k6-results',
  '-e',
  'ABORT_ON_ERRORS=1',
  '-e',
  'RAMP_UP=' + ramp,
  '-e',
  'HOLD=' + hold,
  '-e',
  'RAMP_DOWN=' + down,
  ...(mixed
    ? ['-e', 'AUTH_POOL_FILE=' + resolve('.wrangler/k6-auth-pool.json').replaceAll('\\', '/')]
    : []),
  mixed ? 'tests/load/k6-mixed.js' : 'tests/load/k6-unimarket.js',
];
const record = {
  runId,
  baseUrl: base,
  targetIp: targetIp || null,
  dnsPolicy,
  requestedVus: vus,
  mixed,
  budget,
  smoke,
  rampUp: ramp,
  hold,
  rampDown: down,
  startedAtUtc: new Date().toISOString(),
  k6Version: execFileSync('k6', ['version'], { encoding: 'utf8', windowsHide: true }).trim(),
  generator: {
    os: os.type(),
    release: os.release(),
    arch: os.arch(),
    cpu: os.cpus()[0]?.model,
    logicalProcessors: os.cpus().length,
    totalMemoryBytes: os.totalmem(),
    freeMemoryBeforeBytes: os.freemem(),
  },
  command: ['k6', ...command],
  samples: [],
  stopReason: null,
};
const save = () =>
  writeFileSync(prefix + '.execution.json', JSON.stringify(record, null, 2) + '\n');
save();
const stream = createWriteStream(prefix + '.console.txt');
const child = spawn('k6', command, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.pipe(stream, { end: false });
child.stderr.pipe(stream, { end: false });
console.log(
  JSON.stringify({ runId, pid: child.pid, requestedVus: vus, startedAtUtc: record.startedAtUtc }),
);
let monitoring = false,
  lowMemory = 0,
  previousCpu,
  previousTime;
async function stop(reason) {
  if (record.stopReason) return;
  record.stopReason = reason;
  save();
  console.log('Deteniendo: ' + reason);
  try {
    const response = await fetch('http://127.0.0.1:6573/v1/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { type: 'status', attributes: { stopped: true } } }),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) child.kill();
  } catch {
    child.kill();
  }
  const timer = setTimeout(() => {
    if (child.exitCode === null) child.kill();
  }, 10000);
  timer.unref();
}
async function sample() {
  if (monitoring || child.exitCode !== null) return;
  monitoring = true;
  const now = Date.now();
  try {
    const query = `$taskProcess = Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue; if ($taskProcess) { [pscustomobject]@{memoryBytes=$taskProcess.WorkingSet64;privateBytes=$taskProcess.PrivateMemorySize64;cpuSeconds=$taskProcess.CPU} | ConvertTo-Json -Compress }`;
    const data = await new Promise((fulfill, reject) =>
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', query],
        { encoding: 'utf8', windowsHide: true, timeout: 10000 },
        (e, out) => (e ? reject(e) : fulfill(out.trim() ? JSON.parse(out) : {})),
      ),
    );
    const row = {
      atUtc: new Date(now).toISOString(),
      elapsedSeconds: (now - Date.parse(record.startedAtUtc)) / 1000,
      ...data,
      freeMemoryBytes: os.freemem(),
    };
    if (previousCpu !== undefined && typeof data.cpuSeconds === 'number')
      row.cpuPercentAllCores =
        ((data.cpuSeconds - previousCpu) / ((now - previousTime) / 1000) / os.cpus().length) * 100;
    previousCpu = data.cpuSeconds;
    previousTime = now;
    try {
      const r = await fetch('http://127.0.0.1:6573/v1/metrics/vus', {
        signal: AbortSignal.timeout(1500),
      });
      if (r.ok) row.k6VusMetric = await r.json();
    } catch {
      /* The REST listener may still be initializing. */
    }
    record.samples.push(row);
    save();
    lowMemory = row.freeMemoryBytes < 768 * 1024 * 1024 ? lowMemory + 1 : 0;
    if (lowMemory >= 2)
      await stop('Generador: memoria libre inferior a 768 MiB en dos muestras consecutivas.');
  } catch (e) {
    record.monitorError = String(e);
    save();
  } finally {
    monitoring = false;
  }
}
const timer = setInterval(() => void sample(), 3000);
void sample();
child.on('error', (e) => {
  record.spawnError = String(e);
  save();
});
child.on('close', (code, signal) => {
  clearInterval(timer);
  stream.end();
  record.finishedAtUtc = new Date().toISOString();
  record.exitCode = code;
  record.signal = signal;
  record.generator.freeMemoryAfterBytes = os.freemem();
  save();
  console.log(
    JSON.stringify({
      runId,
      exitCode: code,
      signal,
      stopReason: record.stopReason,
      samples: record.samples.length,
    }),
  );
  process.exitCode = code ?? 1;
});
