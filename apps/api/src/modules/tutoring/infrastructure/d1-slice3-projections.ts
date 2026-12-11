export const tutoringSlice3Projections: Record<string, string> = {
  offer: 'SELECT * FROM tutoring_offers WHERE listing_id=?',
  availability: 'SELECT * FROM tutoring_availability WHERE id=?',
  reservation: 'SELECT * FROM tutoring_reservations WHERE id=?',
  reschedule: 'SELECT * FROM tutoring_reschedules WHERE id=?',
  sessionAccess: 'SELECT * FROM tutoring_session_access WHERE reservation_id=?',
};
