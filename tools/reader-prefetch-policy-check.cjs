#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const appShellPath = path.join(root, "apps/web/src/app/AppShell.tsx");
const source = fs.readFileSync(appShellPath, "utf8");

const forbidden = [
  "VISIBLE_TREE_PREFETCH_LIMIT",
  "collectExpandedDocumentPaths",
  "visibleTreePrefetchPaths",
  "visible-reader-row",
  "nearby-reading-order",
];

const required = [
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

if (failures.length > 0) {
  console.error("Reader prefetch policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Reader prefetch policy check passed.");
