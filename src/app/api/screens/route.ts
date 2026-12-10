import { requireFullRole } from "@/lib/auth/requestRole";
import { enforceIpRateLimit } from "@/lib/landrecords/rateLimit";
import { readScreenLists, writeScreenLists } from "@/lib/screens/blobStore";
import { normalizeScreenLists } from "@/lib/screens/sharedScreens";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireFullRole();
  if (auth instanceof Response) return auth;

  const limited = enforceIpRateLimit(request, "screens-get", 120, 60);
  if (limited) return limited;

  try {
    const doc = await readScreenLists();
    return Response.json(doc, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("screens GET", e);
    return Response.json(
      { error: e instanceof Error ? e.message : "Failed to load screens" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireFullRole();
  if (auth instanceof Response) return auth;

  const limited = enforceIpRateLimit(request, "screens-patch", 60, 60);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const id = b.id != null ? String(b.id).trim() : "";
  if (!id || typeof b.visible !== "boolean") {
    return Response.json(
      { error: "id (string) and visible (boolean) required" },
      { status: 400 }
    );
  }

  try {
    const doc = await readScreenLists();
    let found = false;
    const lists = doc.lists.map((list) => {
      if (list.id !== id) return list;
      found = true;
      return { ...list, visible: b.visible as boolean };
    });
    if (!found) {
      return Response.json({ error: "list not found" }, { status: 404 });
    }
    const saved = await writeScreenLists({
      version: doc.version + 1,
      updatedAt: new Date().toISOString(),
      lists,
    });
    return Response.json(saved, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("screens PATCH", e);
    return Response.json(
      { error: e instanceof Error ? e.message : "Failed to update screen" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireFullRole();
  if (auth instanceof Response) return auth;

  const limited = enforceIpRateLimit(request, "screens-delete", 30, 60);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }
  const id =
    (body as Record<string, unknown>).id != null
      ? String((body as Record<string, unknown>).id).trim()
      : "";
  if (!id) {
    return Response.json({ error: "id required" }, { status: 400 });
  }

  try {
    const doc = await readScreenLists();
    const lists = doc.lists.filter((l) => l.id !== id);
    if (lists.length === doc.lists.length) {
      return Response.json({ error: "list not found" }, { status: 404 });
    }
    const saved = await writeScreenLists(
      normalizeScreenLists({
        version: doc.version + 1,
        updatedAt: new Date().toISOString(),
        lists,
      })
    );
    return Response.json(saved, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("screens DELETE", e);
    return Response.json(
      { error: e instanceof Error ? e.message : "Failed to delete screen" },
      { status: 500 }
    );
  }
}