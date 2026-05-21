export function sourcePathFromSidecar(path: string) {
  if (path.startsWith(".airead/annotations/") && path.endsWith(".annotations.json")) {
    return {
      kind: "annotations" as const,
      sourcePath: path.slice(".airead/annotations/".length, -".annotations.json".length),
    };
  }
  if (path.startsWith(".airead/bookmarks/") && path.endsWith(".bookmarks.json")) {
    return {
      kind: "bookmarks" as const,
      sourcePath: path.slice(".airead/bookmarks/".length, -".bookmarks.json".length),
    };
  }
  if (path.startsWith(".airead/memory/") && path.endsWith(".chat.md")) {
    return {
      kind: "memory" as const,
      sourcePath: path.slice(".airead/memory/".length, -".chat.md".length),
    };
  }
  return null;
}
