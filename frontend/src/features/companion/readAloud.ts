export type SpeechStatus = "idle" | "speaking" | "finished" | "error" | "unsupported" | "stopped";
export type SpeechPlaybackState = { beatIndex: number | null; status: SpeechStatus };

type SpeechOutput = Pick<SpeechSynthesis, "cancel" | "speak">;

export function createSpeechController(
  output: SpeechOutput | null,
  onState: (state: SpeechPlaybackState) => void,
  createUtterance = (text: string) => new SpeechSynthesisUtterance(text),
) {
  let current: SpeechSynthesisUtterance | null = null;

  function stop(status: SpeechStatus = "stopped") {
    const wasSpeaking = current !== null;
    current = null;
    output?.cancel();
    onState({ beatIndex: null, status: wasSpeaking ? status : "idle" });
  }

  function speak(text: string, beatIndex: number) {
    stop("stopped");
    if (!output) {
      onState({ beatIndex: null, status: "unsupported" });
      return;
    }

    const utterance = createUtterance(text);
    current = utterance;
    utterance.onstart = () => {
      if (current === utterance) onState({ beatIndex, status: "speaking" });
    };
    utterance.onend = () => {
      if (current !== utterance) return;
      current = null;
      onState({ beatIndex: null, status: "finished" });
    };
    utterance.onerror = () => {
      if (current !== utterance) return;
      current = null;
      onState({ beatIndex: null, status: "error" });
    };

    try {
      output.speak(utterance);
    } catch {
      current = null;
      onState({ beatIndex: null, status: "error" });
    }
  }

  return {
    speak,
    stop,
    dispose() {
      current = null;
      output?.cancel();
    },
  };
}
