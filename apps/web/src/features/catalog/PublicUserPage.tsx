import { PublicReviews } from '../trust/PublicReviews';
import { Link, useParams } from 'react-router-dom';
import type { PublicUserDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { Loading, ErrorNotice, PageHeading } from '../../components/forms/feedback';
import { Reputation } from './ListingCard';
export function PublicUserPage() {
  const { id } = useParams(),
    query = useQuery<PublicUserDto>('/users/' + id),
    user = query.data;
  return (
    <>
      <Link className="back-link" to="/">
        ← Explorar publicaciones
      </Link>
      {query.loading && <Loading />}
      <ErrorNotice message={query.error} />
      {user && (
        <section className="public-profile surface">
          <div className="avatar large">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={'Foto de ' + user.displayName} />
            ) : (
              user.displayName.slice(0, 1).toUpperCase()
            )}
          </div>
          <PageHeading eyebrow="PERFIL DEL OFERENTE" title={user.displayName}>
            <p>{user.school?.name ?? 'Escuela no indicada'}</p>
            <p>{user.faculty?.name}</p>
          </PageHeading>
          <span className="verified">✓ Correo verificado</span>
          <Reputation value={user.reputation} />
          <Link to={'/incidentes/nuevo?type=USER&id=' + user.id}>Reportar este perfil</Link>
          <h2>Sobre mí</h2>
          <p className="preserve-lines">
            {user.bio || 'Este estudiante aún no ha añadido una descripción.'}
          </p>
        </section>
      )}
      {user && <PublicReviews userId={user.id} />}
    </>
  );
}
