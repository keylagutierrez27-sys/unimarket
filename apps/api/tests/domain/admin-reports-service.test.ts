import { it, expect, vi } from 'vitest';
import { AdministrationService } from '../../src/modules/administration/application/administration-service';
import { validateReportCriteria } from '../../src/modules/administration/domain/report-criteria';
import type { ReportSnapshot } from '../../src/modules/administration/application/ports';
import type { Call } from '../../src/platform/application/slice3-operation-ports';
const actor = {
  id: 'admin',
  role: 'ADMIN' as const,
  sessionId: 'session',
  authVersion: 1,
  mfa: true,
};
it('validates criteria, incompatible attribution and ranges without SDKs', () => {
  expect(() => validateReportCriteria('audit', '2026-01-01', '2026-02-01', 'category')).toThrow();
  expect(() => validateReportCriteria('payments', 'bad', '2026-02-01')).toThrow();
  expect(() => validateReportCriteria('payments', '2026-02-01', '2026-01-01')).toThrow();
  expect(validateReportCriteria('payments', '2026-01-01', '2026-02-01').facultyAttribution).toBe(
    'CURRENT',
  );
});
it('requires live ADMIN-MFA and matching snapshot; does not audit failed or oversized exports', async () => {
  const snapshot: ReportSnapshot = {
    kind: 'agreements',
    asOf: 0,
    revision: 1,
    rows: [],
    columns: ['Acuerdo'],
    criteria: {},
    fingerprint: 'fresh',
  };
  const exporter = { export: vi.fn(() => new Uint8Array([80, 75])) },
    reports = {
      snapshot: vi.fn(async () => snapshot),
      dashboard: vi.fn(),
      auditDownload: vi.fn(async () => {}),
    };
  const service = new AdministrationService(
    {
      async get() {
        return null;
      },
      async list() {
        return null;
      },
    },
    {
      async replay() {
        return null;
      },
      async execute() {
        throw new Error('Unexpected mutation');
      },
    },
    {
      id: () => '',
      async hash() {
        return '';
      },
      async encrypt() {
        return '';
      },
      async decrypt() {
        return '';
      },
    },
    { now: () => 0 },
    reports,
    exporter,
  );
  const call: Call = {
    operation: 'exportOperationalXlsx',
    actor,
    params: { kind: 'agreements', admin: 'true' },
    body: {},
    query: { from: '2026-01-01T00:00:00Z', to: '2026-02-01T00:00:00Z', fingerprint: 'stale' },
    key: '',
  };
  await expect(service.run({ ...call, actor: { ...actor, mfa: false } })).rejects.toMatchObject({
    code: 'ADMIN_MFA_REQUIRED',
  });
  expect(reports.snapshot).not.toHaveBeenCalled();
  await expect(service.run(call)).rejects.toMatchObject({ code: 'REPORT_CHANGED' });
  expect(exporter.export).not.toHaveBeenCalled();
  expect(reports.auditDownload).not.toHaveBeenCalled();
  await expect(
    service.run({ ...call, query: { ...call.query, fingerprint: 'fresh' } }),
  ).resolves.toHaveProperty('download');
  expect(reports.auditDownload).toHaveBeenCalledOnce();
  reports.auditDownload.mockClear();
  exporter.export.mockClear();
  reports.snapshot.mockResolvedValue({
    ...snapshot,
    rows: Array.from({ length: 5001 }, () => ['x']),
  });
  await expect(
    service.run({ ...call, query: { ...call.query, fingerprint: 'fresh' } }),
  ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  expect(reports.auditDownload).not.toHaveBeenCalled();
  expect(exporter.export).not.toHaveBeenCalled();
});
