import { createInterface } from "node:readline";

import { renderMarkdown } from "../src/lib/markdown/index.ts";

const input = createInterface({
  crlfDelay: Infinity,
  input: process.stdin,
});

function writeResponse(response) {
  process.stdout.write(`${JSON.stringify(response)}\n`);
}

for await (const line of input) {
  if (!line.trim()) continue;
  let request;
  try {
    request = JSON.parse(line);
    const html = renderMarkdown(
      String(request.content || ""),
      Boolean(request.obsidian),
      Array.isArray(request.headings) ? request.headings : [],
      request.context,
    );
    writeResponse({ html, id: request.id, ok: true });
  } catch (error) {
    writeResponse({
      error: error instanceof Error ? error.message : String(error),
      id: request?.id,
      ok: false,
    });
  }
}
