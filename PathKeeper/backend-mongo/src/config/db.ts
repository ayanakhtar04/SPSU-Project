import mongoose from 'mongoose';
import { CONFIG } from './env';

export async function connectMongo() {
  const uri = CONFIG.MONGO_URI;
  const redacted = uri.replace(/^(mongodb(?:\+srv)?:\/\/)([^@]+)@/i, '$1<redacted>@');

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    });
    console.log(`[mongo] connected: ${redacted}`);
    return mongoose.connection;
  } catch (err: any) {
    const msg = String(err?.message || err);
    console.error(`[mongo] failed to connect: ${redacted}`);
    if (/whitelist|ip/i.test(msg) && /atlas/i.test(msg)) {
      console.error('[mongo] Atlas IP whitelist likely blocking this machine. In Atlas: Security → Network Access → Add IP Address (or temporarily allow 0.0.0.0/0).');
    }
    throw err;
  }
}
