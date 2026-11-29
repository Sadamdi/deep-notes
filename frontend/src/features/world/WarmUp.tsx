// A short recap with Bubi before playing: key points from the same material the games are made from.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import type { ExplainPerformanceResponse } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { BubiMascot } from "@/components/shared/BubiMascot";
import { BubiLoading } from "@/components/shared/PageStates";
import { SourcePageDialog } from "@/features/sources/SourcePageDialog";
import { api } from "@/lib/api";

export const warmUpQuestion = (topic?: string | null) =>
  `Sebutkan tiga poin inti ${topic?.trim() ? `tentang ${topic.trim()}` : "dari materi ini"} sebagai pemanasan sebelum latihan.`;

export function WarmUp({ notebookId, topic, sourceIds }: { notebookId: string; topic?: string | null; sourceIds?: string[] | null }) {
  const [step, setStep] = useState(0);
  const recap = useMutation({
    mutationFn: () => api<ExplainPerformanceResponse>(`/notebooks/${notebookId}/companion/explain`, { method: "POST", body: JSON.stringify({ question: warmUpQuestion(topic), style: "friend", level: "simple", ...(sourceIds?.length ? { sourceIds } : {}) }) }),
    onSuccess: () => setStep(0),
  });
  const lesson = recap.data?.performance;
  const beat = lesson?.beats[step];
  const citation = beat && beat.citation !== null ? lesson?.citations[beat.citation] : undefined;

  return (
    <section aria-label="Pemanasan bareng Bubi" className="rounded-3xl border bg-card p-4 text-foreground">
      <div className="flex items-start gap-3">
        <BubiMascot animation={recap.isPending ? "think" : beat?.animation ?? "wave"} animationKey={`${lesson?.id}:${step}`} className="h-24 shrink-0" decorative emotion={beat?.emotion ?? "antusias"} speaking={Boolean(beat)} three={Boolean(lesson)} />
        <div className="min-w-0 flex-1 space-y-2">
          <h2 className="font-bold text-navy">Pemanasan bareng Bubi</h2>
          <div aria-live="polite" className="text-sm leading-6">
            {recap.isPending ? <BubiLoading label="Bubi sedang merangkum materimu…" variant="compact" /> : beat ? beat.say : "Intip dulu poin penting dari materimu, baru main."}
          </div>
          {recap.isError && <p className="text-sm text-destructive" role="alert">{recap.error.message}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {!lesson && <Button disabled={recap.isPending} onClick={() => recap.mutate()} size="sm" type="button" variant="outline"><Sparkles aria-hidden="true" />Mulai pemanasan</Button>}
            {lesson && lesson.beats.length > 1 && (
              <>
                <span className="text-xs text-muted-foreground">Poin {step + 1} dari {lesson.beats.length}</span>
                <Button onClick={() => setStep((step + 1) % lesson.beats.length)} size="sm" type="button">{step + 1 < lesson.beats.length ? "Poin berikutnya" : "Ulangi"}</Button>
              </>
            )}
            {citation && citation.page !== null && <SourcePageDialog notebookId={notebookId} page={citation.page} sourceId={citation.sourceId} sourceTitle={citation.sourceTitle} />}
          </div>
        </div>
      </div>
    </section>
  );
}
