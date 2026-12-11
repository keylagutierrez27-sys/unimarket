export interface TutoringSelection {
  availabilityId: string;
  startAt: string;
  endAt: string;
  modality: 'IN_PERSON' | 'ONLINE';
  accessNotBefore?: string | null;
}
export interface TutoringTermsPort {
  validate(listingId: string, input: unknown): Promise<Record<string, unknown>>;
}
