import type { components } from "@/lib/generated/api-types";
export type { components, operations, paths } from "@/lib/generated/api-types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

type Schema = components["schemas"];
type WithRequired<T, K extends keyof T> = T & Required<Pick<T, K>>;

export type CompareMode = "side-by-side" | "headings" | "diff" | "tables";
export type Heading = Schema["Heading"];
export type DocumentPagination = Schema["DocumentPagination"];
export type DocumentSummary = Schema["DocumentSummary"];
export type AssetSummary = Schema["AssetSummary"];
export type ScanResult = Omit<Schema["ScanResult"], "vault_id"> & { vault_id: string };
export type PathEntry = Schema["PathEntry"];
export type PathRegistryResult = Schema["PathRegistryResult"];
export type ReadResult = Schema["ReadResult"];
export type SearchHighlight = Schema["SearchHighlight"];
export type SearchMatch = Omit<Schema["SearchMatch"], "highlights"> & { highlights: SearchHighlight[] };
export type Annotation = Schema["Annotation"];
export type AnnotationListResult = WithRequired<Schema["AnnotationListResult"], "annotations">;
export type AnnotationCreateRequest = Schema["AnnotationCreateRequest"];
export type AnnotationUpdateRequest = Schema["AnnotationUpdateRequest"];
export type Bookmark = Schema["Bookmark"];
export type BookmarkListResult = WithRequired<Schema["BookmarkListResult"], "bookmarks">;
export type BookmarkCreateRequest = Schema["BookmarkCreateRequest"];
export type BookmarkUpdateRequest = Schema["BookmarkUpdateRequest"];
export type CompareResult = Omit<Schema["CompareResult"], "mode"> & { mode: CompareMode };
export type AgentInfo = Schema["AgentInfo"];
export type AIChatSettings = Schema["AIChatSettings"];
export type AIMemoryAttachment = Schema["AIMemoryAttachment"];
export type AIChatSessionMessage = WithRequired<
  Schema["AIChatSessionMessage"],
  "agent" | "current_section" | "detail" | "included_paths" | "exit_code" | "duration_ms"
>;
export type AISessionSummary = WithRequired<Schema["AISessionSummary"], "paths">;
export type AISessionReadResult = Omit<Schema["AISessionReadResult"], "paths" | "messages"> & {
  paths: string[];
  messages: AIChatSessionMessage[];
};
export type AISessionListResult = Omit<Schema["AISessionListResult"], "sessions"> & { sessions: AISessionSummary[] };
export type AISessionCreateRequest = Omit<Partial<Schema["AISessionCreateRequest"]>, "scope"> & {
  scope: "reader" | "compare" | "project";
  paths?: string[];
};
export type AISessionAttachment = Omit<Schema["AISessionAttachment"], "paths" | "messages"> & {
  paths: string[];
  messages: AIChatSessionMessage[];
};
export type AIPackRequest = Omit<Partial<Schema["AIPackRequest"]>, "mode" | "prompt"> & {
  mode: "reader" | "compare";
  prompt: string;
};
export type AIPackResult = Omit<Schema["AIPackResult"], "session"> & {
  session: AISessionAttachment | null;
};
export type AIRunRequest = AIPackRequest & {
  agent: string;
  save_memory?: boolean;
  save_session?: boolean;
};
export type AIRunResult = Schema["AIRunResult"];
export type FolderOpenResult = Schema["FolderOpenResult"];
export type FolderPickResult = Schema["FolderPickResult"];
export type FileOpenResult = { path: string; opener: string };
export type VaultFingerprintFile = { path: string; mtime_ns: number; size: number };
export type VaultFingerprintResult = { fingerprint: string; files: VaultFingerprintFile[] };
export type ConditionalApiResult<T> =
  | { status: "fresh"; data: T; etag: string | null }
  | { status: "not_modified"; etag: string | null };

export type AIRunStreamEvent =
  | { type: "pack"; pack: AIPackResult }
  | { type: "stdout" | "stderr"; text: string }
  | { type: "result"; result: AIRunResult }
  | { type: "error"; detail: string };

export type AIMemoryReadResult = Schema["AIMemoryReadResult"];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.detail || data.error || response.statusText);
  }
  return data as T;
}

async function conditionalRequest<T>(
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
): Promise<ConditionalApiResult<T>> {
  const response = await fetch(`${API_BASE}${path}`, {
    signal: init?.signal,
    headers: {
      "Content-Type": "application/json",
      ...(init?.etag ? { "If-None-Match": init.etag } : {}),
    },
  });
  const etag = response.headers.get("ETag");
  if (response.status === 304) {
    return { status: "not_modified", etag };
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.detail || data.error || response.statusText);
  }
  return { status: "fresh", data: data as T, etag };
}

function withVault(path: string, vaultId: string) {
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}vault_id=${encodeURIComponent(vaultId)}`;
}

export function scan(path: string, preferAiDocs = true) {
  return request<ScanResult>("/api/scan", {
    method: "POST",
    body: JSON.stringify({ path, prefer_ai_docs: preferAiDocs }),
  });
}

export function getValidPaths() {
  return request<PathRegistryResult>("/api/paths");
}

export function deleteValidPath(path: string, vaultRoot: string) {
  const params = new URLSearchParams({ path, vault_root: vaultRoot });
  return request<PathRegistryResult>(`/api/paths?${params.toString()}`, { method: "DELETE" });
}

export function openFolder(path: string) {
  return request<FolderOpenResult>("/api/folders/open", {
    method: "POST",
    body: JSON.stringify({ path }),
  });
}

export function pickFolder(startPath?: string) {
  return request<FolderPickResult>("/api/folders/pick", {
    method: "POST",
    body: JSON.stringify({ start_path: startPath || null }),
  });
}

export function readDocument(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return request<ReadResult>(withVault(`/api/read?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function readDocumentConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return conditionalRequest<ReadResult>(withVault(`/api/read?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function getVaultFingerprint(vaultId: string) {
  return request<VaultFingerprintResult>(withVault("/api/fingerprint", vaultId));
}

export function assetUrl(vaultId: string, path: string) {
  return `${API_BASE}${withVault(`/api/assets?path=${encodeURIComponent(path)}`, vaultId)}`;
}

export function documentFileUrl(vaultId: string, path: string) {
  return `${API_BASE}${withVault(`/api/files?path=${encodeURIComponent(path)}`, vaultId)}`;
}

export function openFile(vaultId: string, path: string) {
  return request<FileOpenResult>(withVault("/api/files/open", vaultId), {
    method: "POST",
    body: JSON.stringify({ path }),
  });
}

export function searchDocs(vaultId: string, query: string) {
  return request<SearchMatch[]>(withVault(`/api/search?q=${encodeURIComponent(query)}`, vaultId));
}

export function getAnnotations(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return request<AnnotationListResult>(withVault(`/api/annotations?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function getAnnotationsConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return conditionalRequest<AnnotationListResult>(withVault(`/api/annotations?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function createAnnotation(vaultId: string, body: AnnotationCreateRequest) {
  return request<AnnotationListResult>(withVault("/api/annotations", vaultId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateAnnotation(vaultId: string, path: string, id: string, body: AnnotationUpdateRequest) {
  return request<AnnotationListResult>(
    withVault(`/api/annotations/${encodeURIComponent(id)}?path=${encodeURIComponent(path)}`, vaultId),
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

export function deleteAnnotation(vaultId: string, path: string, id: string) {
  return request<AnnotationListResult>(
    withVault(`/api/annotations/${encodeURIComponent(id)}?path=${encodeURIComponent(path)}`, vaultId),
    {
      method: "DELETE",
    },
  );
}

export function getBookmarks(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return request<BookmarkListResult>(withVault(`/api/bookmarks?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function getBookmarksConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return conditionalRequest<BookmarkListResult>(withVault(`/api/bookmarks?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function createBookmark(vaultId: string, body: BookmarkCreateRequest) {
  return request<BookmarkListResult>(withVault("/api/bookmarks", vaultId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateBookmark(vaultId: string, path: string, id: string, body: BookmarkUpdateRequest) {
  return request<BookmarkListResult>(
    withVault(`/api/bookmarks/${encodeURIComponent(id)}?path=${encodeURIComponent(path)}`, vaultId),
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

export function deleteBookmark(vaultId: string, path: string, id: string) {
  return request<BookmarkListResult>(
    withVault(`/api/bookmarks/${encodeURIComponent(id)}?path=${encodeURIComponent(path)}`, vaultId),
    {
      method: "DELETE",
    },
  );
}

export function compareSiblings(vaultId: string, path: string, syncScroll = true, maxPanes = 3, mode: CompareMode = "side-by-side") {
  return request<CompareResult>(
    withVault(
      `/api/compare?path=${encodeURIComponent(path)}&sync_scroll=${syncScroll ? "true" : "false"}&max_panes=${maxPanes}&mode=${encodeURIComponent(mode)}`,
      vaultId,
    ),
  );
}

export function compareSelected(vaultId: string, paths: string[], mode: CompareMode = "side-by-side", syncScroll = true) {
  const params = new URLSearchParams();
  params.set("mode", mode);
  params.set("sync_scroll", syncScroll ? "true" : "false");
  paths.forEach((path) => params.append("files", path));
  return request<CompareResult>(withVault(`/api/compare?${params.toString()}`, vaultId));
}

export function getAiAgents() {
  return request<AgentInfo[]>("/api/ai/agents");
}

export function packAiContext(vaultId: string, body: AIPackRequest) {
  return request<AIPackResult>(withVault("/api/ai/pack", vaultId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function runAiAgent(vaultId: string, body: AIRunRequest) {
  return request<AIRunResult>(withVault("/api/ai/run", vaultId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

function parseSseBlock(block: string): { event: string; data: string } | null {
  const event = block
    .split("\n")
    .find((line) => line.startsWith("event:"))
    ?.slice("event:".length)
    .trim();
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice("data:".length).trimStart())
    .join("\n");
  return event && data ? { event, data } : null;
}

export async function runAiAgentStream(
  vaultId: string,
  body: AIRunRequest,
  onEvent: (event: AIRunStreamEvent) => void,
) {
  const response = await fetch(`${API_BASE}${withVault("/api/ai/run/stream", vaultId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.detail || data?.error || response.statusText);
  }
  if (!response.body) {
    throw new Error("AI stream is not available in this browser");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: AIRunResult | null = null;
  let streamError = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() || "";
    for (const block of blocks) {
      const parsed = parseSseBlock(block);
      if (!parsed) continue;
      const data = JSON.parse(parsed.data);
      if (parsed.event === "pack") {
        onEvent({ type: "pack", pack: data as AIPackResult });
      } else if (parsed.event === "stdout" || parsed.event === "stderr") {
        onEvent({ type: parsed.event, text: String(data.text || "") });
      } else if (parsed.event === "result") {
        finalResult = data as AIRunResult;
        onEvent({ type: "result", result: finalResult });
      } else if (parsed.event === "error") {
        streamError = String(data.detail || "AI run failed");
        onEvent({ type: "error", detail: streamError });
      }
    }
    if (done) break;
  }
  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalResult) {
    throw new Error("AI stream ended without a result");
  }
  return finalResult;
}

export function listAiSessions(vaultId: string) {
  return request<AISessionListResult>(withVault("/api/ai/sessions", vaultId));
}

export function createAiSession(vaultId: string, body: AISessionCreateRequest) {
  return request<AISessionReadResult>(withVault("/api/ai/sessions", vaultId), {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getAiSession(vaultId: string, sessionId: string) {
  return request<AISessionReadResult>(withVault(`/api/ai/sessions/${encodeURIComponent(sessionId)}`, vaultId));
}

export function getAiMemory(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return request<AIMemoryReadResult>(withVault(`/api/ai/memory?path=${encodeURIComponent(path)}`, vaultId), init);
}

export function getAiMemoryConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return conditionalRequest<AIMemoryReadResult>(withVault(`/api/ai/memory?path=${encodeURIComponent(path)}`, vaultId), init);
}
