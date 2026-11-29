# FigCraft route alignment and reactive Bubi

| Attribute | Value |
|---|---|
| **Version** | v0.0.28 |
| **Date** | 2026-11-28 |
| **Status** | Implemented · verified on branch |
| **Author** | Maul |
| **Type** | UI / Motion |
| **Area** | frontend / docs |
| **Branch** | `maul/frontend-integration` |
| **PR** | Not opened |

## 1. Why

The app needed a traceable implementation of the latest local FigCraft screens and more responsive Bubi motion in the two core learning flows. Game feedback must reflect the server's score, while read-aloud, expression, gesture, and citation focus need to stay in sync as learners move through an explanation.

## 2. Plan

- [x] Map the checked FigCraft frames to app routes and save reference renders.
- [x] Keep Bubi's entrance, body pose, arm gesture, and speaking mouth independently controllable; respect reduced motion and pause when hidden.
- [x] Add a dedicated game mascot stage with responsive placement and score-driven reactions.
- [x] Tie read-aloud state to browser speech events; stop speech on step changes and point Bubi at the active citation.
- [x] Verify route/layout behavior at desktop and narrow mobile sizes, capture screenshots and short interaction videos, and document fixture-backed API results.
- [x] Run `pnpm run ci` and the complete frontend Playwright suite.

| Risk | Impact | Mitigation |
|---|---|---|
| Entrance and gesture animations override each other | Bubi's pose does not match the event | Put the entrance wrapper outside the gesture pose so each layer has its own animation. |
| Game reaction shows before scoring finishes | The mascot can celebrate an incorrect answer | Select the result emotion and gesture from the scored round response only. |
| Speech stays active after the learner changes steps | Audio and highlighted text diverge | Cancel the current utterance on step changes, new prompts, and unmount; guard against stale events. |
| Mascot animations run offscreen or against user preference | Unneeded motion and work | Pause offscreen/hidden motion and disable animation for `prefers-reduced-motion`. |

## 3. FigCraft frame and route map

The references below are exported from `design deep note.figcraft` and stored with the browser evidence.

| FigCraft page / frame | Node | Route / state | Used as |
|---|---:|---|---|
| `Final Design / Beranda` | `8784` · 1440 × 1024 | `/home` | Wordmark/topbar alignment, icon rail, feed and right-side resume/workspace/streak cards. |
| `Alur / E Sesi: pilihan ganda (maskot bergerak di layar)` | `1191` · 1440 × 962 | `/game/:notebookId/sessions/:sessionId` · active round | Dark play surface, readable question card and a separate Bubi area. |
| `Alur / Belajar Bersama Bubi` | `2104` · 1440 × 900 | `/workspaces/:notebookId/companion` · explanation/citation | Explanation beat, read-aloud action, Bubi gesture and cited source. |
| `Final Design / Jelajah Workspace` | checked frame in local FigCraft | `/discover` | Search/filter and workspace card visual language. |
| `Final Design / Navbar` | checked component and six active variants | app shell routes | Icon rail order, active color variants and sign-out separation. |

Other route families use the matching desktop/mobile screens and connected states in the FigCraft `Alur` page, with the shared palette and components from `Final Design`:

| Flow | Routes / states reviewed |
|---|---|
| Opening and account | `/`, `/login`, `/register`, `/recover` |
| Home and discovery | `/home`, `/discover`, feed `Semua` / `Mengikuti` / `Tersimpan` |
| Workspace | `/workspaces`, `/workspaces/new`, `/workspaces/:notebookId`, workspace tabs, invite and source dialogs |
| Learning and games | `/workspaces/:notebookId/companion`, `/game/:notebookId`, session lobby, active rounds, quiz and results |
| Other signed-in areas | Studio/publication, friends, profile and account settings routes present in the app router |

The current task's new interaction coverage focuses on Game and Belajar Bersama Bubi. Other route families retain their existing server/data handling and design work on this branch; they are not represented as newly verified live backend flows here.

## 4. Files changed

| File | Change |
|---|---|
| `frontend/src/components/shared/BubiMascot.tsx` | Marks SVG head, arms, and mouth as independent parts; separates one-time entrance from gesture; pauses animation outside the viewport or when the tab is hidden. |
| `frontend/src/index.css` | Adds body entrance and speech-mouth motion, and pauses motion for hidden/offscreen or reduced-motion states. |
| `frontend/src/features/companion/readAloud.ts` | Owns speech lifecycle, cancellation, unsupported/error states, and stale callback protection. |
| `frontend/src/pages/GameSessionPage.tsx` | Adds the responsive Bubi stage and chooses clap/nod/encouragement only from the scored result. |
| `frontend/src/pages/CompanionPage.tsx` | Syncs Bubi speaking pose/status to speech events, stops audio as the flow changes, and highlights/points to the active citation. |
| `frontend/src/components/shared/BubiMascot.test.tsx`, `frontend/src/features/companion/readAloud.test.ts` | Covers SVG layer separation and speech lifecycle behavior. |
| `frontend/e2e/bubi-interaction.spec.ts`, `frontend/e2e/game-session.spec.ts`, `frontend/e2e/design-responsive.spec.ts` | Covers interaction evidence, regressions, keyboard use, and responsive states. |
| `docs/version/evidence/v20261128-figcraft-reactive-bubi/` | FigCraft and browser screenshots plus desktop/mobile demonstration videos. |

## 5. Before and after

Before, the game had no dedicated responsive mascot stage and the companion's read-aloud control did not communicate playback state to Bubi. After, Bubi rises into its own game area, the evaluated score determines its reaction, and the explanation mascot speaks only while the device/browser reports active playback. A citation-bearing step animates the pointing gesture and highlights its source.

SVG artwork remains the app's own layered Bubi assets. This does not introduce the reference project's VRM model, Three.js scene, or any API change.

## 6. Data impact

No API contract, database, migration, account, or workspace data changes. Browser speech synthesis is local to the user's device.

## 7. Verification

- `pnpm run ci` passed: lint, type checks, 44 frontend tests, 113 backend tests, and production builds.
- `pnpm --filter @deep-notes/frontend test:e2e` passed: 42/42 Playwright cases across desktop Chromium and mobile Chromium.
- Browser coverage includes all seven minigame types, quizzes and session regressions already in the suite, plus the new game-result and read-aloud/citation flows. Responsive checks cover 320 px and 390 px; the main desktop evidence uses 1440 × 1024.
- New Game fixture flow observed `GET /api/v1/notebooks/:id/sessions/:sessionId` → 200 and `POST .../rounds/0/answer` → 201; result displayed the server-provided clap reaction. The Bubi interaction uses keyboard focus and Space to select an answer.
- New Companion fixture flow observed `POST /api/v1/notebooks/:id/companion/explain` → 200 and `GET .../sources/:sourceId/pages/3` → 200; mocked speech `start`, `end`, step-change cancellation, and citation opening all passed without browser exceptions.
- **Backend limitation:** the interaction tests intercept API responses and mock speech events. The results above verify frontend behavior and fixture statuses only; they do not verify the demo/local backend, Gemini, or a physical device's speech voices.
- Evidence: see [`evidence/v20261128-figcraft-reactive-bubi/README.md`](evidence/v20261128-figcraft-reactive-bubi/README.md).

## 8. Rollback

Revert the frontend, test, and documentation changes in this version. No migration or persistent user data is involved.
