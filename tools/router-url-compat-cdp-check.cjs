#!/usr/bin/env node

const DEFAULT_URL = "http://127.0.0.1:5173";
const DEFAULT_CDP = "http://127.0.0.1:9333";

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  if (index === -1 || index + 1 >= process.argv.length) return fallback;
  return process.argv[index + 1];
}

const appUrl = argValue("--url", process.env.APP_URL || DEFAULT_URL);
const cdp = argValue("--cdp", process.env.CDP_URL || DEFAULT_CDP);

const cases = [
  {
    name: "legacy reader compact URL",
    path: "/?p=r&d=guides%2Fmarkdown-with-image.md&r=l&h=reader&an=ann-1&bm=bm-1&q=runtime-marker&sh=3:b:0",
    expectedPath: "/reader",
    tab: "Reader",
  },
  {
    name: "legacy search compact URL",
    path: "/?p=s&q=runtime-marker&f=.md&m=body",
    expectedPath: "/search",
    tab: "Search",
  },
  {
    name: "legacy compare compact URL",
    path: "/?p=c&f=base%2Freview.md&f=codex%2Freview.md&m=d&n=2&s=0&bs=base",
    expectedPath: "/compare",
    tab: "Compare",
  },
  {
    name: "legacy ask compact URL",
    path: "/?p=a&d=guides%2Fmarkdown-with-image.md&ctx=c",
    expectedPath: "/ask",
    tab: "Ask",
  },
  {
    name: "direct reader route",
    path: "/reader?d=guides%2Fmarkdown-with-image.md&r=o",
    expectedPath: "/reader",
    tab: "Reader",
  },
  {
    name: "direct search route",
    path: "/search?q=runtime-marker&m=body",
    expectedPath: "/search",
    tab: "Search",
  },
  {
    name: "direct compare route",
    path: "/compare?f=base%2Freview.md&f=codex%2Freview.md&sync=0",
    expectedPath: "/compare",
    tab: "Compare",
  },
  {
    name: "direct ask route",
    path: "/ask?doc=guides%2Fmarkdown-with-image.md&ctx=c",
    expectedPath: "/ask",
    tab: "Ask",
  },
];

function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  let id = 0;
  const pending = new Map();

  socket.addEventListener("message", (message) => {
    const data = JSON.parse(message.data);
    if (!data.id || !pending.has(data.id)) return;
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) {
      reject(new Error(data.error.message || JSON.stringify(data.error)));
      return;
    }
    resolve(data.result);
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    close: () => socket.close(),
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

async function waitForRoute(client, expectedTab, expectedPath) {
  const expression = `
    (async () => {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const clean = (value) => (value || "").trim().replace(/\\s+/g, " ");
      const startedAt = performance.now();
      while (performance.now() - startedAt < 8000) {
        const selected = Array.from(document.querySelectorAll('[role="tab"]'))
          .find((item) => item.getAttribute("aria-selected") === "true");
        const tab = clean(selected?.textContent);
        if (tab === ${JSON.stringify(expectedTab)} && location.pathname === ${JSON.stringify(expectedPath)}) {
          return { ok: true, pathname: location.pathname, search: location.search, tab };
        }
        await sleep(100);
      }
      const selected = Array.from(document.querySelectorAll('[role="tab"]'))
        .find((item) => item.getAttribute("aria-selected") === "true");
      return {
        ok: false,
        pathname: location.pathname,
        search: location.search,
        tab: clean(selected?.textContent),
      };
    })()
  `;
  return evaluate(client, expression);
}

async function main() {
  const pages = await fetch(`${cdp}/json/list`).then((response) => response.json());
  const page = pages.find((item) => item.type === "page") || pages[0];
  if (!page?.webSocketDebuggerUrl) {
    throw new Error(`No CDP page target available at ${cdp}`);
  }

  const client = connect(page.webSocketDebuggerUrl);
  await client.ready;
  await client.send("Runtime.enable");
  await client.send("Page.enable");

  const base = new URL(appUrl);
  const results = [];
  for (const check of cases) {
    const target = new URL(check.path, base).toString();
    await client.send("Page.navigate", { url: target });
    const result = await waitForRoute(client, check.tab, check.expectedPath);
    results.push({ ...check, ...result });
    if (!result.ok) {
      throw new Error(`${check.name} failed: expected ${check.expectedPath} ${check.tab}, saw ${result.pathname} ${result.tab}`);
    }
  }

  client.close();
  console.log(JSON.stringify({ checked: results.length, results }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
