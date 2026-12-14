import { TutoringOffersPage } from '../features/tutoring/TutoringOffersPage';
import { TutoringOfferPage } from '../features/tutoring/TutoringOfferPage';
import { MyTutoringPage } from '../features/tutoring/MyTutoringPage';
import { ReservationPage } from '../features/tutoring/ReservationPage';
import { ReservationsPage } from '../features/tutoring/ReservationsPage';
import { IncidentForm } from '../features/trust/IncidentForm';
import { IncidentPage } from '../features/trust/IncidentPage';
import { IncidentsPage } from '../features/trust/IncidentsPage';
import { NotificationCenter } from '../features/notifications/NotificationCenter';
import { AdminIncidentPage } from '../features/administration/AdminIncidentPage';
import { AdminArea, AdminGuard } from '../features/administration/AdminArea';
import { OperationsInbox } from '../features/agreements/OperationsInbox';
import { RequestPage } from '../features/agreements/RequestPage';
import { AgreementPage } from '../features/agreements/AgreementPage';
import { PaymentMethodsPage } from '../features/payments/PaymentMethodsPage';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { useSession } from './session';
import { Loading, Empty } from '../components/forms/feedback';
import { CatalogPage } from '../features/catalog/CatalogPage';
import { ListingDetailPage } from '../features/catalog/ListingDetailPage';
import { PublicUserPage } from '../features/catalog/PublicUserPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { RecoverPasswordPage } from '../features/auth/RecoverPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { MyListingsPage } from '../features/my-listings/MyListingsPage';
import { NewListingPage } from '../features/my-listings/NewListingPage';
import { EditListingPage } from '../features/my-listings/EditListingPage';
function Protected({ children }: { children: ReactNode }) {
  const session = useSession(),
    location = useLocation();
  if (session.status === 'loading') return <Loading />;
  if (session.status === 'anonymous' && !session.expired)
    return (
      <Navigate
        to={'/login?returnTo=' + encodeURIComponent(location.pathname + location.search)}
        replace
      />
    );
  return <div key={session.generation + ':' + location.pathname}>{children}</div>;
}
export function AppRouter() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/tutorias" element={<TutoringOffersPage />} />
        <Route path="/tutorias/ofertas/:listingId" element={<TutoringOfferPage />} />
        <Route
          path="/mis-tutorias"
          element={
            <Protected>
              <MyTutoringPage />
            </Protected>
          }
        />
        <Route
          path="/tutorias/reservas"
          element={
            <Protected>
              <ReservationsPage />
            </Protected>
          }
        />
        <Route
          path="/tutorias/reservas/:id"
          element={
            <Protected>
              <ReservationPage />
            </Protected>
          }
        />
        <Route
          path="/incidentes"
          element={
            <Protected>
              <IncidentsPage />
            </Protected>
          }
        />
        <Route
          path="/incidentes/nuevo"
          element={
            <Protected>
              <IncidentForm />
            </Protected>
          }
        />
        <Route
          path="/incidentes/:id"
          element={
            <Protected>
              <IncidentPage />
            </Protected>
          }
        />
        <Route
          path="/notificaciones"
          element={
            <Protected>
              <NotificationCenter />
            </Protected>
          }
        />
        <Route
          path="/administracion"
          element={
            <Protected>
              <AdminGuard>
                <AdminArea />
              </AdminGuard>
            </Protected>
          }
        />
        <Route
          path="/administracion/incidentes/:id"
          element={
            <Protected>
              <AdminGuard>
                <AdminIncidentPage />
              </AdminGuard>
            </Protected>
          }
        />

        <Route path="/" element={<CatalogPage />} />
        <Route
          path="/operaciones"
          element={
            <Protected>
              <OperationsInbox />
            </Protected>
          }
        />
        <Route
          path="/solicitudes/:id"
          element={
            <Protected>
              <RequestPage />
            </Protected>
          }
        />
        <Route
          path="/acuerdos/:id"
          element={
            <Protected>
              <AgreementPage />
            </Protected>
          }
        />
        <Route
          path="/acuerdos/:id/versiones"
          element={
            <Protected>
              <AgreementPage />
            </Protected>
          }
        />
        <Route
          path="/medios-de-cobro"
          element={
            <Protected>
              <PaymentMethodsPage />
            </Protected>
          }
        />
        <Route path="/publicaciones/:id" element={<ListingDetailPage />} />
        <Route path="/oferentes/:id" element={<PublicUserPage />} />
        <Route path="/registro" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/verificar" element={<VerifyEmailPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/recuperar" element={<RecoverPasswordPage />} />
        <Route path="/restablecer" element={<ResetPasswordPage />} />
        <Route
          path="/perfil"
          element={
            <Protected>
              <ProfilePage />
            </Protected>
          }
        />
        <Route
          path="/mis-publicaciones"
          element={
            <Protected>
              <MyListingsPage />
            </Protected>
          }
        />
        <Route
          path="/mis-publicaciones/nueva"
          element={
            <Protected>
              <NewListingPage />
            </Protected>
          }
        />
        <Route
          path="/mis-publicaciones/:id/editar"
          element={
            <Protected>
              <EditListingPage />
            </Protected>
          }
        />
        <Route
          path="*"
          element={
            <Empty title="Esta página no está disponible">
              <Link className="button" to="/">
                Volver al catálogo
              </Link>
            </Empty>
          }
        />
      </Routes>
    </AppLayout>
  );
}
