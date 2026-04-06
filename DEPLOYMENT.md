# Deployment Guide / 部署指南

## Quick Start (Development)

```bash
# 1. Clone and configure
cp .env.example .env
# Edit .env: change JWT_SECRET at minimum

# 2. Start infrastructure
docker compose up postgres redis minio -d

# 3. Install dependencies and setup database
cd server
pnpm install
pnpm db:push
pnpm db:seed
cd ..

# 4. Start dev server
pnpm server:dev
# Server at http://localhost:4000
# Health check: http://localhost:4000/health
```

## Production Deployment

### Prerequisites

- [ ] Legal review completed for your jurisdiction
- [ ] Real SMS provider configured (not mock)
- [ ] Real push notification provider configured (not mock)
- [ ] Identity verification provider configured (if using companion/SOS layers)
- [ ] Strong secrets generated for JWT_SECRET, EVIDENCE_ENCRYPTION_KEY, database passwords
- [ ] SSL/TLS certificates ready
- [ ] Backup strategy for PostgreSQL and MinIO

### Docker Compose (Single Server)

Suitable for small deployments (< 1000 users).

```bash
# 1. Configure production environment
cp .env.example .env
# Edit ALL values — especially:
#   JWT_SECRET (generate: openssl rand -base64 48)
#   EVIDENCE_ENCRYPTION_KEY (generate: openssl rand -base64 32)
#   Database passwords
#   SMS_PROVIDER, PUSH_PROVIDER, etc.

# 2. Start
docker compose -f docker-compose.yml up -d

# 3. Verify
curl http://localhost:4000/health
```

### Environment Variables Reference

See `.env.example` for the complete list. Key production settings:

| Variable | Required | Description |
|----------|----------|-------------|
| `JWT_SECRET` | Yes | Minimum 32 characters, random |
| `EVIDENCE_ENCRYPTION_KEY` | Yes | Base64-encoded 32-byte key |
| `SMS_PROVIDER` | Yes | Must not be `mock` in production |
| `PUSH_PROVIDER` | Yes | Must not be `mock` in production |
| `FEATURE_SOS` | No | Default `false`, enable only after legal review |
| `NODE_ENV` | Yes | Set to `production` |

### Implementing Providers

**v0.1.0 only includes mock/local providers.** Production providers (Twilio, Firebase, Aliyun, etc.) are NOT included — you must implement them yourself.

> Selecting an unimplemented provider (e.g. `SMS_PROVIDER=twilio`) will crash the application on first use. This is by design.

To implement a provider:
1. Read `docs/provider-guide.md` — includes full Twilio SMS, Aliyun OSS, and Firebase Push examples
2. Create your implementation file in `server/src/providers/<type>/`
3. Register it in `server/src/providers/index.ts`
4. Set the provider type in `.env`

```env
# Example: after implementing TwilioSmsProvider
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=your_sid
TWILIO_AUTH_TOKEN=your_token
TWILIO_FROM_NUMBER=+1234567890
```

### Reference vs Production

| Component | Reference (Demo) | Production Requirement |
|-----------|-----------------|----------------------|
| SMS | Console log | Real SMS gateway |
| Push | Console log | Firebase / JPush / etc. |
| Storage | Local MinIO | MinIO cluster / S3 / OSS |
| Identity | Always passes | Real KYC service |
| Escalation | Console log | Emergency service integration |
| Database | Single PostgreSQL | PostgreSQL with replication |
| Redis | Single instance | Redis Sentinel / Cluster |

### Monitoring

The server exposes:
- `GET /health` — Basic health check with feature flag status
- `GET /api/features` — Current feature flag values
- Application logs via pino (structured JSON in production)

Recommended monitoring stack (not included):
- Prometheus + Grafana for metrics
- ELK/Loki for log aggregation
- Uptime monitoring for `/health` endpoint

### Backup

Critical data to back up:
1. **PostgreSQL database** — All user data, requests, evidence metadata
2. **MinIO/Object storage** — Audio recordings, evidence files
3. **`.env` file** — Configuration and encryption keys

⚠️ If `EVIDENCE_ENCRYPTION_KEY` is lost, encrypted evidence cannot be recovered.
