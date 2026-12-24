#!/usr/bin/env node

const fs = require("fs");

function read(path) {
  return fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

function assertIncludes(file, text, description) {
  if (!file.content.includes(text)) {
    throw new Error(`${file.path}: missing ${description}`);
  }
}

function assertNotIncludes(file, text, description) {
  if (file.content.includes(text)) {
    throw new Error(`${file.path}: unexpected ${description}`);
  }
}

const provider = {
  path: "apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx",
  content: read("apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx"),
};
const bridge = {
  path: "apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts",
  content: read("apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts"),
};
const store = {
  path: "apps/web/src/features/reader-cache/readerResourceCacheStore.ts",
  content: read("apps/web/src/features/reader-cache/readerResourceCacheStore.ts"),
};
const queryKeys = {
  path: "apps/web/src/lib/queryKeys.ts",
  content: read("apps/web/src/lib/queryKeys.ts"),
};

assertIncludes(provider, "useQueryClient", "QueryClient injection");
assertIncludes(provider, "getReaderResourceCache(queryClient)", "reader cache singleton access with QueryClient");

assertIncludes(bridge, "readDocumentConditional", "conditional document fetch in bridge");
assertIncludes(bridge, "qk.reader.document", "reader document query key usage");
assertIncludes(bridge, "fetchQuery({", "Query fetch wrapper");
assertIncludes(bridge, "queryClient.invalidateQueries", "forced network revalidation path");
assertIncludes(bridge, "queryClient.removeQueries", "Query invalidation mirror");
assertIncludes(bridge, "queryClient.setQueryData", "manual cache write mirror");

assertIncludes(store, "createReaderDocumentQueryBridge", "document bridge construction");
assertIncludes(store, "documentQuery.fetchDocumentResource", "document fetch through bridge");
assertIncludes(store, "documentQuery.clearReaderQueries", "clear-all Query mirror");
assertIncludes(store, "documentQuery.removeDocumentQuery", "path invalidation Query mirror");
assertIncludes(store, "documentQuery.setDocumentQueryData", "manual document write Query mirror");
assertNotIncludes(store, "readDocumentConditional", "direct document API import in store");

assertIncludes(queryKeys, "reader.document    \u2192 ReaderResourceCacheProvider wrapper over Query", "reader document ownership note");

console.log("Reader cache Query bridge check passed.");
