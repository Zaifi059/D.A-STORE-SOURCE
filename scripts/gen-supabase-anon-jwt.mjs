#!/usr/bin/env node
/** Print Supabase-compatible anon JWT for PostgREST (HS256, role=anon). */
import crypto from 'crypto';

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 16) {
  console.error('JWT_SECRET must be set (min 16 chars)');
  process.exit(1);
}

const b64url = (buf) =>
  Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
const now = Math.floor(Date.now() / 1000);
const payload = b64url(
  JSON.stringify({
    role: 'anon',
    iss: 'supabase',
    iat: now,
    exp: now + 60 * 60 * 24 * 365 * 10,
  })
);
const sig = b64url(crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest());
process.stdout.write(`${header}.${payload}.${sig}`);