# 3D Bubi and the walkable study room

| Attribute | Value |
|---|---|
| **Version** | v0.0.18 |
| **Date** | 2026-11-29 |
| **Status** | Released |
| **Author** | Sulthan Adam Rahmadi |
| **Type** | Feature |
| **Area** | frontend / docs |

## Changes
Procedural Three.js Bubi, a floating helper on learning screens, and the 3D study room with walk-in game and lesson rooms. No API or database change.

## Verification
Lint, type check, 52 frontend tests and build passed. Both rooms were tried in the local app with the real model. The browser suite (42 tests) passed before the rooms were added (three failures were fixed and rerun); it was not rerun afterwards. Not checked: low-end phones, signed-in use on the deployed site.
