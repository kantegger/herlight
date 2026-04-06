# Changelog

## v0.1.0 — Initial Open Source Release

### What's Included

**Three-Layer Help Request System**
- Material Aid (Layer 1) — full flow: publish → match → accept → evidence → complete
- Companion (Layer 2) — full flow: publish → match → accept → start session → location sharing → arrival confirmation → timeout chain
- SOS Emergency (Layer 3) — event pipeline: trigger → location tracking → contact notification → broadcast → optional auto-dial
- Unified `HelpRequest` model with shared lifecycle, timeline, and evidence system
- Feature flags: each layer independently enabled/disabled via `.env`

**Provider Architecture**
- 6 pluggable provider interfaces: SMS, Storage, Push, Identity, Escalation, Map
- Reference implementations for each (mock/local)
- Provider registry with lazy loading and env-driven selection
- Complete provider implementation guide with Twilio SMS, Aliyun OSS, Firebase Push examples

**Evidence & Safety**
- AES-256-GCM encrypted evidence storage
- SHA-256 integrity verification
- Configurable retention per scenario (7/30/180 days)
- Automatic retention cleanup job (skips records with active complaints)
- Append-only timeline for every request
- Full audit log for admin actions

**Admin Panel**
- Dashboard with stats (users, requests, complaints)
- User management (search, view, role change, ban)
- Request detail view with timeline and evidence records
- Complaint workflow (review → resolve/dismiss, auto-penalize)
- Audit log viewer
- Community code management (create, activate/deactivate)
- Password-based admin login

**Security & Testing**
- Object-level authorization on SOS detail and location endpoints
- User ban enforcement: blocks login + rejects existing JWT on every request
- SOS broadcast sends no coordinates or requestId to nearby users
- SOS location update restricted to requester only (prevents evidence pollution)
- 34 automated tests: crypto, config, auth/ban enforcement, evidence encryption consistency, SOS authorization, API integration (route-level with `app.inject()`)
- `buildApp()` factory for testable Fastify instances

**Infrastructure**
- Docker Compose one-command deployment (PostgreSQL+PostGIS, Redis, MinIO)
- Comprehensive `.env.example` with all configuration options
- Auto schema push and seed on first startup
- Health check endpoint with feature flag status

### Minimum Startup

```bash
cp .env.example .env
# Edit .env: set JWT_SECRET to a random string (minimum 16 chars)
docker compose up -d
# API: http://localhost:4000/health
# Admin: http://localhost:3000 (login: 13800000000 / admin123)
# MinIO: http://localhost:9001 (herlight / herlight123)
```

### Feature Flags Matrix

| Flag | Default | Effect |
|------|---------|--------|
| `FEATURE_MATERIAL_HELP` | `true` | Enables material aid endpoints |
| `FEATURE_COMPANION` | `true` | Enables companion endpoints (requires verified users) |
| `FEATURE_SOS` | `false` | Enables SOS endpoints (⚠️ requires legal review) |
| `FEATURE_SOS_AUTO_CALL` | `false` | Auto-dial emergency number after 30s |
| `FEATURE_SOS_AUDIO_RECORDING` | `false` | Enable audio evidence recording |
| `FEATURE_SOS_SCREENSHOT` | `false` | Enable periodic screenshot evidence |

### Included Providers

Only mock/local providers are shipped. Production providers must be implemented by operators.

```env
SMS_PROVIDER=mock             # Only mock included
STORAGE_PROVIDER=minio        # Only minio included
PUSH_PROVIDER=mock            # Only mock included
IDENTITY_PROVIDER=mock        # Only mock included (always passes)
ESCALATION_PROVIDER=mock      # Only mock included (logs only)
MAP_PROVIDER=maplibre         # Only maplibre included (Haversine only)
```

Selecting an unimplemented provider will crash on first use — this is intentional.
See [docs/provider-guide.md](docs/provider-guide.md) for implementation examples (Twilio SMS, Aliyun OSS, Firebase Push).

### Known Limitations

- **Mobile app not included in v0.1.0** — React Native app is scaffolded but not implemented. API-first: use any frontend.
- **Mock providers are NOT for production** — they log to console. Replace before any user-facing deployment.
- **SOS auto-dial not implemented end-to-end** — the event pipeline and provider interface exist, but actual phone dialing requires native app + operator authorization.
- **No migrations** — uses `prisma db push` (fine for new deployments; operators may want to switch to `prisma migrate` for production schema changes).
- **Single-server deployment** — Docker Compose targets a single machine. For HA, operators need to set up their own clustering.
- **No rate limiting** — basic rate limiting should be added before public deployment.
- **No i18n** — admin panel is English; API messages mix Chinese and English.

### Production Deployment Warnings

1. **Change ALL default secrets**: `JWT_SECRET`, `EVIDENCE_ENCRYPTION_KEY`, database passwords, MinIO credentials
2. **Do not use mock providers in production** — especially SMS and Push
3. **SOS features disabled by default** — enable only after legal review for your jurisdiction
4. **Read [DISCLAIMER.md](DISCLAIMER.md)** — this is software, not a safety service
5. **Review [SECURITY.md](SECURITY.md)** — implement dual-authorization for evidence decryption in production
