#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";
const TARGET_DOCUMENT = "guides/markdown-with-image.md";

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const fixture = argValue("--fixture", process.env.FIXTURE_PATH || DEFAULT_FIXTURE);

function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  let id = 0;
  const pending = new Map();
  const handlers = new Map();

  socket.addEventListener("message", (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) {
        reject(new Error(data.error.message || JSON.stringify(data.error)));
        return;
      }
      resolve(data.result);
      return;
    }
    if (data.method && handlers.has(data.method)) {
      handlers.get(data.method).forEach((handler) => handler(data.params || {}));
    }
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    close: () => socket.close(),
    on: (method, handler) => {
      const list = handlers.get(method) || [];
      list.push(handler);
      handlers.set(method, list);
    },
    ready,
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const requestId = id + 1;
        id = requestId;
        pending.set(requestId, { resolve, reject });
        socket.send(JSON.stringify({ id: requestId, method, params }));
      }),
  };
}

async function evaluate(client, expression) {
  const result = await client.send("Runtime.evaluate", {
    awaitPromise: true,
    expression,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || "Browser evaluation failed");
  }
  return result.result.value;
}

function sidecarInfo(url) {
  const parsed = new URL(url);
  const pathname = parsed.pathname;
  if (pathname.endsWith("/api/annotations")) {
    return { endpoint: "annotations", path: parsed.searchParams.get("path") || "" };
  }
  if (pathname.endsWith("/api/bookmarks")) {
    return { endpoint: "bookmarks", path: parsed.searchParams.get("path") || "" };
  }
  return null;
}

async function runBrowserFlow(client) {
  return evaluate(
    client,
    `(${async ({ fixture, targetDocument }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const textOf = (element) => (element?.innerText || element?.textContent || "").trim().replace(/\\s+/g, " ");
      const waitFor = async (predicate, label, timeoutMs = 30000) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(100);
        }
        throw new Error(label + " timed out");
      };
      const setInputValue = (input, value) => {
        input.focus();
        input.select();
        if (!document.execCommand("insertText", false, value)) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          if (!setter) throw new Error("Native input setter is unavailable");
          setter.call(input, value);
          input.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
        }
        input.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const clickButton = async (label) => {
        const button = await waitFor(
          () => Array.from(document.querySelectorAll("button")).find((candidate) => !candidate.disabled && textOf(candidate) === label),
          "button " + label,
        );
        button.click();
      };

      const hooks = await waitFor(() => window.__APP_TEST_HOOKS__, "test hooks before scan");
      await sleep(2000);
      await waitFor(
        () => !document.body.innerText.includes("Status: scanning") && !document.body.innerText.includes("Scan status: scanning"),
        "initial scan settled",
        60000,
      );
      await hooks.scanPath(fixture, false);
      await waitFor(() => document.body.innerText.includes(targetDocument), "target document in tree");

      await window.__APP_TEST_HOOKS__.openDocument(targetDocument);
      await waitFor(() => {
        const main = document.querySelector("main");
        return main?.innerText.includes(targetDocument) && main?.innerText.includes("Runtime Metrics Markdown");
      }, "reader content before sidecar release");

      return {
        pathVisible: document.querySelector("main")?.innerText.includes(targetDocument) || false,
        titleVisible: document.querySelector("main")?.innerText.includes("Runtime Metrics Markdown") || false,
      };
    }})(${JSON.stringify({ fixture, targetDocument: TARGET_DOCUMENT })})`,
  );
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  const paused = [];
  const continued = new Set();

  await client.ready;
  client.on("Fetch.requestPaused", (params) => {
    const info = sidecarInfo(params.request.url);
    if (!info) {
      void client.send("Fetch.continueRequest", { requestId: params.requestId });
      return;
    }
    paused.push({ ...info, requestId: params.requestId });
  });

  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Fetch.enable", {
    patterns: [
      { requestStage: "Request", urlPattern: "*://*/api/annotations*" },
      { requestStage: "Request", urlPattern: "*://*/api/bookmarks*" },
    ],
  });
  await client.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      try {
        localStorage.removeItem("docs-workbench.last-workspace.v1");
        Object.keys(localStorage)
          .filter((key) => key.startsWith("docs-workbench.workspace.v1:"))
          .forEach((key) => localStorage.removeItem(key));
      } catch {}
    `,
  });
  await client.send("Page.navigate", { url: `${appUrl}/reader` });
  await evaluate(
    client,
    `new Promise((resolve) => {
      if (document.readyState === "complete") resolve(true);
      window.addEventListener("load", () => resolve(true), { once: true });
    })`,
  );

  const flowResult = await runBrowserFlow(client);
  const startedAt = Date.now();
  while (
    paused.filter((entry) => entry.path === TARGET_DOCUMENT).length < 2 &&
    Date.now() - startedAt < 10000
  ) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const targetSidecars = paused.filter((entry) => entry.path === TARGET_DOCUMENT);
  const targetEndpoints = new Set(targetSidecars.map((entry) => entry.endpoint));
  if (!flowResult.pathVisible || !flowResult.titleVisible) {
    throw new Error(`Reader content was not visible before sidecar release: ${JSON.stringify(flowResult)}`);
  }
  if (!targetEndpoints.has("annotations") || !targetEndpoints.has("bookmarks")) {
    throw new Error(`Expected paused annotations and bookmarks for ${TARGET_DOCUMENT}, saw ${JSON.stringify(paused)}`);
  }

  for (const entry of paused) {
    if (continued.has(entry.requestId)) continue;
    continued.add(entry.requestId);
    await client.send("Fetch.continueRequest", { requestId: entry.requestId }).catch(() => undefined);
  }
  await client.send("Fetch.disable").catch(() => undefined);
  client.close();

  console.log(JSON.stringify({ flowResult, pausedSidecars: paused.map(({ endpoint, path }) => ({ endpoint, path })) }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
