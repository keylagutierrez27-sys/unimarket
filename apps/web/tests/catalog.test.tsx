import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { mockApi, renderApp, response, page, listing, failure } from './support';
it('permite reintentar error de catálogo y comunica un resultado vacío', async () => {
  let count = 0;
  mockApi((path) =>
    path.startsWith('/catalog')
      ? ++count === 1
        ? failure(503, 'Catálogo temporalmente no disponible')
        : response(page([]))
      : undefined,
  );
  renderApp();
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByRole('heading', { name: 'Aún no hay coincidencias' })).toBeTruthy();
});
it('consulta catálogo público, muestra oferta y estado sin valoraciones', async () => {
  mockApi();
  renderApp();
  expect(await screen.findByRole('link', { name: 'Libro de álgebra' })).toBeTruthy();
  expect(screen.getByText('Sin valoraciones')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();
});
it('combina filtros y convierte soles a céntimos sin redondear', async () => {
  const fetch = mockApi();
  renderApp();
  await screen.findByRole('link', { name: 'Libro de álgebra' });
  fireEvent.change(screen.getByLabelText('¿Qué estás buscando?'), { target: { value: 'álgebra' } });
  fireEvent.change(screen.getByLabelText('Precio mínimo (S/)'), { target: { value: '10.29' } });
  fireEvent.change(screen.getByLabelText('Precio máximo (S/)'), { target: { value: '20' } });
  fireEvent.change(screen.getByLabelText('Facultad del oferente'), {
    target: { value: 'fac-minas' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Buscar ofertas/ }));
  await waitFor(() =>
    expect(
      fetch.mock.calls.some(
        ([url]) =>
          String(url).includes('minPriceCents=1029') &&
          String(url).includes('maxPriceCents=2000') &&
          String(url).includes('facultyId=fac-minas'),
      ),
    ).toBe(true),
  );
});
it('rechaza precio con tres decimales y conserva un filtro corregible', async () => {
  mockApi();
  renderApp();
  await screen.findByRole('link', { name: 'Libro de álgebra' });
  fireEvent.change(screen.getByLabelText('Precio mínimo (S/)'), { target: { value: '1.999' } });
  fireEvent.click(screen.getByRole('button', { name: /Buscar ofertas/ }));
  expect(await screen.findByRole('alert')).toBeTruthy();
});
it('una respuesta vieja no reemplaza los resultados nuevos', async () => {
  let complete!: (r: Response) => void;
  const fetch = mockApi((path) =>
    path.startsWith('/catalog') && !path.includes('q=')
      ? new Promise<Response>((resolve) => {
          complete = resolve;
        })
      : path.startsWith('/catalog')
        ? response(page([{ ...listing, title: 'Resultado reciente' }]))
        : undefined,
  );
  renderApp();
  await waitFor(() =>
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith('/api/v1/catalog'))).toBe(true),
  );
  fireEvent.change(screen.getByLabelText('¿Qué estás buscando?'), {
    target: { value: 'reciente' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Buscar ofertas/ }));
  await screen.findByRole('link', { name: 'Resultado reciente' });
  complete(response(page([listing])));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Libro de álgebra' })).toBeNull());
});
it('detalle y oferente no muestran correo privado ni acciones futuras', async () => {
  mockApi();
  renderApp('/publicaciones/' + listing.id);
  expect(await screen.findByRole('heading', { name: listing.title })).toBeTruthy();
  expect(screen.queryByText('alumno@unsch.edu.pe')).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: /Ana Estudiante/ }));
  expect(await screen.findByRole('heading', { name: 'Ana Estudiante' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Comprar|Reservar/ })).toBeNull();
});
