export function canResolveMutual(input: {
  mode: string | null;
  cancellationStatus: string;
  agreementStatus: string;
  decision: string;
  agreementVersion: number;
  paymentVersion: number;
  conditionsVersion: number;
  agreementSnapshot: number | null;
  paymentSnapshot: number | null;
  conditionsSnapshot: number | null;
}) {
  return (
    input.mode === 'MUTUAL' &&
    input.cancellationStatus === 'REQUESTED' &&
    ['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(input.agreementStatus) &&
    (input.decision === 'REJECT' ||
      (input.decision === 'ACCEPT' &&
        input.agreementVersion === input.agreementSnapshot &&
        input.paymentVersion === input.paymentSnapshot &&
        input.conditionsVersion === input.conditionsSnapshot))
  );
}
