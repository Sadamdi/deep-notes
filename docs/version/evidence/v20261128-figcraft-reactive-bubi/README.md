# FigCraft and browser evidence

All browser interactions in this evidence set use Playwright fixtures. The videos demonstrate the actual rendered frontend and interactions, while the API payloads and speech events are deterministic mocks. They are not live backend, Gemini, or device-audio verification.

## Design references

| File | Reference |
|---|---|
| `figcraft-home-1440.png` | Local FigCraft `Final Design / Beranda`, node 8784, 1440 × 1024. |
| `figcraft-game-mcq-1440.png` | Local FigCraft `Alur / E Sesi: pilihan ganda (maskot bergerak di layar)`, node 1191, 1440 × 962. |
| `figcraft-companion-1440.png` | Local FigCraft `Alur / Belajar Bersama Bubi`, node 2104, 1440 × 900. |

## Browser screenshots

| Flow | Desktop | Mobile |
|---|---|---|
| Home | `home-desktop-1440.png` | `home-mobile-390.png` |
| Workspace | `workspaces-desktop-1440.png`, `workspace-detail-desktop-1440.png` | — |
| Active game question | `game-question-desktop-1440.png` | `game-question-mobile-390.png` |
| Scored round reaction | `game-round-reaction-desktop-1440.png` | `game-round-reaction-mobile-390.png` |
| Read-aloud and citation | `companion-speaking-desktop-1440.png`, `companion-citation-desktop-1440.png` | `companion-speaking-mobile-390.png`, `companion-speaking-mobile-320.png`, `companion-citation-mobile-390.png` |

The captured page also checks the layout on mobile widths 320 and 390 pixels. The 320-pixel screenshot is from the companion learning flow.

## Demonstration videos

- [`game-round-reaction-desktop-1440.webm`](game-round-reaction-desktop-1440.webm) and [`game-round-reaction-mobile-390.webm`](game-round-reaction-mobile-390.webm): question → keyboard answer → fixture-scored result → Bubi clap.
- [`companion-study-flow-desktop-1440.webm`](companion-study-flow-desktop-1440.webm) and [`companion-study-flow-mobile-390.webm`](companion-study-flow-mobile-390.webm): explanation beat → speech start/end → stop on step change → open cited source.

Each browser scenario passed without a `pageerror`. The individual Playwright cases assert the observed fixture API method, path, and status.
