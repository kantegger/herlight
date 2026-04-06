# v0.1.0 — Initial Open Source Release

**HerLight / 她灯** is an open-source system for real-time mutual aid and safety coordination. This is a **reference implementation**, not a production-ready service.

## What This Release Is

A deployable backend + admin panel that implements three layers of mutual aid:

| Layer | Scenario | Status |
|-------|----------|--------|
| Material Aid | Supply sharing (sanitary pads, medicine, power banks) | Complete |
| Companion | Walking companion, station pickup, safe escort | Complete |
| SOS Emergency | One-tap alert with location tracking, contact notification, broadcast | Complete (disabled by default) |

All three layers share a unified `HelpRequest` lifecycle, encrypted evidence system, and real-time location infrastructure.

## What This Release Is NOT

- **Not production-ready out of the box.** Only mock/local providers are included. You must implement real SMS, push notification, identity verification, and storage providers before any user-facing deployment.
- **Not a mobile app.** The mobile directory is scaffolded but not implemented. This release is API-first — build any frontend against it.
- **Not end-to-end deployment-verified.** Docker Compose configuration has been audited for consistency but not tested on a clean machine. Please report issues.

## Highlights

**Provider Architecture** — 6 pluggable interfaces (SMS, Storage, Push, Identity, Escalation, Map) with lazy loading and env-driven selection. Selecting an unimplemented provider crashes immediately — this is intentional, forcing operators to implement before going live.

**Evidence Encryption** — AES-256-GCM encrypted evidence storage with SHA-256 integrity verification. Configurable retention per scenario (7/30/180 days) with automatic cleanup. All evidence creation goes through a unified `EvidenceService` — no module bypasses encryption.

**Security Enforcement** — Object-level authorization on SOS endpoints, user ban with dual-path enforcement (login block + JWT rejection), SOS broadcast that sends no coordinates or requestId to nearby users, location update restricted to requester only.

**Testability** — `buildApp()` factory enables `app.inject()` integration testing. 34 automated tests cover crypto, config, auth/ban enforcement, evidence encryption consistency, SOS authorization, and API-level route behavior.

**Admin Panel** — Dashboard, user management (with real ban enforcement), request detail with timeline and evidence, complaint workflow, audit log, community code management.

## Quick Start

```bash
cp .env.example .env
# Edit .env: change JWT_SECRET (minimum 16 chars)
docker compose up -d

# API: http://localhost:4000/health
# Admin: http://localhost:3000 (login: 13800000000 / admin123)
# MinIO: http://localhost:9001 (herlight / herlight123)
```

## Known Limitations

- Mobile app not included (API-first)
- Only mock/local providers shipped — production providers must be implemented
- SOS auto-dial pipeline exists but requires native app for end-to-end
- Uses `prisma db push` (not migrations) — operators may want `prisma migrate` for production
- Single-server deployment only — operators set up their own clustering for HA
- No rate limiting — add before public deployment
- No i18n — admin panel English only, API messages mix Chinese/English
- Docker Compose end-to-end not tested on clean machine

## Production Deployment Warnings

1. Change ALL default secrets: `JWT_SECRET`, `EVIDENCE_ENCRYPTION_KEY`, database passwords, MinIO credentials
2. Implement real providers (SMS, Push at minimum) — mock providers log to console
3. SOS is disabled by default — enable only after legal review for your jurisdiction
4. Read [DISCLAIMER.md](DISCLAIMER.md) — this is software, not a safety service
5. Review [SECURITY.md](SECURITY.md) — implement dual-authorization for evidence decryption

## Documentation

- [README.md](README.md) — Overview and quick start
- [DEPLOYMENT.md](DEPLOYMENT.md) — Production deployment guide
- [ARCHITECTURE.md](ARCHITECTURE.md) — System design and module boundaries
- [SECURITY.md](SECURITY.md) — Security model and audit recommendations
- [docs/provider-guide.md](docs/provider-guide.md) — How to implement production providers
- [CONTRIBUTING.md](CONTRIBUTING.md) — How to contribute
- [DISCLAIMER.md](DISCLAIMER.md) — Legal boundaries and responsibility
