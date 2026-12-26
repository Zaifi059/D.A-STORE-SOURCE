import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const { Client } = pg;

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET must be set (min 16 chars)');
  }
  return secret;
}

function accessTokenForUser(user) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      sub: user.id,
      role: 'authenticated',
      aud: 'authenticated',
      iss: 'supabase',
      email: user.email,
      iat: now,
      exp: now + 60 * 60 * 24,
    },
    jwtSecret(),
    { algorithm: 'HS256' }
  );
}

function refreshTokenForUser(user) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      sub: user.id,
      role: 'authenticated',
      aud: 'authenticated',
      iss: 'supabase',
      type: 'refresh',
      iat: now,
      exp: now + 60 * 60 * 24 * 30,
    },
    jwtSecret(),
    { algorithm: 'HS256' }
  );
}

function publicUser(row) {
  return {
    id: row.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: row.email,
    email_confirmed_at: row.email_confirmed_at ?? new Date().toISOString(),
    phone: '',
    confirmed_at: row.email_confirmed_at ?? new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: row.raw_user_meta_data ?? {},
    identities: [],
    created_at: row.created_at,
    updated_at: row.created_at,
  };
}

async function withClient(fn) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function findUserByEmail(email) {
  return withClient(async (client) => {
    const { rows } = await client.query(
      `select id, email, encrypted_password, raw_user_meta_data, created_at, email_confirmed_at
       from auth.users where lower(email) = lower($1) limit 1`,
      [email]
    );
    return rows[0] ?? null;
  });
}

export async function upsertAdminUser({ email, password, fullName = 'Store Admin' }) {
  const hash = await bcrypt.hash(password, 10);
  return withClient(async (client) => {
    await client.query('begin');
    try {
      const { rows: existing } = await client.query(
        'select id from auth.users where lower(email) = lower($1)',
        [email]
      );
      let id;
      if (existing.length) {
        id = existing[0].id;
        await client.query(
          `update auth.users set encrypted_password = $2, email_confirmed_at = coalesce(email_confirmed_at, now()),
            raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || $3::jsonb where id = $1`,
          [id, hash, JSON.stringify({ full_name: fullName })]
        );
      } else {
        const inserted = await client.query(
          `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
           values (gen_random_uuid(), $1, $2, now(), $3::jsonb) returning id`,
          [email, hash, JSON.stringify({ full_name: fullName })]
        );
        id = inserted.rows[0].id;
      }
      await client.query('alter table public.profiles disable trigger profiles_guard_role');
      await client.query(
        `insert into public.profiles (id, full_name, role) values ($1, $2, 'admin')
         on conflict (id) do update set role = 'admin', full_name = excluded.full_name`,
        [id, fullName]
      );
      await client.query('alter table public.profiles enable trigger profiles_guard_role');
      await client.query('commit');
      return id;
    } catch (e) {
      await client.query('rollback');
      throw e;
    }
  });
}

export function registerDockerAuthRoutes(app) {
  app.post('/api/auth/v1/token', async (req, res) => {
    try {
      const grantType = req.query.grant_type ?? req.body?.grant_type;
      if (grantType && grantType !== 'password') {
        return res.status(400).json({ error: 'unsupported_grant_type', error_description: grantType });
      }
      const email = req.body?.email;
      const password = req.body?.password;
      if (!email || !password) {
        return res.status(400).json({ error: 'invalid_request', error_description: 'email and password required' });
      }
      const user = await findUserByEmail(email);
      if (!user?.encrypted_password || !(await bcrypt.compare(password, user.encrypted_password))) {
        return res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid login credentials' });
      }
      const access_token = accessTokenForUser(user);
      const refresh_token = refreshTokenForUser(user);
      return res.json({
        access_token,
        refresh_token,
        token_type: 'bearer',
        expires_in: 86400,
        user: publicUser(user),
      });
    } catch (err) {
      console.error('auth token', err);
      return res.status(500).json({ error: 'server_error', error_description: 'Auth failed' });
    }
  });

  app.post('/api/auth/v1/signup', async (req, res) => {
    try {
      const { email, password, data } = req.body ?? {};
      if (!email || !password) {
        return res.status(400).json({ error: 'invalid_request', message: 'email and password required' });
      }
      const hash = await bcrypt.hash(password, 10);
      const row = await withClient(async (client) => {
        const { rows } = await client.query(
          `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
           values (gen_random_uuid(), $1, $2, now(), $3::jsonb)
           returning id, email, raw_user_meta_data, created_at, email_confirmed_at`,
          [email, hash, JSON.stringify(data ?? {})]
        );
        return rows[0];
      });
      const access_token = accessTokenForUser(row);
      return res.json({
        access_token,
        token_type: 'bearer',
        expires_in: 86400,
        refresh_token: refreshTokenForUser(row),
        user: publicUser(row),
      });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(400).json({ error: 'user_already_exists', message: 'User already registered' });
      }
      console.error('auth signup', err);
      return res.status(500).json({ error: 'server_error', message: err.message });
    }
  });

  // Supabase-js expects GoTrue-style user/session responses on refresh flows.
  app.get('/api/auth/v1/user', async (req, res) => {
    try {
      const header = req.headers.authorization ?? '';
      const token = header.replace(/^Bearer\s+/i, '');
      if (!token) {
        return res.status(401).json({ error: 'invalid_token', message: 'No authorization header' });
      }
      const payload = jwt.verify(token, jwtSecret());
      const user = await withClient(async (client) => {
        const { rows } = await client.query(
          'select id, email, raw_user_meta_data, created_at, email_confirmed_at from auth.users where id = $1',
          [payload.sub]
        );
        return rows[0];
      });
      if (!user) {
        return res.status(401).json({ error: 'invalid_token', message: 'User not found' });
      }
      return res.json(publicUser(user));
    } catch {
      return res.status(401).json({ error: 'invalid_token', message: 'Invalid JWT' });
    }
  });

  app.get('/api/auth/v1/session', async (req, res) => {
    const header = req.headers.authorization ?? '';
    const token = header.replace(/^Bearer\s+/i, '');
    if (!token) {
      return res.json({ data: { session: null }, error: null });
    }
    try {
      const payload = jwt.verify(token, jwtSecret());
      const user = await findUserByEmail(payload.email);
      if (!user) {
        return res.json({ data: { session: null }, error: null });
      }
      const access_token = accessTokenForUser(user);
      return res.json({
        data: {
          session: {
            access_token,
            refresh_token: refreshTokenForUser(user),
            token_type: 'bearer',
            expires_in: 86400,
            user: publicUser(user),
          },
        },
        error: null,
      });
    } catch {
      return res.json({ data: { session: null }, error: null });
    }
  });
}