// Bubi as the teacher at the chalkboard: explains the chosen topic from the same source, step by step.
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Volume2, VolumeX } from "lucide-react";
import type { ExplainPerformanceResponse, ExplainRequest } from "@deep-notes/shared";
import { Button } from "@/components/ui/button";
import { BubiMascot } from "@/components/shared/BubiMascot";
import { BubiLoading } from "@/components/shared/PageStates";
import { SourcePageDialog } from "@/features/sources/SourcePageDialog";
import { api } from "@/lib/api";

export const teachQuestion = (topic: string) => `Ajarkan topik "${topic.slice(0, 200)}" seperti guru di depan kelas, dari yang paling dasar.`;

type Props = {
  notebookId: string;
  sourceId: string;
  sourceTitle: string;
  topic: { id: string; label: string; page: number | null };
  nextTopic?: { id: string; label: string };
  onNext: (id: string) => void;
};

export function TeacherPanel({ notebookId, sourceId, sourceTitle, topic, nextTopic, onNext }: Props) {
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const explain = useMutation({
    mutationFn: async (level: ExplainRequest["level"]) => {
      const ask = (sourceIds?: string[]) => api<ExplainPerformanceResponse>(`/notebooks/${notebookId}/companion/explain`, { method: "POST", body: JSON.stringify({ question: teachQuestion(topic.label), style: "teacher", level, ...(sourceIds ? { sourceIds } : {}) }) });
      const fromSource = await ask([sourceId]);
      // a concept map can name a topic its source only lists; then teach it from the rest of the workspace
      if (fromSource.performance.grounded) return { ...fromSource, wider: false };
      return { ...(await ask()), wider: true };
    },
    onSuccess: () => { setStep(0); setUnderstood(false); },
  });
  const lesson = explain.data?.performance;
  const beat = lesson?.beats[step];
  const citation = beat && beat.citation !== null ? lesson?.citations[beat.citation] : undefined;

  // a new topic starts a new lesson
  useEffect(() => { explain.reset(); setStep(0); setUnderstood(false); }, [topic.id]);

  useEffect(() => {
    if (!voice || !beat || !("speechSynthesis" in window)) return;
    const speech = new SpeechSynthesisUtterance(beat.say);
    speech.lang = "id-ID";
    window.speechSynthesis.speak(speech);
    return () => window.speechSynthesis.cancel();
  }, [voice, beat?.say]);

  const last = lesson ? step >= lesson.beats.length - 1 : false;
  return (
    <div className="flex flex-col items-center gap-3 self-start lg:sticky lg:top-4">
      <BubiMascot
        animation={explain.isPending ? "think" : understood ? "celebrate" : beat?.animation ?? "point_up"}
        animationKey={`${topic.id}:${lesson?.id}:${step}:${understood}`}
        className="h-40"
        decorative
        emotion={understood ? "semangat" : beat?.emotion ?? "antusias"}
        speaking={Boolean(beat) && !understood}
        three
      />
      <div aria-live="polite" className="w-full space-y-3 rounded-2xl border bg-card p-4 text-sm leading-6">
        <p className="font-bold text-navy">{topic.label}</p>
        {explain.isPending ? <BubiLoading label="Bubi sedang menyiapkan pelajaran…" variant="compact" />
          : understood ? <p>Mantap! Kita lanjut kalau kamu siap.</p>
          : beat ? <>{explain.data?.wider && lesson?.grounded && step === 0 && <p className="rounded-xl bg-secondary/50 px-3 py-2 text-xs text-navy">{sourceTitle} hanya menyebut topik ini, jadi Bubi menjelaskannya dari materi lain di workspace.</p>}<p>{beat.say}</p></>
          : <p className="text-muted-foreground">Mau aku jelaskan topik ini dari sumbernya?</p>}
        {explain.isError && <p className="text-destructive" role="alert">{explain.error.message}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {!lesson && <Button disabled={explain.isPending} onClick={() => explain.mutate("normal")} size="sm" type="button">Ajari aku</Button>}
          {lesson && !understood && (
            <>
              <Button disabled={step === 0} onClick={() => setStep(step - 1)} size="sm" type="button" variant="outline">Mundur</Button>
              <span className="text-xs text-muted-foreground">{step + 1} / {lesson.beats.length}</span>
              {!last && <Button onClick={() => setStep(step + 1)} size="sm" type="button">Lanjut</Button>}
            </>
          )}
          {last && !understood && (
            <>
              <Button onClick={() => setUnderstood(true)} size="sm" type="button">Sudah paham</Button>
              <Button disabled={explain.isPending} onClick={() => explain.mutate("simple")} size="sm" type="button" variant="outline">Lebih sederhana</Button>
            </>
          )}
          {understood && nextTopic && <Button onClick={() => onNext(nextTopic.id)} size="sm" type="button">Topik berikutnya: {nextTopic.label}</Button>}
          <Button aria-label={voice ? "Matikan suara Bubi" : "Nyalakan suara Bubi"} aria-pressed={voice} onClick={() => setVoice(!voice)} size="icon" type="button" variant="ghost">{voice ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}</Button>
        </div>
        <SourcePageDialog notebookId={notebookId} page={citation?.page ?? topic.page} sourceId={citation?.sourceId ?? sourceId} sourceTitle={citation?.sourceTitle ?? sourceTitle} />
      </div>
    </div>
  );
}
