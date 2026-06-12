#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";
const DEFAULT_FIXTURE = "/tmp/docs-workbench-runtime-vault";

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

function readPathFromUrl(url) {
  const parsed = new URL(url);
  return parsed.searchParams.get("path") || "";
}

async function scanFixture(client) {
  return evaluate(
    client,
    `(${async ({ fixture }) => {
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
      await waitFor(() => document.body.innerText.includes("view-only/sample-10-page.pdf"), "view-only fixture");
      await waitFor(() => document.body.innerText.includes("codex/review.md"), "markdown fixture");
      await sleep(500);
      return true;
    }})(${JSON.stringify({ fixture })})`,
  );
}

async function hoverDocuments(client) {
  return evaluate(
    client,
    `(${async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const waitFor = async (predicate, label, timeoutMs = 10000) => {
        const startedAt = performance.now();
        while (performance.now() - startedAt < timeoutMs) {
          const value = await predicate();
          if (value) return value;
          await sleep(100);
        }
        throw new Error(label + " timed out");
      };
      const hoverDocument = async (path) => {
        const button = await waitFor(
          () => Array.from(document.querySelectorAll('button[title]')).find((candidate) => candidate.getAttribute("title") === path),
          "document button " + path,
        );
        button.scrollIntoView({ block: "center", inline: "nearest" });
        button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body, view: window }));
        button.focus();
        await sleep(900);
      };

      await hoverDocument("view-only/sample-10-page.pdf");
      await hoverDocument("codex/review.md");
      await sleep(1400);
      return true;
    }})()`,
  );
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  const readRequests = [];
  await client.ready;
  client.on("Network.requestWillBeSent", (params) => {
    if (!params.request?.url?.includes("/api/read")) return;
    readRequests.push({
      path: readPathFromUrl(params.request.url),
      url: params.request.url,
    });
  });

  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await client.send("Network.enable");
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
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

  await scanFixture(client);
  readRequests.length = 0;
  await hoverDocuments(client);
  client.close();

  const byPath = readRequests.reduce((acc, entry) => {
    if (!entry.path) return acc;
    acc[entry.path] = (acc[entry.path] || 0) + 1;
    return acc;
  }, {});

  if (byPath["view-only/sample-10-page.pdf"]) {
    throw new Error(`View-only hover triggered a body fetch: ${JSON.stringify(byPath)}`);
  }
  if (!byPath["codex/review.md"]) {
    throw new Error(`Markdown intent hover did not trigger a body prefetch: ${JSON.stringify(byPath)}`);
  }

  console.log(JSON.stringify({ byPath }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
