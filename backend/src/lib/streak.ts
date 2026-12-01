import type { Db } from "../db/index.js";

/** The study day in Indonesian western time (WIB): a day starts at midnight in Jakarta, not at 07:00 as UTC would. */
export function studyDay(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function previousStudyDay(at = new Date()): string {
  return studyDay(new Date(at.getTime() - 86_400_000));
}

/** Streak after studying today, given the last day studied and the streak stored then. */
export function nextStreak(prev: { streak: number; last_play_date: string | null } | undefined, today = studyDay(), yesterday = previousStudyDay()): number {
  if (!prev || !prev.last_play_date) return 1;
  if (prev.last_play_date === today) return Math.max(1, prev.streak);
  if (prev.last_play_date === yesterday) return prev.streak + 1;
  return 1;
}

/**
 * Marks today as a study day for the streak. Any practice counts: a game round, a quiz, a practice or an exam.
 * Points and the finished-session count stay with finishing a game session.
 */
export async function touchStudyDay(db: Pick<Db, "query">, userId: string): Promise<number> {
  const today = studyDay();
  const rows = await db.query<{ streak: number; last_play_date: string | null }>("SELECT streak, last_play_date::text FROM user_stats WHERE user_id = $1", [userId]);
  const streak = nextStreak(rows[0], today);
  await db.query(
    `INSERT INTO user_stats(user_id, points, streak, best_streak, last_play_date, sessions_played) VALUES ($1, 0, $2, $2, $3, 0)
     ON CONFLICT (user_id) DO UPDATE SET streak = $2, best_streak = GREATEST(user_stats.best_streak, $2), last_play_date = $3`,
    [userId, streak, today],
  );
  return streak;
}
