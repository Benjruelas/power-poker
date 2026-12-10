import { get, put } from "@vercel/blob";

import {
  emptyScreenLists,
  isScreenListsDocument,
  normalizeScreenLists,
  SCREEN_LISTS_BLOB_PATH,
} from "./sharedScreens";
import type { ScreenListsDocument } from "./types";

function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

async function streamToJson(stream: ReadableStream<Uint8Array>): Promise<unknown> {
  const res = new Response(stream);
  return res.json();
}

export async function readScreenLists(): Promise<ScreenListsDocument> {
  if (!blobConfigured()) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  }

  const result = await get(SCREEN_LISTS_BLOB_PATH, {
    access: "private",
    useCache: false,
  });
  if (!result?.stream) return emptyScreenLists();

  try {
    const data = await streamToJson(result.stream);
    if (isScreenListsDocument(data)) {
      const normalized = normalizeScreenLists({
        version: data.version,
        updatedAt: data.updatedAt || new Date().toISOString(),
        lists: data.lists,
      });
      if (normalized.lists.length !== data.lists.length) {
        try {
          await writeScreenLists({
            ...normalized,
            version: data.version + 1,
            updatedAt: new Date().toISOString(),
          });
        } catch {
          /* best-effort purge */
        }
      }
      return normalized;
    }
  } catch (e) {
    console.error("screen lists parse error", e);
  }
  return emptyScreenLists();
}

export async function writeScreenLists(
  doc: ScreenListsDocument
): Promise<ScreenListsDocument> {
  if (!blobConfigured()) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  }

  const next = normalizeScreenLists({
    version: doc.version,
    updatedAt: doc.updatedAt,
    lists: doc.lists,
  });

  await put(SCREEN_LISTS_BLOB_PATH, JSON.stringify(next), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
  return next;
}

export class ScreenListsVersionConflict extends Error {
  constructor() {
    super("version_conflict");
    this.name = "ScreenListsVersionConflict";
  }
}

/**
 * Read-modify-write with version check so sequential page appends do not drop items.
 */
export async function mutateScreenLists(
  mutate: (doc: ScreenListsDocument) => ScreenListsDocument,
  opts?: { expectedVersion?: number }
): Promise<ScreenListsDocument> {
  const current = await readScreenLists();
  if (
    opts?.expectedVersion != null &&
    opts.expectedVersion !== current.version
  ) {
    throw new ScreenListsVersionConflict();
  }
  const next = mutate(current);
  return writeScreenLists({
    ...next,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  });
}

export async function mutateScreenListsWithRetry(
  mutate: (doc: ScreenListsDocument) => ScreenListsDocument,
  maxAttempts = 5
): Promise<ScreenListsDocument> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const current = await readScreenLists();
      return mutateScreenLists(mutate, { expectedVersion: current.version });
    } catch (e) {
      lastErr = e;
      if (!(e instanceof ScreenListsVersionConflict)) throw e;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error("screen lists write conflict after retries");
}
