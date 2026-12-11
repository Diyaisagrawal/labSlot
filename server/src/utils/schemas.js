import { z } from 'zod';
import { RULES } from '../config/rules.js';
import { isValidDate } from './time.js';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email').max(254));
const date = z.string().refine(isValidDate, 'Date must be a real date in YYYY-MM-DD format');
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const booking = z.object({
  resourceId: objectId,
  date,
  startHour: z.number().int().min(0).max(23),
  duration: z.number().int().min(1).max(RULES.maxHoursPerBooking),
  purpose: z.string().trim().min(3, 'Purpose must be at least 3 characters').max(200),
});
// bcrypt only uses the first 72 bytes
const newPassword = z.string().min(8, 'Password must be at least 8 characters').max(72);

export const schemas = {
  register: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
    email,
    password: newPassword,
  }),
  login: z.object({ email, password: z.string().min(1, 'Enter your password').max(72) }),
  resource: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    location: z.string().trim().min(2, 'Location must be at least 2 characters').max(80),
    description: z.string().trim().max(300).default(''),
  }),
  // Same fields as `resource`, but every field is optional for a PATCH.
  // Defined explicitly (not `.partial()`) so the create schema's
  // `description: .default('')` cannot wipe a description omitted from a PATCH.
  resourceUpdate: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
      location: z.string().trim().min(2, 'Location must be at least 2 characters').max(80).optional(),
      description: z.string().trim().max(300).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update'),
  booking,
  bookingUpdate: booking.omit({ resourceId: true }),
  passwordChange: z.object({ currentPassword: z.string().min(1).max(72), newPassword }),
  dateQuery: z.object({ date }),
  idParams: z.object({ id: objectId }),
};
