import type { components } from "@/lib/generated/api-types";
import {
  openApiJson,
  openApiJsonConditional,
  openApiUrl,
  type OpenApiConditionalResult,
} from "@/lib/openapiClient";
export type { components, operations, paths } from "@/lib/generated/api-types";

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
export type SearchResultPage = Omit<Schema["SearchResultPage"], "items"> & { items: SearchMatch[] };
export type SearchDocsOptions = {
  limit?: number;
  offset?: number;
  scope?: "vault" | "folder" | "document" | "saved-set";
  scopePath?: string | null;
  scopeFolder?: string | null;
  paths?: string[];
  source?: string | null;
  extension?: string | null;
  matchKind?: string | null;
};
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
export type ConditionalApiResult<T> = OpenApiConditionalResult<T>;

export type AIRunStreamEvent =
  | { type: "pack"; pack: AIPackResult }
  | { type: "stdout" | "stderr"; text: string }
  | { type: "result"; result: AIRunResult }
  | { type: "error"; detail: string };

export type AIMemoryReadResult = Schema["AIMemoryReadResult"];

function requestSignal(init?: Pick<RequestInit, "signal">) {
  return init?.signal || undefined;
}

function packRequestBody(body: AIPackRequest): Schema["AIPackRequest"] {
  return {
    ...body,
    include_memory: body.include_memory ?? false,
    include_session: body.include_session ?? true,
  };
}

function runRequestBody(body: AIRunRequest): Schema["AIRunRequest"] {
  return {
    ...packRequestBody(body),
    agent: body.agent,
    save_memory: body.save_memory ?? true,
    save_session: body.save_session ?? true,
  };
}

export function scan(path: string, preferAiDocs = true) {
  return openApiJson("post", "/api/scan", { body: { path, prefer_ai_docs: preferAiDocs } }) as Promise<ScanResult>;
}

export function getValidPaths() {
  return openApiJson("get", "/api/paths", {}) as Promise<PathRegistryResult>;
}

export function deleteValidPath(path: string, vaultRoot: string) {
  return openApiJson("delete", "/api/paths", { query: { path, vault_root: vaultRoot } }) as Promise<PathRegistryResult>;
}

export function openFolder(path: string) {
  return openApiJson("post", "/api/folders/open", { body: { path } }) as Promise<FolderOpenResult>;
}

export function pickFolder(startPath?: string) {
  return openApiJson("post", "/api/folders/pick", { body: { start_path: startPath || null } }) as Promise<FolderPickResult>;
}

export function readDocument(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/read", { query: { path, vault_id: vaultId }, signal: requestSignal(init) }) as Promise<ReadResult>;
}

export function readDocumentConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return openApiJsonConditional("get", "/api/read", {
    query: { path, vault_id: vaultId },
    etag: init?.etag,
    signal: requestSignal(init),
  }) as Promise<ConditionalApiResult<ReadResult>>;
}

export function getVaultFingerprint(vaultId: string) {
  return openApiJson("get", "/api/fingerprint", { query: { vault_id: vaultId } }) as Promise<VaultFingerprintResult>;
}

export function assetUrl(vaultId: string, path: string) {
  return openApiUrl<"/api/assets", "get">("/api/assets", { query: { path, vault_id: vaultId } });
}

export function documentFileUrl(vaultId: string, path: string) {
  return openApiUrl<"/api/files", "get">("/api/files", { query: { path, vault_id: vaultId } });
}

export function openFile(vaultId: string, path: string) {
  return openApiJson("post", "/api/files/open", { query: { vault_id: vaultId }, body: { path } }) as Promise<FileOpenResult>;
}

export function searchDocs(vaultId: string, query: string, options: SearchDocsOptions = {}) {
  return openApiJson("get", "/api/search", {
    query: {
      q: query,
      vault_id: vaultId,
      limit: options.limit,
      offset: options.offset,
      scope: options.scope,
      scope_path: options.scopePath || undefined,
      scope_folder: options.scopeFolder || undefined,
      paths: options.paths?.length ? options.paths : undefined,
      source: options.source || undefined,
      extension: options.extension || undefined,
      match_kind: options.matchKind || undefined,
    },
  }) as Promise<SearchResultPage>;
}

export function getAnnotations(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/annotations", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<AnnotationListResult>;
}

export function getAnnotationsConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return openApiJsonConditional("get", "/api/annotations", {
    query: { path, vault_id: vaultId },
    etag: init?.etag,
    signal: requestSignal(init),
  }) as Promise<ConditionalApiResult<AnnotationListResult>>;
}

export function createAnnotation(vaultId: string, body: AnnotationCreateRequest) {
  return openApiJson("post", "/api/annotations", { query: { vault_id: vaultId }, body }) as Promise<AnnotationListResult>;
}

export function updateAnnotation(vaultId: string, path: string, id: string, body: AnnotationUpdateRequest) {
  return openApiJson("patch", "/api/annotations/{annotation_id}", {
    pathParams: { annotation_id: id },
    query: { path, vault_id: vaultId },
    body,
  }) as Promise<AnnotationListResult>;
}

export function deleteAnnotation(vaultId: string, path: string, id: string) {
  return openApiJson("delete", "/api/annotations/{annotation_id}", {
    pathParams: { annotation_id: id },
    query: { path, vault_id: vaultId },
  }) as Promise<AnnotationListResult>;
}

export function getBookmarks(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/bookmarks", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<BookmarkListResult>;
}

export function getBookmarksConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return openApiJsonConditional("get", "/api/bookmarks", {
    query: { path, vault_id: vaultId },
    etag: init?.etag,
    signal: requestSignal(init),
  }) as Promise<ConditionalApiResult<BookmarkListResult>>;
}

export function createBookmark(vaultId: string, body: BookmarkCreateRequest) {
  return openApiJson("post", "/api/bookmarks", { query: { vault_id: vaultId }, body }) as Promise<BookmarkListResult>;
}

export function updateBookmark(vaultId: string, path: string, id: string, body: BookmarkUpdateRequest) {
  return openApiJson("patch", "/api/bookmarks/{bookmark_id}", {
    pathParams: { bookmark_id: id },
    query: { path, vault_id: vaultId },
    body,
  }) as Promise<BookmarkListResult>;
}

export function deleteBookmark(vaultId: string, path: string, id: string) {
  return openApiJson("delete", "/api/bookmarks/{bookmark_id}", {
    pathParams: { bookmark_id: id },
    query: { path, vault_id: vaultId },
  }) as Promise<BookmarkListResult>;
}

export function compareSiblings(vaultId: string, path: string, syncScroll = true, maxPanes = 3, mode: CompareMode = "side-by-side") {
  return openApiJson("get", "/api/compare", {
    query: { path, sync_scroll: syncScroll, max_panes: maxPanes, mode, vault_id: vaultId },
  }) as Promise<CompareResult>;
}

export function compareSelected(vaultId: string, paths: string[], mode: CompareMode = "side-by-side", syncScroll = true) {
  return openApiJson("get", "/api/compare", {
    query: { files: paths, mode, sync_scroll: syncScroll, vault_id: vaultId },
  }) as Promise<CompareResult>;
}

export function getAiAgents() {
  return openApiJson("get", "/api/ai/agents", {}) as Promise<AgentInfo[]>;
}

export function packAiContext(vaultId: string, body: AIPackRequest) {
  return openApiJson("post", "/api/ai/pack", { query: { vault_id: vaultId }, body: packRequestBody(body) }) as Promise<AIPackResult>;
}

export function runAiAgent(vaultId: string, body: AIRunRequest) {
  return openApiJson("post", "/api/ai/run", { query: { vault_id: vaultId }, body: runRequestBody(body) }) as Promise<AIRunResult>;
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
  const response = await fetch(openApiUrl<"/api/ai/run/stream", "post">("/api/ai/run/stream", { query: { vault_id: vaultId } }), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(runRequestBody(body)),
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
  return openApiJson("get", "/api/ai/sessions", { query: { vault_id: vaultId } }) as Promise<AISessionListResult>;
}

export function createAiSession(vaultId: string, body: AISessionCreateRequest) {
  return openApiJson("post", "/api/ai/sessions", { query: { vault_id: vaultId }, body }) as Promise<AISessionReadResult>;
}

export function getAiSession(vaultId: string, sessionId: string) {
  return openApiJson("get", "/api/ai/sessions/{session_id}", {
    pathParams: { session_id: sessionId },
    query: { vault_id: vaultId },
  }) as Promise<AISessionReadResult>;
}

export function getAiMemory(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/ai/memory", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<AIMemoryReadResult>;
}

export function getAiMemoryConditional(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal"> & { etag?: string | null },
) {
  return openApiJsonConditional("get", "/api/ai/memory", {
    query: { path, vault_id: vaultId },
    etag: init?.etag,
    signal: requestSignal(init),
  }) as Promise<ConditionalApiResult<AIMemoryReadResult>>;
}
