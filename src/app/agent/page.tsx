import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";

import { AgentHandbookView } from "@/components/agent/AgentHandbookView";

export const metadata: Metadata = {
  title: "Agent Handbook · Power Poker",
  description:
    "How Power Poker screening agents create substation + parcel screen lists via the Agent API.",
  robots: { index: false, follow: false },
};

async function loadHandbook(): Promise<string> {
  const filePath = path.join(process.cwd(), "docs", "AGENT_HANDBOOK.md");
  return readFile(filePath, "utf8");
}

export default async function AgentHandbookPage() {
  const markdown = await loadHandbook();
  return <AgentHandbookView markdown={markdown} />;
}
