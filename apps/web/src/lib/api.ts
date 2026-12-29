import { getDesktopBridge } from "@/lib/desktop";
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
export type MetadataField = Schema["MetadataField"];
export type DocumentDetail = Schema["DocumentDetail"];
export type IndexingStatus = Schema["IndexingStatus"];
export type SearchHighlight = Schema["SearchHighlight"];
export type SearchMatch = Omit<Schema["SearchMatch"], "highlights"> & { highlights: SearchHighlight[] };
export type SearchResultPage = Omit<Schema["SearchResultPage"], "items"> & { items: SearchMatch[] };
export type Citation = Schema["Citation"];
export type RetrieveResult = Omit<Schema["RetrieveResult"], "citations"> & { citations: Citation[] };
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
  mode?: SearchMode;
};
export type SearchMode = "fts" | "exact" | "regex";
export type TagCount = Schema["TagCount"];
export type TagListResult = Schema["TagListResult"];
export type TagDocumentsResult = Schema["TagDocumentsResult"];
export type FacetKey = Schema["FacetKey"];
export type FacetListResult = Schema["FacetListResult"];
export type FrontmatterValueCount = Schema["FrontmatterValueCount"];
export type FrontmatterFieldValuesResult = Schema["FrontmatterFieldValuesResult"];
export type BacklinkResult = Schema["BacklinkResult"];
export type OutgoingLink = Schema["OutgoingLink"];
export type DocumentLinksResult = Schema["DocumentLinksResult"];
export type HtmlStylesheetAsset = Schema["HtmlStylesheetAsset"];
export type HtmlStylesheetMapResult = Schema["HtmlStylesheetMapResult"];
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
// mtime_ns is epoch-nanoseconds (~1.8e18), which exceeds JS's safe-integer
// range, so JSON.parse silently rounds it. We carry these tokens as decimal
// strings on the client (preserved via parseJsonPreservingMtime below) and
// send them back as strings; the API's `int` field coerces them losslessly.
export type FileContentResult = Omit<Schema["FileContentResult"], "mtime_ns"> & { mtime_ns: string };
export type FileWriteResult = Omit<Schema["FileWriteResult"], "mtime_ns"> & { mtime_ns: string };
export type FileWriteConflict = {
  conflict_kind: "file_modified" | "file_exists" | "file_missing";
  current_mtime_ns: string | null;
  current_sha256: string | null;
};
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

export async function pickFolder(startPath?: string): Promise<FolderPickResult> {
  // In the Electron shell, use the native directory dialog; otherwise fall back
  // to the server-side picker (folder_picker.py). Same layered pattern as the
  // DOCS_WORKBENCH_FILE_EDITOR open flow.
  const bridge = getDesktopBridge();
  if (bridge?.pickFolder) {
    const path = await bridge.pickFolder(startPath);
    if (!path) throw new Error("Folder selection was cancelled");
    return { path, picker: "electron" };
  }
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

// The API does not count a read as an open (a prefetch is a read too), so the
// reader reports the documents the user actually opens.
export function recordRecentDocument(vaultId: string, path: string) {
  return openApiJson("post", "/api/recents", { query: { vault_id: vaultId }, body: { path } });
}

// Quote the oversized integer mtime tokens before JSON.parse so they survive
// as exact decimal strings instead of being rounded to the nearest double.
const MTIME_TOKEN_FIELDS = /("(?:mtime_ns|current_mtime_ns)"\s*:\s*)(-?\d+)/g;

function parseJsonPreservingMtime<T>(text: string): T {
  return JSON.parse(text.replace(MTIME_TOKEN_FIELDS, '$1"$2"')) as T;
}

export async function readFileContent(
  vaultId: string,
  path: string,
  init?: Pick<RequestInit, "signal">,
): Promise<FileContentResult> {
  const response = await fetch(
    openApiUrl<"/api/files/content", "get">("/api/files/content", { query: { path, vault_id: vaultId } }),
    { signal: requestSignal(init) },
  );
  const text = await response.text();
  if (!response.ok) {
    let detail: unknown = null;
    try {
      detail = (JSON.parse(text) as { detail?: unknown }).detail;
    } catch {
      detail = null;
    }
    throw new Error(typeof detail === "string" ? detail : `Could not read file (${response.status})`);
  }
  return parseJsonPreservingMtime<FileContentResult>(text);
}

// Save conflicts (409) carry structured detail the conflict dialog needs, so
// writes bypass openApiJson's flat error-message handling.
export class FileWriteConflictError extends Error {
  conflict: FileWriteConflict;

  constructor(conflict: FileWriteConflict) {
    super(`Write conflict: ${conflict.conflict_kind}`);
    this.conflict = conflict;
  }
}

export async function writeFileContent(
  vaultId: string,
  // expected_mtime_ns is the decimal-string token from a prior read/write; the
  // API's `int` field coerces the string back to a full-precision integer.
  body: { path: string; content: string; expected_mtime_ns?: string | null },
): Promise<FileWriteResult> {
  const response = await fetch(openApiUrl<"/api/files/write", "post">("/api/files/write", { query: { vault_id: vaultId } }), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  const data = text
    ? (parseJsonPreservingMtime<{ detail?: unknown } | FileWriteResult>(text))
    : null;
  if (response.status === 409 && data && typeof data === "object" && "detail" in data) {
    const detail = data.detail as FileWriteConflict;
    throw new FileWriteConflictError(detail);
  }
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? data.detail : null;
    throw new Error(typeof detail === "string" ? detail : `Save failed (${response.status})`);
  }
  return data as FileWriteResult;
}

export function getVaultFingerprint(vaultId: string) {
  return openApiJson("get", "/api/fingerprint", { query: { vault_id: vaultId } }) as Promise<VaultFingerprintResult>;
}

// Operational read models (BE/DB Phase 1.1 / 1.2).
export function getIndexingStatus(vaultId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/indexing", {
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<IndexingStatus>;
}

export function getDocumentDetailById(documentId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/documents/{document_id}", {
    pathParams: { document_id: documentId },
    signal: requestSignal(init),
  }) as Promise<DocumentDetail>;
}

// Detail by (vault, path) — also returns the stable id, so callers can mint a
// /documents/$id link from a path they already hold (the server owns id encoding).
export function getDocumentByPath(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/documents", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<DocumentDetail>;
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

// Explorer file operations. The backend is sidecar-aware (rename/move rewrite
// annotations, bookmarks, recents, pins); callers re-scan to refresh the tree.
export function renameFile(vaultId: string, path: string, newPath: string) {
  return openApiJson("post", "/api/files/rename", { query: { vault_id: vaultId }, body: { path, new_path: newPath } });
}

export function copyFile(vaultId: string, path: string, newPath: string) {
  return openApiJson("post", "/api/files/copy", { query: { vault_id: vaultId }, body: { path, new_path: newPath } });
}

export function deleteFile(vaultId: string, path: string) {
  return openApiJson("post", "/api/files/delete", { query: { vault_id: vaultId }, body: { path } });
}

export function createFolder(vaultId: string, path: string) {
  return openApiJson("post", "/api/folders/create", { query: { vault_id: vaultId }, body: { path } });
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
      mode: options.mode && options.mode !== "fts" ? options.mode : undefined,
    },
  }) as Promise<SearchResultPage>;
}

export type RetrieveOptions = {
  topK?: number;
  scope?: "vault" | "folder" | "document" | "saved-set";
  scopePath?: string | null;
  scopeFolder?: string | null;
  paths?: string[];
  source?: string | null;
  extension?: string | null;
  signal?: AbortSignal;
};

export function retrieveSources(vaultId: string, query: string, options: RetrieveOptions = {}) {
  return openApiJson("post", "/api/retrieve", {
    query: { vault_id: vaultId },
    body: {
      query,
      top_k: options.topK ?? 8,
      scope: options.scope ?? "vault",
      scope_path: options.scopePath || undefined,
      scope_folder: options.scopeFolder || undefined,
      paths: options.paths?.length ? options.paths : undefined,
      source: options.source || undefined,
      extension: options.extension || undefined,
    },
    signal: requestSignal(options),
  }) as Promise<RetrieveResult>;
}

export type Notebook = Schema["Notebook"];

export function listNotebooks(vaultId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/notebooks", {
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<{ notebooks: Notebook[] }>;
}

export function createNotebook(vaultId: string, name: string, paths: string[]) {
  return openApiJson("post", "/api/notebooks", {
    query: { vault_id: vaultId },
    body: { name, paths },
  }) as Promise<Notebook>;
}

export function updateNotebook(vaultId: string, notebookId: string, patch: { name?: string; paths?: string[] }) {
  return openApiJson("patch", "/api/notebooks/{notebook_id}", {
    pathParams: { notebook_id: notebookId },
    query: { vault_id: vaultId },
    body: patch,
  }) as Promise<Notebook>;
}

export function deleteNotebook(vaultId: string, notebookId: string) {
  return openApiJson("delete", "/api/notebooks/{notebook_id}", {
    pathParams: { notebook_id: notebookId },
    query: { vault_id: vaultId },
  }) as Promise<{ notebooks: Notebook[] }>;
}

export type BoardMeta = Schema["BoardMeta"];
export type BoardDoc = Schema["BoardDoc"];

export function listBoards(vaultId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/boards", {
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<{ boards: BoardMeta[] }>;
}

export function getBoard(vaultId: string, name: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/boards/{name}", {
    pathParams: { name },
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<BoardDoc>;
}

export type BoardSaveResult = Schema["BoardSaveResult"];
export type BoardVersion = Schema["BoardVersion"];

// baseRevision: "" = create (409 if the board exists); otherwise the revision
// last loaded/saved (409 if another tab saved since); omit for an unchecked save.
export function saveBoard(vaultId: string, name: string, snapshot: Record<string, unknown>, baseRevision?: string) {
  return openApiJson("put", "/api/boards/{name}", {
    pathParams: { name },
    query: { vault_id: vaultId },
    body: { snapshot, base_revision: baseRevision ?? null },
  }) as Promise<BoardSaveResult>;
}

export function deleteBoard(vaultId: string, name: string) {
  return openApiJson("delete", "/api/boards/{name}", {
    pathParams: { name },
    query: { vault_id: vaultId },
  }) as Promise<{ boards: BoardMeta[] }>;
}

// Board export document -> vector PDF via the server's Chromium. null = the
// server can't print (503: no Chromium), so the caller falls back to browser print.
export async function exportBoardPdf(html: string): Promise<Blob | null> {
  const response = await fetch(openApiUrl<"/api/export/pdf", "post">("/api/export/pdf", {}), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html }),
  });
  if (response.status === 503) return null;
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    throw new Error(typeof data?.detail === "string" ? data.detail : `PDF export failed (${response.status})`);
  }
  return response.blob();
}

export function listBoardVersions(vaultId: string, name: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/boards/{name}/versions", {
    pathParams: { name },
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<{ versions: BoardVersion[] }>;
}

export function createBoardVersion(vaultId: string, name: string, message: string) {
  return openApiJson("post", "/api/boards/{name}/versions", {
    pathParams: { name },
    query: { vault_id: vaultId },
    body: { message },
  }) as Promise<BoardVersion>;
}

export function restoreBoardVersion(vaultId: string, name: string, versionId: number, baseRevision: string) {
  return openApiJson("post", "/api/boards/{name}/versions/{version_id}/restore", {
    pathParams: { name, version_id: versionId },
    query: { vault_id: vaultId },
    body: { base_revision: baseRevision },
  }) as Promise<BoardDoc>;
}

export function getTags(vaultId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/tags", {
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<TagListResult>;
}

export function getTagDocuments(vaultId: string, tag: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/tags/{tag}/documents", {
    pathParams: { tag },
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<TagDocumentsResult>;
}

export function getFacets(vaultId: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/facets", {
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<FacetListResult>;
}

export function getFacetValues(vaultId: string, field: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/frontmatter/{field}/values", {
    pathParams: { field },
    query: { vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<FrontmatterFieldValuesResult>;
}

export function getBacklinks(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/backlinks", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<BacklinkResult>;
}

export function getDocumentLinks(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/links", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<DocumentLinksResult>;
}

export function getHtmlStylesheetMap(vaultId: string, path: string, init?: Pick<RequestInit, "signal">) {
  return openApiJson("get", "/api/html-stylesheets", {
    query: { path, vault_id: vaultId },
    signal: requestSignal(init),
  }) as Promise<HtmlStylesheetMapResult>;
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

// Version-aware Compare (BE H-30): same-folder dated/versioned siblings of one
// logical document. Opt-in per vault; the API errors clearly when versions are
// off or none are found, and that message surfaces to the user.
export function compareVersions(vaultId: string, path: string, syncScroll = true, maxPanes = 3, mode: CompareMode = "side-by-side") {
  return openApiJson("get", "/api/compare", {
    query: { path, version_pair: true, sync_scroll: syncScroll, max_panes: maxPanes, mode, vault_id: vaultId },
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
