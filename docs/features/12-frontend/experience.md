# Frontend experience

| Attribute | Value |
|---|---|
| **Area** | 12-frontend |
| **Status** | implemented locally; shared demo deployment pending |
| **Owner** | team |
| **Endpoints** | Existing endpoints listed in [API_CONTRACT.md](../../API_CONTRACT.md); no new endpoint added |
| **Schemas** | Existing response schemas in `shared/src/responses.ts` and feature schemas in `shared/src/` |
| **Last updated** | 2026-11-28 |

## Purpose

The frontend implements the final Deep Notes study experience across public entry, accounts, workspaces, source-grounded study, quizzes, games, social discovery, profile, and writing. It keeps screens tied to API contracts, labels remaining backend gaps, and offers a safe import for older browser-local data.

## Business rules

- **BR-01** Questions, quizzes, games, workspace membership, feed, and profile actions use API routes and shared response shapes. Workspace question suggestions are generated from ready sources in the active scope.
- **BR-02** Every answer displays its grounding state; an ungrounded response has no citation controls.
- **BR-03** Source content is displayed only through the authorized notebook/source routes.
- **BR-04** Notes are private per account, discussion is visible to notebook members, saved posts and Studio drafts are account-scoped. Existing browser-local data is only sent after an explicit import action, and browser copies remain intact.
- **BR-05** Publications, notifications, password recovery, and live attendance use their local server routes; SMTP delivery and shared-server deployment remain environment-dependent.
- **BR-06** 3D visualization is optional; the corresponding topic/member information remains available as text. Source pages also expose structured PPTX timelines, CSV/XLSX numeric charts, and timestamped audio transcripts when ready.

## Behavior

The route and design-family map is maintained in [FIGMA_COVERAGE.md](../../frontend/FIGMA_COVERAGE.md). The main learning loop is documented in [ask-with-citations.md](../../flows/ask-with-citations.md). Local-only flows and handoffs are documented in [frontend-local-handoffs.md](../../flows/frontend-local-handoffs.md).

Game rounds show one item at a time. Learners can move back, jump to a question, and keep earlier answers; the round timer continues while they navigate. The frontend submits the complete answer list once from the last item, and server grading still supplies the explanations, citations, and live scores. Quiz navigation follows the same question focus, direct question selection, and answer preservation pattern. A failed quiz submission can be retried without dropping chosen answers; a practice retry does not bypass the required-answer check.

Shared loading states place Bubi beside the action label for page reads, source uploads, AI answers, quiz generation/submission, and game grading; mascot movement remains brief and stops for reduced-motion preferences. New matching items let learners leave some pairs blank: a fully correct match counts as one correct item, while points and session accuracy scale with the number of correct pairs. Existing stored rounds without the proportional marker keep their original all-or-nothing rule. Review shows the selected and correct definition per row. Step-order items support keyboard-operable drag-and-drop and explicit up/down controls.

Round and session summaries separate full-correct counts, partial credit, points, and speed bonuses. Quiz review displays the learner's choice, correct option, explanation, and source citation.

Quiz prompts, choices, and answer review render Markdown inline-code spans as semantic code text instead of exposing the delimiter characters.

The game and quiz question surfaces follow the Figma navy arena and use the existing palette for answer choices. Screen transitions and button press feedback are optional motion. The live scoreboard remains adjacent to the active question on wider screens and moves below it on narrow screens.

Streak art on Home and Profile uses the existing SVG tier exports. After finishing a session, the frontend compares the current server stats with the server's finish response; only a confirmed increase queues one celebration for that UTC day. The streak count remains visible as text, and reduced-motion users keep the updated count and announcement without movement. A repeated session on the same day does not trigger a new celebration.

The signed-in top navigation places the supplied Deep Notes wordmark opposite the friends and notifications actions, without a bottom divider. Home keeps Following and Write Post actions at the start of its content. Its right column orders Continue Learning, up to three server-returned My Workspaces, then the shared streak card. Resume links to the first notebook's Bubi study route. If the notebook list is empty it links to workspace creation; if loading fails it offers retry instead of treating the failure as an empty account. It does not invent a lesson percentage or step number.

Workspace, classroom, and visualization routes use the same wrapping tab navigation. Labels stay on one line, tabs keep a shared minimum height, and narrow screens wrap them into additional rows instead of scrolling sideways. The create-workspace card preview reflects title, course, category, description, and visibility from the form; it follows the form action on phones.

The desktop landing uses the exported Bubi face crop, which rises once from below the hero while its separate bubbles enter and drift gently. Desktop sign-in and registration raise the cropped face inside the artwork panel, greet once with two separately positioned SVG arms, and move bubbles independently behind the art. Reduced motion keeps the face, arms, and bubbles in their settled positions. Mobile authentication keeps the form in a single column and shows small decorative bubbles behind it. Authentication remains email-based.

Home keeps the feed as the main column and orders its supporting panel as Continue Learning, My Workspaces, then Streak. Its background uses subtle mint curves, the workspace list uses a mint/teal surface, and the resume card stays navy with a white action. The post composer opens only when requested, keeping the first view focused on posts. Discover follows the navy banner and topic-card treatment, keeps search/filter requests on the existing public notebook endpoint, and provides keyboard `/` focus plus local sorting of returned results by newest or title. Informatika/computing covers are purple, mathematics covers are yellow, and the remaining categories are mint. The supplied “Study Together” wordmark appears in the top area of public, auth, signed-in, and recovery pages. The signed-in desktop rail floats inside a white frame, uses original Figma SVG pairs and six route-specific active colors, and keeps friends/notifications in the action bar. Phone navigation remains unchanged.

Article, shared `Card`, and explicitly marked card surfaces reveal once as they enter the viewport. If `IntersectionObserver` is unavailable, a scroll/resize check reveals visible cards; with reduced motion, all content is shown without movement. Unknown routes render a branded 404, while render failures have a retry/back/home screen; both use the inline Bubi SVG and move only its right arm for a wave.

Routes provide loading, empty, failure, and not-found handling where the API exposes the relevant state. Figma states without an API contract are explained in [API_HANDOFF.md](../../frontend/API_HANDOFF.md).

## Authorization

Protected routes require the existing session. Notebook requests rely on backend membership authorization and `404` behavior for non-members. Notes are visible only to their author; discussion is visible to notebook members. Legacy browser data is preserved and is sent only after an explicit import action. Public profiles use the existing public profile endpoint; publication pages remain handoff states.

## Data

Migration `0005_server_backed_inputs.sql` adds private notes, shared discussion, writer drafts, and saved-post relations. Shared Zod contracts validate the request and response shapes. Legacy local storage readers are kept only to offer retry-safe, explicit migration; the old data is not deleted.

## Verification

- Backend integration tests cover create/read/update/delete, server-returned state, idempotent imports, invalid requests, unauthenticated access, member access, private-note isolation, and per-account drafts/posts in isolated PGlite.
- Full workspace lint, type checks, tests, and builds pass. `frontend/e2e/design-responsive.spec.ts` passes in desktop and mobile projects and checks 320 px and 390 px layouts, recovery layout, preview updates, tab wrapping, Home destinations and retry/empty states, Bubi overlap, entrance motion, and reduced-motion behavior using deterministic API fixtures. No account or workspace data is changed by those browser checks.
- The browser checks cover both desktop auth arms, their resting orientation, the entering face, and the mobile form layouts. See the artwork correction and Home/Discover version entries for verification.
- Page cards reveal once when they enter view, with scroll/resize fallback when `IntersectionObserver` is unavailable. Unknown routes show the branded 404 and a waving Bubi arm; reduced motion settles the artwork. Full Playwright passed 38/38 across desktop Chromium and Pixel 7, while the signed-in local browser was inspected read-only.
- The shared demo OpenAPI document was checked read-only on 2026-11-26; it does not yet include the new routes. No shared database writes were made.
- The current game/quiz/streak update has separate browser verification recorded in the matching `docs/version/` entry; it does not claim live AI or demo-server verification.
