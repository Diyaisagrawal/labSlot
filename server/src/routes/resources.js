import { Router } from 'express';
import { env } from '../config/env.js';
import { RULES } from '../config/rules.js';
import { Booking } from '../models/Booking.js';
import { Resource } from '../models/Resource.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { HttpError } from '../utils/HttpError.js';
import { schemas } from '../utils/schemas.js';
import { nowInZone } from '../utils/time.js';

export const resourcesRouter = Router();
resourcesRouter.use(requireAuth);

resourcesRouter.get('/', async (_req, res) => {
  const resources = await Resource.find().sort({ name: 1 });
  // "today" comes from the server so the browser's time zone cannot shift it
  res.json({ resources, rules: RULES, now: nowInZone(env.timeZone) });
});

resourcesRouter.get(
  '/:id/availability',
  validate(schemas.idParams, 'params'),
  validate(schemas.dateQuery, 'query'),
  async (req, res) => {
    const { id, date } = req.valid;
    if (!(await Resource.findById(id))) throw new HttpError(404, 'Resource not found');

    const bookings = await Booking.find({ resource: id, date });
    // Share only which hours are taken, not who took them.
    const booked = bookings.flatMap((booking) =>
      booking.hours.map((hour) => ({ hour, mine: String(booking.user) === String(req.user._id) })),
    );
    res.json({ date, booked });
  },
);

resourcesRouter.post('/', requireAdmin, validate(schemas.resource), async (req, res) => {
  try {
    const resource = await Resource.create(req.valid);
    res.status(201).json({ resource });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'A resource with that name already exists');
    throw err;
  }
});

resourcesRouter.patch(
  '/:id',
  validate(schemas.idParams, 'params'),
  requireAdmin,
  validate(schemas.resourceUpdate),
  async (req, res) => {
    const { id, ...changes } = req.valid;
    try {
      // No `.default('')` on PATCH fields, so omitted fields keep their old values.
      // `runValidators` re-checks the schema constraints against the updated doc.
      const resource = await Resource.findByIdAndUpdate(id, { $set: changes }, { new: true, runValidators: true });
      if (!resource) throw new HttpError(404, 'Resource not found');
      res.json({ resource });
    } catch (err) {
      if (err.code === 11000) throw new HttpError(409, 'A resource with that name already exists');
      throw err;
    }
  },
);

resourcesRouter.delete('/:id', requireAdmin, validate(schemas.idParams, 'params'), async (req, res) => {
  const resource = await Resource.findByIdAndDelete(req.valid.id);
  if (!resource) throw new HttpError(404, 'Resource not found');
  await Booking.deleteMany({ resource: resource._id });
  res.status(204).end();
});
