export interface ReviewEligibilityReader {
  canReview(agreementId: string, authorId: string): Promise<boolean>;
}
