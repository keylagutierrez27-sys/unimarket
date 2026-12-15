// No external runtime dependencies: keep the original k6 metrics and thresholds.
export function exportLoadSummary(data, run, environment = __ENV) {
  const runId = environment.RUN_ID || (run.smoke ? 'smoke' : 'load-' + run.requestedVus);
  if (!/^[a-zA-Z0-9_-]+$/.test(runId)) throw new Error('RUN_ID inválido');
  const directory = (environment.RESULTS_DIR || 'docs/k6-results').replace(/\/+$/, '');
  const value = (name) => data.metrics[name]?.values || {};
  const finishedAt = run.finishedAtUtc || new Date().toISOString();
  const executed = (value('iterations').count || 0) > 0;
  const rows = [
    ['Global', 'http_req_duration', 'http_req_failed', 'http_reqs'],
    ['Catálogo', 'http_req_duration{endpoint:catalog}', 'http_req_failed{endpoint:catalog}', null],
    [
      'Tutorías',
      'http_req_duration{endpoint:tutoring_offers}',
      'http_req_failed{endpoint:tutoring_offers}',
      null,
    ],
  ];
  if (['mixed-v2', 'budget-v3'].includes(run.model))
    rows.push(
      [
        'Búsqueda',
        'http_req_duration{endpoint:catalog_search}',
        'http_req_failed{endpoint:catalog_search}',
        null,
      ],
      [
        'Sesión autenticada',
        'http_req_duration{endpoint:auth_session}',
        'http_req_failed{endpoint:auth_session}',
        null,
      ],
      ['Meseta', 'steady_req_duration', 'steady_req_failed', 'steady_reqs'],
    );
  const format = (n) => (Number.isFinite(n) ? n.toFixed(2) : 'N/D');
  const percent = (n) => (Number.isFinite(n) ? n.toFixed(2) + ' %' : 'N/D');
  const failed = Object.entries(data.metrics).flatMap(([name, metric]) =>
    Object.entries(metric.thresholds || {})
      .filter(([, t]) => !t.ok)
      .map(([threshold]) => name + ': ' + threshold),
  );
  const report = [
    '# k6 — ' + runId,
    '',
    '- Origen: ' + run.baseUrl,
    '- IP fijada solo para este proceso (TLS/Host conservados): ' +
      (run.targetIp || 'No; DNS normal'),
    '- Finalizado UTC: ' + finishedAt,
    '- VUs solicitados (' +
      (['mixed-v2', 'budget-v3'].includes(run.model)
        ? 'un escenario mixto'
        : 'total entre dos escenarios') +
      '): ' +
      run.requestedVus,
    '- VUs activos máximos observados (`vus.max`): ' + (value('vus').max ?? 'N/D'),
    '- Máximo disponible/preasignado (`vus_max.max`, no VUs activos): ' +
      (value('vus_max').max ?? 'N/D'),
    '- Rampa / sostenido / bajada: ' + run.rampUp + ' / ' + run.hold + ' / ' + run.rampDown,
    ...(run.warmupSeconds
      ? [
          '- Calentamiento: ' + run.warmupSeconds + ' s / ' + run.warmupVus + ' VUs',
          '- Perfil mixto: ' +
            (100 - run.requestMixPercent.auth_session) +
            ' % GET públicos y ' +
            run.requestMixPercent.auth_session +
            ' % GET autenticados; pool reutilizable de ' +
            run.authPoolSize +
            ' cuentas técnicas.',
        ]
      : []),
    ...(run.maxLoadRequests
      ? [
          '- Tope de peticiones de carga por prueba: ' +
            run.maxLoadRequests +
            '; setup añade como máximo 11 GETs.',
        ]
      : []),
    '- Pausa por iteración: ' +
      run.pacingSeconds +
      ' s; VUs no equivalen a solicitudes simultáneas ni a req/s.',
    '- Duración medida por k6: ' + format(data.state?.testRunDurationMs) + ' ms',
    ['mixed-v2', 'budget-v3'].includes(run.model)
      ? '- Umbrales: p95 < 500 ms y fallos HTTP < 1 %, globales y por endpoint; checks > 99 % y contratos válidos en 100 % de respuestas exitosas.'
      : '- Umbrales: p95 < 500 ms, fallos HTTP < 1 %, checks 100 % (globales y por endpoint).',
    '- Resultado de umbrales: **' + (failed.length ? 'NO CUMPLE' : 'CUMPLE') + '**',
    '',
    '| Alcance | p50 ms | p90 ms | p95 ms | p99 ms | req/s | Fallos HTTP % |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows.map(([title, trend, errors, requests]) => {
      if (
        (!requests && !executed) ||
        (requests === 'steady_reqs' && !(value('steady_reqs').count > 0))
      )
        return '| ' + title + ' | N/D | N/D | N/D | N/D | N/D | N/D |';
      const m = value(trend);
      return (
        '| ' +
        [
          title,
          format(m['p(50)'] ?? m.med),
          format(m['p(90)']),
          format(m['p(95)']),
          format(m['p(99)']),
          requests
            ? format(
                requests === 'steady_reqs' && run.holdSeconds
                  ? value(requests).count / run.holdSeconds
                  : value(requests).rate,
              )
            : 'Ver métricas globales',
          format(value(errors).rate * 100),
        ].join(' | ') +
        ' |'
      );
    }),
    '',
    ...(['mixed-v2', 'budget-v3'].includes(run.model)
      ? [
          'La tasa de meseta se calcula como peticiones steady / duración planificada de meseta; interpretar solo si se completó. Las tasas Counter originales de k6 usan la duración global y permanecen en el JSON.',
          '',
        ]
      : []),
    '- Iteraciones VU completadas: ' + (value('iterations').count ?? 0),
    '- Peticiones totales: ' + (value('http_reqs').count ?? 'N/D'),
    ...(!executed
      ? [
          '- Sin iteraciones: las métricas globales corresponden únicamente a preparación, no a carga concurrente.',
        ]
      : []),
    '- HIT catálogo (respuestas HTTP 200): ' +
      percent(executed ? value('edge_cache_hit{endpoint:catalog}').rate * 100 : NaN),
    '- HIT tutorías (respuestas HTTP 200): ' +
      percent(executed ? value('edge_cache_hit{endpoint:tutoring_offers}').rate * 100 : NaN),
    '- Respuestas 5xx: ' + percent(value('server_errors').rate * 100),
    '- Fallos de red (status 0): ' + percent(value('network_errors').rate * 100),
    '',
    ...(failed.length ? ['## Umbrales incumplidos', '', ...failed.map((f) => '- ' + f), ''] : []),
    'El resumen conserva preparación, rampa, meseta y bajada. Para certificar capacidad, comprobar también duración, VUs activos alcanzados y recursos del generador en el informe de campaña; un resumen de umbrales no demuestra por sí solo que se sostuvo la concurrencia solicitada.',
    '',
  ].join('\n');
  return {
    [directory + '/' + runId + '.summary.json']:
      JSON.stringify({ run: { ...run, runId, finishedAtUtc: finishedAt }, ...data }, null, 2) +
      '\n',
    [directory + '/' + runId + '.md']: report,
    stdout: report + '\n',
  };
}
