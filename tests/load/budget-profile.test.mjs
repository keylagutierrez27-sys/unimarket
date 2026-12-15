import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Execute the actual k6 workload with HTTP/timers replaced; never contact production.
function harness(target) {
  const counts = { requests: 0, auth: 0, pauses: [] };
  const execution = {
    vu: { idInTest: 1 },
    scenario: { iterationInInstance: 0, startTime: Date.now() - 21000 },
    instance: { vusActive: target },
    test: {
      abort: (reason) => {
        throw new Error(reason);
      },
    },
  };
  class Metric {
    add() {}
  }
  const context = vm.createContext({
    __ENV: {
      PROFILE: 'budget-v3',
      BASE_URL: 'https://example.test',
      VUS: String(target),
      RAMP_UP: '15s',
      HOLD: '15s',
      RAMP_DOWN: '5s',
      AUTH_POOL_FILE: 'mock.json',
    },
    __ITER: 0,
    execution,
    Rate: Metric,
    Trend: Metric,
    Counter: Metric,
    Gauge: Metric,
    SharedArray: class {
      constructor(_, load) {
        return load();
      }
    },
    open: () =>
      JSON.stringify({
        baseUrl: 'https://example.test',
        accounts: [
          { cookie: 'um_session=mock', userId: 'mock', expiresAt: '2099-01-01T00:00:00Z' },
        ],
      }),
    sleep: (seconds) => counts.pauses.push(seconds),
    check: () => true,
    exportLoadSummary: (_, run) => run,
    http: {
      expectedStatuses: () => {},
      setResponseCallback() {},
      get(url) {
        counts.requests++;
        if (url.includes('/auth/session')) counts.auth++;
        return {
          status: 200,
          body: '{}',
          headers: { 'Cache-Control': 'no-store', 'X-Edge-Cache': 'HIT' },
          timings: { duration: 1 },
          json: () => ({ items: [], pagination: {}, user: { id: 'mock' } }),
        };
      },
    },
  });
  const source = readFileSync(new URL('./k6-mixed.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?$/gm, '')
    .replace(/\bexport (const|function) /g, '$1 ');
  vm.runInContext(
    source + '\nglobalThis.workload = { options, mixedNavigation, handleSummary, setup };',
    context,
  );
  return { context, counts, execution, workload: context.workload };
}

for (const target of [5000, 10000])
  test('hard request budget at ' + target + ' VUs, including excess iterations', () => {
    const h = harness(target);
    assert.equal(h.workload.options.scenarios.mixed_navigation.startVUs, 15);
    assert.deepEqual(
      JSON.parse(JSON.stringify(h.workload.options.scenarios.mixed_navigation.stages)),
      [
        { duration: '5s', target: 15 },
        { duration: '15s', target },
        { duration: '15s', target },
        { duration: '5s', target: 0 },
      ],
    );
    for (let vu = 1; vu <= target; vu++) {
      h.execution.vu.idInTest = vu;
      for (let iteration = 0; iteration < 8; iteration++) {
        h.context.__ITER = iteration;
        h.execution.scenario.iterationInInstance++;
        const before = h.counts.requests;
        h.workload.mixedNavigation();
        assert.equal(h.counts.requests - before, iteration < (vu <= target / 2 ? 4 : 3) ? 1 : 0);
      }
    }
    assert.equal(h.counts.requests, target * 3.5);
    const report = h.workload.handleSummary({});
    assert.equal(report.holdSeconds, 15);
    assert.equal(report.maxLoadRequests, target * 3.5);
    assert.equal(report.requestMixPercent.auth_session, 5);
  });
test('95/5 workload and 10–12 second pacing; original latency/error SLO retained', () => {
  const h = harness(5000);
  for (let slot = 0; slot < 20; slot++) {
    h.execution.scenario.iterationInInstance = slot;
    h.workload.mixedNavigation();
  }
  assert.equal(h.counts.requests, 20);
  assert.equal(h.counts.auth, 1);
  assert.ok(h.counts.pauses.every((pause) => pause >= 10 && pause <= 12));
  assert.equal(h.workload.options.thresholds.http_req_duration[0], 'p(95)<500');
  assert.equal(h.workload.options.thresholds.http_req_failed[0].threshold, 'rate<0.01');
  assert.equal(h.workload.options.thresholds.steady_req_duration[0], 'p(95)<500');
});

test('setup only reuses the token pool and warms public GETs sequentially', () => {
  const h = harness(5000);
  h.workload.setup();
  // Harness supplies one account: one session check and three public warmup GETs.
  assert.equal(h.counts.requests, 4);
  assert.equal(h.counts.auth, 1);
  assert.ok(h.counts.pauses.includes(0.2));
  assert.equal(h.workload.options.thresholds['edge_cache_hit{endpoint:catalog}'][0], 'rate>0.95');
});
