// Target poses for the 3D Bubi, one per clip of the companion contract. Pure functions of time.
import type { Animation } from "@deep-notes/shared";

export type Pose = {
  lift: number; stretch: number; lean: number; spin: number; sway: number;
  nod: number; turn: number; tilt: number;
  leftRaise: number; rightRaise: number; leftForward: number; rightForward: number;
  slide: number; step: number; elbow: number;
};

export const REST: Pose = { lift: 0, stretch: 1, lean: 0, spin: 0, sway: 0, nod: 0, turn: 0, tilt: 0, leftRaise: 0.35, rightRaise: 0.35, leftForward: 0, rightForward: 0, slide: 0, step: 0, elbow: 0.25 };

export const GESTURE_SECONDS = 2.6;

/** Things Bubi does on its own while nothing else is happening. */
export const IDLE_ACTIONS: readonly Animation[] = ["wave", "jump", "dance", "think", "shrug", "lean_in", "nod", "celebrate", "clap", "raise_hand", "point_up", "read_book", "hold_magnifier", "write_on_board"];
const UP = 2.7;
const OUT = 1.6;

/** `since` is seconds since the clip started, `time` is a running clock for breathing. */
export function poseFor(clip: Animation, since: number, time: number): Pose {
  const breath = Math.sin(time * 2.1);
  const rest: Pose = { ...REST, stretch: 1 + breath * 0.018, lift: breath * 0.012, sway: Math.sin(time * 0.7) * 0.025, leftRaise: 0.35 + breath * 0.05, rightRaise: 0.35 + breath * 0.05 };
  if (clip === "sleepy") return { ...rest, nod: 0.28 + Math.sin(time * 1.1) * 0.05, tilt: 0.16, stretch: 0.97 };
  if (clip === "idle" || since > GESTURE_SECONDS) return rest;

  const wave = Math.sin(since * 11);
  const slow = Math.sin(since * 5);
  const hop = Math.abs(Math.sin(since * 6));
  const clips: Partial<Record<Animation, Partial<Pose>>> = {
    wave: { rightRaise: UP + wave * 0.32, tilt: -0.08, elbow: 0.5 + wave * 0.4, sway: slow * 0.08 },
    nod: { nod: Math.sin(since * 9) * 0.2 },
    shake_head: { turn: Math.sin(since * 10) * 0.38 },
    think: { tilt: 0.2 + slow * 0.05, nod: -0.12, rightRaise: 1.1, rightForward: -1.5, elbow: 1.5, slide: slow * 0.1, step: wave * 0.18 },
    point_left: { leftRaise: OUT, turn: -0.3, tilt: 0.06 },
    point_right: { rightRaise: OUT, turn: 0.3, tilt: -0.06 },
    point_up: { rightRaise: UP, nod: -0.14 },
    lean_in: { lean: 0.28, nod: -0.1, lift: -0.04 },
    read_book: { leftForward: -1.25, rightForward: -1.25, leftRaise: 0.15, rightRaise: 0.15, nod: 0.24, turn: slow * 0.1 },
    hold_magnifier: { rightForward: -1.6, rightRaise: 0.5, lean: 0.16, tilt: -0.14 },
    write_on_board: { rightRaise: 2.1 + wave * 0.18, rightForward: -0.35 + slow * 0.25, turn: 0.18 },
    raise_hand: { rightRaise: UP + 0.15, stretch: 1.06 },
    shrug: { leftRaise: 1.25, rightRaise: 1.25, tilt: 0.14, lift: 0.04 },
    thumbs_up: { rightRaise: 2.0, rightForward: -0.6, nod: Math.sin(since * 6) * 0.1 },
    clap: { leftForward: -1.45, rightForward: -1.45, leftRaise: 0.1 - Math.abs(wave) * 0.45, rightRaise: 0.1 - Math.abs(wave) * 0.45, lift: hop * 0.04 },
    celebrate: { leftRaise: UP + wave * 0.2, rightRaise: UP - wave * 0.2, lift: hop * 0.22, stretch: 0.96 + hop * 0.1 },
    jump: { lift: hop * 0.42, stretch: 0.84 + hop * 0.3, leftRaise: 1.4 + hop, rightRaise: 1.4 + hop, step: wave * 0.12 },
    sad: { nod: 0.3, stretch: 0.94, lift: -0.06, leftRaise: 0.1, rightRaise: 0.1 },
    facepalm: { rightForward: -2.3, rightRaise: 0.55, nod: 0.25 },
    dance: { sway: slow * 0.26, spin: Math.min(1, since / 2.2) * Math.PI * 2, slide: slow * 0.18, lift: hop * 0.16, leftRaise: 1.6 + slow, rightRaise: 1.6 - slow, step: slow * 0.45, elbow: 0.8 + wave * 0.3 },
  };
  return { ...rest, ...clips[clip] };
}
