# Deep Notes page motion and error recovery

| Attribute | Value |
|---|---|
| **Version** | v0.0.26 |
| **Date** | 2026-11-28 |
| **Status** | In Progress |
| **Author** | Maul |
| **Type** | UI / Accessibility |
| **Area** | frontend / docs |
| **Branch** | `maul/frontend-integration` |
| **PR** | Not opened |

## 1. Why

The latest review shows that the page composition still does not feel close enough to the supplied Deep Notes references. Bubi's head and bubbles need their own entrance motion, page cards should reveal as they enter view, and unknown or failed routes need a branded recovery screen.

## 2. Plan

- [x] Refine Home and Discover composition, card surfaces, and category colors while preserving API-backed content and actions.
- [x] Animate the landing/auth Bubi head and bubbles independently from the arms; keep reduced-motion and mobile layouts usable.
- [x] Add shared, one-time scroll reveals for cards across routes with an immediate visible fallback, including browsers without `IntersectionObserver`.
- [x] Add branded not-found and route error screens with working return/retry actions and a separately animated Bubi arm.
- [x] Verify wording, contrast, focus, reduced motion, overflow, and key desktop/mobile views; fix and repeat the off-screen-card scenario.
- [x] Run `pnpm run ci`, full Playwright, update design/experience docs, and record the result.

| Risk | Impact | Mitigation |
|---|---|---|
| Scroll reveal hides content on browsers without observers or with reduced motion | Content becomes inaccessible or appears broken | Keep content visible by default; reveal only after observer setup and disable motion under the reduced-motion preference. |
| Bubi's arms animate together with its head | Motion differs from the requested reference | Keep the head, arm, and bubble elements in separate SVG/image layers and animate each layer only. |
| Visual polish accidentally changes server behavior | Feed or workspace actions may stop working | Reuse current components, API hooks, and response data; no API changes. |
| Error boundary leaks implementation details | Users see confusing or sensitive errors | Show plain-language recovery copy and keep diagnostics in browser console only. |

## 3. Files changed

| File | Change |
|---|---|
| `frontend/src/components/shared/PageMotion.tsx` | Reveals cards once on scroll; shows cards already in view immediately, has a scroll fallback, and settles all cards under reduced motion. |
| `frontend/src/components/shared/RouteErrorPage.tsx` | Adds branded 404 and route-recovery screens with back, home, retry, and an independent arm wave. |
| `frontend/src/components/shared/RouteErrorBoundary.tsx` | Catches render errors and displays the recovery screen. |
| `frontend/src/router.tsx` | Wraps routed pages in shared motion/error handling and sends unknown paths to 404. |
| `frontend/src/index.css` | Adds Home/Discover surfaces, bubble drift, mobile auth bubbles, card reveal, and error-screen styling with reduced-motion overrides. |
| `frontend/src/pages/LandingPage.tsx`, `frontend/src/components/layout/AuthFrame.tsx` | Adds the responsive landing hero, rising Bubi head, independent bubble motion, and auth bubbles behind the form. |
| `frontend/src/pages/FeedPage.tsx`, `frontend/src/pages/DiscoverPage.tsx`, `frontend/src/features/feed/PostComposer.tsx`, `frontend/src/components/shared/StreakCard.tsx` | Refines Home and Discover presentation while keeping API-backed data/actions and adding reveal hooks. |
| `frontend/src/components/layout/AppLayout.tsx` | Applies the shared content background across authenticated routes. |
| `frontend/e2e/design-responsive.spec.ts` | Covers 320/390 px layouts, auth motion, Home/Discover states, below-fold card reveal, reduced motion, and 404 recovery. |
| `docs/DESIGN_SYSTEM.md`, `docs/features/12-frontend/experience.md`, `docs/frontend/FIGMA_COVERAGE.md` | Records motion, responsive, design-system, and route behavior. |
| `agents/knowledge/lessons.md`, `docs/version/VERSION_INDEX.md` | Records the browser-observer fallback lesson and indexes this version. |

## 4. Before and after

Before: some cards appear without scroll context, Bubi bubbles stay static, and unknown routes fall back to the landing page. After: cards enter softly when scrolled into view; landing/auth head, bubbles, and arms have separate short motions; error and unknown routes offer clear recovery actions.

## 5. Data impact

No API, database, or user-data changes.

## 6. Verification

- `pnpm run ci` passed: lint, type-check, 38 frontend tests, 113 backend tests, and frontend/backend production builds.
- `pnpm --filter @deep-notes/frontend test:e2e -- --retries=0` passed: 38/38 Playwright cases across desktop Chromium and Pixel 7 mobile Chromium. All write flows use deterministic API fixtures.
- The responsive suite checks 320 px and 390 px; auth, reduced-motion, keyboard search focus, category sorting/filtering, below-fold reveal, Bubi head/arm motion, and 404 recovery all passed. The below-fold assertion was corrected to target a genuinely off-screen card; that focused scenario then passed on both projects.
- Read-only local browser inspection showed the signed-in Home data (feed, workspace, Bubi resume, and 2-day streak), Discover's normal server-backed empty state (`0 workspace`), and the branded 404. No data was changed. The active session redirected `/` to `/home`, so live sign-in/up was not attempted; those screens and submissions were checked with isolated Playwright fixtures.
- Color-token contrast ratios were calculated for the text/surface pairs used by these changes: white/navy 11.94:1, mint/navy 9.13:1, navy/purple 4.54:1, navy/yellow 8.16:1, and muted text/white 5.11:1. The landing text also sits over its navy overlay; no full-page pixel contrast scan was performed.
- `git diff --check` passed. Browser checks did not write account/workspace data, and there are no API or database changes.

## 7. Rollback

Revert the frontend and documentation changes. No migration or persistent data change is included.
