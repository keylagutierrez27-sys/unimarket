import { catalogSlice3Projections } from './modules/catalog/infrastructure/d1-slice3-projections';
import { usersSlice3Projections } from './modules/users/infrastructure/d1-slice3-projections';
import { tutoringSlice3Projections } from './modules/tutoring/infrastructure/d1-slice3-projections';
import { agreementsSlice3Projections } from './modules/agreements/infrastructure/d1-slice3-projections';
import { paymentsSlice3Projections } from './modules/payments/infrastructure/d1-slice3-projections';
import { trustSlice3Projections } from './modules/trust/infrastructure/d1-slice3-projections';
import { notificationsSlice3Projections } from './modules/notifications/infrastructure/d1-slice3-projections';
export const slice3Projections = {
  ...catalogSlice3Projections,
  ...usersSlice3Projections,
  ...tutoringSlice3Projections,
  ...agreementsSlice3Projections,
  ...paymentsSlice3Projections,
  ...trustSlice3Projections,
  ...notificationsSlice3Projections,
};
