# Public workspace access and live room avatars

Version 0.0.31. Base: `b17b7c3` from `origin/main`. Branch: `maul/frontend-integration`.

## Behavior

- Discover opens the details and shared sources of public workspaces for signed-in users. It queries 50 cards at a time and requests the next page with a cursor. Workspace Saya lists actual memberships.
- Public read-only workspaces accept edit requests for owner approval. A rejection keeps reading available and starts a 24-hour cooldown. The request, membership update and relevant notification are saved transactionally. Public editing grants source editor permissions immediately while the policy is active.
- Ruang 3D renders avatars from authenticated member positions for the current notebook. Each account has one avatar. Position and heading interpolate between updates. The browser sends idle heartbeats and the server filters expired poses.

## Verification

- `pnpm run ci` passed with 120 backend tests, 60 frontend tests, lint, type checking and both production builds.
- Local API scenarios use isolated PGlite and test accounts. Examples include public versus private detail and source responses, member-only boundaries, cursor paging, notification deduplication, rejected and closed requests, cross-room isolation, and leave and expiry handling.
- To run browser tests with an isolated backend, set `E2E_LOCAL_WORLD=1` and run `pnpm --filter @deep-notes/frontend test:e2e`. This starts a test backend with an in-memory database on port 4017 and a Vite proxy on 5174.
- The initial browser run passed 45 scenarios, skipped the desktop-only keyboard scenario on mobile, and flagged two cases. The quiz loading case passed on both projects after the fixture stopped relying on a fixed response delay. Public discovery, denied edit access with continued reading, and navigation without WebGL passed on both projects.
- The two-account WebGL test passed on a focused production-preview rerun. It verified both names, movement and facing, the game area, refresh without duplicate avatars, expiry after a simulated connection loss, reconnection, and leaving. The two test contexts represent visible screens. Both use real local API responses. [Test 2 in the game area](evidence/v20261130-public-workspace-live-room/live-room.png).
- Demo frontend, backend health and OpenAPI returned HTTP 200. The live OpenAPI did not contain the new edit-request or world-presence routes. The demo workspace's saved sharing policy was not verified.

## Data and rollout

Migration 0008 defaults existing public workspaces to read-only and adds the request and room state. Review the migration before applying it to a shared database. The local synthetic seed creates a public read-only workspace. A production demo owner should review the source material before publishing an existing demo workspace.
