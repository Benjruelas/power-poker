"use client";

import { useEffect, useRef, useState } from "react";

import { useAppStore } from "@/lib/store";
import type { ScreenListsDocument } from "@/lib/screens/types";

const POLL_MS = 20_000;

async function fetchScreens(): Promise<ScreenListsDocument> {
  const res = await fetch("/api/screens", { cache: "no-store" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Failed to load screens (${res.status})`);
  }
  return (await res.json()) as ScreenListsDocument;
}

export async function patchScreenListVisible(
  id: string,
  visible: boolean
): Promise<ScreenListsDocument> {
  const res = await fetch("/api/screens", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, visible }),
  });
  const data = (await res.json()) as ScreenListsDocument & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Update failed (${res.status})`);
  }
  return data;
}

/**
 * Loads agent-built screen lists from Vercel Blob (team-wide, not per-user).
 */
export function ScreenListsSync() {
  const applyingRemote = useRef(false);
  const versionRef = useRef(0);
  const [status, setStatus] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState("");

  const applyRemote = (doc: ScreenListsDocument) => {
    applyingRemote.current = true;
    versionRef.current = doc.version;
    useAppStore.setState({
      screenLists: doc.lists,
      screensVersion: doc.version,
      screensUpdatedAt: doc.updatedAt,
      screensHydrated: true,
    });
    queueMicrotask(() => {
      applyingRemote.current = false;
    });
  };

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const doc = await fetchScreens();
        if (cancelled) return;
        applyRemote(doc);
        setStatus("live");
        setError("");
      } catch (e) {
        if (cancelled) return;
        setStatus("error");
        setError(e instanceof Error ? e.message : "Failed to load screens");
        useAppStore.setState({ screensHydrated: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (useAppStore.getState().screensSyncing) return;
      void (async () => {
        try {
          const doc = await fetchScreens();
          if (doc.version !== versionRef.current) {
            applyRemote(doc);
            setStatus("live");
            setError("");
          }
        } catch {
          /* keep last good state */
        }
      })();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    useAppStore.setState({
      screensStatus: status,
      screensError: error,
    });
  }, [status, error]);

  return null;
}