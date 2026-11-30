import { useEffect, useRef, useState } from "react";
import type { WorldPose, WorldPresence } from "@deep-notes/shared";
import { api } from "@/lib/api";

export type WorldPlayer = WorldPresence["players"][number] & { observedAt: number };

export function useWorldPresence(notebookId: string, enabled: boolean) {
  const pose = useRef<WorldPose | null>(null);
  const players = useRef<WorldPlayer[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    const tabId = crypto.randomUUID();
    const path = `/notebooks/${notebookId}/world/presence`;
    const controller = new AbortController();
    let sending: Promise<unknown> | undefined;
    let polling = false;
    let lastSent = -Infinity;
    let previous: WorldPose | null = null;

    const tick = () => {
      if (document.hidden || controller.signal.aborted) return;
      if (!polling) {
        polling = true;
        void api<WorldPresence>(path, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]) }).then(({ players: active }) => {
          if (controller.signal.aborted) return;
          const observedAt = performance.now();
          players.current = active.map((player) => ({ ...player, observedAt }));
          setOnline(true);
        }).catch(() => {
          if (!controller.signal.aborted) setOnline(false);
        }).finally(() => { polling = false; });
      }
      const next = pose.current;
      const now = performance.now();
      if (!next || sending || now - lastSent < 200) return;
      const changed = !previous || next.moving || previous.moving !== next.moving
        || previous.area !== next.area || Math.hypot(previous.x - next.x, previous.z - next.z) > 0.02
        || Math.abs(previous.yaw - next.yaw) > 0.02;
      if (!changed && now - lastSent < 5000) return;
      lastSent = now;
      sending = api(path, { method: "PUT", body: JSON.stringify({ tabId, pose: next }), signal: AbortSignal.timeout(3000) })
        .then(() => { previous = next; })
        .catch(() => { if (!controller.signal.aborted) setOnline(false); })
        .finally(() => { sending = undefined; });
    };

    const leave = () => {
      void api(`${path}?tabId=${tabId}`, { method: "DELETE", keepalive: true }).catch(() => {});
    };
    const timer = window.setInterval(tick, 200);
    window.addEventListener("pagehide", leave);
    tick();
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      pose.current = null;
      players.current = [];
      if (sending) void sending.finally(leave);
      else leave();
    };
  }, [enabled, notebookId]);

  return { pose, players, online };
}
