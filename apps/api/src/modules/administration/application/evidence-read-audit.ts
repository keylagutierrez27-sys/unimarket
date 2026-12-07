export interface EvidenceReadAudit {
  read(actorId: string, agreementId: string, mediaId: string, now: number): Promise<void>;
}
