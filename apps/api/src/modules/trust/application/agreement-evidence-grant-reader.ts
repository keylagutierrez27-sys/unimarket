export interface AgreementEvidenceGrantReader {
  hasCurrentGrant(adminId: string, agreementId: string): Promise<boolean>;
}
