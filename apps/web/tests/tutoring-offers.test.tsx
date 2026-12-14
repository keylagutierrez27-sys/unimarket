import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response, page, own, listing, listingId, failure, publicUser } from './support';
import { slice3Api, offer } from './slice3-support';
it('specializes the existing listing and preserves a conflicting availability draft', async () => {
  let saved: unknown;
  const api = slice3Api((p, o) => {
    if (p.startsWith('/me/listings?'))
      return response(
        page([
          {
            ...own,
            listing: { ...listing, type: 'SERVICE', serviceKind: 'TUTORING', modality: 'ONLINE' },
          },
        ]),
      );
    if (p === '/tutoring/offers/' + listingId) return failure(404, 'Sin especialización');
    if (p === '/me/tutoring/offers/' + listingId && o.method === 'PUT') {
      saved = JSON.parse(String(o.body));
      return response({
        resource: { id: listingId, type: 'TUTORING_OFFER' },
        currentVersion: 1,
        replayed: false,
      });
    }
    if (p === '/me/tutoring/availability' && o.method === 'POST')
      return failure(409, 'Horario ocupado');
    return undefined;
  });
  renderApp('/mis-tutorias');
  fireEvent.change(await screen.findByLabelText('Curso'), { target: { value: 'Cálculo I' } });
  fireEvent.change(screen.getByLabelText('Tema'), { target: { value: 'Integrales' } });
  await screen.findByRole('option', { name: publicUser.school!.name });
  fireEvent.change(screen.getByLabelText('Escuela de la tutoría'), {
    target: { value: publicUser.school!.id },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar oferta académica' }));
  await waitFor(() =>
    expect(saved).toMatchObject({
      expectedVersion: 0,
      course: 'Cálculo I',
      allowedModalities: ['ONLINE'],
    }),
  );
  fireEvent.change(screen.getByLabelText('Inicio del bloque'), {
    target: { value: '2099-01-01T10:00' },
  });
  fireEvent.change(screen.getByLabelText('Fin del bloque'), {
    target: { value: '2099-01-01T11:00' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar disponibilidad' }));
  expect(await screen.findByText('Horario ocupado')).not.toBeNull();
  expect(screen.getByLabelText('Inicio del bloque')).toHaveProperty('value', '2099-01-01T10:00');
  expect(api.mock.calls.some(([p]) => String(p).includes('/me/tutoring/availability'))).toBe(true);
});

it('muestra la tutoría del catálogo con oferente y escuela sin inventar duración', async () => {
  const automatic = {
    ...offer,
    tutorName: 'Tutor UNSCH',
    course: 'Física y Álgebra',
    pricingMode: 'QUOTE',
    priceCents: null,
    version: 0,
    durationMinutes: null,
    legacyIncomplete: true,
  };
  slice3Api((p) => (p.startsWith('/tutoring/offers?') ? response(page([automatic])) : undefined));
  renderApp('/tutorias');
  await screen.findByRole('link', { name: offer.title });
  expect(screen.getByText(/Tutor UNSCH/)).not.toBeNull();
  expect(screen.getByText(/Duración por definir/)).not.toBeNull();
  expect(screen.getByText('Por cotización')).not.toBeNull();
  expect(screen.queryByText(/null minutos|0 minutos/)).toBeNull();
});
it('edita la proyección automática por el formulario existente usando expectedVersion cero', async () => {
  let saved: unknown;
  const automatic = {
    ...offer,
    title: 'Tutoría creada en catálogo',
    course: 'Tutoría creada en catálogo',
    schoolId: publicUser.school!.id,
    version: 0,
    durationMinutes: null,
    legacyIncomplete: true,
  };
  slice3Api((p, o) => {
    if (p.startsWith('/me/listings?'))
      return response(
        page([
          {
            ...own,
            listing: { ...listing, type: 'SERVICE', serviceKind: 'TUTORING', modality: 'ONLINE' },
          },
        ]),
      );
    if (p === '/tutoring/offers/' + listingId) return response(automatic);
    if (p === '/me/tutoring/offers/' + listingId && o.method === 'PUT') {
      saved = JSON.parse(String(o.body));
      return response({
        resource: { id: listingId, type: 'TUTORING_OFFER' },
        currentVersion: 1,
        replayed: false,
      });
    }
    return undefined;
  });
  renderApp('/mis-tutorias');
  expect(await screen.findByLabelText('Curso')).toHaveProperty('value', automatic.course);
  fireEvent.change(screen.getByLabelText('Duración en minutos'), {
    target: { value: '45' },
  });
  await screen.findByRole('option', { name: publicUser.school!.name });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar oferta académica' }));
  await waitFor(() =>
    expect(saved).toMatchObject({
      expectedVersion: 0,
      course: automatic.course,
      schoolId: publicUser.school!.id,
      durationMinutes: 45,
    }),
  );
});
