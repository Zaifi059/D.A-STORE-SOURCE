import { upsertAdminUser } from './dockerAuth.js';

const email = process.env.ADMIN_EMAIL || 'admin@dastore.online';
const password = process.env.ADMIN_PASSWORD;

if (!password) {
  console.error('ADMIN_PASSWORD env required');
  process.exit(1);
}

const id = await upsertAdminUser({ email, password, fullName: 'D.A Store Admin' });
console.log(`Admin ready: ${email} (${id})`);