import type { MouseEvent } from "react";

import type {
  AISessionReadResult,
  AISessionSummary,
  DocumentSummary,
  Heading,
  ReadResult,
} from "@/lib/api";
import {
  type MarkdownRenderContext,
  resolveDocumentPath,
  slugifyTitle,
  stripExtension,
} from "@/lib/markdown/shared";

export type ScanStatus = "idle" | "scanning" | "loaded" | "empty" | "error";
export type WorkspacePage = "reader" | "compare" | "search" | "ask" | "board";

export type CurrentSubject = {
  path: string;
  name: string;
  source: string;
  folder: string;
  headingTitle?: string;
  headingLine?: number;
  selectedText?: string;
  originPage: WorkspacePage;
};

export type HandoffLineage = {
  fromPage: WorkspacePage;
  toPage: WorkspacePage;
  subjectPath: string;
  detail: string;
};

export type TreeNode = {
  name: string;
  path?: string;
  document?: DocumentSummary;
  children: TreeNode[];
};

// Right-click target for the explorer context menu. `path` is the file's doc
// path or the folder's relative path; `parentPath` is the containing directory
// (empty string = vault root). `folderKey` is set for folders so a new-file /
// new-folder draft can target that folder's tree node.
export type ExplorerTarget = {
  kind: "file" | "folder";
  path: string;
  name: string;
  parentPath: string;
  folderKey?: string;
};

// Inline-edit draft in the tree. For "rename", `targetKey` is the edited row's
// key; for "new-file"/"new-folder", it's the parent folder's key (or source key).
export type TreeEditDraft = {
  mode: "rename" | "new-file" | "new-folder";
  targetKey: string;
  initialName: string;
};

export type AIContextMode = "reader" | "compare";
export type DocumentLike = Pick<DocumentSummary, "renderer">;

export type ImageLightboxState = {
  alt: string;
  path: string;
  src: string;
};

export type MarkdownClickHandler = (event: MouseEvent<HTMLElement>) => void;

export type ReaderPaginationLink = {
  direction: "previous" | "next";
  label: string;
  path: string;
  source: "frontmatter" | "reading-order";
};

export type ReaderPaginationPosition = {
  // 1-based position of the current document within its source reading order.
  current: number;
  total: number;
};

export type ReaderPaginationState = {
  previous: ReaderPaginationLink | null;
  next: ReaderPaginationLink | null;
  warnings: string[];
  // Place of the current document in the linear reading order, independent of
  // any frontmatter prev/next overrides. Null when the doc is alone or absent.
  position: ReaderPaginationPosition | null;
};

export type AIChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  detail?: string;
  agent?: string;
  agentLabel?: string;
  status?: "thinking" | "error";
  startedAt?: number;
  activity?: string[];
};

export function agentDisplayName(agent: string | null | undefined) {
  if (agent === "cc") return "Claude Code";
  if (agent === "codex") return "Codex";
  if (agent === "gemini") return "Gemini";
  return agent?.trim() || "Agent";
}

export function agentAccent(agent: string | null | undefined) {
  if (agent === "cc") {
    return { hsl: "18 64% 55%", label: "Claude" };
  }
  if (agent === "codex") {
    return { hsl: "162 72% 37%", label: "Codex" };
  }
  if (agent === "gemini") {
    return { hsl: "249 84% 67%", label: "Gemini" };
  }
  return { hsl: "190 78% 42%", label: agentDisplayName(agent) };
}

export function bestHeading(headings: Heading[], title: string) {
  const slug = slugifyTitle(title);
  return headings.find((heading) => heading.slug === slug) || headings.find((heading) => slugifyTitle(heading.title) === slug);
}

export function normalizeCompareLimit(value: number) {
  return Math.max(2, Math.min(12, Math.round(value)));
}

export function equalColumns(count: number) {
  return `repeat(${Math.max(1, count)}, minmax(0, 1fr))`;
}

export function chatMessageId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function isViewOnlyDocument(document: DocumentLike | null | undefined) {
  return document?.renderer === "pdf" || document?.renderer === "docx" || document?.renderer === "spreadsheet" || document?.renderer === "html";
}

export function isTextContextDocument(document: DocumentLike | null | undefined) {
  return Boolean(document) && !isViewOnlyDocument(document);
}

// In-app Editor accepts only what the write endpoint accepts
// (server-side TEXT_DOC_EXTENSIONS = {.md, .txt}). Entry points gate on this
// so the action is absent on office/view-only formats and never offers a save
// the server would reject with 400.
const EDITABLE_EXTENSIONS = [".md", ".txt"];

export function isEditablePath(path: string | null | undefined): boolean {
  if (!path) return false;
  const lower = path.toLowerCase();
  return EDITABLE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function rendererLabel(renderer: string) {
  if (renderer === "pdf") return "PDF";
  if (renderer === "docx") return "Word";
  if (renderer === "spreadsheet") return "Spreadsheet";
  if (renderer === "html") return "HTML";
  if (renderer === "obsidian") return "Obsidian Markdown";
  if (renderer === "markdown") return "Markdown";
  if (renderer === "text") return "Text";
  return renderer;
}

export function sessionMessagesToChat(session: AISessionReadResult): AIChatMessage[] {
  return session.messages
    .filter((message) => message.role === "user" || message.role === "assistant" || message.role === "system")
    .map((message) => ({
      id: message.id,
      role: message.role === "assistant" ? "assistant" : message.role === "system" ? "system" : "user",
      text: message.text,
      detail: message.role === "assistant" && message.agent
        ? [agentDisplayName(message.agent), message.detail].filter(Boolean).join(" | ")
        : message.detail || undefined,
      agent: message.agent || undefined,
      agentLabel: message.agent ? agentDisplayName(message.agent) : undefined,
    }));
}

export function sessionOptionLabel(session: AISessionSummary) {
  const scope = session.scope === "compare" ? "Compare" : session.scope === "reader" ? "Reader" : "Project";
  const pathLabel = session.paths.length === 0 ? "project" : session.paths.length === 1 ? session.paths[0] : `${session.paths.length} files`;
  return `${scope}: ${session.title} (${pathLabel})`;
}

export function sourceScopedLabel(document: DocumentSummary) {
  if (document.source === ".") return document.path;
  return document.path.split("/").slice(1).join("/") || document.name;
}

function documentPaginationLabel(document: DocumentSummary) {
  const explicitLabel = document.pagination?.label?.trim();
  return explicitLabel || document.headings[0]?.title || stripExtension(document.name);
}

export function folderPath(path: string) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || ".";
}

export function sessionMatchesWorkspace(
  session: AISessionSummary,
  mode: AIContextMode,
  includedPaths: string[],
  contextFolder: string | null,
) {
  if (session.scope !== mode || session.paths.length === 0 || includedPaths.length === 0) return false;
  if (mode === "reader") {
    const folder = contextFolder || folderPath(includedPaths[0]);
    return session.paths.every((path) => folderPath(path) === folder);
  }
  const included = new Set(includedPaths);
  return session.paths.length === included.size && session.paths.every((path) => included.has(path));
}

function parentFolderPath(path: string) {
  const folder = folderPath(path);
  if (folder === ".") return ".";
  const parts = folder.split("/");
  parts.pop();
  return parts.join("/") || ".";
}

export function folderLabel(source: string) {
  return source === "." ? "root" : source;
}

export function compareReadiness(documents: DocumentSummary[], baseSource: string) {
  if (documents.length < 2) return { ready: false, label: "Choose at least 2 folders" };
  if (documents.some(isViewOnlyDocument)) return { ready: false, label: "Choose Markdown or text files" };
  if (!baseSource || !documents.some((document) => document.source === baseSource)) {
    return { ready: false, label: "Choose a base folder" };
  }
  const names = new Set(documents.map((document) => document.name));
  if (names.size !== 1) {
    const baseDocument = documents.find((document) => document.source === baseSource);
    const baseName = baseDocument?.name;
    const deviants = baseName ? documents.filter((document) => document.name !== baseName) : [];
    if (baseName && deviants.length === 1) {
      return {
        ready: false,
        label: `Filenames differ — ${folderLabel(deviants[0].source)} has “${deviants[0].name}”, base has “${baseName}”`,
      };
    }
    if (baseName && deviants.length > 1) {
      const folders = deviants.map((document) => folderLabel(document.source)).join(", ");
      return {
        ready: false,
        label: `Filenames differ — base has “${baseName}”, folders ${folders} don’t match`,
      };
    }
    return { ready: false, label: "Filenames differ" };
  }
  const folders = new Set(documents.map((document) => folderPath(document.path)));
  if (folders.has(".") || folders.size !== documents.length) return { ready: false, label: "Choose sibling folders" };
  const parents = new Set(documents.map((document) => parentFolderPath(document.path)));
  if (parents.size !== 1) return { ready: false, label: "Folders are not siblings" };
  return { ready: true, label: `Base + ${documents.length - 1} compare ${documents.length === 2 ? "folder" : "folders"} ready` };
}

// Basket compare (P-d): explicitly chosen files compare as-is. Unlike
// compareReadiness, there is no same-name or sibling-folder requirement —
// any 2+ text/Markdown files are ready (matches the relaxed BE contract).
export function compareBasketReadiness(documents: DocumentSummary[]) {
  if (documents.length < 2) return { ready: false, label: "Add at least 2 files" };
  if (documents.some(isViewOnlyDocument)) return { ready: false, label: "Choose Markdown or text files" };
  return { ready: true, label: `${documents.length} files ready` };
}

export function sourcesForFileName(sources: string[], documentsBySource: Record<string, DocumentSummary[]>, name: string) {
  if (!name) return [];
  return sources.filter((source) => documentsBySource[source]?.some((document) => document.name === name));
}

export function bestCommonFileName(sources: string[], documentsBySource: Record<string, DocumentSummary[]>) {
  const counts = new Map<string, number>();
  sources.forEach((source) => {
    const seen = new Set<string>();
    (documentsBySource[source] || []).forEach((document) => {
      if (seen.has(document.name)) return;
      seen.add(document.name);
      counts.set(document.name, (counts.get(document.name) || 0) + 1);
    });
  });
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
}

export type TreeSortMode = "name" | "modified";
export type TreeSortDir = "asc" | "desc";

// Folders always sort first and alphabetically (they carry no mtime); only file
// leaves react to the sort mode. The base comparison reads ascending — name A→Z,
// modified oldest-first — and `dir` flips the leaf result, so "modified" + "desc"
// is newest-first.
function compareTreeNodes(a: TreeNode, b: TreeNode, mode: TreeSortMode, dir: TreeSortDir): number {
  if (!!a.path !== !!b.path) return a.path ? 1 : -1;
  const flip = dir === "desc" ? -1 : 1;
  if (mode === "modified" && a.document && b.document) {
    const diff = (a.document.mtime_ns || 0) - (b.document.mtime_ns || 0);
    if (diff !== 0) return (diff > 0 ? 1 : -1) * flip;
  }
  return a.name.localeCompare(b.name) * flip;
}

function sortTreeNodes(nodes: TreeNode[], mode: TreeSortMode, dir: TreeSortDir): TreeNode[] {
  nodes.forEach((node) => {
    if (node.children.length) sortTreeNodes(node.children, mode, dir);
  });
  return nodes.sort((a, b) => compareTreeNodes(a, b, mode, dir));
}

export function buildTree(
  documents: DocumentSummary[],
  source: string,
  sortMode: TreeSortMode = "name",
  sortDir: TreeSortDir = "asc",
  emptyDirectories: string[] = [],
): TreeNode[] {
  const root: TreeNode[] = [];

  documents
    .filter((document) => document.source === source)
    .forEach((document) => {
      const parts = document.source === "." ? document.path.split("/") : document.path.split("/").slice(1);
      let cursor = root;
      parts.forEach((part, index) => {
        const isFile = index === parts.length - 1;
        let node = cursor.find((item) => item.name === part);
        if (!node) {
          node = { name: part, children: [] };
          cursor.push(node);
        }
        if (isFile) {
          node.path = document.path;
          node.document = document;
        }
        cursor = node.children;
      });
    });

  // Seed folder nodes for empty directories (no documents beneath) so the
  // explorer shows them. A directory's source is its first segment, so the
  // remaining segments are the path under the source section.
  emptyDirectories
    .filter((dir) => dir.split("/", 1)[0] === source)
    .forEach((dir) => {
      let cursor = root;
      dir.split("/").slice(1).forEach((part) => {
        let node = cursor.find((item) => item.name === part);
        if (!node) {
          node = { name: part, children: [] };
          cursor.push(node);
        }
        cursor = node.children;
      });
    });

  return sortTreeNodes(root, sortMode, sortDir);
}

// Total document (leaf) count under a folder node, for the tree count badges.
export function countTreeDocuments(nodes: TreeNode[]): number {
  return nodes.reduce((total, node) => total + (node.path ? 1 : countTreeDocuments(node.children)), 0);
}

export function flattenDocumentTree(nodes: TreeNode[]): DocumentSummary[] {
  return nodes.flatMap((node) => {
    if (node.document) return [node.document];
    return flattenDocumentTree(node.children);
  });
}

function paginationLinkForDocument(
  direction: ReaderPaginationLink["direction"],
  document: DocumentSummary,
  source: ReaderPaginationLink["source"],
): ReaderPaginationLink {
  return {
    direction,
    label: documentPaginationLabel(document),
    path: document.path,
    source,
  };
}

function defaultPaginationLink(
  direction: ReaderPaginationLink["direction"],
  currentPath: string,
  readingOrder: DocumentSummary[],
): ReaderPaginationLink | null {
  const currentIndex = readingOrder.findIndex((document) => document.path === currentPath);
  if (currentIndex < 0) return null;
  const targetIndex = direction === "previous" ? currentIndex - 1 : currentIndex + 1;
  const target = readingOrder[targetIndex];
  return target ? paginationLinkForDocument(direction, target, "reading-order") : null;
}

function configuredPaginationLink(
  direction: ReaderPaginationLink["direction"],
  rawTarget: string,
  context: MarkdownRenderContext | undefined,
  warnings: string[],
): ReaderPaginationLink | null {
  const target = rawTarget.trim();
  const resolvedPath = target && context ? resolveDocumentPath(target, context) : null;
  const document = resolvedPath ? context?.documentsByPath[resolvedPath] : null;
  if (!document) {
    warnings.push(`${direction === "previous" ? "Previous" : "Next"} target not found: ${target || "(empty)"}`);
    return null;
  }
  return paginationLinkForDocument(direction, document, "frontmatter");
}

export function buildReaderPagination(
  document: ReadResult | null,
  context: MarkdownRenderContext | undefined,
  readingOrder: DocumentSummary[],
): ReaderPaginationState {
  if (!document) return { previous: null, next: null, warnings: [], position: null };

  const warnings: string[] = [];
  const pagination = document.pagination;
  const previousTarget = pagination?.previous?.trim();
  const nextTarget = pagination?.next?.trim();
  const previousDisabled = Boolean(pagination?.previous_disabled);
  const nextDisabled = Boolean(pagination?.next_disabled);
  const previous = previousDisabled
    ? null
    : previousTarget
      ? configuredPaginationLink("previous", previousTarget, context, warnings)
      : defaultPaginationLink("previous", document.path, readingOrder);
  const next = nextDisabled
    ? null
    : nextTarget
      ? configuredPaginationLink("next", nextTarget, context, warnings)
      : defaultPaginationLink("next", document.path, readingOrder);

  const orderIndex = readingOrder.findIndex((entry) => entry.path === document.path);
  const position =
    orderIndex >= 0 && readingOrder.length > 1
      ? { current: orderIndex + 1, total: readingOrder.length }
      : null;

  return { previous, next, warnings, position };
}

export function folderKey(parentKey: string, name: string) {
  return `${parentKey}/${name}`;
}

export function collectFolderKeys(nodes: TreeNode[], parentKey: string): string[] {
  return nodes.flatMap((node) => {
    if (node.path) return [];
    const key = folderKey(parentKey, node.name);
    return [key, ...collectFolderKeys(node.children, key)];
  });
}

export function compactChipText(value: string, maxLength = 96) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength - 3)}...` : clean;
}

export function compactCount(value: number) {
  return value > 99 ? "99+" : String(value);
}

export function pageLabel(page: WorkspacePage) {
  if (page === "reader") return "Reader";
  if (page === "compare") return "Compare";
  if (page === "search") return "Search";
  return "Ask";
}

export function parseFrontmatterRows(raw: string) {
  const rows: Array<{ key: string; value: string }> = [];
  let current: { key: string; value: string } | null = null;
  raw.split(/\r?\n/).forEach((line) => {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (match) {
      current = { key: match[1], value: match[2] || "" };
      rows.push(current);
      return;
    }
    if (current && /^\s+-\s+/.test(line)) {
      current.value += `${current.value ? ", " : ""}${line.replace(/^\s+-\s+/, "")}`;
    }
  });
  return rows;
}
