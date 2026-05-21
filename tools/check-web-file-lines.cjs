#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const CHECKED_EXTENSIONS = new Set([".ts", ".tsx"]);

// FE-PLAN Phase 3 amendment A2 (2026-05-20): features/ also has a cap, set
// higher than components/ because feature folders hold orchestration hooks
// and providers that legitimately cluster more state per file. The 900-line
// ceiling sits just above features/reader-cache/readerResourceCacheStore.ts
// (885 lines), which FE-PLAN Phase 5 will rewrite by wrapping around
// TanStack Query rather than splitting in place.
const SCOPES = [
  { dir: "apps/web/src/components", limit: 500 },
  { dir: "apps/web/src/features", limit: 900 },
];

function walkFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkFiles(fullPath);
    return entry.isFile() && CHECKED_EXTENSIONS.has(path.extname(entry.name)) ? [fullPath] : [];
  });
}

let anyFailure = false;
for (const scope of SCOPES) {
  const absoluteDir = path.join(REPO_ROOT, scope.dir);
  if (!fs.existsSync(absoluteDir)) continue;
  const failures = walkFiles(absoluteDir)
    .map((filePath) => {
      const lineCount = fs.readFileSync(filePath, "utf8").split(/\r?\n/).length;
      return { filePath, lineCount };
    })
    .filter((entry) => entry.lineCount > scope.limit)
    .sort((a, b) => b.lineCount - a.lineCount);

  if (failures.length > 0) {
    anyFailure = true;
    console.error(`File line limit exceeded under ${scope.dir} (${scope.limit} lines):`);
    failures.forEach((entry) => {
      console.error(`- ${path.relative(REPO_ROOT, entry.filePath)}: ${entry.lineCount}`);
    });
  } else {
    console.log(`Line limit passed under ${scope.dir} (${scope.limit} lines).`);
  }
}

if (anyFailure) {
  process.exit(1);
}
