import type { ScreenCriteria, ScreenList, ScreenListsDocument } from "./types";

export const SCREEN_LISTS_BLOB_PATH = "power-poker/screen-lists.json";

const STRAY_TEST_SCREEN_ID = "screen_mxhtsx3b_2u4xi6";

export function emptyScreenLists(): ScreenListsDocument {
  return {
    version: 0,
    updatedAt: new Date(0).toISOString(),
    lists: [],
  };
}

export function isScreenListsDocument(v: unknown): v is ScreenListsDocument {
  if (!v || typeof v !== "object") return false;
  const d = v as ScreenListsDocument;
  return typeof d.version === "number" && Array.isArray(d.lists);
}

function normalizeItem(
  raw: unknown
): ScreenList["items"][number] | null {
  if (!raw || typeof raw !== "object") return null;
  const i = raw as Record<string, unknown>;
  const parcelId = i.parcelId != null ? String(i.parcelId).trim() : "";
  if (!parcelId) return null;
  const lat = Number(i.latitude);
  const lng = Number(i.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const acres =
    i.acres == null || i.acres === ""
      ? null
      : Number.isFinite(Number(i.acres))
        ? Number(i.acres)
        : null;
  return {
    parcelId,
    lrid: i.lrid != null && String(i.lrid).trim() ? String(i.lrid) : undefined,
    address: i.address != null ? String(i.address) : parcelId,
    acres,
    latitude: lat,
    longitude: lng,
    substationId:
      i.substationId != null ? String(i.substationId) : "",
    substationName:
      i.substationName != null ? String(i.substationName) : "",
  };
}

function normalizeList(raw: unknown): ScreenList | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Record<string, unknown>;
  const id = l.id != null ? String(l.id).trim() : "";
  const name = l.name != null ? String(l.name).trim() : "";
  if (!id || !name) return null;
  if (id === STRAY_TEST_SCREEN_ID) return null;

  const criteria = l.criteria as ScreenCriteria | undefined;
  if (!criteria?.substations || !criteria?.parcels) return null;

  const items: ScreenList["items"] = [];
  if (Array.isArray(l.items)) {
    for (const row of l.items) {
      const item = normalizeItem(row);
      if (item) items.push(item);
    }
  }

  return {
    id,
    name,
    createdAt:
      typeof l.createdAt === "string"
        ? l.createdAt
        : new Date().toISOString(),
    criteria,
    visible: l.visible === true,
    sitesChecked:
      typeof l.sitesChecked === "number" && Number.isFinite(l.sitesChecked)
        ? l.sitesChecked
        : 0,
    truncated: l.truncated === true,
    items,
  };
}

export function normalizeScreenLists(doc: ScreenListsDocument): ScreenListsDocument {
  const lists: ScreenList[] = [];
  for (const raw of doc.lists ?? []) {
    const list = normalizeList(raw);
    if (list) lists.push(list);
  }
  return {
    version: doc.version,
    updatedAt: doc.updatedAt || new Date().toISOString(),
    lists,
  };
}