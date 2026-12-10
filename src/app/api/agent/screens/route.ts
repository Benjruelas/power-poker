import { enforceIpRateLimit } from "@/lib/landrecords/rateLimit";
import { mutateScreenListsWithRetry, readScreenLists } from "@/lib/screens/blobStore";
import {
  dedupeScreenItems,
  parseScreenRequestBody,
  runScreen,
} from "@/lib/screens/runScreen";
import {
  AGENT_SCREENS_RATE_LIMIT_PER_MINUTE,
  type ScreenList,
} from "@/lib/screens/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const RATE_WINDOW_SEC = 60;

function newScreenId(): string {
  return `screen_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>
) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

/**
 * Agent-only: run a bounded substation→parcel screen and save a named list.
 * Auth: Authorization Bearer AGENT_API_TOKEN (enforced in middleware).
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(
    request,
    "agent-screens",
    AGENT_SCREENS_RATE_LIMIT_PER_MINUTE,
    RATE_WINDOW_SEC
  );
  if (limited) return limited;

  const apiKey = process.env.LANDRECORDS_API_KEY?.trim();
  if (!apiKey) {
    return jsonResponse(
      { error: "LANDRECORDS_API_KEY is not configured" },
      503
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const parsed = parseScreenRequestBody(body);
  if (!parsed) {
    return jsonResponse(
      {
        error:
          "criteria required (substations + parcels). name required unless listId is set.",
      },
      400
    );
  }

  try {
    const result = await runScreen(parsed.criteria, { apiKey });

    let list: ScreenList;

    if (parsed.listId) {
      const doc = await readScreenLists();
      const existing = doc.lists.find((l) => l.id === parsed.listId);
      if (!existing) {
        return jsonResponse({ error: "list not found", listId: parsed.listId }, 404);
      }

      const saved = await mutateScreenListsWithRetry((current) => {
        const idx = current.lists.findIndex((l) => l.id === parsed.listId);
        if (idx < 0) throw new Error("list not found");
        const prev = current.lists[idx]!;
        const merged: ScreenList = {
          ...prev,
          sitesChecked: prev.sitesChecked + result.sitesChecked,
          truncated: result.nextOffset != null,
          items: dedupeScreenItems(prev.items, result.items),
        };
        const lists = [...current.lists];
        lists[idx] = merged;
        return { ...current, lists };
      });

      list = saved.lists.find((l) => l.id === parsed.listId)!;
    } else {
      list = {
        id: newScreenId(),
        name: parsed.name!,
        createdAt: new Date().toISOString(),
        criteria: parsed.criteria,
        visible: false,
        sitesChecked: result.sitesChecked,
        truncated: result.truncated,
        items: result.items,
      };

      await mutateScreenListsWithRetry((current) => ({
        ...current,
        lists: [list, ...current.lists],
      }));
    }

    return jsonResponse(
      {
        id: list.id,
        name: list.name,
        matchCount: result.matchCount,
        offset: result.offset,
        nextOffset: result.nextOffset,
        sitesChecked: result.sitesChecked,
        truncated: result.truncated,
        items: result.items,
        diagnostics: result.diagnostics,
        siteDiagnostics: result.siteDiagnostics,
        rateLimit: {
          limitPerMinute: AGENT_SCREENS_RATE_LIMIT_PER_MINUTE,
          windowSeconds: RATE_WINDOW_SEC,
          concurrencyNote:
            "No server-side request queue; run pages sequentially. One active POST per token is safest for blob appends.",
        },
      },
      201
    );
  } catch (e) {
    console.error("agent screens POST", e);
    return jsonResponse(
      { error: e instanceof Error ? e.message : "Screen failed" },
      500
    );
  }
}