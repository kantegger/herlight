# Product Scope / 产品范围

## What This System Supports

HerLight provides the technical foundation for **location-based mutual aid platforms**. The reference implementation demonstrates three scenario layers:

### Layer 1: Material Aid (物资应急)
**Risk: Low | Recommended for MVP**

Users can request nearby supplies (sanitary pads, tissues, medicine, power banks). Helpers within configurable radius receive real-time notifications and can accept requests.

Reference flow:
1. Requester selects supply type → auto-attaches location
2. System pushes to helpers within 500m (configurable via `MATCH_MATERIAL_RADIUS`)
3. Helper accepts → both see approximate direction/distance
4. Both confirm delivery → record closes, helper earns trust score

### Layer 2: Companion (人身陪伴)
**Risk: Medium | Enable after community established**

Users can request walking companions for scenarios like late-night walks, station pickups, etc. Includes bi-directional location sharing during the session.

Reference flow:
1. Requester specifies origin, destination, time, scenario
2. System matches verified users, preferring same community
3. Both share real-time location during companion session
4. Requester confirms safe arrival → session closes
5. Timeout without confirmation → reminder chain → notify emergency contacts

### Layer 3: SOS Emergency (紧急求助)
**Risk: High | Requires legal review before enabling**

One-tap emergency alert with location tracking, audio recording, emergency contact notification, and nearby user broadcast.

⚠️ **This layer is disabled by default** (`FEATURE_SOS=false`). Operators must:
- Review local regulations on automated emergency calls
- Implement real SMS/push providers (mock providers are insufficient)
- Consider liability implications
- Register with local emergency services if auto-dial is enabled

## What This Is NOT

- **Not a public service**: This is deployable software, not a running platform
- **Not a social network**: No feeds, messaging, or community features
- **Not a replacement for 110/911**: Emergency services should always be the first response
- **Not production-ready out of the box**: Mock providers must be replaced; legal review required

## Recommended Deployment Strategy

| Phase | Scope | Features |
|-------|-------|----------|
| Pilot | Single campus/community, 50-200 users | Layer 1 only |
| Expand | Multi-community, verified users | Layer 1 + Layer 2 |
| Full | After legal review and real provider integration | All layers |

## Operational Recommendations

- **Low density areas**: Disable real-time broadcast, offer scheduled/appointment mode instead
- **Below helper threshold**: Show "Your area is recruiting helpers — invite friends" instead of empty results
- **SOS deployment**: Establish relationship with local authorities before enabling auto-dial
- **Community codes**: Use invite codes to control growth and maintain helper density
