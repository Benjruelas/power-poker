#!/usr/bin/env node
/**
 * Fetch deployment source files via Vercel REST API (full base64, no MCP truncation).
 * Requires VERCEL_TOKEN (personal access token) in the environment.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const DEPLOYMENT_ID = "dpl_2BMk8RVJKKTZawUqcwbSaCV6iR8f";
const TEAM_ID = "team_PLtJLpQcW9Ba22D1w1wrrBR3";
const WORKSPACE = path.resolve(import.meta.dirname, "..");

const FILES = [
  ["14c393f40cc879837e1dc4e8d63ab2ebb581db75", "src/app/api/agent/screens/route.ts"],
  ["90f3a369990f40f6bda9bd2346098bdac24edcf7", "src/app/api/screens/route.ts"],
  ["5d69ae7348fddf15d711b78ebd7072ced5cee09f", "src/lib/auth/agentToken.ts"],
  ["64b288a296c90b4b8b050881520be5073ca4e071", "src/middleware.ts"],
  ["03037ddd45b81e3ce487be1b5d886f8bf81a919a", "src/lib/screens/blobStore.ts"],
  ["90155ad32abdeac51e8687a88a3a5a7d0c0b8a5d", "src/lib/screens/parcelRules.ts"],
  ["9ab6a7a65aa1de0aef8fada2f5a0d83527b45920", "src/lib/screens/runScreen.ts"],
  ["47c37a8d8c9d26f58bfda8c485d4363cc77e90fe", "src/lib/screens/sharedScreens.ts"],
  ["8745d8c6f529b7655ffb0fe70d7cbd94032cbefd", "src/lib/screens/types.ts"],
  [
    "4efc2a70292883d7c151431c0544ec871b86a0d3",
    "src/lib/landrecords/fetchParcelFeaturesAround.ts",
  ],
  ["e73aaca004c185683270f7990a638a99cd8c06f6", "src/app/agent/page.tsx"],
  [
    "01b51b0b76a74e294738fa5433c794765f0e1c99",
    "src/components/agent/AgentHandbookView.tsx",
  ],
];

const token = process.env.VERCEL_TOKEN?.trim();
if (!token) {
  console.error("VERCEL_TOKEN is not set");
  process.exit(1);
}

const written = [];
const failed = [];

for (const [fileId, rel] of FILES) {
  const url = new URL(
    `https://api.vercel.com/v8/deployments/${DEPLOYMENT_ID}/files/${fileId}`,
  );
  url.searchParams.set("teamId", TEAM_ID);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      failed.push({ rel, fileId, error: `${res.status} ${await res.text()}` });
      continue;
    }
    const body = await res.json();
    const data = body?.data ?? body?.result?.data;
    if (typeof data !== "string") {
      failed.push({ rel, fileId, error: "missing data field" });
      continue;
    }
    const text = Buffer.from(data, "base64").toString("utf8");
    const out = path.join(WORKSPACE, rel);
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, text, "utf8");
    written.push(rel);
  } catch (e) {
    failed.push({
      rel,
      fileId,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

console.log(JSON.stringify({ written, failed }, null, 2));
process.exit(failed.length ? 1 : 0);