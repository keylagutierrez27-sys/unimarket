import { describe, it, expect } from 'vitest';
import {
  overlap,
  validateSlot,
  validateReschedule,
  canRevealAccess,
  validateOffer,
} from '../../src/modules/tutoring/domain/rules';
import {
  validateReview,
  canReadIncident,
  validateEvidenceFile,
  validateIncidentAgreement,
} from '../../src/modules/trust/domain/rules';
import { validateWorkbookBudget } from '../../src/modules/administration/domain/report';
describe('Slice 3 pure policies', () => {
  it('allows adjacent slots but refuses true overlaps', () => {
    expect(overlap(10, 20, 20, 30)).toBe(false);
    expect(overlap(10, 21, 20, 30)).toBe(true);
    expect(() => validateSlot(20, 10, 0)).toThrow();
  });
  it('requires 12h exactly, counterpart and at most two accepted changes', () => {
    expect(() =>
      validateReschedule({
        now: 0,
        start: 43200,
        end: 46800,
        count: 1,
        proposer: 'a',
        actor: 'b',
        decision: true,
        proposedAt: 0,
      }),
    ).not.toThrow();
    expect(() =>
      validateReschedule({
        now: 0,
        start: 43199,
        end: 46800,
        count: 1,
        proposer: 'a',
        actor: 'b',
        decision: true,
        proposedAt: 0,
      }),
    ).toThrow();
    expect(() =>
      validateReschedule({
        now: 10,
        start: 50000,
        end: 53600,
        count: 2,
        proposer: 'a',
        actor: 'b',
        decision: true,
        proposedAt: 0,
      }),
    ).toThrow();
    expect(() =>
      validateReschedule({
        now: 10,
        start: 50000,
        end: 53600,
        count: 0,
        proposer: 'a',
        actor: 'a',
        decision: true,
        proposedAt: 0,
      }),
    ).toThrow();
  });
  it('reveals access only to paid participants, including ADMIN with MFA', () => {
    const r = {
      tutor: 't',
      student: 's',
      status: 'CONFIRMED',
      agreement: 'ACCEPTED',
      payment: 'RECEIVED',
      notBefore: 100,
    };
    expect(canRevealAccess(r, 't', 'STUDENT', 100)).toBe(true);
    expect(canRevealAccess(r, 's', 'STUDENT', 99)).toBe(false);
    expect(canRevealAccess(r, 't', 'ADMIN', 101)).toBe(false);
    expect(canRevealAccess(r, 't', 'ADMIN', 101, true)).toBe(true);
    expect(canRevealAccess(r, 'unrelated-admin', 'ADMIN', 101, true)).toBe(false);
    expect(canRevealAccess({ ...r, payment: 'REPORTED' }, 't', 'STUDENT', 101)).toBe(false);
  });
  it('reviews require completion and nonblank content', () => {
    expect(() => validateReview('ACCEPTED', 5, 'Muy bien')).toThrow();
    expect(() => validateReview('COMPLETED', 0, 'x')).toThrow();
    expect(() => validateReview('COMPLETED', 5, ' ')).toThrow();
    expect(() => validateReview('COMPLETED', 5, 'Excelente')).not.toThrow();
  });
  it('preserves reporter-only legacy privacy', () => {
    const r = { reporter: 'a', buyer: 'b', seller: 'c', scope: 'REPORTER_ONLY' };
    expect(canReadIncident(r, 'b', false)).toBe(false);
    expect(canReadIncident({ ...r, scope: 'AGREEMENT_PARTIES' }, 'b', false)).toBe(true);
    expect(canReadIncident(r, 'admin', true)).toBe(true);
  });
  it.each(['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'])(
    'accepts private %s up to 5 MB',
    (mime) => {
      expect(() => validateEvidenceFile(5000000, mime, 4)).not.toThrow();
      expect(() => validateEvidenceFile(5000001, mime, 4)).toThrow();
      expect(() => validateEvidenceFile(10, mime, 5)).toThrow();
    },
  );
  it('enforces total workbook rows and cells without truncation', () => {
    expect(() => validateWorkbookBudget([2500, 2500], 100000)).not.toThrow();
    expect(() => validateWorkbookBudget([2500, 2501], 1)).toThrow();
    expect(() => validateWorkbookBudget([1], 100001)).toThrow();
  });
  it('keeps tutoring modality and duration consistent with its specialized listing', () => {
    expect(() => validateOffer('Cálculo', 'Integrales', 60, ['ONLINE'], 'BOTH')).not.toThrow();
    expect(() => validateOffer('Cálculo', 'Integrales', 60, ['ONLINE'], 'IN_PERSON')).toThrow();
    expect(() => validateOffer('Cálculo', 'Integrales', 0, ['ONLINE'], 'ONLINE')).toThrow();
  });
  it('opens agreement incidents only for accepted, cancelled or completed operations', () => {
    for (const state of ['ACCEPTED', 'CANCELLED', 'COMPLETED'])
      expect(() => validateIncidentAgreement(state)).not.toThrow();
    expect(() => validateIncidentAgreement('PENDING_ACCEPTANCE')).toThrow();
  });
});
