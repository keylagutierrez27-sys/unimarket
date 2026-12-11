// Generated from Slice 3 OpenAPI. Validators stay at the HTTP boundary.
import { z } from 'zod';
export const ErrorSchema = z
  .object({
    error: z
      .object({
        code: z.string().min(1).max(80),
        message: z.string().min(1).max(2000),
        requestId: z.string().min(1).max(80),
        fields: z.object({}).optional(),
      })
      .strict(),
  })
  .strict();
export type S3Error = z.infer<typeof ErrorSchema>;
export const MutationSchema = z
  .object({
    resource: z
      .object({
        type: z.enum([
          'TUTORING_OFFER',
          'AVAILABILITY',
          'RESERVATION',
          'RESCHEDULE',
          'SESSION_ACCESS',
          'REVIEW',
          'INCIDENT',
          'EVIDENCE',
          'ASSIGNMENT',
          'CATEGORY',
          'MODERATION',
          'NOTIFICATION',
          'EMAIL_TASK',
        ]),
        id: z.string().min(1).max(100),
      })
      .strict(),
    replayed: z.boolean(),
    currentVersion: z.number().int().min(0),
  })
  .strict();
export type S3Mutation = z.infer<typeof MutationSchema>;
export const PaginationSchema = z
  .object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(50),
    total: z.number().int().min(0),
    totalPages: z.number().int().min(0),
  })
  .strict();
export type S3Pagination = z.infer<typeof PaginationSchema>;
export const ExpectedVersionSchema = z
  .object({ expectedVersion: z.number().int().min(1) })
  .strict();
export type S3ExpectedVersion = z.infer<typeof ExpectedVersionSchema>;
export const ReasonedVersionSchema = z
  .object({ expectedVersion: z.number().int().min(1), reason: z.string().min(1).max(1000) })
  .strict();
export type S3ReasonedVersion = z.infer<typeof ReasonedVersionSchema>;
export const OfferSchema = z
  .object({
    listingId: z.string().uuid(),
    tutorId: z.string().uuid(),
    title: z.string().min(1).max(120),
    course: z.string().min(1).max(120),
    topic: z.string().min(1).max(300),
    schoolId: z.union([z.string().min(1).max(80), z.null()]),
    durationMinutes: z.number().int().min(1),
    allowedModalities: z.array(z.enum(['IN_PERSON', 'ONLINE'])).max(2),
    version: z.number().int().min(1),
    updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    legacyIncomplete: z.boolean(),
    pricingMode: z.enum(['FIXED', 'QUOTE']),
    priceCents: z.union([z.number().int().min(1), z.null()]),
    schoolName: z.union([z.string().min(1).max(160), z.null()]),
  })
  .strict();
export type S3Offer = z.infer<typeof OfferSchema>;
export const UpsertOfferSchema = z
  .object({
    expectedVersion: z.number().int().min(0),
    course: z.string().min(1).max(120),
    topic: z.string().min(1).max(300),
    schoolId: z.string().min(1).max(80),
    durationMinutes: z.number().int().min(1),
    allowedModalities: z
      .array(z.enum(['IN_PERSON', 'ONLINE']))
      .min(1)
      .max(2)
      .refine((v) => new Set(v).size === v.length),
  })
  .strict();
export type S3UpsertOffer = z.infer<typeof UpsertOfferSchema>;
export const AvailabilitySchema = z
  .object({
    id: z.string().uuid(),
    tutorId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    active: z.boolean(),
    version: z.number().int().min(1),
  })
  .strict();
export type S3Availability = z.infer<typeof AvailabilitySchema>;
export const CreateAvailabilitySchema = z
  .object({
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type S3CreateAvailability = z.infer<typeof CreateAvailabilitySchema>;
export const UpdateAvailabilitySchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    active: z.boolean(),
  })
  .strict();
export type S3UpdateAvailability = z.infer<typeof UpdateAvailabilitySchema>;
export const FreeAvailabilitySchema = z
  .object({
    availabilityId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type S3FreeAvailability = z.infer<typeof FreeAvailabilitySchema>;
export const TutoringSelectionSchema = z
  .object({
    availabilityId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    modality: z.enum(['IN_PERSON', 'ONLINE']),
  })
  .strict();
export type S3TutoringSelection = z.infer<typeof TutoringSelectionSchema>;
export const TutoringTermsSchema = z
  .object({
    availabilityId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    modality: z.enum(['IN_PERSON', 'ONLINE']),
    durationMinutes: z.number().int().min(1),
    accessNotBefore: z.union([z.string().datetime({ offset: true }), z.null()]).optional(),
  })
  .strict();
export type S3TutoringTerms = z.infer<typeof TutoringTermsSchema>;
export const ReservationSchema = z
  .object({
    id: z.string().uuid(),
    listingId: z.string().uuid(),
    agreementId: z.string().uuid(),
    tutorId: z.string().uuid(),
    studentId: z.string().uuid(),
    status: z.enum(['REQUESTED', 'PENDING_PAYMENT', 'CONFIRMED', 'REJECTED', 'CANCELLED']),
    version: z.number().int().min(1),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    modality: z.enum(['IN_PERSON', 'ONLINE']),
    agreementVersionNumber: z.union([z.number().int().min(1), z.null()]),
    rescheduleCount: z.union([z.number().int().min(0).max(2), z.null()]),
    proposalDeadlineAt: z.string().datetime({ offset: true }),
    paymentStatus: z.enum(['UNREPORTED', 'REPORTED', 'OBSERVED', 'CONFIRMED']),
    lastConfirmationCode: z.union([
      z.enum([
        'CONFIRMED',
        'SCHEDULE_CONFLICT',
        'AVAILABILITY_CHANGED',
        'RESERVATION_TERMINAL',
        'AGREEMENT_NOT_ACCEPTED',
      ]),
      z.null(),
    ]),
    lastConfirmationAttemptAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    legacyTermsUnavailable: z.boolean(),
    allowedActions: z.array(
      z.enum([
        'CONFIRM_RESERVATION',
        'SET_SESSION_ACCESS',
        'GET_SESSION_ACCESS',
        'PROPOSE_RESCHEDULE',
        'DECIDE_RESCHEDULE',
        'CANCEL_VIA_AGREEMENT',
      ]),
    ),
  })
  .strict();
export type S3Reservation = z.infer<typeof ReservationSchema>;
export const CreateReservationSchema = z
  .object({ agreementId: z.string().uuid(), expectedAgreementVersion: z.number().int().min(1) })
  .strict();
export type S3CreateReservation = z.infer<typeof CreateReservationSchema>;
export const SessionAccessMetaSchema = z
  .object({
    version: z.number().int().min(1),
    updatedAt: z.string().datetime({ offset: true }),
    hasAccess: z.boolean(),
  })
  .strict();
export type S3SessionAccessMeta = z.infer<typeof SessionAccessMetaSchema>;
export const SessionAccessSchema = z
  .object({
    version: z.number().int().min(1),
    updatedAt: z.string().datetime({ offset: true }),
    accessType: z.enum(['LOCATION', 'EXTERNAL_LINK']),
    value: z.string().min(1).max(2000),
    notBefore: z.union([z.string().datetime({ offset: true }), z.null()]),
  })
  .strict();
export type S3SessionAccess = z.infer<typeof SessionAccessSchema>;
export const SetSessionAccessSchema = z
  .object({
    expectedVersion: z.number().int().min(0),
    expectedReservationVersion: z.number().int().min(1),
    accessType: z.enum(['LOCATION', 'EXTERNAL_LINK']),
    value: z.string().min(1).max(2000),
  })
  .strict();
export type S3SetSessionAccess = z.infer<typeof SetSessionAccessSchema>;
export const RescheduleSchema = z
  .object({
    id: z.string().uuid(),
    reservationId: z.string().uuid(),
    version: z.number().int().min(1),
    reservationVersion: z.number().int().min(1),
    proposedBy: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    previousStartAt: z.string().datetime({ offset: true }),
    previousEndAt: z.string().datetime({ offset: true }),
    status: z.enum(['PROPOSED', 'ACCEPTED', 'REJECTED']),
    createdAt: z.string().datetime({ offset: true }),
    resolvedBy: z.union([z.string().uuid(), z.null()]),
    resolvedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
  })
  .strict();
export type S3Reschedule = z.infer<typeof RescheduleSchema>;
export const ProposeRescheduleSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    availabilityId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type S3ProposeReschedule = z.infer<typeof ProposeRescheduleSchema>;
export const DecideRescheduleSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedReservationVersion: z.number().int().min(1),
    decision: z.enum(['ACCEPT', 'REJECT']),
  })
  .strict();
export type S3DecideReschedule = z.infer<typeof DecideRescheduleSchema>;
export const CreateReviewSchema = z
  .object({ rating: z.number().int().min(1).max(5), comment: z.string().min(1).max(2000) })
  .strict();
export type S3CreateReview = z.infer<typeof CreateReviewSchema>;
export const ReviewSchema = z
  .object({
    id: z.string().uuid(),
    author: z
      .object({ userId: z.string().uuid(), displayName: z.string().min(1).max(80) })
      .strict(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().min(0).max(2000),
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type S3Review = z.infer<typeof ReviewSchema>;
export const ReputationSchema = z
  .object({
    average: z.union([z.number().min(1).max(5), z.null()]),
    count: z.number().int().min(0),
  })
  .strict();
export type S3Reputation = z.infer<typeof ReputationSchema>;
export const TargetSchema = z
  .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
  .strict();
export type S3Target = z.infer<typeof TargetSchema>;
export const CreateIncidentSchema = z
  .object({
    target: z
      .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
      .strict(),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export type S3CreateIncident = z.infer<typeof CreateIncidentSchema>;
export const IncidentSummarySchema = z
  .object({
    id: z.string().uuid(),
    target: z
      .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
      .strict(),
    status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
    version: z.number().int().min(1),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    accessScope: z.enum(['REPORTER_ONLY', 'AGREEMENT_PARTIES']),
  })
  .strict();
export type S3IncidentSummary = z.infer<typeof IncidentSummarySchema>;
export const EvidenceSchema = z
  .object({
    mediaId: z.string().uuid(),
    mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    sizeBytes: z.number().int().min(1).max(5000000),
    visibility: z.enum(['PRIVATE']),
    createdAt: z.string().datetime({ offset: true }),
    downloadPath: z.string().min(1).max(240),
  })
  .strict();
export type S3Evidence = z.infer<typeof EvidenceSchema>;
export const ResolutionSchema = z
  .object({
    id: z.string().uuid(),
    incidentId: z.string().uuid(),
    adminId: z.string().uuid(),
    resolution: z.string().min(1).max(4000),
    createdAt: z.string().datetime({ offset: true }),
  })
  .strict();
export type S3Resolution = z.infer<typeof ResolutionSchema>;
export const IncidentSchema = z
  .object({
    id: z.string().uuid(),
    target: z
      .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
      .strict(),
    status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
    version: z.number().int().min(1),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    accessScope: z.enum(['REPORTER_ONLY', 'AGREEMENT_PARTIES']),
    reporterId: z.string().uuid(),
    reason: z.string().min(1).max(1000),
    resolvedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    evidence: z
      .array(
        z
          .object({
            mediaId: z.string().uuid(),
            mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
            sizeBytes: z.number().int().min(1).max(5000000),
            visibility: z.enum(['PRIVATE']),
            createdAt: z.string().datetime({ offset: true }),
            downloadPath: z.string().min(1).max(240),
          })
          .strict(),
      )
      .max(5),
    resolutions: z.array(
      z
        .object({
          id: z.string().uuid(),
          incidentId: z.string().uuid(),
          adminId: z.string().uuid(),
          resolution: z.string().min(1).max(4000),
          createdAt: z.string().datetime({ offset: true }),
        })
        .strict(),
    ),
    allowedActions: z.array(
      z.enum([
        'ATTACH_EVIDENCE',
        'READ_EVIDENCE',
        'START_REVIEW',
        'ASSIGN_REVIEWER',
        'RESOLVE_INCIDENT',
      ]),
    ),
  })
  .strict();
export type S3Incident = z.infer<typeof IncidentSchema>;
export const AssignmentSchema = z
  .object({
    incidentId: z.string().uuid(),
    adminId: z.string().uuid(),
    version: z.number().int().min(1),
    justification: z.string().min(1).max(1000),
    grantedAt: z.string().datetime({ offset: true }),
    revokedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
  })
  .strict();
export type S3Assignment = z.infer<typeof AssignmentSchema>;
export const AssignReviewerSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    adminId: z.string().uuid(),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export type S3AssignReviewer = z.infer<typeof AssignReviewerSchema>;
export const NotificationSchema = z
  .object({
    id: z.string().uuid(),
    eventType: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    targetPath: z.string().min(1).max(240),
    createdAt: z.string().datetime({ offset: true }),
    readAt: z.union([z.string().datetime({ offset: true }), z.null()]),
  })
  .strict();
export type S3Notification = z.infer<typeof NotificationSchema>;
export const ReadAllSchema = z
  .object({ readBefore: z.string().datetime({ offset: true }) })
  .strict();
export type S3ReadAll = z.infer<typeof ReadAllSchema>;
export const ReadResultSchema = z
  .object({
    changedCount: z.number().int().min(0),
    unreadCount: z.number().int().min(0),
    readBefore: z.string().datetime({ offset: true }),
    replayed: z.boolean(),
  })
  .strict();
export type S3ReadResult = z.infer<typeof ReadResultSchema>;
export const UnreadCountSchema = z.object({ count: z.number().int().min(0) }).strict();
export type S3UnreadCount = z.infer<typeof UnreadCountSchema>;
export const AdminListingSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().min(1).max(120),
    ownerId: z.string().uuid(),
    categoryId: z.string().min(1).max(80),
    status: z.enum(['AVAILABLE', 'PAUSED', 'SOLD', 'UNAVAILABLE']),
    restricted: z.boolean(),
    version: z.number().int().min(1),
  })
  .strict();
export type S3AdminListing = z.infer<typeof AdminListingSchema>;
export const AdminUserSchema = z
  .object({
    id: z.string().uuid(),
    displayName: z.string().min(1).max(80),
    role: z.enum(['STUDENT', 'ADMIN']),
    enabled: z.boolean(),
    emailVerified: z.boolean(),
    authVersion: z.number().int().min(1),
    version: z.number().int().min(1),
  })
  .strict();
export type S3AdminUser = z.infer<typeof AdminUserSchema>;
export const ModerateSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    action: z.enum(['RESTRICT', 'REHABILITATE']),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export type S3Moderate = z.infer<typeof ModerateSchema>;
export const CategorySchema = z
  .object({
    id: z.string().min(1).max(80),
    name: z.string().min(1).max(80),
    listingType: z.enum(['PRODUCT', 'SERVICE']),
    active: z.boolean(),
    version: z.number().int().min(1),
    slug: z.string().min(1).max(80),
  })
  .strict();
export type S3Category = z.infer<typeof CategorySchema>;
export const CreateCategorySchema = z
  .object({
    name: z.string().min(1).max(80),
    listingType: z.enum(['PRODUCT', 'SERVICE']),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export type S3CreateCategory = z.infer<typeof CreateCategorySchema>;
export const UpdateCategorySchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    name: z.string().min(1).max(80),
    active: z.boolean(),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export type S3UpdateCategory = z.infer<typeof UpdateCategorySchema>;
export const AuditSchema = z
  .object({
    id: z.string().uuid(),
    actorId: z.union([z.string().uuid(), z.null()]),
    action: z.string().min(1).max(100),
    entityType: z.string().min(1).max(80),
    entityId: z.string().min(1).max(100),
    createdAt: z.string().datetime({ offset: true }),
    reason: z.union([z.string().min(1).max(1000), z.null()]),
    result: z.union([z.enum(['SUCCESS', 'DENIED', 'FAILED']), z.null()]),
  })
  .strict();
export type S3Audit = z.infer<typeof AuditSchema>;
export const MetricSchema = z
  .object({
    name: z.enum([
      'users.active',
      'listings.active',
      'agreements.count',
      'payments.reported',
      'payments.confirmed',
      'payments.refunded',
      'reservations.count',
      'incidents.count',
      'audit.count',
    ]),
    count: z.number().int().min(0),
    amountCents: z.union([z.number().int().min(0), z.null()]),
    state: z.union([z.string().min(1).max(40), z.null()]),
  })
  .strict();
export type S3Metric = z.infer<typeof MetricSchema>;
export const ReportPreviewSchema = z
  .object({
    kind: z.enum(['agreements', 'payments', 'tutoring', 'incidents', 'audit']),
    fingerprint: z.string().min(1).max(1000),
    rowCount: z.number().int().min(0),
    exportable: z.boolean(),
  })
  .strict();
export type S3ReportPreview = z.infer<typeof ReportPreviewSchema>;
export const DashboardSchema = z
  .object({
    asOf: z.string().datetime({ offset: true }),
    facultyAttribution: z.enum(['CURRENT']),
    metrics: z.array(
      z
        .object({
          name: z.enum([
            'users.active',
            'listings.active',
            'agreements.count',
            'payments.reported',
            'payments.confirmed',
            'payments.refunded',
            'reservations.count',
            'incidents.count',
            'audit.count',
          ]),
          count: z.number().int().min(0),
          amountCents: z.union([z.number().int().min(0), z.null()]),
          state: z.union([z.string().min(1).max(40), z.null()]),
        })
        .strict(),
    ),
    reports: z.array(
      z
        .object({
          kind: z.enum(['agreements', 'payments', 'tutoring', 'incidents', 'audit']),
          fingerprint: z.string().min(1).max(1000),
          rowCount: z.number().int().min(0),
          exportable: z.boolean(),
        })
        .strict(),
    ),
    notes: z.array(z.string().min(1).max(300)),
  })
  .strict();
export type S3Dashboard = z.infer<typeof DashboardSchema>;
export const EmailTaskSchema = z
  .object({
    id: z.string().uuid(),
    eventType: z.string().min(1).max(80),
    template: z.string().min(1).max(80),
    status: z.enum(['PENDING', 'SENDING', 'SENT', 'FAILED']),
    deliveryMode: z.enum(['TEST', 'RESEND', 'LEGACY_UNKNOWN']),
    attempts: z.number().int().min(0),
    nextAttemptAt: z.string().datetime({ offset: true }),
    simulatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    lastErrorCode: z.union([z.string().min(1).max(80), z.null()]),
  })
  .strict();
export type S3EmailTask = z.infer<typeof EmailTaskSchema>;
export const RetryEmailSchema = z
  .object({ reason: z.string().min(1).max(1000), acknowledgeDuplicateRisk: z.boolean().optional() })
  .strict();
export type S3RetryEmail = z.infer<typeof RetryEmailSchema>;
export const OffersPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          listingId: z.string().uuid(),
          tutorId: z.string().uuid(),
          title: z.string().min(1).max(120),
          course: z.string().min(1).max(120),
          topic: z.string().min(1).max(300),
          schoolId: z.union([z.string().min(1).max(80), z.null()]),
          durationMinutes: z.number().int().min(1),
          allowedModalities: z.array(z.enum(['IN_PERSON', 'ONLINE'])).max(2),
          version: z.number().int().min(1),
          updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
          legacyIncomplete: z.boolean(),
          pricingMode: z.enum(['FIXED', 'QUOTE']),
          priceCents: z.union([z.number().int().min(1), z.null()]),
          schoolName: z.union([z.string().min(1).max(160), z.null()]),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3OffersPage = z.infer<typeof OffersPageSchema>;
export const AvailabilityPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          tutorId: z.string().uuid(),
          startAt: z.string().datetime({ offset: true }),
          endAt: z.string().datetime({ offset: true }),
          active: z.boolean(),
          version: z.number().int().min(1),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3AvailabilityPage = z.infer<typeof AvailabilityPageSchema>;
export const ReservationsPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          listingId: z.string().uuid(),
          agreementId: z.string().uuid(),
          tutorId: z.string().uuid(),
          studentId: z.string().uuid(),
          status: z.enum(['REQUESTED', 'PENDING_PAYMENT', 'CONFIRMED', 'REJECTED', 'CANCELLED']),
          version: z.number().int().min(1),
          startAt: z.string().datetime({ offset: true }),
          endAt: z.string().datetime({ offset: true }),
          modality: z.enum(['IN_PERSON', 'ONLINE']),
          agreementVersionNumber: z.union([z.number().int().min(1), z.null()]),
          rescheduleCount: z.union([z.number().int().min(0).max(2), z.null()]),
          proposalDeadlineAt: z.string().datetime({ offset: true }),
          paymentStatus: z.enum(['UNREPORTED', 'REPORTED', 'OBSERVED', 'CONFIRMED']),
          lastConfirmationCode: z.union([
            z.enum([
              'CONFIRMED',
              'SCHEDULE_CONFLICT',
              'AVAILABILITY_CHANGED',
              'RESERVATION_TERMINAL',
              'AGREEMENT_NOT_ACCEPTED',
            ]),
            z.null(),
          ]),
          lastConfirmationAttemptAt: z.union([z.string().datetime({ offset: true }), z.null()]),
          legacyTermsUnavailable: z.boolean(),
          allowedActions: z.array(
            z.enum([
              'CONFIRM_RESERVATION',
              'SET_SESSION_ACCESS',
              'GET_SESSION_ACCESS',
              'PROPOSE_RESCHEDULE',
              'DECIDE_RESCHEDULE',
              'CANCEL_VIA_AGREEMENT',
            ]),
          ),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3ReservationsPage = z.infer<typeof ReservationsPageSchema>;
export const IncidentsPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          target: z
            .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
            .strict(),
          status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
          version: z.number().int().min(1),
          createdAt: z.string().datetime({ offset: true }),
          updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
          accessScope: z.enum(['REPORTER_ONLY', 'AGREEMENT_PARTIES']),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3IncidentsPage = z.infer<typeof IncidentsPageSchema>;
export const NotificationsPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          eventType: z.string().min(1).max(80),
          title: z.string().min(1).max(160),
          targetPath: z.string().min(1).max(240),
          createdAt: z.string().datetime({ offset: true }),
          readAt: z.union([z.string().datetime({ offset: true }), z.null()]),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3NotificationsPage = z.infer<typeof NotificationsPageSchema>;
export const AdminListingsPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          title: z.string().min(1).max(120),
          ownerId: z.string().uuid(),
          categoryId: z.string().min(1).max(80),
          status: z.enum(['AVAILABLE', 'PAUSED', 'SOLD', 'UNAVAILABLE']),
          restricted: z.boolean(),
          version: z.number().int().min(1),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3AdminListingsPage = z.infer<typeof AdminListingsPageSchema>;
export const AdminUsersPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          displayName: z.string().min(1).max(80),
          role: z.enum(['STUDENT', 'ADMIN']),
          enabled: z.boolean(),
          emailVerified: z.boolean(),
          authVersion: z.number().int().min(1),
          version: z.number().int().min(1),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3AdminUsersPage = z.infer<typeof AdminUsersPageSchema>;
export const AuditPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          actorId: z.union([z.string().uuid(), z.null()]),
          action: z.string().min(1).max(100),
          entityType: z.string().min(1).max(80),
          entityId: z.string().min(1).max(100),
          createdAt: z.string().datetime({ offset: true }),
          reason: z.union([z.string().min(1).max(1000), z.null()]),
          result: z.union([z.enum(['SUCCESS', 'DENIED', 'FAILED']), z.null()]),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3AuditPage = z.infer<typeof AuditPageSchema>;
export const EmailTasksPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          eventType: z.string().min(1).max(80),
          template: z.string().min(1).max(80),
          status: z.enum(['PENDING', 'SENDING', 'SENT', 'FAILED']),
          deliveryMode: z.enum(['TEST', 'RESEND', 'LEGACY_UNKNOWN']),
          attempts: z.number().int().min(0),
          nextAttemptAt: z.string().datetime({ offset: true }),
          simulatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
          lastErrorCode: z.union([z.string().min(1).max(80), z.null()]),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3EmailTasksPage = z.infer<typeof EmailTasksPageSchema>;
export const ReviewPageSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          author: z
            .object({ userId: z.string().uuid(), displayName: z.string().min(1).max(80) })
            .strict(),
          rating: z.number().int().min(1).max(5),
          comment: z.string().min(0).max(2000),
          createdAt: z.string().datetime({ offset: true }),
        })
        .strict(),
    ),
    pagination: z
      .object({
        page: z.number().int().min(1),
        pageSize: z.number().int().min(1).max(50),
        total: z.number().int().min(0),
        totalPages: z.number().int().min(0),
      })
      .strict(),
    reputation: z
      .object({
        average: z.union([z.number().min(1).max(5), z.null()]),
        count: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();
export type S3ReviewPage = z.infer<typeof ReviewPageSchema>;
export const FreeAvailabilityListSchema = z
  .object({
    items: z.array(
      z
        .object({
          availabilityId: z.string().uuid(),
          startAt: z.string().datetime({ offset: true }),
          endAt: z.string().datetime({ offset: true }),
        })
        .strict(),
    ),
  })
  .strict();
export type S3FreeAvailabilityList = z.infer<typeof FreeAvailabilityListSchema>;
export const ReschedulesListSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          reservationId: z.string().uuid(),
          version: z.number().int().min(1),
          reservationVersion: z.number().int().min(1),
          proposedBy: z.string().uuid(),
          startAt: z.string().datetime({ offset: true }),
          endAt: z.string().datetime({ offset: true }),
          previousStartAt: z.string().datetime({ offset: true }),
          previousEndAt: z.string().datetime({ offset: true }),
          status: z.enum(['PROPOSED', 'ACCEPTED', 'REJECTED']),
          createdAt: z.string().datetime({ offset: true }),
          resolvedBy: z.union([z.string().uuid(), z.null()]),
          resolvedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
        })
        .strict(),
    ),
  })
  .strict();
export type S3ReschedulesList = z.infer<typeof ReschedulesListSchema>;
export const ResolutionsListSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().uuid(),
          incidentId: z.string().uuid(),
          adminId: z.string().uuid(),
          resolution: z.string().min(1).max(4000),
          createdAt: z.string().datetime({ offset: true }),
        })
        .strict(),
    ),
  })
  .strict();
export type S3ResolutionsList = z.infer<typeof ResolutionsListSchema>;
export const CategoriesListSchema = z
  .object({
    items: z.array(
      z
        .object({
          id: z.string().min(1).max(80),
          name: z.string().min(1).max(80),
          listingType: z.enum(['PRODUCT', 'SERVICE']),
          active: z.boolean(),
          version: z.number().int().min(1),
          slug: z.string().min(1).max(80),
        })
        .strict(),
    ),
  })
  .strict();
export type S3CategoriesList = z.infer<typeof CategoriesListSchema>;
export const EvidenceUploadSchema = z
  .object({ expectedVersion: z.number().int().min(1), file: z.string() })
  .strict();
export type S3EvidenceUpload = z.infer<typeof EvidenceUploadSchema>;
export const AssignedAdminIncidentSchema = z
  .object({
    id: z.string().uuid(),
    target: z
      .object({ type: z.enum(['USER', 'LISTING', 'AGREEMENT']), id: z.string().uuid() })
      .strict(),
    status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED']),
    version: z.number().int().min(1),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    accessScope: z.enum(['REPORTER_ONLY', 'AGREEMENT_PARTIES']),
    reporterId: z.string().uuid(),
    reason: z.string().min(1).max(1000),
    resolvedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
    evidence: z
      .array(
        z
          .object({
            mediaId: z.string().uuid(),
            mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
            sizeBytes: z.number().int().min(1).max(5000000),
            visibility: z.enum(['PRIVATE']),
            createdAt: z.string().datetime({ offset: true }),
            downloadPath: z.string().min(1).max(240),
          })
          .strict(),
      )
      .max(5),
    resolutions: z.array(
      z
        .object({
          id: z.string().uuid(),
          incidentId: z.string().uuid(),
          adminId: z.string().uuid(),
          resolution: z.string().min(1).max(4000),
          createdAt: z.string().datetime({ offset: true }),
        })
        .strict(),
    ),
    allowedActions: z.array(
      z.enum([
        'ATTACH_EVIDENCE',
        'READ_EVIDENCE',
        'START_REVIEW',
        'ASSIGN_REVIEWER',
        'RESOLVE_INCIDENT',
      ]),
    ),
    assignments: z.array(
      z
        .object({
          incidentId: z.string().uuid(),
          adminId: z.string().uuid(),
          version: z.number().int().min(1),
          justification: z.string().min(1).max(1000),
          grantedAt: z.string().datetime({ offset: true }),
          revokedAt: z.union([z.string().datetime({ offset: true }), z.null()]),
        })
        .strict(),
    ),
  })
  .strict();
export type S3AssignedAdminIncident = z.infer<typeof AssignedAdminIncidentSchema>;
