import { it, expect } from 'vitest';
import { validateModeration } from '../../src/modules/administration/domain/moderation';
it('requires a reason and never allows suspending or elevating administrators', () => {
  expect(() => validateModeration(' ', 'RESTRICT', 'STUDENT')).toThrow();
  expect(() => validateModeration('Motivo', 'RESTRICT', 'ADMIN')).toThrow();
  expect(() => validateModeration('Motivo', 'PROMOTE', 'STUDENT')).toThrow();
  expect(() => validateModeration('Motivo', 'REHABILITATE', 'STUDENT')).not.toThrow();
});
