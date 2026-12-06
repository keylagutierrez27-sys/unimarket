import { z } from 'zod';
const common = {
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(10).max(5000),
  categoryId: z.string().min(1).max(100),
  imageIds: z
    .array(z.string().uuid())
    .max(4)
    .refine((v) => new Set(v).size === v.length),
};
const cents = z.number().int().min(1).max(100000000);
const product = z
  .object({
    ...common,
    type: z.literal('PRODUCT'),
    pricingMode: z.literal('FIXED'),
    priceCents: cents,
    condition: z.enum(['LIKE_NEW', 'GOOD', 'FAIR']),
    imageIds: common.imageIds.refine((v) => v.length >= 1),
  })
  .strict();
const service = z
  .object({
    ...common,
    type: z.literal('SERVICE'),
    pricingMode: z.enum(['FIXED', 'QUOTE']),
    priceCents: cents.nullable(),
    serviceKind: z.enum(['TUTORING', 'PROGRAMMING', 'DESIGN', 'PRINTING']),
    modality: z.enum(['IN_PERSON', 'ONLINE', 'BOTH']),
  })
  .strict();
const pricing = (v: { pricingMode: string; priceCents: number | null }) =>
  v.pricingMode === 'QUOTE' ? v.priceCents === null : v.priceCents !== null;
export const listingInput = z
  .discriminatedUnion('type', [product, service])
  .refine(pricing, { message: 'Precio incompatible con tarifa' });
export const updateListingInput = z
  .discriminatedUnion('type', [
    product.extend({ expectedVersion: z.number().int().min(1) }),
    service.extend({ expectedVersion: z.number().int().min(1) }),
  ])
  .refine(pricing, { message: 'Precio incompatible con tarifa' });
export const statusInput = z
  .object({
    expectedVersion: z.number().int().min(1),
    status: z.enum(['AVAILABLE', 'PAUSED', 'SOLD', 'UNAVAILABLE']),
  })
  .strict();
const queryInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
export const searchInput = z
  .object({
    q: z.string().max(200).default(''),
    type: z.enum(['PRODUCT', 'SERVICE']).optional(),
    categoryId: z.string().min(1).max(100).optional(),
    minPriceCents: queryInt(1, 100000000).optional(),
    maxPriceCents: queryInt(1, 100000000).optional(),
    modality: z.enum(['IN_PERSON', 'ONLINE', 'BOTH']).optional(),
    facultyId: z.string().min(1).max(100).optional(),
    minRating: z.coerce.number().min(1).max(5).optional(),
    page: queryInt(1, 1000000).default(1),
    pageSize: queryInt(1, 50).default(20),
  })
  .strict();
export const ownSearchInput = z
  .object({
    type: z.enum(['PRODUCT', 'SERVICE']).optional(),
    status: z.enum(['AVAILABLE', 'PAUSED', 'SOLD', 'UNAVAILABLE']).optional(),
    page: queryInt(1, 1000000).default(1),
    pageSize: queryInt(1, 50).default(20),
  })
  .strict();
