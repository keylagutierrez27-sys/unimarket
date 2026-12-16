import { it, expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { authenticated, mockApi, renderApp } from './support';

it('ADMIN conserva navegación estudiantil junto a Administración', async () => {
  mockApi(undefined, {
    ...authenticated,
    user: { ...authenticated.user!, role: 'ADMIN' },
  });
  renderApp('/perfil');
  fireEvent.click(await screen.findByRole('button', { name: /Menú de cuenta/ }));
  expect(screen.getByRole('link', { name: 'Mis tutorías' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Mis publicaciones' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Administración' })).toBeTruthy();
});

it('agrupa enlaces secundarios y cierra el menú con Escape, clic fuera y navegación', async () => {
  mockApi(undefined, authenticated);
  renderApp('/perfil');
  const trigger = await screen.findByRole('button', { name: /Menú de cuenta/ });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('link', { name: 'Operaciones' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Explorar' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Tutorías' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Notificaciones:/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: '+ Publicar' })).toBeTruthy();
  fireEvent.click(trigger);
  expect(screen.getByRole('link', { name: 'Operaciones' })).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('link', { name: 'Mi perfil' }));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});
