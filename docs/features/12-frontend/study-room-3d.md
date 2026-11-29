# 3D study room

Route `/workspaces/:notebookId/world` (tab "Ruang 3D"). Frontend only; it uses existing APIs.

## Behaviour
- Walk with WASD, arrows, a click on the floor, or the corner buttons. Bubi follows or strolls.
- Seven corners open workspace features. The game arena and Bubi's lesson room have doors: the characters walk in, then a room panel opens.
- Game room: `GET /notebooks/:id/gaps` feeds a rule-based suggestion; `POST /notebooks/:id/sessions` creates the chosen session.
- Lesson room: `POST /notebooks/:id/companion/explain` with role teacher, friend or coach; Bubi plays each step.

## Rule used for the suggestion
Weakest topic = highest miss rate times members who missed it. Miss rate 60% or more: multiple choice and true/false; otherwise fill in, match and teach Bubi. No data: mixed session.

## Limits
Character movement is scripted by the app, not decided by AI. Member characters show membership, not presence. No live multiplayer and no AI player. Without WebGL the corner buttons still work.

## Design flow
`docs/design/deep-notes-ruang-3d-flow.figcraft`.

## Warm-up before games
"Pemanasan bareng Bubi" is on the game setup page, the waiting lobby and the 3D game room: on request it asks the companion for three key points from the same sources, with page references. It runs before the round timer, so speed points are not affected.
