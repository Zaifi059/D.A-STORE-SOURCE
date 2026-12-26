# D.A STORE — Server deploy guide (English + Urdu)

Deploy on a **Linux VPS** with Docker. Do **not** commit `.env` or passwords to git.

---

## English

### 1. Install Docker on the server (Ubuntu/Debian example)

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

### 2. Copy the project to `/opt/da-store`

From your **local** machine (exclude `node_modules`, `.git`, optional report):

```bash
./pack-for-server.sh /tmp/da-store-deploy.tar.gz
scp /tmp/da-store-deploy.tar.gz root@YOUR_SERVER:/opt/
ssh root@YOUR_SERVER 'mkdir -p /opt/da-store && tar -xzf /opt/da-store-deploy.tar.gz -C /opt/da-store'
```

### 3. Configure `.env`

```bash
cd /opt/da-store
cp .env.docker.example .env
# Edit POSTGRES_PASSWORD, JWT_SECRET, VITE_* for your domain
nano .env
```

### 4. First start (once per server)

```bash
chmod +x setup-first-deploy.sh redeploy.sh docker/ssl/generate-self-signed.sh
./setup-first-deploy.sh
```

**Single command for first production start:** `./setup-first-deploy.sh`

### 5. Updates (after code changes)

```bash
./redeploy.sh
```

Never run `docker compose down -v` or `docker volume rm da_store_pgdata`.

### TLS (`dastore.online`)

**DNS:** **A record** `dastore.online` → server IP (`31.97.215.18`). This server uses **Certbot** like other vhosts (e.g. `certbot --nginx`); `certbot.timer` handles renewal.

**First issue (on server):**

```bash
apt-get install -y certbot python3-certbot-nginx   # if missing
certbot certonly --nginx -d dastore.online -d www.dastore.online \
  --non-interactive --agree-tos -m you@example.com
cp -fL /etc/letsencrypt/live/dastore.online/fullchain.pem /opt/da-store/docker/ssl/fullchain.pem
cp -fL /etc/letsencrypt/live/dastore.online/privkey.pem /opt/da-store/docker/ssl/privkey.pem
cd /opt/da-store && docker compose up -d --force-recreate frontend
```

Docker maps **host 5468 → container 443** with those files mounted at `/etc/nginx/ssl/`. Host nginx for `dastore.online` on **443** proxies to `https://127.0.0.1:5468/` (same LE cert).

**Renewal (do not delete `/etc/letsencrypt`):**

- System: `certbot renew` via **`certbot.timer`** (`systemctl status certbot.timer`).
- Deploy hook (copy into Docker + restart frontend only — **never** remove `da_store_pgdata`):

```bash
# /etc/letsencrypt/renewal-hooks/deploy/da-store-docker.sh
cp -fL /etc/letsencrypt/live/dastore.online/fullchain.pem /opt/da-store/docker/ssl/
cp -fL /etc/letsencrypt/live/dastore.online/privkey.pem /opt/da-store/docker/ssl/
cd /opt/da-store && docker compose restart frontend
```

**`redeploy.sh` / `redeploy.ps1` do not delete** `/etc/letsencrypt` or files in `docker/ssl/`.

**HTTPS URLs:** `https://dastore.online` (host nginx) and **`https://dastore.online:5468`** (panel app port, valid public CA when DNS points here). IP-only HTTPS will not match the cert name.

### Required folder layout on the server

```
/opt/da-store/
├── .env                          # secrets (not in git)
├── .env.docker.example
├── Dockerfile
├── docker-compose.yml
├── setup-first-deploy.sh
├── setup-first-deploy.ps1
├── redeploy.sh
├── redeploy.ps1
├── pack-for-server.sh
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/                      # index.js, migrate.js
├── docker/
│   ├── nginx/nginx.conf
│   ├── nginx/conf.d/default.conf
│   ├── postgres/init/            # 00_readme.sql, 01_docker_auth_storage_shim.sql
│   └── ssl/                      # fullchain.pem + privkey.pem (Let's Encrypt) or self-signed
├── supabase/migrations/          # SQL applied by backend migrate
├── src/                          # Vite frontend source
├── public/
├── package.json
└── package-lock.json
```

### URLs

- **App URL:** host **5468** → container **HTTPS :443** (Let's Encrypt in `docker/ssl/`). Use **`https://dastore.online:5468`**; standard **`https://dastore.online`** goes through host nginx to the same backend.
- Set `HTTPS_PORT=5468` in `.env`. API and PostgreSQL stay on the internal Docker network only.
- Docker deploy uses `VITE_USE_LOCAL_POSTGRES=true` and `VITE_API_URL=/api` — no cloud Supabase URLs in `.env`.

---

## اردو

### 1. سرور پر Docker انسٹال کریں (Ubuntu مثال)

اوپر والے `apt-get` اور Docker official repo والے commands چلائیں۔

### 2. پروجیکٹ `/opt/da-store` پر کاپی کریں

`pack-for-server.sh` سے zip/tar بنائیں، سرور پر `scp` کریں، `/opt/da-store` میں extract کریں۔ **`node_modules` اور `.git` نہ بھیجیں۔**

### 3. `.env` بنائیں

`.env.docker.example` سے `.env` بنائیں؛ `POSTGRES_PASSWORD` اور `JWT_SECRET` مضبوط رکھیں۔

### 4. پہلی بار چلائیں (صرف ایک دفعہ)

```bash
./setup-first-deploy.sh
```

### 5. اپڈیٹ کے لیے

```bash
./redeploy.sh
```

**ڈیٹا بیس والیوم `da_store_pgdata` کو کبھی نہ حذف کریں.**

---

*Credentials belong only in `.env` on the server — never in this file.*