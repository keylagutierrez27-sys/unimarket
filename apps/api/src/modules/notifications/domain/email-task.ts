export type DeliveryMode = 'TEST' | 'RESEND';
export function needsManualReview(mode: string | null, firstAttempt: number | null, now: number) {
  return mode === 'RESEND' && firstAttempt !== null && now - firstAttempt >= 86400;
}
export const retryAt = (now: number, attempts: number) =>
  now + Math.min(3600, 30 * 2 ** Math.min(attempts, 6));
