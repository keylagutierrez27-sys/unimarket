import { PageHeading } from '../../components/forms/feedback';
import { ListingEditor } from './ListingEditor';
export function NewListingPage() {
  return (
    <>
      <PageHeading eyebrow="COMPARTE CON TU COMUNIDAD" title="Nueva publicación">
        <p>Un libro que ya leíste o una habilidad que puede ayudar.</p>
      </PageHeading>
      <ListingEditor />
    </>
  );
}
