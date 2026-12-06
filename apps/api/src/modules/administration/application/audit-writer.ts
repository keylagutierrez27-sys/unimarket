export interface AuditEntry {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: number;
}
export interface AuditWriter {
  append(entry: AuditEntry): Promise<void>;
}
