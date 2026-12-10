/** Minimal markdown → HTML for the public agent handbook (no extra deps). */
function renderMarkdown(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inCode = false;
  let codeLang = "";
  let codeBuf: string[] = [];

  const flushCode = () => {
    if (!inCode) return;
    out.push(
      `<pre class="overflow-x-auto rounded-md bg-muted p-3 text-sm"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`
    );
    inCode = false;
    codeBuf = [];
    codeLang = "";
  };

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

  for (const line of lines) {
    if (line.startsWith("```")) {
      if (!inCode) {
        flushCode();
        inCode = true;
        codeLang = line.slice(3).trim();
      } else {
        flushCode();
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (/^###\s+/.test(line)) {
      out.push(`<h3 class="mt-6 text-lg font-semibold">${inline(line.slice(4))}</h3>`);
      continue;
    }
    if (/^##\s+/.test(line)) {
      out.push(`<h2 class="mt-8 text-xl font-semibold">${inline(line.slice(3))}</h2>`);
      continue;
    }
    if (/^#\s+/.test(line)) {
      out.push(`<h1 class="text-2xl font-bold">${inline(line.slice(2))}</h1>`);
      continue;
    }
    if (line.trim() === "---") {
      out.push('<hr class="my-6 border-border" />');
      continue;
    }
    if (!line.trim()) {
      out.push("");
      continue;
    }
    if (line.startsWith("- ")) {
      out.push(`<li class="ml-4 list-disc">${inline(line.slice(2))}</li>`);
      continue;
    }
    out.push(`<p class="my-2 leading-relaxed">${inline(line)}</p>`);
  }
  flushCode();
  return out.join("\n");
}

export function AgentHandbookView({ markdown }: { markdown: string }) {
  return (
    <article
      className="mx-auto max-w-3xl px-4 py-10 prose-invert"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(markdown) }}
    />
  );
}