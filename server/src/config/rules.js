/** Booking rules in one place so they are easy to change. */
export const RULES = Object.freeze({
  openingHour: 9, // first bookable slot starts 09:00
  closingHour: 18, // last slot ends 18:00
  maxHoursPerBooking: 3,
  maxHoursPerDay: 4, // per user, across all resources
  maxDaysAhead: 14,
});
