import { z } from 'zod';
const email = z.string().trim().toLowerCase().email().max(254);
export const password = z.string().min(12).max(128);
export const registerInput = z
  .object({ displayName: z.string().trim().min(2).max(80), email, password })
  .strict();
export const emailInput = z.object({ email }).strict();
export const loginInput = z.object({ email, password: z.string().min(1).max(128) }).strict();
export const tokenInput = z.object({ token: z.string().min(32).max(128) }).strict();
export const resetInput = tokenInput.extend({ password });
export const mfaInput = z
  .object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) })
  .strict();
export const profileInput = z
  .object({
    expectedVersion: z.number().int().min(1),
    displayName: z.string().trim().min(2).max(80).optional(),
    schoolId: z.string().min(1).max(100).nullable().optional(),
    bio: z.string().max(1000).optional(),
    avatarMediaId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, { message: 'Debe modificar al menos un campo' });
