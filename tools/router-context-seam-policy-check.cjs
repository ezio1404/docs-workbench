#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8").replace(/\r\n/g, "\n");
}

const queryClientModule = read("apps/web/src/lib/queryClient.ts");
const appProviders = read("apps/web/src/app/AppProviders.tsx");
const router = read("apps/web/src/routes/router.tsx");
const readerRouteLoader = read("apps/web/src/routes/readerRouteLoader.ts");
const cacheSingleton = read("apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts");
const cacheProvider = read("apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx");
const workspaceStorage = read("apps/web/src/features/persistence/workspaceStorage.ts");

const readerRoute = read("apps/web/src/routes/ReaderRoute.tsx");
const searchRoute = read("apps/web/src/routes/SearchRoute.tsx");
const compareRoute = read("apps/web/src/routes/CompareRoute.tsx");
const askRoute = read("apps/web/src/routes/AskRoute.tsx");

function routeBlock(source, routeName) {
  const start = source.indexOf(`const ${routeName} = createRoute({`);
  if (start === -1) return "";
  const end = source.indexOf("\n});", start);
  return end === -1 ? source.slice(start) : source.slice(start, end);
}

const readerRouteDefinition = routeBlock(router, "readerRoute");
const searchRouteDefinition = routeBlock(router, "searchRoute");
const compareRouteDefinition = routeBlock(router, "compareRoute");
const askRouteDefinition = routeBlock(router, "askRoute");

const required = [
  // Seam 1: QueryClient is a singleton module that AppProviders consumes and
  // createRouter threads through context.
  [queryClientModule, "export const queryClient", "queryClient.ts must export the singleton"],
  [appProviders, 'from "@/lib/queryClient"', "AppProviders must import the queryClient singleton"],
  [router, 'from "@/lib/queryClient"', "router must import the queryClient singleton"],
  [router, "createRootRouteWithContext<RouterContext>", "router root must be context-aware"],
  [router, "context: {", "router must pass context into createRouter"],
  [router, "queryClient,", "router context must include queryClient"],
  [router, "getActiveVaultId,", "router context must include getActiveVaultId"],
  // Seam 2: reader-cache singleton accessor lives in its own module and the
  // provider consumes it (the React provider is no longer the constructor).
  [cacheSingleton, "export function getReaderResourceCache", "reader-cache singleton accessor must exist"],
  [cacheSingleton, "export function resetReaderResourceCacheForTests", "reader-cache test escape hatch must exist"],
  [cacheProvider, 'from "@/features/reader-cache/readerResourceCacheSingleton"', "provider must consume the singleton"],
  [cacheProvider, "getReaderResourceCache(queryClient)", "provider must use the singleton accessor"],
  // Seam 3: vault-id selector is exported alongside the existing persistence helpers.
  [workspaceStorage, "export function getActiveVaultId", "getActiveVaultId selector must exist"],
  // Router-loader migration slice: ReaderRoute is now the only route with a
  // loader. Its loader deps are narrowed to the resolved document path so
  // annotation/bookmark/heading/search URL updates do not retrigger loader
  // work. Other workspace routes remain guarded until they are migrated in
  // their own slices.
  [router, 'from "@/routes/readerRouteLoader"', "router must import the reader route loader"],
  [router, "readerRouteLoaderDeps", "router must import the reader route loader deps helper"],
  [readerRouteDefinition, "loaderDeps: readerRouteLoaderDeps", "ReaderRoute definition must use narrowed reader loader deps"],
  [readerRouteDefinition, "loader: readerRouteLoader", "ReaderRoute definition must declare the migrated loader"],
  [readerRouteLoader, "export function readerRouteLoaderDeps", "reader route loader deps helper must exist"],
  [readerRouteLoader, "return { path: readerDocumentPath(search) };", "reader route loader deps must depend only on document path"],
  [readerRouteLoader, "deps: ReturnType<typeof readerRouteLoaderDeps>", "reader route loader must consume the narrowed deps type"],
  [readerRouteLoader, "const path = deps.path;", "reader route loader must read the narrowed path dep"],
];

// ReaderRoute is the only surgically relaxed route. Keep the other workspace
// routes guarded until a future slice migrates each one with its own closeout.
const forbidden = [
  [readerRoute, "loader:", "ReaderRoute component module must not declare a loader"],
  [readerRoute, "beforeLoad:", "ReaderRoute component module must not declare beforeLoad"],
  [searchRoute, "loader:", "SearchRoute component module must not declare a loader"],
  [searchRoute, "beforeLoad:", "SearchRoute component module must not declare beforeLoad"],
  [compareRoute, "loader:", "CompareRoute component module must not declare a loader"],
  [compareRoute, "beforeLoad:", "CompareRoute component module must not declare beforeLoad"],
  [askRoute, "loader:", "AskRoute component module must not declare a loader"],
  [askRoute, "beforeLoad:", "AskRoute component module must not declare beforeLoad"],
  [searchRouteDefinition, "loader:", "SearchRoute definition must not declare a loader yet"],
  [searchRouteDefinition, "beforeLoad:", "SearchRoute definition must not declare beforeLoad yet"],
  [compareRouteDefinition, "loader:", "CompareRoute definition must not declare a loader yet"],
  [compareRouteDefinition, "beforeLoad:", "CompareRoute definition must not declare beforeLoad yet"],
  [askRouteDefinition, "loader:", "AskRoute definition must not declare a loader yet"],
  [askRouteDefinition, "beforeLoad:", "AskRoute definition must not declare beforeLoad yet"],
  [readerRouteLoader, "return { search", "reader route loader deps must not return full search state"],
  [readerRouteLoader, "deps.search", "reader route loader must not read full search deps"],
];

const failures = [];

for (const [source, token, message] of required) {
  if (!source.includes(token)) failures.push(`missing required token: ${token} (${message})`);
}

for (const [source, token, message] of forbidden) {
  if (source.includes(token)) failures.push(`forbidden token present: ${token} (${message})`);
}

if (failures.length > 0) {
  console.error("Router context seam policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Router context seam policy check passed.");
