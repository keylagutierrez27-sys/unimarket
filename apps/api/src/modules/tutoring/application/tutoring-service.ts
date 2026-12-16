import { tutoringSearchText } from '../domain/rules';
import { canParticipate } from '../../../platform/domain/actor';
import { Slice3Service } from '../../../platform/application/slice3-service';
import {
  string as s,
  num as n,
  epoch as t,
  type Call,
  type Row,
  type Lock,
} from '../../../platform/application/slice3-operation-ports';
import { validateSlot, validateReschedule, canRevealAccess, validateOffer } from '../domain/rules';
export class TutoringService extends Slice3Service {
  async run(c: Call): Promise<unknown> {
    const { operation: o, body: b, params: p } = c,
      now = this.clock.now();
    if (['listTutoringOffers', 'getTutoringOffer', 'listPublicFreeAvailability'].includes(o))
      return this.repo.list(o, null, p, {
        ...c.query,
        searchText: typeof c.query.q === 'string' ? tutoringSearchText(c.query.q) : null,
      });
    const actor = this.actor(c);
    this.allow(canParticipate(actor));
    if (['listOwnAvailability', 'listOwnReservations'].includes(o))
      return this.repo.list(o, actor, p, c.query);
    if (o === 'upsertTutoringOffer') {
      const l = await this.row('listing', p.listingId!);
      this.allow(l.owner_id === actor.id);
      this.state(l.type === 'SERVICE' && l.status === 'AVAILABLE' && !l.restricted);
      const old = await this.repo.get('offer', p.listingId!);
      this.state(n(b, 'expectedVersion') === (old ? n(old, 'lock_version') : 0));
      const school = await this.row('school', s(b, 'schoolId'));
      this.state(school.active === 1);
      const modalities = b.allowedModalities as string[];
      validateOffer(
        s(b, 'course'),
        s(b, 'topic'),
        n(b, 'durationMinutes'),
        modalities,
        s(l, 'modality'),
      );
      this.state(modalities.every((m) => l.modality === 'BOTH' || l.modality === m));
      return this.mutation(c, 'TUTORING_OFFER', p.listingId!, [
        { kind: 'offer', id: p.listingId!, version: n(b, 'expectedVersion') },
        { kind: 'listing', id: p.listingId!, version: n(l, 'version') },
      ]);
    }
    if (['createAvailability', 'updateAvailability', 'deactivateAvailability'].includes(o)) {
      const id = p.availabilityId ?? this.security.id();
      const locks: Lock[] = [];
      if (p.availabilityId) {
        const a = await this.row('availability', id);
        this.allow(a.tutor_id === actor.id);
        this.version(a, b.expectedVersion);
        locks.push({ kind: 'availability', id, version: n(b, 'expectedVersion') });
      }
      if (o !== 'deactivateAvailability') validateSlot(t(b, 'startAt'), t(b, 'endAt'), now);
      return this.mutation(c, 'AVAILABILITY', id, locks, {
        startsAt: t(b, 'startAt') || null,
        endsAt: t(b, 'endAt') || null,
      });
    }
    if (o === 'createAcceptedAgreementReservation') {
      const a = await this.row('agreement', s(b, 'agreementId'));
      this.allow(a.buyer_id === actor.id);
      this.version(a, b.expectedAgreementVersion);
      this.state(a.status === 'ACCEPTED');
      const terms = await this.row('terms', s(b, 'agreementId'));
      this.state(
        terms.tutoring_availability_id !== null && terms.tutoring_duration_minutes !== null,
        'TUTORING_TERMS_REQUIRED',
      );
      validateSlot(n(terms, 'tutoring_starts_at'), n(terms, 'tutoring_ends_at'), now);
      const availability = await this.row('availability', s(terms, 'tutoring_availability_id'));
      this.state(
        availability.active === 1 &&
          availability.tutor_id === a.seller_id &&
          n(availability, 'starts_at') <= n(terms, 'tutoring_starts_at') &&
          n(availability, 'ends_at') >= n(terms, 'tutoring_ends_at'),
      );
      return this.mutation(
        c,
        'RESERVATION',
        this.security.id(),
        [
          { kind: 'agreement', id: s(b, 'agreementId'), version: n(b, 'expectedAgreementVersion') },
          {
            kind: 'availability',
            id: s(terms, 'tutoring_availability_id'),
            version: n(availability, 'lock_version'),
          },
        ],
        { agreementId: s(b, 'agreementId') },
        [s(a, 'seller_id'), s(a, 'buyer_id')],
        '/tutorias',
      );
    }
    const r = await this.row('reservation', p.reservationId!);
    this.allow(r.tutor_id === actor.id || r.student_id === actor.id);
    const a = await this.row('agreement', s(r, 'agreement_id'));
    const payment = await this.repo.get('payment', s(r, 'agreement_id'));
    const lock = { kind: 'reservation', id: p.reservationId!, version: n(r, 'version') };
    const contextLocks = [
      lock,
      { kind: 'agreement', id: s(r, 'agreement_id'), version: n(a, 'lock_version') },
    ];
    if (o === 'getOwnReservation' || o === 'listReschedules')
      return this.repo.list(o, actor, p, c.query);
    if (o === 'getPaidSessionAccess') {
      const access = await this.row('sessionAccess', p.reservationId!);
      this.allow(
        canRevealAccess(
          {
            tutor: s(r, 'tutor_id'),
            student: s(r, 'student_id'),
            status: s(r, 'status'),
            agreement: s(a, 'status'),
            payment: payment ? s(payment, 'status') : 'UNREPORTED',
            notBefore: access.not_before === null ? null : n(access, 'not_before'),
          },
          actor.id,
          actor.role,
          now,
          actor.mfa,
        ),
      );
      const v = JSON.parse(await this.security.decrypt(s(access, 'access_encrypted'))) as {
        accessType: string;
        value: string;
      };
      return {
        version: n(access, 'lock_version'),
        updatedAt: new Date(n(access, 'updated_at') * 1000).toISOString(),
        ...v,
        notBefore:
          access.not_before === null
            ? null
            : new Date(n(access, 'not_before') * 1000).toISOString(),
      };
    }
    const recipients = [s(r, 'tutor_id'), s(r, 'student_id')];
    if (o === 'confirmPaidReservation') {
      this.version(r, b.expectedVersion, 'version');
      this.state(payment?.status === 'RECEIVED', 'PAYMENT_REQUIRED');
      return this.mutation(
        c,
        'RESERVATION',
        p.reservationId!,
        contextLocks,
        {},
        recipients,
        '/tutorias',
      );
    }
    if (o === 'setSessionAccess') {
      this.allow(r.tutor_id === actor.id);
      this.state(r.agreement_version !== null, 'TUTORING_TERMS_REQUIRED');
      this.version(r, b.expectedReservationVersion, 'version');
      this.state(!['CANCELLED', 'REJECTED'].includes(s(r, 'status')) && a.status === 'ACCEPTED');
      const old = await this.repo.get('sessionAccess', p.reservationId!);
      this.state(n(b, 'expectedVersion') === (old ? n(old, 'lock_version') : 0));
      if (b.accessType === 'EXTERNAL_LINK') {
        const url = new URL(s(b, 'value'));
        this.state(url.protocol === 'https:' && !url.username && !url.password, 'INVALID_LINK');
      }
      this.state(
        r.modality === 'ONLINE' ? b.accessType === 'EXTERNAL_LINK' : b.accessType === 'LOCATION',
        'ACCESS_TYPE_MISMATCH',
      );
      const encrypted = await this.security.encrypt(
        JSON.stringify({ accessType: b.accessType, value: b.value }),
      );
      return this.mutation(
        c,
        'SESSION_ACCESS',
        p.reservationId!,
        [
          ...contextLocks,
          { kind: 'sessionAccess', id: p.reservationId!, version: n(b, 'expectedVersion') },
        ],
        { encrypted },
        r.status === 'CONFIRMED' && payment?.status === 'RECEIVED' ? [s(r, 'student_id')] : [],
        '/tutorias/reservas/' + r.id,
      );
    }
    this.state(
      r.status === 'CONFIRMED' && a.status === 'ACCEPTED' && payment?.status === 'RECEIVED',
    );
    if (o === 'proposeReschedule') {
      this.version(r, b.expectedVersion, 'version');
      validateReschedule({
        now,
        start: n(r, 'starts_at'),
        end: n(r, 'ends_at'),
        count: n(r, 'reschedule_count'),
        proposer: actor.id,
        actor: actor.id,
        decision: false,
        proposedAt: now,
      });
      validateSlot(t(b, 'startAt'), t(b, 'endAt'), now);
      this.state(
        t(b, 'endAt') - t(b, 'startAt') === n(r, 'ends_at') - n(r, 'starts_at'),
        'DURATION_CHANGE_FORBIDDEN',
      );
      const av = await this.row('availability', s(b, 'availabilityId'));
      this.state(
        av.active === 1 &&
          av.tutor_id === r.tutor_id &&
          n(av, 'starts_at') <= t(b, 'startAt') &&
          n(av, 'ends_at') >= t(b, 'endAt'),
      );
      return this.mutation(
        c,
        'RESCHEDULE',
        this.security.id(),
        [
          ...contextLocks,
          { kind: 'availability', id: s(b, 'availabilityId'), version: n(av, 'lock_version') },
        ],
        { reservationId: p.reservationId, startsAt: t(b, 'startAt'), endsAt: t(b, 'endAt') },
        recipients,
        '/tutorias',
      );
    }
    if (o === 'decideReschedule') {
      this.version(r, b.expectedReservationVersion, 'version');
      const proposal = await this.row('reschedule', p.proposalId!);
      this.state(proposal.reservation_id === r.id && proposal.status === 'PROPOSED');
      this.version(proposal, b.expectedVersion);
      this.allow(proposal.proposed_by !== actor.id);
      if (b.decision === 'ACCEPT') {
        this.state(n(proposal, 'reservation_version') === n(r, 'version'));
        validateReschedule({
          now,
          start: n(proposal, 'previous_starts_at'),
          end: n(proposal, 'previous_ends_at'),
          count: n(r, 'reschedule_count'),
          proposer: s(proposal, 'proposed_by'),
          actor: actor.id,
          decision: true,
          proposedAt: n(proposal, 'created_at'),
        });
        validateSlot(n(proposal, 'starts_at'), n(proposal, 'ends_at'), now);
      }
      return this.mutation(
        c,
        'RESCHEDULE',
        p.proposalId!,
        [
          ...contextLocks,
          { kind: 'reschedule', id: p.proposalId!, version: n(proposal, 'lock_version') },
        ],
        { reservationId: p.reservationId },
        recipients,
        '/tutorias',
      );
    }
    throw new Error('Unknown tutoring operation');
  }
}
