import mongoose from 'mongoose';

export async function connectDatabase(uri) {
  mongoose.set('sanitizeFilter', true); // blocks query-operator injection
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}
