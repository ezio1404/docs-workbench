import type { AssetSummary, DocumentSummary, Heading } from "@/lib/api";

type MarkdownCopyClickEvent = {
  currentTarget: EventTarget | null;
  preventDefault: () => void;
  stopPropagation: () => void;
  target: EventTarget | null;
};

export type MarkdownRenderContext = {
  assetsByPath: Record<string, AssetSummary>;
  currentPath: string;
  documentsByPath: Record<string, DocumentSummary>;
  vaultId: string;
};

const DOCUMENT_EXTENSIONS = [".md", ".txt", ".pdf", ".docx", ".xlsx", ".csv"];
const FENCE_MARKER_RE = /^\s*(`{3,}|~{3,})(.*)$/;
const MERMAID_INFO_RE = /^mermaid(?:\s|$)/i;

function hasFenceMatching(content: string, infoPattern: RegExp) {
  let activeFence: { char: string; length: number } | null = null;
  for (const line of content.split("\n")) {
    const match = FENCE_MARKER_RE.exec(line);
    if (!match) continue;
    const marker = match[1];
    const info = match[2].trim();
    if (activeFence) {
      if (marker[0] === activeFence.char && marker.length >= activeFence.length && !info) {
        activeFence = null;
      }
      continue;
    }
    if (infoPattern.test(info)) return true;
    activeFence = { char: marker[0], length: marker.length };
  }
  return false;
}

export function hasMermaidFence(content: string) {
  return hasFenceMatching(content, MERMAID_INFO_RE);
}

function decodeHtmlEntities(value: string) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function safeDecodeUri(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeCellText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function escapeMarkdownTableCell(value: string) {
  return normalizeCellText(value).replaceAll("\\", "\\\\").replaceAll("|", "\\|");
}

function tableMarkdownForClipboard(table: HTMLTableElement) {
  const rows = Array.from(table.rows).map((row) => Array.from(row.cells).map((cell) => escapeMarkdownTableCell(cell.textContent || "")));
  if (rows.length === 0) return "";

  const columnCount = Math.max(...rows.map((row) => row.length));
  const normalizedRows = rows.map((row) => Array.from({ length: columnCount }, (_value, index) => row[index] || ""));
  const header = normalizedRows[0];
  const body = normalizedRows.slice(1);
  const separator = Array.from({ length: columnCount }, () => "---");

  return [header, separator, ...body].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

function copyTextForButton(button: HTMLElement) {
  const kind = button.dataset.markdownCopy;
  const surface = button.closest<HTMLElement>("[data-copy-surface]");
  if (kind === "code") {
    return surface?.querySelector("code")?.textContent || "";
  }
  if (kind === "table") {
    const table = surface?.querySelector("table");
    return table instanceof HTMLTableElement ? tableMarkdownForClipboard(table) : "";
  }
  return "";
}

function setCopyButtonState(button: HTMLElement, state: "copied" | "error") {
  const label = state === "copied" ? "Copied" : "Copy failed";
  button.dataset.copyState = state;
  button.setAttribute("aria-label", label);
  button.setAttribute("title", label);
  window.setTimeout(() => {
    if (button.dataset.copyState !== state) return;
    const kind = button.dataset.markdownCopy;
    const nextLabel = kind === "table" ? "Copy table" : "Copy code block";
    delete button.dataset.copyState;
    button.setAttribute("aria-label", nextLabel);
    button.setAttribute("title", nextLabel);
  }, 1400);
}

export function handleMarkdownCopyClick(event: MarkdownCopyClickEvent) {
  const target = event.target instanceof HTMLElement ? event.target : null;
  const root = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
  const button = target?.closest<HTMLElement>("[data-markdown-copy]");
  if (!button || !root?.contains(button)) return false;

  event.preventDefault();
  event.stopPropagation();

  const text = copyTextForButton(button);
  if (!text.trim()) return true;

  void navigator.clipboard
    .writeText(text)
    .then(() => setCopyButtonState(button, "copied"))
    .catch(() => setCopyButtonState(button, "error"));

  return true;
}

function pathExtension(value: string) {
  const name = value.split("/").pop() || "";
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
}

export function stripExtension(value: string) {
  const index = value.lastIndexOf(".");
  return index >= 0 ? value.slice(0, index) : value;
}

function normalizeVaultPath(value: string) {
  const parts: string[] = [];
  const clean = value.replaceAll("\\", "/").replace(/^\/+/g, "");
  for (const part of clean.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return "";
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join("/");
}

function uniqueValues(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

function folderPath(path: string) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || ".";
}

function candidateVaultPaths(rawPath: string, currentPath: string) {
  const path = safeDecodeUri(rawPath.trim()).replaceAll("\\", "/");
  if (!path) return [];
  if (path.startsWith("/")) {
    return uniqueValues([normalizeVaultPath(path)]);
  }
  return uniqueValues([normalizeVaultPath(`${folderPath(currentPath)}/${path}`), normalizeVaultPath(path)]);
}

function pathTargetVariants(rawPath: string) {
  const path = safeDecodeUri(rawPath.trim()).replaceAll("\\", "/");
  if (!path) return [];

  const variants = [path];
  const titleSuffixMatch = /^(.*?)\s+\/[^/]+$/.exec(path);
  const pathWithoutTitleSuffix = titleSuffixMatch?.[1]?.trim();
  if (pathWithoutTitleSuffix) {
    variants.push(pathWithoutTitleSuffix);
  }

  return uniqueValues(variants);
}

function fuzzyPathTargetVariants(rawPath: string) {
  const variants = pathTargetVariants(rawPath);
  return variants.length > 1 ? variants.slice(1) : variants;
}

function candidatesWithDocumentExtensions(candidates: string[]) {
  return uniqueValues(
    candidates.flatMap((candidate) => {
      if (pathExtension(candidate)) return [candidate];
      return [candidate, ...DOCUMENT_EXTENSIONS.map((extension) => `${candidate}${extension}`)];
    }),
  );
}

export function slugifyTitle(title: string) {
  return title
    .trim()
    .toLowerCase()
    .replace(/^\d+(?:\.\d+)*\.?\s*/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveDocumentPath(rawPath: string, context?: MarkdownRenderContext) {
  if (!context) return null;
  if (!rawPath.trim()) return context.currentPath;
  const candidates = candidatesWithDocumentExtensions(
    pathTargetVariants(rawPath).flatMap((variant) => candidateVaultPaths(variant, context.currentPath)),
  );
  for (const candidate of candidates) {
    if (context.documentsByPath[candidate]) return candidate;
  }

  const requestedVariants = fuzzyPathTargetVariants(rawPath).map((variant) => normalizeVaultPath(variant).toLowerCase());
  return (
    Object.values(context.documentsByPath).find((document) => {
      const documentPath = document.path.toLowerCase();
      const documentBase = documentPath.split("/").pop() || documentPath;
      return requestedVariants.some((requested) => {
        const requestedBase = requested.split("/").pop() || requested;
        const requestedStem = stripExtension(requestedBase);
        return documentPath === requested || documentBase === requestedBase || stripExtension(documentBase) === requestedStem;
      });
    })?.path || null
  );
}

export function headingKey(heading: Heading) {
  return `${heading.line}-${heading.slug || "section"}`;
}

export function headingDomId(heading: Heading) {
  return `heading-${headingKey(heading)}`;
}
