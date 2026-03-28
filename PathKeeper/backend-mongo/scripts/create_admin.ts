import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectMongo } from '../src/config/db';
import { User } from '../src/models/User';

async function main() {
  const email = String(process.env.ADMIN_EMAIL || 'admin@admin.com').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || 'admin123');
  const name = String(process.env.ADMIN_NAME || 'Admin').trim() || 'Admin';

  await connectMongo();

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.findOneAndUpdate(
    { email },
    { $set: { name, email, passwordHash, role: 'admin' } },
    { upsert: true, new: true }
  );

  // eslint-disable-next-line no-console
  console.log(`[seed] admin ready: ${user.email} (role=${user.role}, id=${user._id.toString()})`);
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[seed] failed', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
  });
