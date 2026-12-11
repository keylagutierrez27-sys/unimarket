import type { Actor } from '../../../platform/domain/actor';
import type { Input } from '../../../platform/application/slice3-operation-ports';
export interface ReportSnapshot {
  kind: string;
  asOf: number;
  revision: number;
  columns: string[];
  rows: (string | number | null)[][];
  criteria: Input;
  fingerprint: string;
  sourceRowCount?: number;
  refundRowCount?: number;
  reportMetrics?: {
    name: string;
    count: number;
    amountCents: number | null;
    state: string | null;
  }[];
  refunds?: (string | number | null)[][];
}
export interface ReportSnapshotReader {
  snapshot(kind: string, actor: Actor, query: Input): Promise<ReportSnapshot>;
  dashboard(actor: Actor, query: Input): Promise<unknown>;
  auditDownload(actor: Actor, snapshot: ReportSnapshot): Promise<void>;
}
export interface ReportExporterPort {
  export(snapshot: ReportSnapshot): Uint8Array;
}
