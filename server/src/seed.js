import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db.js';
import { assertEnv, env } from './config/env.js';
import { Booking } from './models/Booking.js';
import { Resource } from './models/Resource.js';
import { User } from './models/User.js';

const resources = [
  { name: 'GPU Workstation', location: 'AI Lab, Block A', description: 'For model training' },
  { name: '3D Printer', location: 'Maker Space', description: 'Bring your own STL file' },
  { name: 'Project Room 1', location: 'Library, 2nd floor', description: 'Seats six' },
];

assertEnv();
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) {
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in server/.env');
}

await connectDatabase(env.mongoUri);
await Promise.all([User.init(), Resource.init(), Booking.init()]); // build indexes

await User.updateOne(
  { email: ADMIN_EMAIL.toLowerCase() },
  { name: 'Lab Admin', role: 'admin', passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10) },
  { upsert: true },
);
for (const resource of resources) {
  await Resource.updateOne({ name: resource.name }, resource, { upsert: true });
}

console.log('Seeded admin and sample resources');
await mongoose.disconnect();
