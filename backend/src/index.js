import express from 'express';
import cors from 'cors';
import { registerDockerAuthRoutes } from './dockerAuth.js';
import { registerDockerStorageRoutes } from './dockerStorage.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'da-store-api' });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'da-store-api' });
});

app.get('/api/auth/v1/health', (_req, res) => {
  res.json({ version: 'docker-local', name: 'da-store-api' });
});

registerDockerAuthRoutes(app);
registerDockerStorageRoutes(app);

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`DA STORE API listening on ${port}`);
});