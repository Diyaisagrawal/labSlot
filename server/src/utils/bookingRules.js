import { RULES } from '../config/rules.js';
import { addDays } from './time.js';

/**
 * Pure business-rule check (no database), so it can be unit tested.
 * Returns an error message, or null when the request is allowed.
 */
export function checkBookingWindow({ date, startHour, duration }, now) {
  const endHour = startHour + duration;

  if (startHour < RULES.openingHour || endHour > RULES.closingHour) {
    return `Bookings must be between ${RULES.openingHour}:00 and ${RULES.closingHour}:00`;
  }
  if (date < now.date || (date === now.date && startHour <= now.hour)) {
    return 'That slot has already started or passed';
  }
  if (date > addDays(now.date, RULES.maxDaysAhead)) {
    return `You can book at most ${RULES.maxDaysAhead} days ahead`;
  }
  return null;
}

export function hoursFrom(startHour, duration) {
  return Array.from({ length: duration }, (_, i) => startHour + i);
}
