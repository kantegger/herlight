# Security Design / 安全设计

## Transport Security

- All API communication over HTTPS (TLS 1.2+)
- WebSocket connections over WSS
- No plaintext HTTP endpoints in production

## Authentication

- Phone number + SMS verification code (no password by default)
- JWT tokens with configurable expiry (`JWT_EXPIRES_IN`)
- Token verification on all protected endpoints and Socket.IO connections

## Evidence Encryption

- Evidence data encrypted at rest using AES-256-GCM
- Encryption key stored in environment variable (`EVIDENCE_ENCRYPTION_KEY`)
- SHA-256 hash computed before encryption for integrity verification
- Each evidence record includes hash for tamper detection

### Decryption Access

- Only admin-role users can access evidence decryption endpoints
- All decryption actions logged in `AuditLog` table
- **Production recommendation**: Implement dual-authorization (two admins required) — the framework provides the audit trail, operators implement the authorization flow

## Location Privacy

| State | What's Visible |
|-------|---------------|
| Before accepting request | Approximate direction and distance only |
| During active session | Real-time position (within request room only) |
| After session ends | No location access; data in encrypted evidence only |
| Evidence review | Decrypted by admin only; logged in audit trail |

- User location in `User` table is the last known position (for matching)
- Real-time location is transmitted via Socket.IO rooms (not persisted in memory after session)
- Evidence location tracks are encrypted and subject to retention policy

## Data Retention

| Scenario | Default Retention | Configurable |
|----------|-------------------|--------------|
| Material Aid | 7 days | `RETENTION_MATERIAL_DAYS` |
| Companion | 30 days | `RETENTION_COMPANION_DAYS` |
| SOS | 180 days | `RETENTION_SOS_DAYS` |

After retention period:
- Evidence records marked for deletion
- Background job purges expired records and associated files from object storage
- Deletion is logged in audit trail

Users may request early deletion of their evidence (except records involved in active complaints).

## Audit Trail

All sensitive operations are logged:
- Evidence decryption attempts
- User bans/unbans
- Complaint resolution
- Admin actions

Audit log is append-only and includes: actor ID, action, target, metadata, IP address, timestamp.

## Reporting Vulnerabilities

If you discover a security vulnerability, please report it responsibly:
- Do NOT open a public issue
- Email the maintainers directly (add contact information here)
- Include steps to reproduce and potential impact
