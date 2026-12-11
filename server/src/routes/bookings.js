import { Router } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.js';
import { Resource } from '../models/Resource.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { checkBookingWindow, hoursFrom } from '../utils/bookingRules.js';
import { HttpError } from '../utils/HttpError.js';
import { saveWithinDailyLimit } from '../utils/saveBooking.js';
import { schemas } from '../utils/schemas.js';
import { nowInZone } from '../utils/time.js';

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

bookingsRouter.get('/mine', async (req, res) => {
  const { date: today } = nowInZone(env.timeZone);
  // trusted(): this operator is ours, so sanitizeFilter must not neutralise it
  const bookings = await Booking.find({ user: req.user._id, date: mongoose.trusted({ $gte: today }) })
    .sort({ date: 1, hours: 1 })
    .populate('resource', 'name location');
  res.json({ bookings });
});

/** Loads a booking the caller may change, and refuses once it has started. */
async function findChangeable(id, user) {
  const booking = await Booking.findById(id);
  const isOwner = booking && String(booking.user) === String(user._id);

  // Same 404 for "missing" and "not yours", so ids cannot be probed.
  if (!booking || (!isOwner && user.role !== 'admin')) throw new HttpError(404, 'Booking not found');

  const now = nowInZone(env.timeZone);
  const started = booking.date < now.date || (booking.date === now.date && booking.hours[0] <= now.hour);
  if (started) throw new HttpError(400, 'A booking that has started cannot be changed or cancelled');
  return booking;
}

function assertAllowedWindow(request) {
  const message = checkBookingWindow(request, nowInZone(env.timeZone));
  if (message) throw new HttpError(400, message);
}

bookingsRouter.post('/', validate(schemas.booking), async (req, res) => {
  const { resourceId, date, startHour, duration, purpose } = req.valid;
  assertAllowedWindow(req.valid);
  if (!(await Resource.findById(resourceId))) throw new HttpError(404, 'Resource not found');

  const fields = { user: req.user._id, resource: resourceId, date, hours: hoursFrom(startHour, duration), purpose };
  const booking = await saveWithinDailyLimit({ userId: req.user._id, date, duration }, (quota) =>
    Booking.create({ ...fields, quota }),
  );
  res.status(201).json({ booking });
});

bookingsRouter.patch(
  '/:id',
  validate(schemas.idParams, 'params'),
  validate(schemas.bookingUpdate),
  async (req, res) => {
    const { id, date, startHour, duration, purpose } = req.valid;
    const booking = await findChangeable(id, req.user);
    assertAllowedWindow(req.valid);

    // The limit belongs to the booking's owner, even when an admin edits it.
    await saveWithinDailyLimit({ userId: booking.user, date, duration, excludeId: booking._id }, (quota) =>
      Booking.updateOne(
        { _id: booking._id },
        { date, hours: hoursFrom(startHour, duration), purpose, quota },
      ),
    );
    res.json({ booking: await Booking.findById(id) });
  },
);

bookingsRouter.delete('/:id', validate(schemas.idParams, 'params'), async (req, res) => {
  const booking = await findChangeable(req.valid.id, req.user);
  await booking.deleteOne();
  res.status(204).end();
});
