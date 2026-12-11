export const paymentsSlice3Projections: Record<string, string> = {
  payment: 'SELECT * FROM payments_records WHERE agreement_id=?',
};
