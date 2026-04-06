# Architecture / 系统架构

## Overview

```
┌──────────────────────────────────────────────────────────────┐
│                        Mobile App                             │
│                   React Native (Expo)                         │
│  ┌──────────┐  ┌──────────┐  ┌──────┐  ┌────────────────┐   │
│  │ Material  │  │Companion │  │ SOS  │  │    Map View     │   │
│  │  Help UI  │  │   UI     │  │  UI  │  │  (MapLibre)    │   │
│  └──────────┘  └──────────┘  └──────┘  └────────────────┘   │
└──────────────────────┬───────────────────────────────────────┘
                       │ HTTPS + WebSocket
┌──────────────────────┴───────────────────────────────────────┐
│                      API Server                               │
│                 Fastify + Socket.IO                           │
│                                                               │
│  ┌─────────┐  ┌───────────────────────────────────────────┐  │
│  │  Auth    │  │          Business Modules                  │  │
│  │  (JWT)   │  │  ┌──────────┐ ┌──────────┐ ┌──────────┐  │  │
│  └─────────┘  │  │ Material │ │Companion │ │   SOS    │  │  │
│               │  └──────────┘ └──────────┘ └──────────┘  │  │
│  ┌─────────┐  │  ┌──────────┐ ┌──────────┐ ┌──────────┐  │  │
│  │ Feature │  │  │ Matching │ │ Evidence │ │ Timeline │  │  │
│  │  Flags  │  │  └──────────┘ └──────────┘ └──────────┘  │  │
│  └─────────┘  └───────────────────────────────────────────┘  │
│                                                               │
│  ┌─────────────────── Provider Layer ───────────────────────┐ │
│  │  SMS │ Storage │ Push │ Identity │ Map │ Escalation      │ │
│  └──────┴─────────┴──────┴──────────┴─────┴─────────────────┘ │
└──────────────────────┬───────────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        │              │              │
┌───────┴──────┐ ┌─────┴─────┐ ┌─────┴─────┐
│  PostgreSQL  │ │   Redis   │ │   MinIO   │
│  + PostGIS   │ │           │ │ (S3-compat)│
└──────────────┘ └───────────┘ └───────────┘
```

## Module Boundaries

### Auth Module
- Phone + SMS verification code login
- JWT token generation and validation
- No password-based login by default (operators can extend)

### Help Request Module
Unified event model for all three layers. Each request follows the same lifecycle:

```
PENDING → ACCEPTED → IN_PROGRESS → COMPLETED
                                  → CANCELLED
         → EXPIRED
```

Layer-specific behavior is handled by sub-modules (material, companion, sos), but they share the same database model and timeline system.

### Matching Module
Responsible for finding nearby helpers. Uses PostGIS `ST_DWithin` for efficient geo queries. Matching criteria:
- Distance (configurable per layer)
- Community membership (same community preferred)
- Verification level (higher levels prioritized for companion/SOS)
- Trust score (luminance value as weight)

### Evidence Module
Records safety evidence per request. Evidence types:
- **Location snapshot**: Single point capture (material aid)
- **Location track**: Continuous trail (companion, SOS)
- **Audio recording**: Streamed audio files (companion, SOS)
- **Screenshot**: Periodic captures (SOS only)

All evidence is encrypted at rest (AES-256-GCM) with configurable retention periods.

### Timeline Module
Append-only event log for every request. Every state change, notification, and action is recorded. Used for dispute resolution and auditing.

### Provider Layer
All external service integrations are abstracted behind interfaces. See `server/src/providers/interfaces/` for contracts.

## Data Flow: Material Help Request

```
1. Requester POST /help/material
   └→ Create HelpRequest (status=PENDING)
   └→ Record TimelineEvent (REQUEST_CREATED)
   └→ PostGIS query: find helpers within radius
   └→ Push notification to nearby helpers (via PushProvider)
   └→ Socket.IO emit to geo:nearby room

2. Helper POST /help/material/:id/accept
   └→ Update HelpRequest (status=ACCEPTED)
   └→ Create EvidenceRecord (location snapshots for both)
   └→ Record TimelineEvent (HELPER_ACCEPTED)
   └→ Push notification to requester

3. Both POST /help/material/:id/complete
   └→ Track confirmations in Redis (need 2)
   └→ When both confirmed: status=COMPLETED
   └→ Update helper's luminance score (+10)
   └→ Record TimelineEvent (REQUEST_COMPLETED)
```

## Real-time Communication

Socket.IO handles:
- **Location updates**: Helpers broadcast their position for geo-matching
- **Request notifications**: New requests pushed to nearby helpers
- **Session location sharing**: During companion/SOS, participants share live positions
- **SOS broadcasts**: Emergency alerts to all users within radius

Authentication: Socket.IO middleware verifies JWT from `socket.handshake.auth.token`.

## Database Schema

See `server/prisma/schema.prisma` for the complete schema. Key models:

- `User`: Identity, role, verification level, trust score, location
- `HelpRequest`: Unified request model for all three layers
- `EvidenceRecord`: Encrypted evidence with retention policy
- `TimelineEvent`: Append-only event log
- `AuditLog`: Admin action audit trail
- `Complaint`: Dispute handling
- `CommunityCode`: Invite-based community management

## Security Model

- **Transport**: HTTPS/WSS only
- **Authentication**: JWT with configurable expiry
- **Evidence encryption**: AES-256-GCM, key in environment variable
- **Evidence decryption**: Requires admin role (dual authorization recommended in production)
- **Location privacy**: Approximate direction/distance shown to non-participants; exact coordinates only visible after accepting request
- **Audit trail**: All admin actions logged
- **Data retention**: Configurable per evidence type, automatic cleanup
