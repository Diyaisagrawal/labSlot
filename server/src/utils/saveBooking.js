import mongoose from 'mongoose';
import { RULES } from '../config/rules.js';
import { Booking } from '../models/Booking.js';
import { HttpError } from './HttpError.js';

const taken = () => new HttpError(409, 'One or more of those hours is already booked');

/**
 * Picks free daily tokens and calls write(quota). The unique indexes decide races:
 * a token collision means another request of this user won, so read again and retry.
 */
export async function saveWithinDailyLimit({ userId, date, duration, excludeId }, write) {
  for (let attempt = 0; attempt <= RULES.maxHoursPerDay; attempt += 1) {
    const filter = { user: userId, date };
    if (excludeId) filter._id = mongoose.trusted({ $ne: excludeId });
    const used = new Set((await Booking.find(filter)).flatMap((booking) => [...booking.quota]));
    const free = Array.from({ length: RULES.maxHoursPerDay }, (_, i) => i).filter((i) => !used.has(i));

    if (free.length < duration) {
      throw new HttpError(400, `Daily limit is ${RULES.maxHoursPerDay} hours; you already have ${used.size}`);
    }
    try {
      return await write(free.slice(0, duration));
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (!err.keyPattern?.quota) throw taken();
    }
  }
  throw new HttpError(409, 'Your bookings changed while saving, please try again');
}
