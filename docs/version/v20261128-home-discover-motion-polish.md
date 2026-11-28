# Goal: polish Deep Notes entry, home, and discovery

| Attribute | Value |
|---|---|
| **Version** | v0.0.25 |
| **Date** | 2026-11-28 |
| **Status** | In Progress |
| **Author** | Maul |
| **Type** | UI / Accessibility |
| **Area** | frontend / docs |
| **Branch** | `maul/frontend-integration` |
| **PR** | Not opened |

## 1. Goal

Bring the public entry, authentication, Home, and Discover closer to the latest Figma frames while keeping server-backed actions intact. Animate the correct Bubi head and arm SVG layers, refine shared desktop navigation, and verify wording, contrast, responsive behavior, and key routes in the user's browser.

## 2. Plan

- [x] Animate the landing Bubi head emerging from the bottom and bubbles entering briefly; keep the face artwork, text, and controls in their intended positions.
- [x] Animate the large authentication face rising independently inside its clipped panel and greet with the two correctly oriented arm layers. Preserve the form-only mobile layout and reduced-motion pose.
- [x] Match Home's feed-first composition and put resume, workspace list, then streak in the supporting panel. Keep all destinations and feed interactions server-backed.
- [x] Add the Figma Discover banner, create-workspace action, server search, topic filters, and category-colored workspace covers using existing response data.
- [x] Use a compact navy desktop icon rail with accessible names; preserve mobile navigation and keyboard focus.
- [x] Inspect the running browser and test changed flows at desktop and 320/390 px. Check copy, contrast, focus, hover, motion preference, long titles, empty/error states, and overflow; fix and repeat failures.
- [x] Run repository CI and relevant Playwright flows. Record which actions use API fixtures versus the live signed-in browser.
- [x] Update design system, frontend experience, Figma coverage, version notes, and lesson log.

## 3. Risks and safeguards

| Risk | Safeguard |
|---|---|
| A face crop or mirrored arm could animate from the wrong edge | Inspect SVG layer IDs and geometry and compare the rendered result with Figma before accepting the animation. |
| The new desktop rail could hide destinations or names | Keep every current route, provide visible focus and accessible names/tooltips, and leave mobile navigation unchanged. |
| New surfaces or pastel category covers could reduce text contrast | Use existing design tokens and verify rendered text contrast before finishing. |
| Home or Discover could appear complete while the demo API is missing data | Keep loading, empty, and error states distinct and do not fabricate server-backed progress or workspaces. |
| Browser actions could alter the user's account data | Use read-only inspection in the signed-in browser; route fixture tests handle mutations. |

## 4. Verification record

### Browser verification

- The live signed-in browser showed the server-backed Home feed, first workspace, Bubi resume destination, and 2-day streak. The signed-in account data was read only.
- The live mobile Discover screen showed the gradient banner, white title/body text, search, topic filter, empty result state, and bottom navigation at a 417 px viewport without horizontal overflow. The live server returned no public workspace results, so the empty state was expected.
- The live sign-in screen showed the exported face and separate arm layers. Automated checks inspected the entrance movement, arm orientation, settled poses, and reduced-motion behavior.
- Playwright: `design-responsive.spec.ts` passed 6/6 desktop and mobile cases, including 320 px and 390 px layout, landing/auth/recovery, workspace preview, Home, and Discover. The API interactions in these browser tests use fixtures.
- Full Playwright suite: 36/36 passed on desktop and mobile Chromium. The tests include game/quiz rounds, streak, Studio, workspace errors, and route smoke checks. UI write flows use API fixtures.
- `pnpm run ci` passed: lint, type-check, 38 frontend tests, 113 backend tests, and both production builds.
- `git diff --check` passed. No shared database or live account data was changed by automated browser tests. No backend route or contract changed.
- Live public notebook search returned an empty list; the page showed its normal empty state. Google/Facebook sign-in and notifications remain unavailable until backend support is deployed. Notes, discussion, drafts, friends, and Bubi suggestions still depend on the newer routes/migrations in `docs/frontend/API_HANDOFF.md` being deployed on the demo; no live migration or AI call was performed in this UI task.
- Sign-in, registration, and password recovery were verified with deterministic API fixtures rather than the user's credentials. The live signed-in browser was read only.

## 5. Rollback

Revert the frontend and documentation changes. No persistent data migration is included.
