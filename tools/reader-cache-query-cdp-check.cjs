#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";
const MAX_INTENT_SELECTION_MS = 50;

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
    const details = result.exceptionDetails;
    throw new Error(details.exception?.description || details.text || "Browser evaluation failed");
  }
  return result.result.value;
}

function normalizeHeaderName(headers, name) {
  const wanted = name.toLowerCase();
  return Object.entries(headers || {}).find(([key]) => key.toLowerCase() === wanted)?.[1];
}

async function runBrowserFlow(client) {
  return evaluate(
    client,
    `(${async ({ fixture }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const textOf = (element) => (element?.innerText || element?.textContent || "").trim().replace(/\s+/g, " ");
      const waitFor = async (predicate, label, timeoutMs = 20000, intervalMs = 100) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(intervalMs);
        }
        throw new Error(label + " timed out");
      };
      const activeTreeButtonForPath = (path) =>
        Array.from(document.querySelectorAll('button[data-tree-document-active="true"]')).find(
          (candidate) => candidate.getAttribute("title") === path,
        );
      const waitForActiveTreeButton = (path, timeoutMs = 1000) => {
        const active = activeTreeButtonForPath(path);
        if (active) return Promise.resolve(performance.now());
        return new Promise((resolve, reject) => {
          const startedAt = performance.now();
          const observer = new MutationObserver(() => {
            const selectedAt = performance.now();
            if (!activeTreeButtonForPath(path)) return;
            observer.disconnect();
            window.clearTimeout(timer);
            resolve(selectedAt);
          });
          const timer = window.setTimeout(() => {
            observer.disconnect();
            reject(new Error("active tree document " + path + " timed out after " + Math.round(performance.now() - startedAt) + "ms"));
          }, timeoutMs);
          observer.observe(document.body, {
            attributeFilter: ["data-tree-document-active"],
            attributes: true,
            subtree: true,
          });
        });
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
      const clickButton = async (label, root = document) => {
        const button = await waitFor(
          () => Array.from(root.querySelectorAll("button")).find((candidate) => !candidate.disabled && textOf(candidate) === label),
          "button " + label,
        );
        button.click();
      };
      const openDocument = async (path) => {
        await window.__APP_TEST_HOOKS__.openDocument(path);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await waitFor(() => {
          const main = document.querySelector("main");
          return main && Array.from(main.querySelectorAll("p")).some((item) => textOf(item) === path);
        }, "reader path " + path);
      };
      const clickDocumentFromTree = async (path) => {
        const button = await waitFor(
          () => Array.from(document.querySelectorAll("[data-tree-document-path]")).find((candidate) => candidate.getAttribute("data-tree-document-path") === path),
          "tree document " + path,
        );
        const clickedAt = performance.now();
        button.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            buttons: 1,
            pointerId: 1,
            pointerType: "mouse",
          }),
        );
        const selectedAt = await waitForActiveTreeButton(path);
        button.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: true,
            button: 0,
            buttons: 0,
            pointerId: 1,
            pointerType: "mouse",
          }),
        );
        button.click();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await waitFor(() => {
          const main = document.querySelector("main");
          return main && Array.from(main.querySelectorAll("p")).some((item) => textOf(item) === path);
        }, "reader path " + path);
        return selectedAt - clickedAt;
      };

      const hooks = await waitFor(() => window.__APP_TEST_HOOKS__, "test hooks before scan");
      await sleep(2000);
      await waitFor(
        () => !document.body.innerText.includes("Status: scanning") && !document.body.innerText.includes("Scan status: scanning"),
        "initial scan settled",
        60000,
      );
      await hooks.scanPath(fixture, false);
      await waitFor(() => document.body.innerText.includes("guides/markdown-with-image.md"), "scanned markdown document", 30000);
      await waitFor(() => {
        const main = document.querySelector("main");
        return main && Array.from(main.querySelectorAll("p")).some((item) => textOf(item) === "README.md");
      }, "initial scan reader document", 30000);

      window.docsWorkbenchReaderPerf?.clear?.();
      await openDocument("guides/markdown-with-image.md");
      await sleep(400);
      await openDocument("base/review.md");
      await sleep(400);
      const intentSelectionMs = await clickDocumentFromTree("guides/markdown-with-image.md");
      await sleep(1200);
      return {
        intentSelectionMs,
        perfSummary: window.docsWorkbenchReaderPerf?.summary?.() || null,
      };
    }})(${JSON.stringify({ fixture })})`,
  );
}

function readerResourceFromUrl(url) {
  const parsed = new URL(url);
  if (parsed.pathname.endsWith("/api/read")) return { endpoint: "read", path: parsed.searchParams.get("path") || "" };
  if (parsed.pathname.endsWith("/api/annotations")) return { endpoint: "annotations", path: parsed.searchParams.get("path") || "" };
  if (parsed.pathname.endsWith("/api/bookmarks")) return { endpoint: "bookmarks", path: parsed.searchParams.get("path") || "" };
  return null;
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  const readerRequests = new Map();
  await client.ready;
  client.on("Network.requestWillBeSent", (params) => {
    const resource = params.request?.url ? readerResourceFromUrl(params.request.url) : null;
    if (!resource) return;
    readerRequests.set(params.requestId, {
      endpoint: resource.endpoint,
      headers: params.request.headers || {},
      path: resource.path,
      requestId: params.requestId,
      status: null,
      url: params.request.url,
    });
  });
  client.on("Network.requestWillBeSentExtraInfo", (params) => {
    const entry = readerRequests.get(params.requestId);
    if (entry) entry.headers = { ...entry.headers, ...(params.headers || {}) };
  });
  client.on("Network.responseReceived", (params) => {
    const entry = readerRequests.get(params.requestId);
    if (entry) entry.status = params.response.status;
  });

  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  await client.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      try {
        localStorage.removeItem("docs-workbench.last-workspace.v1");
        localStorage.removeItem("docs-workbench.reader-perf.v1");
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
  await new Promise((resolve) => setTimeout(resolve, 500));
  client.close();
  const intentSelectionMs = flowResult?.intentSelectionMs ?? null;
  const perfSummary = flowResult?.perfSummary || null;

  const requests = [...readerRequests.values()].filter((entry) => entry.path);
  const byResource = requests.reduce((acc, entry) => {
    const key = `${entry.endpoint}:${entry.path}`;
    acc[key] = acc[key] || [];
    acc[key].push({
      hasIfNoneMatch: Boolean(normalizeHeaderName(entry.headers, "If-None-Match")),
      status: entry.status,
    });
    return acc;
  }, {});

  const markdownReads = byResource["read:guides/markdown-with-image.md"] || [];
  const markdownAnnotations = byResource["annotations:guides/markdown-with-image.md"] || [];
  const markdownBookmarks = byResource["bookmarks:guides/markdown-with-image.md"] || [];
  const reviewReads = byResource["read:base/review.md"] || [];
  const markdownConditional = markdownReads.filter((entry) => entry.hasIfNoneMatch);
  const markdownFresh = markdownReads.filter((entry) => !entry.hasIfNoneMatch);
  const warmCachePaintP95 = perfSummary?.measurements?.warmCacheDocumentPaint?.p95 ?? null;
  const observed = JSON.stringify(byResource);

  if (markdownFresh.length !== 1) {
    throw new Error(`Expected one fresh markdown read, saw ${markdownFresh.length}; observed ${observed}`);
  }
  if (markdownConditional.length !== 0) {
    throw new Error(`Expected no cached-click markdown revalidation, saw ${JSON.stringify(markdownConditional)}; observed ${observed}`);
  }
  if (markdownAnnotations.filter((entry) => entry.hasIfNoneMatch).length !== 0) {
    throw new Error(`Expected no cached-click annotation revalidation; observed ${observed}`);
  }
  if (markdownBookmarks.filter((entry) => entry.hasIfNoneMatch).length !== 0) {
    throw new Error(`Expected no cached-click bookmark revalidation; observed ${observed}`);
  }
  if (reviewReads.length !== 1 || reviewReads[0].hasIfNoneMatch) {
    throw new Error(`Expected one fresh review read, saw ${JSON.stringify(reviewReads)}; observed ${observed}`);
  }
  if (intentSelectionMs === null || intentSelectionMs > MAX_INTENT_SELECTION_MS) {
    throw new Error(
      `Expected intent selection <= ${MAX_INTENT_SELECTION_MS}ms, saw ${intentSelectionMs}; summary=${JSON.stringify(perfSummary)}`,
    );
  }

  console.log(JSON.stringify({ byResource, intentSelectionMs, maxIntentSelectionMs: MAX_INTENT_SELECTION_MS, warmCachePaintP95, perfSummary }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
