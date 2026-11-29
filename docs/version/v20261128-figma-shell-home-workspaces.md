# Refresh sidebar, Home, and workspace views

| Attribute | Value |
|---|---|
| **Version** | v0.0.27 |
| **Date** | 2026-11-28 |
| **Status** | Complete |
| **Author** | Maul |
| **Type** | UI / Accessibility |
| **Area** | frontend / docs |
| **Branch** | `maul/frontend-integration` |
| **PR** | Not opened |

## 1. Why

The current signed-in shell and workspace cards still differ from the Design Lagi frames. Bring desktop navigation, Home's feed and learning sidebar, workspace discovery/list cards, and the three-panel workspace view into line with those references while preserving existing API behavior.

## 2. Plan (fill before coding)

- [x] Replace the edge-attached desktop rail with the floating Figma rail, using local exports of its original SVG icons, route-specific active colors, and a separate logout action. Keep notifications, friends, and mobile destinations reachable.
- [x] Rebuild the signed-in top navigation around the Figma wordmark, then arrange Home's following/write actions, navy resume card, teal workspace list, and streak; keep session progress absent unless the API supplies it.
- [x] Align My Workspaces and Discover cards with the Figma category bands, counts, hierarchy, and consistent bottom actions without changing search, filters, roles, or join requests.
- [x] Refine workspace detail layout under the shared shell and retain all existing source, citation, invitation, and Bubi actions/states.
- [x] Update design and feature documentation, compare desktop and mobile browser layouts, run Playwright, and run `pnpm run ci`.

| Risk | Impact | Mitigation |
|---|---|---|
| The compact rail could hide destinations or fail to indicate the active route | Navigation becomes hard to learn or operate | Preserve route labels in tooltips and accessible names, keep keyboard focus visible, and use Figma's local active-color treatment for all six routes. |
| A visual refresh could imply unavailable session progress or workspace data | Misleads learners | Continue to use server-backed lists and show progress only when real session data is available. |
| New card treatments could clip long titles or overflow on phones | Content and actions become unreachable | Use min-width constraints, wrapping, consistent card heights, and verify 320 px and 390 px layouts. |

## 3. Files changed

Updated the shared desktop shell, feed header and panels, workspace covers/list cards, Discover cards, and workspace detail panel layout. Added the supplied Deep Notes “Study Together” wordmark to the top areas of public, auth, signed-in, and recovery pages. Added 1440 × 1024 geometry and wordmark checks to the browser suite.

- `frontend/src/components/layout/AppLayout.tsx`, `frontend/src/components/layout/AuthFrame.tsx`
- `frontend/src/components/shared/Brand.tsx`, `frontend/src/components/shared/RouteErrorPage.tsx`
- `frontend/src/pages/FeedPage.tsx`, `frontend/src/pages/DiscoverPage.tsx`, `frontend/src/pages/WorkspacesPage.tsx`, `frontend/src/pages/WorkspacePage.tsx`
- `frontend/src/features/notebooks/WorkspaceCover.tsx`, `frontend/src/index.css`
- `frontend/public/assets/brand-wordmark-study-together.png`, `frontend/public/assets/navbar/*.svg`
- `frontend/e2e/design-responsive.spec.ts`, `frontend/playwright.config.ts`
- `docs/DESIGN_SYSTEM.md`, `docs/frontend/FIGMA_COVERAGE.md`, `docs/features/12-frontend/experience.md`, `docs/version/VERSION_INDEX.md`, `docs/version/v20261128-figma-shell-home-workspaces.md`, `agents/knowledge/lessons.md`

## 4. Before and after

Before: attached desktop navigation, greeting-first header, and plain workspace cards made Home and workspace routes diverge from Design Lagi. After: floating SVG rail with six active route colors, the wordmark aligned with signed-in navigation actions, navy/teal/streak side panels, category cover bands, and the shared wordmark across page families.

## 5. Data impact

No database or API changes planned. No shared database writes.

## 6. Verification

- [x] `pnpm run ci` — passed lint, type-check, 151 unit tests, and frontend/backend builds.
- [x] Playwright — 38/38 passed on desktop Chromium and mobile Chromium, including Home, Discover, workspace list/detail, all six active rail colors, and 320/390 px layouts.
- [x] Navbar follow-up — 8/8 `design-responsive.spec.ts` checks passed after moving the wordmark into the desktop navbar and confirming no bottom divider on desktop and mobile.
- [x] Signed-in browser visual review of Home, Discover, and workspace detail; read-only. Playwright verifies Home geometry at 1440 × 1024 and responsive layouts at 320/390 px.
- [x] Empty, API failure, long-title, keyboard focus, and horizontal overflow states checked by the browser suite.

## 7. Rollback

Revert the frontend and documentation changes. No persistent data migration is included.
