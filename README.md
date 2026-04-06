# HerLight / 她灯

> **v0.1.0 — Reference Implementation.** This release includes only mock/local providers. It is NOT production-ready out of the box. Operators must implement real SMS, push, identity, and storage providers before any user-facing deployment. See [docs/provider-guide.md](docs/provider-guide.md).

Open-source real-time mutual aid safety platform. Provides location-based help request matching, companion coordination, and emergency SOS capabilities — all with built-in evidence recording and privacy protection.

**This is software, not a service.** HerLight provides the code and architecture for operators (universities, NGOs, companies, communities) to deploy and run their own mutual aid platforms. See [DISCLAIMER.md](DISCLAIMER.md).

## Features

| Layer | Scenario | Description | Risk Level |
|-------|----------|-------------|------------|
| 1 | Material Aid | Request/provide supplies (sanitary pads, medicine, power banks) | Low |
| 2 | Companion | Walking companion, station pickup, safe escort | Medium |
| 3 | SOS Emergency | One-tap emergency alert with recording, location tracking, broadcast | High |

All layers include configurable evidence recording (location snapshots, audio, timeline) with encryption and retention policies.

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌──────────────┐
│  Mobile App │────▶│  API Server │────▶│  PostgreSQL   │
│ React Native│     │   Fastify   │     │  + PostGIS    │
└─────────────┘     │  Socket.IO  │     └──────────────┘
                    └──────┬──────┘            │
┌─────────────┐           │            ┌──────────────┐
│ Admin Panel │───────────┘            │    Redis      │
│   React     │                        └──────────────┘
└─────────────┘                               │
                                       ┌──────────────┐
                                       │    MinIO      │
                                       │ (S3-compat)  │
                                       └──────────────┘
```

**Provider Pattern**: All external services (SMS, push notifications, identity verification, map, emergency escalation, object storage) are abstracted behind interfaces. Swap providers by changing `.env` — no code changes needed.

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js >= 20 & pnpm >= 9

### Run with Docker Compose

```bash
# Clone and configure
cp .env.example .env
# Edit .env — at minimum change JWT_SECRET

# Start all services
docker compose up -d

# The API server will be at http://localhost:4000
# MinIO console at http://localhost:9001 (herlight/herlight123)
# Admin panel at http://localhost:3000
```

### Local Development

```bash
# Install dependencies
pnpm install

# Start infrastructure
docker compose up postgres redis minio -d

# Run database migrations
cd server && pnpm db:push && pnpm db:seed && cd ..

# Start dev server
pnpm server:dev
```

## Configuration

All configuration is done through environment variables. See [.env.example](.env.example) for the full list.

### Feature Flags

Enable/disable entire modules:

```env
FEATURE_MATERIAL_HELP=true    # Layer 1: Material aid
FEATURE_COMPANION=true        # Layer 2: Companion
FEATURE_SOS=false             # Layer 3: SOS (disabled by default — requires legal review)
```

### Providers

All external services use a provider abstraction. **Only `mock` / `minio` / `maplibre` are included** — production providers (Twilio, Firebase, Aliyun, etc.) must be implemented by the operator. See [docs/provider-guide.md](docs/provider-guide.md) for step-by-step implementation examples.

```env
SMS_PROVIDER=mock             # mock (included) — implement your own for production
STORAGE_PROVIDER=minio        # minio (included) — implement s3/aliyun-oss for production
PUSH_PROVIDER=mock            # mock (included) — implement firebase/jpush for production
IDENTITY_PROVIDER=mock        # mock (included) — implement your KYC provider
ESCALATION_PROVIDER=mock      # mock (included) — implement for real emergency services
MAP_PROVIDER=maplibre         # maplibre (included) — implement amap/tencent/google for production
```

> **Warning:** Selecting an unimplemented provider (e.g. `SMS_PROVIDER=twilio`) will crash on first use. This is intentional — it forces operators to implement the provider before going live.

## Project Structure

```
herlight/
├── server/                 # Backend API (Fastify + TypeScript)
│   ├── src/
│   │   ├── config/         # Environment & feature flags
│   │   ├── modules/        # Business logic modules
│   │   │   ├── auth/       # Phone + SMS code authentication
│   │   │   ├── user/       # Profile, contacts, community
│   │   │   ├── help-request/
│   │   │   │   ├── material/   # Layer 1
│   │   │   │   ├── companion/  # Layer 2
│   │   │   │   └── sos/        # Layer 3
│   │   │   ├── evidence/   # Evidence recording & encryption
│   │   │   └── admin/      # Admin management routes
│   │   ├── providers/      # Pluggable external services
│   │   │   ├── interfaces/ # Provider contracts
│   │   │   └── */          # Reference implementations
│   │   └── realtime/       # Socket.IO for live features
│   └── prisma/             # Database schema & migrations
├── mobile/                 # React Native (Expo) app
├── admin/                  # Web admin panel (React)
├── docker-compose.yml      # One-command deployment
└── docs/                   # Operator documentation
```

## For Operators

Before deploying to production:

1. **Replace all mock providers** with real implementations
2. **Conduct legal review** for your jurisdiction (see [DISCLAIMER.md](DISCLAIMER.md))
3. **Change all default secrets** (JWT_SECRET, EVIDENCE_ENCRYPTION_KEY, database passwords)
4. **Review feature flags** — SOS features are disabled by default for a reason
5. **Set up monitoring** and backup for your database and object storage

See [DEPLOYMENT.md](DEPLOYMENT.md) for detailed production deployment guide.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
