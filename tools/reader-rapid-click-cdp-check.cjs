#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";
const DEFAULT_CLICK_COUNT = 14;
const DEFAULT_CLICK_DELAY_MS = 200;

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);
const fixture = argValue("--fixture", process.env.FIXTURE_PATH || DEFAULT_FIXTURE);
const clickCount = Number(argValue("--click-count", process.env.CLICK_COUNT || DEFAULT_CLICK_COUNT));
const clickDelayMs = Number(argValue("--click-delay-ms", process.env.CLICK_DELAY_MS || DEFAULT_CLICK_DELAY_MS));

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

async function scanFixture(client) {
  return evaluate(
    client,
    `(${async ({ fixture }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const waitFor = async (predicate, label, timeoutMs = 60000) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(100);
        }
        throw new Error(label + " timed out");
      };
      const hooks = await waitFor(() => window.__APP_TEST_HOOKS__, "test hooks before scan");
      await waitFor(
        () => !document.body.innerText.includes("Status: scanning") && !document.body.innerText.includes("Scan status: scanning"),
        "initial scan settled",
      );
      await hooks.scanPath(fixture, false);
      await waitFor(() => document.querySelectorAll("[data-tree-document-path]").length >= 2, "document tree rows");
      return Array.from(document.querySelectorAll("[data-tree-document-path]")).map((button) =>
        button.getAttribute("data-tree-document-path"),
      );
    }})(${JSON.stringify({ fixture })})`,
  );
}

async function rapidClickVisibleRows(client) {
  return evaluate(
    client,
    `(${async ({ clickCount, clickDelayMs }) => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const waitFor = async (predicate, label, timeoutMs = 30000) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(50);
        }
        throw new Error(label + " timed out");
      };
      const visuallyActiveRows = () =>
        Array.from(document.querySelectorAll("[data-tree-document-path]"))
          .filter((row) => row.getAttribute("data-tree-document-active") === "true" || row.classList.contains("bg-primary"))
          .map((row) => row.getAttribute("data-tree-document-path"));
      const assertSingleVisualActiveRow = (phase, path) => {
        const activeRows = visuallyActiveRows();
        if (activeRows.length > 1) {
          throw new Error(
            `multiple visually active tree documents after ${phase} ${path}: ${JSON.stringify(activeRows)}`,
          );
        }
      };
      const assertReaderDisplayPath = (phase, path) => {
        const displayPath = document.querySelector("[data-reader-display-path]")?.getAttribute("data-reader-display-path");
        if (displayPath !== path) {
          throw new Error(`reader display path after ${phase} ${path} was ${JSON.stringify(displayPath)}`);
        }
      };
      const clicked = [];
      const rows = Array.from(document.querySelectorAll("[data-tree-document-path]")).slice(0, clickCount);
      for (const row of rows) {
        const path = row.getAttribute("data-tree-document-path");
        row.scrollIntoView({ block: "center", inline: "nearest" });
        row.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, pointerId: 1, pointerType: "mouse" }));
        assertSingleVisualActiveRow("pointerdown", path);
        row.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, buttons: 0, pointerId: 1, pointerType: "mouse" }));
        row.click();
        assertSingleVisualActiveRow("click", path);
        assertReaderDisplayPath("click", path);
        clicked.push(path);
        await sleep(clickDelayMs);
      }
      const lastPath = clicked[clicked.length - 1];
      await waitFor(() => {
        const main = document.querySelector("main");
        return lastPath && main?.innerText.includes(lastPath);
      }, "last clicked document");
      await sleep(500);
      return {
        clicked,
        finalUrl: window.location.href,
        lastPath,
      };
    }})(${JSON.stringify({ clickCount, clickDelayMs })})`,
  );
}

function consoleArgText(arg) {
  return arg.value || arg.description || arg.unserializableValue || "";
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  const consoleMessages = [];
  const exceptions = [];
  await client.ready;

  client.on("Runtime.consoleAPICalled", (params) => {
    consoleMessages.push({
      text: (params.args || []).map(consoleArgText).join(" "),
      type: params.type,
    });
  });
  client.on("Runtime.exceptionThrown", (params) => {
    exceptions.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "unknown exception");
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

  const visiblePaths = await scanFixture(client);
  consoleMessages.length = 0;
  exceptions.length = 0;
  const clickResult = await rapidClickVisibleRows(client);
  client.close();

  const hookOrderMessages = consoleMessages.filter((message) =>
    message.text.includes("React has detected a change in the order of Hooks called by"),
  );
  const failures = [];
  if (hookOrderMessages.length > 0) failures.push(`hook-order console errors=${JSON.stringify(hookOrderMessages)}`);
  if (exceptions.length > 0) failures.push(`runtime exceptions=${JSON.stringify(exceptions)}`);
  if (clickResult.lastPath && !clickResult.finalUrl.includes(encodeURIComponent(clickResult.lastPath))) {
    failures.push(`final URL did not include last clicked path; result=${JSON.stringify(clickResult)}`);
  }

  const report = {
    clickCount,
    clickDelayMs,
    clicked: clickResult.clicked,
    consoleErrorCount: consoleMessages.filter((message) => message.type === "error").length,
    finalUrl: clickResult.finalUrl,
    hookOrderMessages,
    lastPath: clickResult.lastPath,
    visiblePathCount: visiblePaths.length,
  };

  if (failures.length > 0) {
    console.error("Reader rapid-click CDP check failed:");
    failures.forEach((failure) => console.error(`- ${failure}`));
    console.error(JSON.stringify(report, null, 2));
    process.exit(1);
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
