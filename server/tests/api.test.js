import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

// Imported after the env var is set, because config reads it on load.
const { createApp } = await import('../src/app.js');
const { connectDatabase } = await import('../src/config/db.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/User.js');
const { Resource } = await import('../src/models/Resource.js');
const { Booking } = await import('../src/models/Booking.js');
const { addDays, nowInZone } = await import('../src/utils/time.js');

const tomorrow = addDays(nowInZone(env.timeZone).date, 1);
const dayAfter = addDays(tomorrow, 1);
let memoryServer;
let api;
let alice;
let bob;
let admin;
let resourceId;

const session = (user) => ({ Cookie: user.cookie });
const cookieFrom = (res) => res.headers['set-cookie'][0].split(';')[0];

async function register(name, email) {
  const res = await api.post('/api/auth/register').send({ name, email, password: 'password123' });
  assert.equal(res.status, 201, res.body.error);
  return { ...res.body, cookie: cookieFrom(res) };
}

const book = (user, overrides = {}) =>
  api
    .post('/api/bookings')
    .set(session(user))
    .send({ resourceId, date: tomorrow, startHour: 10, duration: 2, purpose: 'Model training', ...overrides });

before(async () => {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('labslot_test');
  }
  // Safety: this suite drops the database it connects to.
  assert.match(uri.split('?')[0], /_test$/, 'Test database name must end in _test');
  await connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.init(), Resource.init(), Booking.init()]);

  api = request(createApp());
  alice = await register('Alice', 'alice@example.com');
  bob = await register('Bob', 'bob@example.com');
  admin = await register('Admin', 'admin@example.com');
  await User.updateOne({ email: 'admin@example.com' }, { role: 'admin' });
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer?.stop();
});

test('registration validates input, rejects duplicates and ignores role', async () => {
  const bad = await api.post('/api/auth/register').send({ name: 'X', email: 'nope', password: '1' });
  assert.equal(bad.status, 400);

  const dup = await api
    .post('/api/auth/register')
    .send({ name: 'Alice', email: 'ALICE@example.com', password: 'password123' });
  assert.equal(dup.status, 409);

  const sneaky = await api
    .post('/api/auth/register')
    .send({ name: 'Eve', email: 'eve@example.com', password: 'password123', role: 'admin' });
  assert.equal(sneaky.body.user.role, 'student');
  assert.equal(sneaky.body.user.passwordHash, undefined);
});

test('login succeeds with the right password only', async () => {
  const ok = await api.post('/api/auth/login').send({ email: 'alice@example.com', password: 'password123' });
  assert.equal(ok.status, 200);
  const wrong = await api.post('/api/auth/login').send({ email: 'alice@example.com', password: 'wrong' });
  assert.equal(wrong.status, 401);
});

test('protected routes require a valid token', async () => {
  assert.equal((await api.get('/api/resources')).status, 401);
  const forged = await api.get('/api/resources').set({ Cookie: 'labslot_session=abc.def.ghi' });
  assert.equal(forged.status, 401);
});

test('only admins can add resources', async () => {
  const payload = { name: 'GPU Workstation', location: 'AI Lab' };
  assert.equal((await api.post('/api/resources').set(session(alice)).send(payload)).status, 403);

  const created = await api.post('/api/resources').set(session(admin)).send(payload);
  assert.equal(created.status, 201);
  resourceId = created.body.resource._id;
  assert.equal((await api.post('/api/resources').set(session(admin)).send(payload)).status, 409);
});

test('books a slot and blocks any overlap', async () => {
  assert.equal((await book(alice)).status, 201); // 10:00-12:00
  assert.equal((await book(bob, { startHour: 11, duration: 1 })).status, 409);
  assert.equal((await book(bob, { startHour: 9, duration: 2 })).status, 409);
  assert.equal((await book(bob, { startHour: 12, duration: 1 })).status, 201); // back to back is fine
});

test('simultaneous requests for one slot produce exactly one booking', async () => {
  const slot = { date: dayAfter, startHour: 14, duration: 1 };
  const results = await Promise.all([book(alice, slot), book(bob, slot)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test('enforces the daily limit and input rules', async () => {
  assert.equal((await book(alice, { startHour: 14, duration: 3 })).status, 400); // 2 + 3 > 4
  assert.equal((await book(bob, { duration: 4 })).status, 400);
  assert.equal((await book(bob, { date: '2020-01-01' })).status, 400);
  assert.equal((await book(bob, { resourceId: 'abc' })).status, 400);
  assert.equal((await book(bob, { resourceId: '0'.repeat(24) })).status, 404);
});

test('availability shows taken hours without exposing identities', async () => {
  const res = await api.get(`/api/resources/${resourceId}/availability?date=${tomorrow}`).set(session(bob));
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.booked.sort((a, b) => a.hour - b.hour),
    [{ hour: 10, mine: false }, { hour: 11, mine: false }, { hour: 12, mine: true }],
  );
});

test('only the owner or an admin can cancel, which frees the slot', async () => {
  const mine = await api.get('/api/bookings/mine').set(session(alice));
  const booking = mine.body.bookings.find((b) => b.date === tomorrow);
  assert.equal(booking.resource.name, 'GPU Workstation');

  assert.equal((await api.delete(`/api/bookings/${booking._id}`).set(session(bob))).status, 404);
  assert.equal((await api.delete(`/api/bookings/${booking._id}`).set(session(alice))).status, 204);
  assert.equal((await book(bob, { startHour: 10, duration: 1 })).status, 201);
});

test('malformed JSON and unknown routes return JSON errors', async () => {
  const bad = await api.post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
  assert.equal(bad.status, 400);
  const missing = await api.get('/api/nope');
  assert.equal(missing.status, 404);
  assert.ok(missing.body.error);
});

test('deleting a resource removes its bookings', async () => {
  const res = await api.delete(`/api/resources/${resourceId}`).set(session(admin));
  assert.equal(res.status, 204);
  assert.equal(await Booking.countDocuments(), 0);
});

test('session cookie is httpOnly and strict, and logout clears it', async () => {
  const res = await api.post('/api/auth/login').send({ email: 'alice@example.com', password: 'password123' });
  assert.match(res.headers['set-cookie'][0], /HttpOnly/);
  assert.match(res.headers['set-cookie'][0], /SameSite=Strict/);
  assert.equal(res.body.token, undefined);
  const out = await api.post('/api/auth/logout');
  assert.match(out.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
});

test('parallel requests cannot exceed the daily limit', async () => {
  const carol = await register('Carol', 'carol@example.com');
  const add = async (name) =>
    (await api.post('/api/resources').set(session(admin)).send({ name, location: 'Maker Space' })).body.resource._id;
  resourceId = await add('Test Bench'); // the earlier resource was deleted
  const otherId = await add('Printer');
  const results = await Promise.all([
    book(carol, { date: dayAfter, startHour: 9, duration: 3 }),
    book(carol, { date: dayAfter, startHour: 9, duration: 3, resourceId: otherId }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
});

test('owners can edit a booking without breaking the rules', async () => {
  const dan = await register('Dan', 'dan@example.com');
  const date = addDays(tomorrow, 3);
  const first = (await book(dan, { date, startHour: 9, duration: 2 })).body.booking;
  await book(dan, { date, startHour: 13, duration: 2 });
  const edit = (user, changes) =>
    api
      .patch(`/api/bookings/${first._id}`)
      .set(session(user))
      .send({ date, startHour: 9, duration: 2, purpose: 'Updated purpose', ...changes });

  const moved = await edit(dan, { startHour: 10 }); // overlaps its own old hour
  assert.equal(moved.status, 200);
  assert.deepEqual(moved.body.booking.hours, [10, 11]);
  assert.equal((await edit(dan, { startHour: 13 })).status, 409);
  assert.equal((await edit(dan, { duration: 3 })).status, 400); // 3 + 2 > 4
  assert.equal((await edit(bob, {})).status, 404);
});

test('cancelling a booking that already started returns 400', async () => {
  const started = await Booking.create({
    user: alice.user.id,
    resource: new mongoose.Types.ObjectId(),
    date: '2020-01-01', // far in the past, so it has certainly started
    hours: [10],
    quota: [0],
    purpose: 'Already started',
  });

  const res = await api.delete(`/api/bookings/${started._id}`).set(session(alice));
  assert.equal(res.status, 400);
  assert.match(res.body.error, /has started/);
  assert.equal(await Booking.countDocuments({ _id: started._id }), 1); // not deleted
});

test('changing the password signs out older sessions', async () => {
  const erin = await register('Erin', 'erin@example.com');
  const change = (body) => api.post('/api/auth/password').set(session(erin)).send(body);
  assert.equal((await change({ currentPassword: 'wrong', newPassword: 'newpassword1' })).status, 400);

  const ok = await change({ currentPassword: 'password123', newPassword: 'newpassword1' });
  assert.equal(ok.status, 204);
  assert.equal((await api.get('/api/auth/me').set(session(erin))).status, 401);
  assert.equal((await api.get('/api/auth/me').set({ Cookie: cookieFrom(ok) })).status, 200);
});

test('admins can edit a resource; others cannot', async () => {
  const frank = await register('Frank', 'frank@example.com');
  const created = await api
    .post('/api/resources')
    .set(session(admin))
    .send({ name: 'Patch Test Bench', location: 'Lab 4', description: 'Bare-bones bench' });
  assert.equal(created.status, 201);
  const id = created.body.resource._id;
  const patch = (user, body) => api.patch(`/api/resources/${id}`).set(session(user)).send(body);

  // Non-admin cannot edit, even with valid input.
  assert.equal((await patch(frank, { name: 'Stolen Bench' })).status, 403);

  // Partial update: only the named fields change.
  const updated = await patch(admin, { location: 'Lab 5' });
  assert.equal(updated.status, 200);
  assert.deepEqual(
    { name: updated.body.resource.name, location: updated.body.resource.location, description: updated.body.resource.description },
    { name: 'Patch Test Bench', location: 'Lab 5', description: 'Bare-bones bench' },
  );

  // Duplicate name is refused.
  const dupe = await api
    .post('/api/resources')
    .set(session(admin))
    .send({ name: 'Patch Duplicate', location: 'Lab 4' });
  assert.equal(dupe.status, 201);
  assert.equal((await patch(admin, { name: 'Patch Duplicate' })).status, 409);

  // Validation: empty body and too-short name are 400.
  assert.equal((await patch(admin, {})).status, 400);
  assert.equal((await patch(admin, { name: 'x' })).status, 400);

  // Missing resource is 404.
  const missing = await api.patch(`/api/resources/${'0'.repeat(24)}`).set(session(admin)).send({ name: 'Ghost' });
  assert.equal(missing.status, 404);

  // Malformed id is 400.
  assert.equal((await api.patch('/api/resources/abc').set(session(admin)).send({ name: 'Ghost' })).status, 400);
});

test('many parallel bookings never exceed the daily limit', async () => {
  const gina = await register('Gina', 'gina@example.com');
  const add = async (name) =>
    (await api.post('/api/resources').set(session(admin)).send({ name, location: 'Lab' })).body
      .resource._id;
  const resourceIds = await Promise.all(['A', 'B', 'C', 'D', 'E', 'F'].map((n) => add(`Stress ${n}`)));
  const date = addDays(tomorrow, 5);

  // Six 2-hour bookings on six different resources, all at the same moment.
  const results = await Promise.all(
    resourceIds.map((id) => book(gina, { resourceId: id, date, startHour: 9, duration: 2 })),
  );

  const created = results.filter((r) => r.status === 201).length;
  const hours = (await Booking.find({ user: gina.user.id, date })).reduce(
    (total, booking) => total + booking.hours.length,
    0,
  );
  assert.ok(hours <= 4, `user holds ${hours} hours, limit is 4`);
  assert.ok(created >= 1 && created <= 2, `${created} bookings created`);
  for (const r of results) assert.ok([201, 400, 409].includes(r.status), `unexpected ${r.status}`);
});