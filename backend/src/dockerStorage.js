import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET must be set (min 16 chars)');
  }
  return secret;
}

function uploadRoot() {
  return process.env.UPLOAD_DIR || '/data/uploads';
}

function requireAuth(req, res) {
  const header = req.headers.authorization ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  if (!token) {
    res.status(401).json({
      statusCode: '401',
      error: 'Unauthorized',
      message: 'Missing authorization header',
    });
    return null;
  }
  try {
    const payload = jwt.verify(token, jwtSecret());
    if (!payload?.sub) {
      res.status(401).json({ statusCode: '401', error: 'Unauthorized', message: 'Invalid token' });
      return null;
    }
    return payload;
  } catch {
    res.status(401).json({ statusCode: '401', error: 'Unauthorized', message: 'Invalid JWT' });
    return null;
  }
}

/** Supabase-style object path: bucket/rest/of/key */
function parseObjectPath(reqPath) {
  const m = reqPath.match(/^\/api\/storage\/v1\/object\/([^/]+)\/(.+)$/);
  if (!m) return null;
  const bucket = decodeURIComponent(m[1]);
  const objectPath = decodeURIComponent(m[2]);
  if (!bucket || !objectPath || objectPath.includes('..')) return null;
  return { bucket, objectPath };
}

function diskPath(bucket, objectPath) {
  const root = path.resolve(uploadRoot());
  const full = path.resolve(root, bucket, objectPath);
  if (!full.startsWith(path.resolve(root, bucket))) {
    throw new Error('Invalid path');
  }
  return full;
}

function ensureParent(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

export function registerDockerStorageRoutes(app) {
  const rawUpload = expressRaw();

  app.post(/^\/api\/storage\/v1\/object\/(.+)$/, rawUpload, (req, res) => {
    if (!requireAuth(req, res)) return;
    const parsed = parseObjectPath(req.path);
    if (!parsed) {
      return res.status(400).json({ statusCode: '400', error: 'Bad Request', message: 'Invalid object path' });
    }
    try {
      const target = diskPath(parsed.bucket, parsed.objectPath);
      ensureParent(target);
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return res.status(400).json({ statusCode: '400', error: 'Bad Request', message: 'Empty body' });
      }
      const upsert = String(req.headers['x-upsert'] ?? '').toLowerCase() === 'true';
      if (!upsert && fs.existsSync(target)) {
        return res.status(409).json({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      }
      fs.writeFileSync(target, body);
      const key = `${parsed.bucket}/${parsed.objectPath}`;
      return res.status(200).json({ Key: key, Id: key });
    } catch (err) {
      console.error('storage upload', err);
      return res.status(500).json({ statusCode: '500', error: 'Internal', message: err.message });
    }
  });

  app.delete(/^\/api\/storage\/v1\/object\/(.+)$/, (req, res) => {
    if (!requireAuth(req, res)) return;
    const parsed = parseObjectPath(req.path);
    if (!parsed) {
      return res.status(400).json({ statusCode: '400', error: 'Bad Request', message: 'Invalid object path' });
    }
    try {
      const target = diskPath(parsed.bucket, parsed.objectPath);
      if (fs.existsSync(target)) fs.unlinkSync(target);
      return res.status(200).json({ message: 'Successfully deleted' });
    } catch (err) {
      console.error('storage delete', err);
      return res.status(500).json({ statusCode: '500', error: 'Internal', message: err.message });
    }
  });

  app.get('/api/storage/v1/bucket', (_req, res) => {
    res.json([
      { id: 'product-images', name: 'product-images', public: true },
    ]);
  });
}

function expressRaw() {
  const limit = 6 * 1024 * 1024;
  return (req, res, next) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        res.status(413).json({ statusCode: '413', error: 'Payload too large' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      req.body = Buffer.concat(chunks);
      next();
    });
    req.on('error', next);
  };
}