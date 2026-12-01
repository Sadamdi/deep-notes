# Streak, back links and Bubi bubble

| Attribute | Value |
|---|---|
| **Version** | v0.0.33 |
| **Date** | 2026-12-01 |
| **Status** | In Progress |
| **Author** | Sulthan Adam Rahmadi |
| **Type** | Fix |
| **Area** | frontend / backend / docs |
| **Branch** | `adam/workspace-game-polish` |

## Why
A check on 1 Dec found that the study streak and its progress bar did not move after a quiz, that two workspace pages
had no way back, that Bubi's speech bubble covered workspace buttons on a wide, short screen (1910x845), and that the
companion page could sit on "Bubi sedang membaca sumber…" with no feedback while the AI service was slow.

## Changes
- Streak: any practice now counts as a study day (a game round, a quiz, a practice or an exam), not only finishing a whole
  game session. The day follows Jakarta time (WIB), so the day no longer changes at 07:00. The streak card shows a progress
  bar towards the next goal (3, 7, 25, 50, 100, 200, 365 days) and says whether today is already counted. The start guide
  ticks "Main game dari materi" once any practice is done.
- Back links: "Belajar dengan Bubi" and "Ruang kelompok" have "Kembali ke workspace", like the game and concept map pages.
- Bubi buddy: on wide screens the speech bubble sits above Bubi inside the navigation rail column, so it no longer covers
  page buttons (checked at 1910x845, 1440x900, 1280x720, 1024x768). It still hides itself after six seconds.
- Companion: while waiting, the page shows how long it has waited after 15 seconds and a "Batalkan" button that stops
  the request. The AI layer retries a busy service, so an answer can take up to a minute.

## Verification
Backend tests for streak, group features and play pass (32). Frontend unit tests (60), type check and lint pass.
On the local app: page audit of every route at desktop and phone size (no page without a way back, no overflow), Bubi
bubble position at four screen sizes, companion "not found" answer for a nonsense question in 7.5 s and cancel/retry,
group game and duel with two accounts, and the full multiplayer run with four accounts.
Scripts: `agents/work/2026-12-01-multiplayer/page_audit.py`, `buddy_check.py`, `companion_time.py`, `multiplayer_ui.py n=2|n=4`.
Not checked: the deployed site, real phones.
