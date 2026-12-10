import { enforceIpRateLimit } from "@/lib/landrecords/rateLimit";
import { readScreenLists, writeScreenLists } from "@/lib/screens/blobStore";
import { parseScreenRequestBody, runScreen } from "@/lib/screens/runScreen";
import type { ScreenList } from "@/lib/screens/types";

export const runtime = "nodejs";
export const maxDuration = 300;

function newScreenId(): string {
  return `screen_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/**
 * Agent-only: run a bounded substation→parcel screen and save a named list.
 * Auth: Authorization Bearer AGENT_API_TOKEN (enforced in middleware).
 */
export async function POST(request: Request) {
  const limited = enforceIpRateLimit(request, "agent-screens", 20, 60);
  if (limited) return limited;

  const apiKey = process.env.LANDRECORDS_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: "LANDRECORDS_API_KEY is not configured" },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = parseScreenRequestBody(body);
  if (!parsed) {
    return Response.json(
      {
        error:
          "name and criteria required (substations + parcels rule objects)",
      },
      { status: 400 }
    );
  }

  try {
    const result = await runScreen(parsed.criteria, { apiKey });
    const list: ScreenList = {
      id: newScreenId(),
      name: parsed.name,
      createdAt: new Date().toISOString(),
      criteria: parsed.criteria,
      visible: false,
      sitesChecked: result.sitesChecked,
      truncated: result.truncated,
      items: result.items,
    };

    const doc = await readScreenLists();
    const next = {
      version: doc.version + 1,
      updatedAt: new Date().toISOString(),
      lists: [list, ...doc.lists],
    };
    await writeScreenLists(next);

    return Response.json(
      {
        id: list.id,
        name: list.name,
        matchCount: result.matchCount,
        sitesChecked: result.sitesChecked,
        truncated: result.truncated,
        items: result.items,
        diagnostics: result.diagnostics,
        siteDiagnostics: result.siteDiagnostics,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    console.error("agent screens POST", e);
    return Response.json(
      { error: e instanceof Error ? e.message : "Screen failed" },
      { status: 500 }
    );
  }
}