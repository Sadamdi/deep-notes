import { describe, expect, it, vi } from "vitest";
import { createSpeechController, type SpeechPlaybackState } from "./readAloud";

function utterance() {
  return { onstart: null, onend: null, onerror: null } as unknown as SpeechSynthesisUtterance;
}

describe("companion read-aloud playback", () => {
  it("starts the matching beat and returns to a quiet state when audio ends", () => {
    const states: SpeechPlaybackState[] = [];
    const audio = { cancel: vi.fn(), speak: vi.fn() } as unknown as SpeechSynthesis;
    const spoken = utterance();
    const player = createSpeechController(audio, (state) => states.push(state), () => spoken);

    player.speak("Langkah pertama", 0);
    spoken.onstart?.(new Event("start") as SpeechSynthesisEvent);
    expect(states.at(-1)).toEqual({ beatIndex: 0, status: "speaking" });
    spoken.onend?.(new Event("end") as SpeechSynthesisEvent);
    expect(states.at(-1)).toEqual({ beatIndex: null, status: "finished" });
    expect(audio.speak).toHaveBeenCalledWith(spoken);
  });

  it("keeps newer audio active when an older utterance ends late", () => {
    const states: SpeechPlaybackState[] = [];
    const audio = { cancel: vi.fn(), speak: vi.fn() } as unknown as SpeechSynthesis;
    const first = utterance();
    const clips = [first, utterance()];
    const player = createSpeechController(audio, (state) => states.push(state), () => clips.shift()!);

    player.speak("Langkah pertama", 0);
    player.speak("Langkah kedua", 1);
    const stateCount = states.length;
    first.onend?.(new Event("end") as SpeechSynthesisEvent);
    expect(states).toHaveLength(stateCount);
  });

  it("reports speech errors and browser fallback without hiding the text", () => {
    const states: SpeechPlaybackState[] = [];
    const spoken = utterance();
    const audio = { cancel: vi.fn(), speak: vi.fn() } as unknown as SpeechSynthesis;
    const player = createSpeechController(audio, (state) => states.push(state), () => spoken);

    player.speak("Penjelasan tetap tertulis", 1);
    spoken.onerror?.({ error: "audio-busy" } as SpeechSynthesisErrorEvent);
    expect(states.at(-1)).toEqual({ beatIndex: null, status: "error" });

    const unsupported = createSpeechController(null, (state) => states.push(state));
    unsupported.speak("Penjelasan", 0);
    expect(states.at(-1)).toEqual({ beatIndex: null, status: "unsupported" });
  });

  it("cancels playback when a new step or page cleanup stops it", () => {
    const states: SpeechPlaybackState[] = [];
    const audio = { cancel: vi.fn(), speak: vi.fn() } as unknown as SpeechSynthesis;
    const spoken = utterance();
    const player = createSpeechController(audio, (state) => states.push(state), () => spoken);

    player.speak("Langkah pertama", 0);
    player.stop();
    spoken.onend?.(new Event("end") as SpeechSynthesisEvent);
    expect(states.at(-1)).toEqual({ beatIndex: null, status: "stopped" });
    player.speak("Langkah baru", 1);
    player.dispose();
    expect(audio.cancel).toHaveBeenCalledTimes(4);
  });
});
