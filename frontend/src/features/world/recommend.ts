// Rule-based study suggestion for the 3D rooms. The AI writes the questions and explanations; this only picks what next.
import type { CreateSessionInput, KnowledgeGaps } from "@deep-notes/shared";

type GameType = NonNullable<CreateSessionInput["gameTypes"]>[number];
export type Suggestion = { topic: string | null; gameTypes: GameType[] | undefined; reason: string; question: string };

export function suggestStudy(gaps: KnowledgeGaps["gaps"]): Suggestion {
  // weakest first: share of wrong answers, weighted by how many members missed it
  const worst = [...gaps].filter((gap) => gap.missed > 0).sort((a, b) => b.missRatePercent * b.membersMissed - a.missRatePercent * a.membersMissed)[0];
  if (!worst) return { topic: null, gameTypes: undefined, reason: "Belum ada topik lemah yang tercatat. Mulai dengan sesi campuran.", question: "Apa ide utama dari materi workspace ini?" };
  const hard = worst.missRatePercent >= 60;
  return {
    topic: worst.topic,
    // mostly wrong: start with recognition; partly wrong: practise recall
    gameTypes: hard ? ["mcq", "tf"] : ["fill", "match", "teach"],
    reason: `Topik "${worst.topic}" salah ${worst.missRatePercent}% (${worst.membersMissed} anggota).`,
    question: `Jelaskan ${worst.topic} dengan contoh sederhana.`,
  };
}
