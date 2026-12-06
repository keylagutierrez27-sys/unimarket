export interface ReputationReader {
  summaries(ids: string[]): Promise<Map<string, { average: number | null; count: number }>>;
}
