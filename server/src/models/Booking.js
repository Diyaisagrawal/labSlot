import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resource: { type: mongoose.Schema.Types.ObjectId, ref: 'Resource', required: true },
    date: { type: String, required: true }, // 'YYYY-MM-DD', campus local time
    hours: { type: [Number], required: true }, // e.g. [10, 11] = 10:00-12:00
    // Which of the user's daily hour tokens (0..maxHoursPerDay-1) this booking holds
    quota: { type: [Number], required: true },
    purpose: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

/*
 * The double-booking guard. `hours` is an array, so MongoDB builds one index key
 * per hour. Two bookings that share any hour for the same resource and date
 * collide, even if both requests arrive at the same instant.
 */
bookingSchema.index({ resource: 1, date: 1, hours: 1 }, { unique: true });

/*
 * The daily-limit guard, same idea: a user has only maxHoursPerDay numbered tokens
 * per date, and no two bookings can hold the same one.
 */
bookingSchema.index({ user: 1, date: 1, quota: 1 }, { unique: true });

export const Booking = mongoose.model('Booking', bookingSchema);
