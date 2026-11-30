import type { Db } from "../db/index.js";
import type { NotificationItem } from "@deep-notes/shared";

export type NotificationKind = NotificationItem["kind"];

export async function createNotification(db: Pick<Db, "query">, input: {
  recipientId: string;
  actorId?: string | null;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
}): Promise<void> {
  if (input.actorId === input.recipientId) return;
  await db.query(
    "INSERT INTO notifications(recipient_id, actor_id, kind, title, body, href) VALUES ($1,$2,$3,$4,$5,$6)",
    [input.recipientId, input.actorId ?? null, input.kind, input.title, input.body, input.href],
  );
}
