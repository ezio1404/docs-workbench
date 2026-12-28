// Runs the element in a real browser: in all four frameworks, and as the built file on a page with clashing styles.
// Browser: CHROME_PATH, or the newest headless Chromium that Playwright has downloaded.
import { execFile } from "node:child_process";
import { globSync } from "node:fs";
import { homedir } from "node:os";
import { promisify } from "node:util";
import { createServer } from "vite";

const PAGES = ["hosts", "built"];
const chrome =
  process.env.CHROME_PATH ??
  globSync(`${homedir()}/.cache/ms-playwright/chromium_headless_shell-*/*/{chrome-headless-shell,headless_shell}`)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .at(-1);
if (!chrome) throw new Error("No Chromium found. Set CHROME_PATH.");

const server = await createServer({ logLevel: "warn", server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;

async function run(page) {
  const args = ["--no-sandbox", "--virtual-time-budget=15000", "--dump-dom", `${origin}/check/${page}.html`];
  const { stdout } = await promisify(execFile)(chrome, args, { maxBuffer: 1e8, timeout: 60_000 });
  const result = /RESULT (\[[\s\S]*?\])<\/pre>/.exec(stdout)?.[1];
  return result ? JSON.parse(result.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")) : [`${page}: no result`];
}

try {
  const failures = (await Promise.all(PAGES.map(run))).flat();
  failures.forEach((failure) => console.error(`FAIL ${failure}`));
  console.log(failures.length ? `${failures.length} failed` : "doc-view: all checks passed");
  process.exitCode = failures.length ? 1 : 0;
} finally {
  await server.close();
}
