# Multiplayer and production-test fixes

| Attribute | Value |
|---|---|
| **Version** | v0.0.32 |
| **Date** | 2026-12-01 |
| **Status** | In Progress |
| **Author** | Sulthan Adam Rahmadi |
| **Type** | Fix |
| **Area** | frontend / backend / shared / docs |
| **Branch** | `adam/fixes-multiplayer` |

## Why
The UI test on the live site (30 Nov) and a multiplayer run with four local accounts in four browsers (1 Dec) found
defects in group play, quizzes, the class, lists that looked stale, and a few layout problems.

## Changes
- Game sessions: the "Gabung sesi" button in the waiting room had no action, so a friend opening a shared session link could not
  join; it now joins. Joining locks the session row, so players joining together cannot overfill a duel or group. A round
  submitted twice returns 409 and counts once. A full duel shows "Sesi sudah penuh" (also "Penuh" in the waiting list), and a
  session that started without you explains that in Indonesian. After each round, players see a live ranking with rounds
  done per player. Waiting rooms nobody started within three hours leave the "waiting for players" list.
- Weekly quiz: the quiz page shows "Kamu sudah mengerjakan kuis ini" (or "sudah ditutup") with the scoreboard instead of
  letting a member answer six questions that the server then refuses; the quiz detail returns `myAttempts`.
- Class "Ajari aku": a concept map can name a topic its source only lists; the lesson then comes from the rest of the
  workspace and says so. The backend also retries retrieval with the quoted topic alone.
- Lists: API responses are `private, no-store` (the gateway default was `public, max-age=0`) and the client fetches without
  cache, so tasks, comments and access labels show changes at once.
- Web sources keep `<main>`/`<article>` content and drop menus, tables of contents, headers, footers and edit links, so
  quizzes are no longer built from a page's navigation.
- Layout: the Bubi buddy sits under the navigation rail on wide screens instead of over page buttons; the landing hero no
  longer puts Bubi under the text on phones; a viewer sees why upload is disabled; choosing no member for a task shows a
  clear message; a tab opened before a deploy reloads once instead of an error page; post times never read "in 45 seconds".

## Verification
Backend tests for the touched areas pass (duel race and double submit, weekly `myAttempts`, web page extraction); 60
frontend unit tests, type check and lint pass. Through the UI on the local app with four accounts: group of four (join,
start, round, same live ranking on four screens), duel (third player turned away, friendly message after start), weekly quiz
(second visit shows "already taken"), timed exam by three members (own timers, ranking, "Belum mengerjakan"), classroom
presence of four, 3D room with four live avatars and one leaving, public read-only workspace (read, request edit, owner
approves). Script: `agents/work/2026-12-01-multiplayer/multiplayer_ui.py`. Not checked: the deployed site, real phones.

## Follow-up (bug hunt, 1 Dec)
- Exam: one attempt per member, and opening the exam again keeps the first start, so a page refresh can no longer reset
  the server clock (before, `start` overwrote the start time and an exam could be retaken for a better score).
  The exam page shows "Kamu sudah mengerjakan ujian ini" like the weekly quiz.
- Game rounds: the speed bonus uses the browser's reported time, but never less than 1.5 s per question, so a tiny claim
  cannot buy the bonus in a shared ranking.
- Bubi buddy: above the navigation rail layer on wide screens (PR 39), it was visible but not clickable after PR 38.
- Sources: at most 30 new sources per account per 10 minutes (file, text, link); a public workspace that anyone may
  edit could otherwise be flooded with material the AI must read.
- Exam timer: the start response carries the server time, and the page corrects for a device clock that runs behind or
  ahead (a 30 minute exam showed 30:46 on the live site with a device clock 46 s behind).
