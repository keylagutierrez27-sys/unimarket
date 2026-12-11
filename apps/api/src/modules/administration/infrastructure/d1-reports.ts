import type { ReportProjectionFactory } from '../../../platform/infrastructure/report-projection';
import type { ReportSnapshot, ReportSnapshotReader } from '../application/ports';
import type { Actor } from '../../../platform/domain/actor';
import type { Input, Row, S3Security } from '../../../platform/application/slice3-operation-ports';
import { canonical } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';
import { AppError } from '../../../platform/application/errors';
import { iso } from '../../../platform/infrastructure/d1-slice3-repository';
import { workbookRows } from './xlsx-exporter';
export class D1Reports implements ReportSnapshotReader {
  constructor(
    private db: Database,
    private security: S3Security,
    private now: () => number,
    private projections: Record<string, ReportProjectionFactory>,
    private ancillary: { refunds: string; usersStock: string; listingsStock: string },
  ) {}
  async snapshot(kind: string, actor: Actor, q: Input): Promise<ReportSnapshot> {
    if (kind === 'audit' && (q.categoryId || q.facultyId))
      throw new AppError(422, 'INVALID_FILTER', 'Auditoría no admite categoría ni facultad');
    const criteria = {
      from: q.from ?? null,
      to: q.to ?? null,
      categoryId: q.categoryId ?? null,
      facultyId: q.facultyId ?? null,
    };
    let asOf = this.now(),
      cutoff = Number.MAX_SAFE_INTEGER;
    if (q.fingerprint) {
      try {
        const payload = JSON.parse(atob(String(q.fingerprint).split('.')[0]!)) as {
          asOf: number;
          cutoff: number;
        };
        asOf = payload.asOf;
        cutoff = payload.cutoff;
        if (!Number.isSafeInteger(asOf) || !Number.isSafeInteger(cutoff)) throw new Error();
      } catch {
        throw new AppError(409, 'REPORT_CHANGED', 'Actualice la vista previa');
      }
    }
    const from = q.from ? Math.floor(new Date(String(q.from)).getTime() / 1000) : 0,
      to = q.to ? Math.floor(new Date(String(q.to)).getTime() / 1000) : 253402300799;

    const projection = this.projections[kind]?.(from, to, cutoff);
    if (!projection) throw new AppError(422, 'INVALID_REPORT', 'Reporte desconocido');
    let query = projection.query;
    const values = [...projection.values];
    if (kind !== 'audit') {
      if (q.categoryId) {
        query += " AND COALESCE(l.category_id,'UNKNOWN')=?";
        values.push(String(q.categoryId));
      }
      if (q.facultyId) {
        query += " AND COALESCE(f.id,'UNKNOWN')=?";
        values.push(String(q.facultyId));
      }
    }
    const refundValues = [
      from,
      to,
      from,
      to,
      (q.categoryId as string) ?? null,
      (q.categoryId as string) ?? null,
      (q.facultyId as string) ?? null,
      (q.facultyId as string) ?? null,
    ];
    const metricName = kind === 'tutoring' ? 'reservations.count' : kind + '.count';
    const aggregates =
      kind === 'payments'
        ? `SELECT 'payments.reported' AS name,count(*) AS count,COALESCE(sum(amount_cents),0) AS amountCents,NULL AS state FROM (${query}) WHERE reported_in_period='sí' UNION ALL SELECT 'payments.confirmed' AS name,count(*) AS count,COALESCE(sum(confirmed_amount),0) AS amountCents,'CONFIRMED' AS state FROM (${query}) WHERE confirmed_in_period='sí'`
        : `SELECT '${metricName}' AS name,count(*) AS count,NULL AS amountCents,${kind === 'audit' ? 'NULL' : 'status'} AS state FROM (${query}) GROUP BY state`;
    query += ' ORDER BY 1';
    // Same D1 batch provides one coherent projection and audit prefix.
    const results = await this.db.batch([
      sql(this.db, query + ' LIMIT 5001', ...values),
      sql(
        this.db,
        "SELECT COALESCE(max(rowid),0) AS cutoff,COALESCE(max(CASE WHEN action NOT IN ('REPORT_EXPORTED','INCIDENT_EVIDENCE_READ','SESSION_ACCESS_READ') THEN rowid END),0) AS revision FROM administration_audit_entries",
      ),
      sql(
        this.db,
        this.ancillary.refunds + ' LIMIT 5001',
        from,
        to,
        from,
        to,
        (q.categoryId as string) ?? null,
        (q.categoryId as string) ?? null,
        (q.facultyId as string) ?? null,
        (q.facultyId as string) ?? null,
      ),
      sql(this.db, aggregates, ...(kind === 'payments' ? [...values, ...values] : values)),
      sql(this.db, `SELECT count(*) AS count FROM (${query})`, ...values),
      sql(
        this.db,
        `SELECT 'payments.refunded' AS name,count(*) AS count,COALESCE(sum(amount_cents),0) AS amountCents,status AS state FROM (${this.ancillary.refunds}) GROUP BY status`,
        ...refundValues,
      ),
      sql(this.db, `SELECT count(*) AS count FROM (${this.ancillary.refunds})`, ...refundValues),
    ]);
    const marker = results[1]!.results[0] as Row;
    cutoff = Math.min(cutoff, Number(marker.cutoff));
    const rowValues = (r: Record<string, unknown>) =>
      Object.entries(r)
        .filter(([k]) => !(kind === 'incidents' && ['category_id', 'faculty_id'].includes(k)))
        .map(([key, v]) =>
          key.endsWith('_at')
            ? iso(v)
            : v === 'RECEIVED'
              ? 'CONFIRMED'
              : (v as string | number | null),
        );
    const rows = results[0]!.results.map((r) => rowValues(r as Record<string, unknown>));
    const refunds =
      kind === 'payments'
        ? results[2]!.results.map((r) =>
            Object.entries(r as Record<string, unknown>).map(([key, v]) =>
              key.endsWith('_at') ? iso(v) : (v as string | number | null),
            ),
          )
        : undefined;
    const toMetrics = (r: Record<string, unknown>) => ({
      name: String(r.name),
      count: Number(r.count),
      amountCents: r.amountCents === null ? null : Number(r.amountCents),
      state: r.state === null ? null : r.state === 'RECEIVED' ? 'CONFIRMED' : String(r.state),
    });
    const reportMetrics = [
      ...results[3]!.results.map((r) => toMetrics(r as Record<string, unknown>)),
      ...(kind === 'payments'
        ? results[5]!.results.map((r) => toMetrics(r as Record<string, unknown>))
        : []),
    ];
    if (kind === 'payments' && !results[5]!.results.length)
      reportMetrics.push({ name: 'payments.refunded', count: 0, amountCents: 0, state: null });
    if (!reportMetrics.length)
      reportMetrics.push({ name: metricName, count: 0, amountCents: null, state: null });
    const sourceRowCount = Number((results[4]!.results[0] as Row).count),
      refundRowCount = kind === 'payments' ? Number((results[6]!.results[0] as Row).count) : 0;
    const payload = btoa(JSON.stringify({ asOf, cutoff }));
    const fingerprint =
      payload +
      '.' +
      (await this.security.hash(
        canonical({
          actor: actor.id,
          kind,
          criteria,
          asOf,
          revision: kind === 'audit' ? cutoff : marker.revision,
          rows,
          refunds,
          reportMetrics,
          sourceRowCount,
          refundRowCount,
        }),
      ));
    return {
      kind,
      asOf,
      revision: Number(marker.revision),
      columns: projection.columns,
      rows,
      criteria,
      fingerprint,
      reportMetrics,
      sourceRowCount,
      refundRowCount,
      ...(refunds ? { refunds } : {}),
    };
  }
  async dashboard(actor: Actor, q: Input) {
    const kinds = [
      'agreements',
      'payments',
      'tutoring',
      'incidents',
      ...(!q.categoryId && !q.facultyId ? ['audit'] : []),
    ];
    const snapshots = [];
    for (const kind of kinds) snapshots.push(await this.snapshot(kind, actor, q));
    const stocks = await this.db.batch([
      sql(
        this.db,
        this.ancillary.usersStock,
        (q.facultyId as string) ?? null,
        (q.facultyId as string) ?? null,
      ),
      sql(
        this.db,
        this.ancillary.listingsStock,
        (q.categoryId as string) ?? null,
        (q.categoryId as string) ?? null,
        (q.facultyId as string) ?? null,
        (q.facultyId as string) ?? null,
      ),
    ]);
    const metrics: {
      name: string;
      count: number;
      amountCents: number | null;
      state: string | null;
    }[] = [
      {
        name: 'users.active',
        count: Number((stocks[0]!.results[0] as Row).count),
        amountCents: null,
        state: null,
      },
      {
        name: 'listings.active',
        count: Number((stocks[1]!.results[0] as Row).count),
        amountCents: null,
        state: null,
      },
    ];
    for (const snapshot of snapshots) metrics.push(...(snapshot.reportMetrics ?? []));

    return {
      asOf: iso(this.now()),
      facultyAttribution: 'CURRENT',
      metrics,
      reports: snapshots.map((s) => {
        const sheets = workbookRows(s),
          rowCount =
            sheets.reduce((n, x) => n + x.rows.length, 0) -
            s.rows.length -
            (s.refunds?.length ?? 0) +
            (s.sourceRowCount ?? s.rows.length) +
            (s.refundRowCount ?? 0),
          cells = sheets.reduce((n, x) => n + x.rows.reduce((m, r) => m + r.length, 0), 0);
        return {
          kind: s.kind,
          fingerprint: s.fingerprint,
          rowCount,
          exportable: rowCount <= 5000 && cells <= 100000,
        };
      }),
      notes: [
        'Usuarios y publicaciones son stocks actuales; no se filtran por período.',
        'Reportado y confirmado son medidas no aditivas; reembolsos separados.',
        'La categoría no aplica al stock de usuarios.',
        ...(q.categoryId || q.facultyId ? ['Auditoría omitida: filtros incompatibles.'] : []),
      ],
    };
  }
  async auditDownload(a: Actor, s: ReportSnapshot) {
    try {
      await this.db.batch([
        sql(
          this.db,
          `INSERT INTO administration_idempotency_keys(actor_id,operation,request_key,request_hash,status_code,response_json,created_at,actor_session_id,actor_auth_version,guard_json) VALUES(?,'S3.exportOperationalXlsx',?,?,200,'{}',?,?,?,?)`,
          a.id,
          this.security.id(),
          s.fingerprint,
          this.now(),
          a.sessionId,
          a.authVersion,
          JSON.stringify({
            admin: true,
            locks: [],
            ...(s.kind !== 'audit' ? { revision: s.revision } : {}),
          }),
        ),
        sql(
          this.db,
          "INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,metadata_json,created_at) VALUES(?,?,'REPORT_EXPORTED','REPORT',?,'{}',?)",
          this.security.id(),
          a.id,
          s.kind,
          this.now(),
        ),
      ]);
    } catch (e) {
      if (String(e).includes('REPORT_CHANGED'))
        throw new AppError(409, 'REPORT_CHANGED', 'Actualice la vista previa');
      if (String(e).includes('S3_ACTOR_INVALID'))
        throw new AppError(403, 'SESSION_REVOKED', 'Sesión revocada');
      throw e;
    }
  }
}
