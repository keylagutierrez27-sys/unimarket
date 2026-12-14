import { it, expect } from 'vitest';
import { needsManualReview, retryAt } from '../../src/modules/notifications/domain/email-task';
import {
  readCutoff,
  isSafeNotificationPath,
} from '../../src/modules/notifications/domain/notification';
it('stops uncertain real delivery outside the deduplication window; TEST stays simulated', () => {
  expect(needsManualReview('RESEND', 0, 86400)).toBe(true);
  expect(needsManualReview('RESEND', 0, 86399)).toBe(false);
  expect(needsManualReview('TEST', 0, 86400)).toBe(false);
  expect(retryAt(0, 100)).toBe(1920);
});
it('never allows external notification destinations or future read cutoffs', () => {
  expect(isSafeNotificationPath('//evil.test')).toBe(false);
  expect(isSafeNotificationPath('/administracion/incidentes/id')).toBe(true);
  expect(isSafeNotificationPath('/notificaciones/../auth')).toBe(false);
  expect(() => readCutoff(101, 100)).toThrow();
  expect(readCutoff(100, 100)).toBe(100);
});

it('Brevo exige revisión al finalizar su ventana conservadora de idempotencia', () => {
  expect(needsManualReview('BREVO', 0, 899)).toBe(false);
  expect(needsManualReview('BREVO', 0, 900)).toBe(true);
  expect(needsManualReview('BREVO', null, 900)).toBe(false);
});
