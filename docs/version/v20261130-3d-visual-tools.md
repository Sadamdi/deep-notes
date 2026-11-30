# Livelier 3D rooms, AI visual tools in class, game monitor, first-visit tour

| Attribute | Value |
|---|---|
| **Version** | v0.0.29 |
| **Date** | 2026-11-30 |
| **Status** | In Progress |
| **Author** | Sulthan Adam Rahmadi |
| **Type** | Feature |
| **Area** | frontend / backend / shared / docs |
| **Branch** | `adam/3d-enhance` |

## Why
The 3D room looked flat, the camera could hide behind furniture, labels overlapped, picking a game was a floating list,
and a lesson felt like a chatbot with a board. New users also had no guide.

## Changes
- `frontend/src/features/world/look.ts`: one look for all 3D rooms: Neutral tone mapping, contact AO at half resolution and a glow
  above a high threshold (both switched off automatically when frames get slow), painted wood floor and walls, windows with
  daylight patches, posters, a real-time clock, bunting, plants, rising bubbles. Quality override: `localStorage deep-notes:quality`.
- `WorldScene.tsx`: rounded furniture; a corner fades when it stands between the camera and you; labels are placed by priority and
  hide instead of overlapping; long camera moves arc upwards; members walk between corners and say what they are doing there
  (illustration, not live presence); doors glow and the walk-through fades into light.
- Game corner (`stationScene.ts`, `WorkspaceWorldPage.tsx`, `RoomScreen.tsx`): the arcade monitor is a carousel (swipe, arrows, or
  the panel buttons); clicking the screen flies the camera into it and the game opens out of the monitor.
- Class (`LessonStage.tsx`, `lessonVisuals.ts`, `lessonIdeas.ts`): each step can carry a visual tool chosen by the AI
  (keyword, steps, compare, cycle, tree, network, number), drawn in 3D on the right half of the board, or as a hologram above a
  round table when Bubi teaches as a friend (Bubi sits on a stool). An idea tower collects one block per step; Bubi walks and
  points at new visuals.
- Contract (`shared/src/companion.ts`, `docs/COMPANION_CONTRACT.md`): optional `visual` on a beat. Backend prompt asks for it;
  a malformed one is dropped (`null`). Test stub adjusted for the new prompt text.
- Home: "Mulai dari sini" guide (five steps, ticked from real data where available). World: Bubi's tour on the first visit
  (`deep-notes:world-tour-done`), replay with "Tur singkat".

## Verification
Lint, type check, 60 frontend unit tests, backend companion/AI/docs/play tests (29) passed. Browser suite: 36 of 42 passed;
two failures from a test link name clash were fixed and the two specs rerun (10 passed); four `bubi-interaction` tests could not
start because Playwright's own ffmpeg is not installed on this laptop (environment, not code). Checked by screenshots and
frame-by-frame recordings on the local app with the real model. Frame rate on an Intel UHD laptop: about 50 fps with effects
off (the automatic choice there), 18 fps forced high. Not checked: phones, the deployed site.
