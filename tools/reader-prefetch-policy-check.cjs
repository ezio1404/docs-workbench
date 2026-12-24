#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const policyPaths = [
  "apps/web/src/app/AppShell.tsx",
  "apps/web/src/components/AppShellHeader.tsx",
  "apps/web/src/components/WorkspacePageTabs.tsx",
  "apps/web/src/components/reader/ReaderPage.tsx",
  "apps/web/src/features/reader/useReaderPrefetch.ts",
  "apps/web/src/features/workspace/useAppShellController.ts",
  "apps/web/src/features/workspace/useWorkspaceRouting.ts",
  "apps/web/src/routes/routePreload.ts",
];
const source = policyPaths
  .map((relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8").replace(/\r\n/g, "\n"))
  .join("\n");
const readerPrefetchHook = fs.readFileSync(path.join(root, "apps/web/src/features/reader/useReaderPrefetch.ts"), "utf8").replace(/\r\n/g, "\n");

const forbidden = [
  "VISIBLE_TREE_PREFETCH_LIMIT",
  "collectExpandedDocumentPaths",
  "visibleTreePrefetchPaths",
  "visible-reader-row",
  "nearby-reading-order",
];

const required = [
  "routePreloadTargetForReaderDocument",
  "prefetchBody: isTextContextDocument",
  "runRoutePreload",
  "onPrefetchPage",
  "preloadWorkspacePage",
  "onPrefetchAsk",
  "onPrefetchSearch",
  '"reader-pagination"',
  '"adjacent-reader-tab"',
  '"document-tree-intent"',
  '"reader-tab-intent"',
  '"reader-pagination-intent"',
  '"reader-library-intent"',
  '"visible-reader-library"',
];

const failures = [];

for (const token of forbidden) {
  if (source.includes(token)) {
    failures.push(`forbidden broad-prefetch token is present: ${token}`);
  }
}

for (const token of required) {
  if (!source.includes(token)) {
    failures.push(`required high-intent prefetch token is missing: ${token}`);
  }
}

const intentBranchCount = (readerPrefetchHook.match(/if \(priority === "intent"\)/g) || []).length;
if (intentBranchCount !== 1) {
  failures.push(`expected one intent prefetch branch, found ${intentBranchCount}`);
}

if (!readerPrefetchHook.includes('function canPrerenderMarkdown(document: Pick<DocumentSummary, "renderer">)')) {
  failures.push("markdown prerender eligibility must be checkable from the document summary before scheduling");
}

if (!readerPrefetchHook.includes('if (!vaultId || !document || !canPrerenderMarkdown(document)) return;')) {
  failures.push("markdown prerender scheduling must short-circuit non-renderable documents before allocating a job");
}

if (!readerPrefetchHook.includes('if (activePage !== "reader") return;\n    visibleLibraryPrefetchPaths.forEach')) {
  failures.push("visible library prefetch effect must keep an explicit reader-page guard");
}

if (failures.length > 0) {
  console.error("Reader prefetch policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Reader prefetch policy check passed.");
