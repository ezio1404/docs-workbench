import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt from "markdown-it";
import type Token from "markdown-it/lib/token.mjs";

import { assetUrl, type AssetSummary, type DocumentSummary, type Heading } from "@/lib/api";
import { applyBionicReading } from "@/lib/markdown/bionic";

type LinkClose = string;

type MarkdownRenderEnv = {
  context?: MarkdownRenderContext;
  headingIndex: number;
  headings: Heading[];
  linkCloseStack: LinkClose[];
  renderOptions: MarkdownRenderOptions;
};

type TaskListMeta = {
  taskListChecked?: boolean;
};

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

export type MarkdownRenderOptions = {
  diagramControls?: boolean;
  mermaid?: boolean;
  mermaidControls?: boolean;
  // Bold word-prefixes for faster skimming (Settings → Typography → Reading).
  bionicReading?: boolean;
};

const EXTERNAL_LINK_RE = /^(https?:|mailto:|tel:)/i;
const IMAGE_EXTENSION_RE = /\.(avif|gif|jpe?g|png|svg|webp)$/i;
const DOCUMENT_EXTENSIONS = [".md", ".txt", ".pdf", ".docx", ".xlsx", ".csv"];
const OBSIDIAN_LINK_SCHEME = "obsidian:";
const OBSIDIAN_EMBED_SCHEME = "obsidian-embed:";
const FENCE_MARKER_RE = /^\s*(`{3,}|~{3,})(.*)$/;
const MARKDOWN_TITLE_SUFFIX_RE = /^(.*?)(\s+(?:"[^"]*"|'[^']*'))$/;
const REFERENCE_DEFINITION_RE = /^(\s{0,3}\[[^\]\n]+\]:\s*)(\S.*)$/;
const TASK_LIST_MARKER_RE = /^\[([ xX])\](?:\s+|$)/;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value: string) {
  return escapeHtml(value);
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

function plainTextFromHtml(value: string) {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, "")).trim();
}

function markdownCopyButton(kind: "code" | "table", label: string) {
  return `<button class="markdown-copy-button" type="button" data-markdown-copy="${kind}" aria-label="${escapeAttribute(
    label,
  )}" title="${escapeAttribute(label)}"><span class="markdown-copy-icon" aria-hidden="true"></span></button>`;
}

// highlight.js emits already-escaped <span class="hljs-*"> markup. Token colors
// are driven from theme CSS vars in index.css (.hljs-* rules), so highlighted
// code recolors with the active theme without re-rendering. Unknown languages
// (and the fenceless code_block path) fall back to plain escaped text.
function highlightCodeHtml(content: string, language: string) {
  if (language && hljs.getLanguage(language)) {
    try {
      return hljs.highlight(content, { ignoreIllegals: true, language }).value;
    } catch {
      // Fall through to the escaped plain-text body.
    }
  }
  return escapeHtml(content);
}

function codeBlockHtml(content: string, language = "") {
  const cleanLanguage = language.replace(/[^\w-]/g, "");
  const languageClass = cleanLanguage ? ` language-${escapeAttribute(cleanLanguage)}` : "";
  return `<div class="markdown-code-container" data-copy-surface="code">${markdownCopyButton(
    "code",
    "Copy code block",
  )}<pre><code class="hljs${languageClass}">${highlightCodeHtml(content, cleanLanguage)}</code></pre></div>`;
}

type MarkdownDiagramDefinition = {
  codeLanguage: string;
  kind: "mermaid";
  label: string;
};

function diagramDefinitionForLanguage(language: string): MarkdownDiagramDefinition | null {
  const normalized = language.trim().toLowerCase();
  if (normalized === "mermaid") return { codeLanguage: "mermaid", kind: "mermaid", label: "Mermaid" };
  return null;
}

function shouldRenderDiagram(options: MarkdownRenderOptions) {
  return Boolean(options.mermaid);
}

function shouldShowDiagramControls(options: MarkdownRenderOptions) {
  if (options.diagramControls) return true;
  return Boolean(options.mermaidControls);
}

function diagramModeButton(mode: "source" | "diagram", active: boolean, label: string) {
  return `<button class="markdown-diagram-mode-button" type="button" data-diagram-render-mode="${mode}" data-diagram-mode-label="${escapeAttribute(
    label,
  )}" aria-label="${escapeAttribute(label)}" aria-selected="${active ? "true" : "false"}" role="tab" title="${escapeAttribute(label)}"></button>`;
}

// Zoom + expand controls only make sense once a diagram is rendered, so they are
// emitted here but hidden via CSS until the container reaches the rendered state.
function diagramZoomControls(label: string) {
  const zoomButton = (direction: "out" | "in", glyph: string, aria: string) =>
    `<button class="markdown-diagram-zoom-button" type="button" data-diagram-zoom="${direction}" aria-label="${escapeAttribute(
      aria,
    )}" title="${escapeAttribute(aria)}">${glyph}</button>`;
  const zoom = `<div class="markdown-diagram-zoom" data-diagram-zoom-controls role="group" aria-label="${escapeAttribute(
    `${label} zoom`,
  )}">${zoomButton("out", "&#8722;", "Zoom out")}<span class="markdown-diagram-zoom-label" data-diagram-zoom-label aria-live="polite">100%</span>${zoomButton(
    "in",
    "+",
    "Zoom in",
  )}</div>`;
  const expand = `<button class="markdown-diagram-expand-button" type="button" data-diagram-expand aria-label="${escapeAttribute(
    `Expand ${label} diagram`,
  )}" title="Expand diagram">Expand</button>`;
  return `${zoom}${expand}`;
}

function diagramBlockHtml(content: string, diagram: MarkdownDiagramDefinition, renderDiagram: boolean, controls: boolean) {
  const attrs = `data-diagram-block data-diagram-kind="${diagram.kind}" data-diagram-status="${renderDiagram ? "pending" : "source"}"`;
  const sourceButton = diagramModeButton("source", !renderDiagram, "Code");
  const diagramButton = diagramModeButton("diagram", renderDiagram, "Diagram");
  const output = `<div class="markdown-diagram-output" data-diagram-output aria-label="${escapeAttribute(diagram.label)} diagram" role="img"></div>`;
  const source = `<pre class="markdown-diagram-source"><code class="language-${escapeAttribute(diagram.codeLanguage)}" data-diagram-source>${escapeHtml(
    content,
  )}</code></pre>`;
  const toolbar = controls
    ? `<div class="markdown-diagram-toolbar" aria-label="${escapeAttribute(
        diagram.label,
      )} controls"><div class="markdown-diagram-modes" role="tablist" aria-label="${escapeAttribute(
        diagram.label,
      )} rendering">${sourceButton}${diagramButton}</div>${diagramZoomControls(diagram.label)}${markdownCopyButton(
        "code",
        `Copy ${diagram.label} source`,
      )}</div>`
    : markdownCopyButton("code", `Copy ${diagram.label} source`);
  return `<div class="markdown-diagram-container" data-copy-surface="code" ${attrs}>${toolbar}${output}${source}</div>`;
}

function taskListCheckboxHtml(checked: boolean) {
  const label = checked ? "Checked task" : "Unchecked task";
  return `<input class="markdown-task-list-checkbox" type="checkbox" disabled${checked ? " checked" : ""} aria-label="${label}" title="${label}">`;
}

function taskListMeta(token: Token) {
  return token.meta as TaskListMeta | null;
}

function isTaskListInline(tokens: Token[], index: number) {
  return tokens[index].type === "inline" && tokens[index - 1]?.type === "paragraph_open" && tokens[index - 2]?.type === "list_item_open";
}

function stripTaskListMarker(token: Token, markerLength: number) {
  token.content = token.content.slice(markerLength);

  let remaining = markerLength;
  for (const child of token.children || []) {
    if (remaining <= 0) return;
    if (child.type !== "text") return;
    if (child.content.length <= remaining) {
      remaining -= child.content.length;
      child.content = "";
    } else {
      child.content = child.content.slice(remaining);
      return;
    }
  }
}

function markReadonlyTaskListItems(state: { tokens: Token[] }) {
  const tokens = state.tokens;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!isTaskListInline(tokens, index)) continue;

    const match = TASK_LIST_MARKER_RE.exec(token.content);
    if (!match) continue;

    const paragraphOpen = tokens[index - 1];
    const listItemOpen = tokens[index - 2];
    const checked = match[1].toLowerCase() === "x";

    stripTaskListMarker(token, match[0].length);
    paragraphOpen.meta = { ...((paragraphOpen.meta as TaskListMeta | null) || {}), taskListChecked: checked };
    listItemOpen.attrJoin("class", "markdown-task-list-item");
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

function candidateVaultPaths(rawPath: string, currentPath: string) {
  const path = safeDecodeUri(rawPath.trim()).replaceAll("\\", "/");
  if (!path) return [];
  if (path.startsWith("/")) {
    return uniqueValues([normalizeVaultPath(path)]);
  }
  return uniqueValues([
    normalizeVaultPath(`${folderPath(currentPath)}/${path}`),
    normalizeVaultPath(path),
  ]);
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

function splitHrefTarget(rawHref: string) {
  const raw = decodeHtmlEntities(rawHref).trim();
  const hashIndex = raw.indexOf("#");
  const pathAndQuery = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const heading = hashIndex >= 0 ? safeDecodeUri(raw.slice(hashIndex + 1)).trim() : "";
  const queryIndex = pathAndQuery.indexOf("?");
  const path = (queryIndex >= 0 ? pathAndQuery.slice(0, queryIndex) : pathAndQuery).trim();
  return { path, heading };
}

function parseObsidianTarget(rawTarget: string) {
  const decoded = safeDecodeUri(decodeHtmlEntities(rawTarget)).trim();
  const [target, ...aliasParts] = decoded.split("|");
  const alias = aliasParts.join("|").trim();
  const hashIndex = target.indexOf("#");
  const path = hashIndex >= 0 ? target.slice(0, hashIndex).trim() : target.trim();
  const heading = hashIndex >= 0 ? target.slice(hashIndex + 1).trim() : "";
  return { alias, path, heading };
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

function resolveAssetPath(rawPath: string, context?: MarkdownRenderContext) {
  if (!context || !rawPath.trim()) return null;
  const candidates = pathTargetVariants(rawPath).flatMap((variant) => candidateVaultPaths(variant, context.currentPath));
  for (const candidate of candidates) {
    if (context.assetsByPath[candidate]) return candidate;
  }

  const requestedVariants = fuzzyPathTargetVariants(rawPath).map((variant) => normalizeVaultPath(variant).toLowerCase());
  return (
    Object.values(context.assetsByPath).find((asset) => {
      const assetPath = asset.path.toLowerCase();
      const assetBase = assetPath.split("/").pop() || assetPath;
      return requestedVariants.some((requested) => {
        const requestedBase = requested.split("/").pop() || requested;
        const requestedStem = stripExtension(requestedBase);
        return assetPath === requested || assetBase === requestedBase || stripExtension(assetBase) === requestedStem;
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

function folderPath(path: string) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || ".";
}

function renderImageButton(src: string, altHtml: string, pathLabel: string) {
  const alt = plainTextFromHtml(altHtml) || pathLabel.split("/").pop() || "Image";
  const path = escapeHtml(pathLabel);
  return `<figure class="markdown-image-figure"><button class="markdown-image-button" type="button" data-image-src="${escapeAttribute(
    src,
  )}" data-image-path="${escapeAttribute(pathLabel)}" data-image-alt="${escapeAttribute(alt)}"><img class="markdown-image" src="${escapeAttribute(
    src,
  )}" alt="${escapeAttribute(alt)}" loading="lazy"></button><figcaption class="markdown-image-caption">${path}</figcaption></figure>`;
}

function renderInternalLinkOpen(documentPath: string, heading: string) {
  const headingAttr = heading
    ? ` data-heading-slug="${escapeAttribute(slugifyTitle(heading))}" data-heading-title="${escapeAttribute(heading)}"`
    : "";
  return `<a class="markdown-link markdown-internal-link" href="#" data-doc-path="${escapeAttribute(documentPath)}"${headingAttr}>`;
}

function renderUnresolvedReferenceOpen(rawTarget: string, kind: string) {
  return {
    close: `<span>${kind}: ${escapeHtml(rawTarget)}</span></span>`,
    open: `<span class="markdown-local-reference markdown-unresolved">`,
  };
}

function linkOpenFor(rawHref: string, context?: MarkdownRenderContext) {
  if (!rawHref.trim()) {
    return { open: "", close: "" };
  }

  if (rawHref.startsWith(OBSIDIAN_LINK_SCHEME)) {
    const target = parseObsidianTarget(rawHref.slice(OBSIDIAN_LINK_SCHEME.length));
    const documentPath = target.path ? resolveDocumentPath(target.path, context) : context?.currentPath || null;
    if (documentPath) {
      return { open: renderInternalLinkOpen(documentPath, target.heading), close: "</a>" };
    }
    return renderUnresolvedReferenceOpen(target.path || rawHref, "missing link");
  }

  if (EXTERNAL_LINK_RE.test(rawHref)) {
    return {
      close: "</a>",
      open: `<a class="markdown-link" href="${escapeAttribute(rawHref)}" target="_blank" rel="noreferrer">`,
    };
  }

  const target = splitHrefTarget(rawHref);
  const assetPath = resolveAssetPath(target.path, context);
  if (assetPath && context) {
    return {
      close: "</a>",
      open: `<a class="markdown-link markdown-image-text-link" href="#" data-image-src="${escapeAttribute(
        assetUrl(context.vaultId, assetPath),
      )}" data-image-path="${escapeAttribute(assetPath)}">`,
    };
  }

  const documentPath = target.path ? resolveDocumentPath(target.path, context) : context?.currentPath || null;
  if (documentPath) {
    return { open: renderInternalLinkOpen(documentPath, target.heading), close: "</a>" };
  }

  return renderUnresolvedReferenceOpen(rawHref, "missing link");
}

function imageHtmlFor(rawSrc: string, altText: string, context?: MarkdownRenderContext) {
  const altHtml = escapeHtml(altText);
  if (rawSrc.startsWith(OBSIDIAN_EMBED_SCHEME)) {
    const target = parseObsidianTarget(rawSrc.slice(OBSIDIAN_EMBED_SCHEME.length));
    const assetPath = resolveAssetPath(target.path, context);
    if (assetPath && context) {
      return renderImageButton(assetUrl(context.vaultId, assetPath), altHtml, assetPath);
    }
    const documentPath = target.path ? resolveDocumentPath(target.path, context) : context?.currentPath || null;
    if (documentPath) {
      return `<span class="markdown-local-reference">${renderInternalLinkOpen(documentPath, target.heading)}${altHtml}</a></span>`;
    }
    const unresolved = renderUnresolvedReferenceOpen(target.path || rawSrc, "missing embed");
    return `${unresolved.open}${altHtml}${unresolved.close}`;
  }

  if (EXTERNAL_LINK_RE.test(rawSrc)) {
    return renderImageButton(rawSrc, altHtml, rawSrc);
  }

  const target = splitHrefTarget(rawSrc);
  const assetPath = resolveAssetPath(target.path, context);
  if (assetPath && context) {
    return renderImageButton(assetUrl(context.vaultId, assetPath), altHtml, assetPath);
  }
  if (IMAGE_EXTENSION_RE.test(target.path)) {
    const unresolved = renderUnresolvedReferenceOpen(rawSrc, "missing image");
    return `${unresolved.open}${altHtml}${unresolved.close}`;
  }
  const unresolved = renderUnresolvedReferenceOpen(rawSrc, "image");
  return `${unresolved.open}${altHtml}${unresolved.close}`;
}

function obsidianDisplay(rawTarget: string) {
  const target = parseObsidianTarget(rawTarget);
  return target.alias || target.heading || target.path.split("/").pop() || target.path || "Current note";
}

function escapeMarkdownLabel(value: string) {
  return value.replace(/[\\[\]]/g, "\\$&");
}

function rewriteObsidianLinks(value: string) {
  return value.replace(/(!)?\[\[([^\]\n]+)\]\]/g, (_match, embed: string | undefined, rawTarget: string) => {
    const label = escapeMarkdownLabel(obsidianDisplay(rawTarget));
    const encoded = encodeURIComponent(rawTarget);
    return embed ? `![${label}](${OBSIDIAN_EMBED_SCHEME}${encoded})` : `[${label}](${OBSIDIAN_LINK_SCHEME}${encoded})`;
  });
}

function matchingBracketIndex(value: string, openIndex: number) {
  let depth = 0;
  for (let index = openIndex + 1; index < value.length; index += 1) {
    const char = value[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "[") {
      depth += 1;
      continue;
    }
    if (char === "]") {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return -1;
}

function matchingParenIndex(value: string, openIndex: number) {
  let depth = 0;
  for (let index = openIndex + 1; index < value.length; index += 1) {
    const char = value[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "(") {
      depth += 1;
      continue;
    }
    if (char === ")") {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return -1;
}

function splitDestinationAndTitle(rawDestination: string) {
  const trimmed = rawDestination.trim();
  const match = MARKDOWN_TITLE_SUFFIX_RE.exec(trimmed);
  if (!match) return { destination: trimmed, title: "" };
  return { destination: match[1].trim(), title: match[2].trim() };
}

function angleDestination(value: string) {
  return `<${value.replaceAll("<", "%3C").replaceAll(">", "%3E")}>`;
}

function lenientMarkdownDestination(rawDestination: string) {
  const leading = rawDestination.match(/^\s*/)?.[0] || "";
  const trailing = rawDestination.match(/\s*$/)?.[0] || "";
  const trimmed = rawDestination.trim();
  if (!trimmed || trimmed.startsWith("<")) return rawDestination;

  const { destination, title } = splitDestinationAndTitle(trimmed);
  if (!destination || !/\s/.test(destination) || EXTERNAL_LINK_RE.test(destination)) {
    return rawDestination;
  }

  return `${leading}${angleDestination(destination)}${title ? ` ${title}` : ""}${trailing}`;
}

function rewriteLenientMarkdownLinks(value: string) {
  let output = "";
  let index = 0;

  while (index < value.length) {
    const isImage = value[index] === "!" && value[index + 1] === "[";
    const linkOpenIndex = isImage ? index + 1 : value[index] === "[" ? index : -1;
    if (linkOpenIndex < 0) {
      output += value[index];
      index += 1;
      continue;
    }

    const labelCloseIndex = matchingBracketIndex(value, linkOpenIndex);
    if (labelCloseIndex < 0 || value[labelCloseIndex + 1] !== "(") {
      output += value[index];
      index += 1;
      continue;
    }

    const destinationOpenIndex = labelCloseIndex + 1;
    const destinationCloseIndex = matchingParenIndex(value, destinationOpenIndex);
    if (destinationCloseIndex < 0) {
      output += value[index];
      index += 1;
      continue;
    }

    const rawDestination = value.slice(destinationOpenIndex + 1, destinationCloseIndex);
    const rewrittenDestination = lenientMarkdownDestination(rawDestination);
    output += `${value.slice(index, destinationOpenIndex + 1)}${rewrittenDestination})`;
    index = destinationCloseIndex + 1;
  }

  return output;
}

function rewriteLenientReferenceDefinition(value: string) {
  const match = REFERENCE_DEFINITION_RE.exec(value);
  if (!match) return value;
  return `${match[1]}${lenientMarkdownDestination(match[2])}`;
}

function transformOutsideInlineCode(value: string, transform: (segment: string) => string) {
  let output = "";
  let index = 0;

  while (index < value.length) {
    const backtickIndex = value.indexOf("`", index);
    if (backtickIndex < 0) {
      output += transform(value.slice(index));
      break;
    }

    output += transform(value.slice(index, backtickIndex));
    let runEndIndex = backtickIndex + 1;
    while (value[runEndIndex] === "`") runEndIndex += 1;
    const run = value.slice(backtickIndex, runEndIndex);
    const closingIndex = value.indexOf(run, runEndIndex);
    if (closingIndex < 0) {
      output += value.slice(backtickIndex);
      break;
    }
    output += value.slice(backtickIndex, closingIndex + run.length);
    index = closingIndex + run.length;
  }

  return output;
}

function preprocessMarkdownLinks(content: string, obsidian: boolean) {
  // Track the active fence by marker char + length so a different fence marker
  // appearing inside a code block (or a closing fence with an info string) does
  // not wrongly flip us out of the block and start rewriting code as prose.
  let activeFence: { char: string; length: number } | null = null;
  return content
    .split("\n")
    .map((line) => {
      const fence = FENCE_MARKER_RE.exec(line);
      if (fence) {
        const marker = fence[1];
        const info = fence[2].trim();
        if (activeFence) {
          if (marker[0] === activeFence.char && marker.length >= activeFence.length && !info) {
            activeFence = null;
          }
        } else {
          activeFence = { char: marker[0], length: marker.length };
        }
        return line;
      }
      if (activeFence) return line;
      return transformOutsideInlineCode(line, (segment) => {
        const withObsidianLinks = obsidian ? rewriteObsidianLinks(segment) : segment;
        return rewriteLenientReferenceDefinition(rewriteLenientMarkdownLinks(withObsidianLinks));
      });
    })
    .join("\n");
}

function sanitizeHtml(html: string) {
  // data-* and aria-* attributes pass through via DOMPurify's default
  // ALLOW_DATA_ATTR / ALLOW_ARIA_ATTR flags, so they don't need listing here.
  return DOMPurify.sanitize(html, {
    ADD_ATTR: ["checked", "class", "disabled", "loading", "rel", "role", "scope", "target", "title", "type"],
    ADD_TAGS: ["input"],
    FORBID_TAGS: ["iframe", "script", "style"],
  });
}

function configureMarkdown() {
  const markdown = new MarkdownIt({
    breaks: false,
    html: false,
    linkify: false,
    typographer: false,
  });

  markdown.core.ruler.after("inline", "readonly_task_list_items", markReadonlyTaskListItems);

  markdown.renderer.rules.heading_open = (tokens, idx, options, env: MarkdownRenderEnv, self) => {
    const heading = env.headings[env.headingIndex];
    env.headingIndex += 1;
    if (heading) {
      tokens[idx].attrSet("id", headingDomId(heading));
      tokens[idx].attrSet("data-heading-key", headingKey(heading));
      tokens[idx].attrSet("data-heading-line", String(heading.line));
    }
    return self.renderToken(tokens, idx, options);
  };

  markdown.renderer.rules.paragraph_open = (tokens, idx, options, _env: MarkdownRenderEnv, self) => {
    const checked = taskListMeta(tokens[idx])?.taskListChecked;
    return `${self.renderToken(tokens, idx, options)}${typeof checked === "boolean" ? taskListCheckboxHtml(checked) : ""}`;
  };

  markdown.renderer.rules.link_open = (tokens, idx, _options, env: MarkdownRenderEnv) => {
    const href = tokens[idx].attrGet("href") || "";
    const rendered = linkOpenFor(href, env.context);
    env.linkCloseStack.push(rendered.close);
    return rendered.open;
  };

  markdown.renderer.rules.link_close = (_tokens, _idx, _options, env: MarkdownRenderEnv) => {
    return env.linkCloseStack.pop() || "";
  };

  markdown.renderer.rules.image = (tokens: Token[], idx: number, options, env: MarkdownRenderEnv, self) => {
    const token = tokens[idx];
    const src = token.attrGet("src") || "";
    const altText = token.children ? self.renderInlineAsText(token.children, options, env) : token.content;
    return imageHtmlFor(src, altText, env.context);
  };

  markdown.renderer.rules.fence = (tokens, idx, _options, env: MarkdownRenderEnv) => {
    const token = tokens[idx];
    const language = token.info.trim().split(/\s+/)[0] || "";
    const diagram = diagramDefinitionForLanguage(language);
    if (diagram) {
      const renderDiagram = shouldRenderDiagram(env.renderOptions);
      const controls = shouldShowDiagramControls(env.renderOptions);
      if (renderDiagram || controls) return diagramBlockHtml(token.content, diagram, renderDiagram, controls);
    }
    return codeBlockHtml(token.content, language);
  };

  markdown.renderer.rules.code_block = (tokens, idx) => codeBlockHtml(tokens[idx].content);

  markdown.renderer.rules.table_open = () =>
    `<div class="markdown-table-container" data-copy-surface="table" data-slot="table-container"><div class="markdown-table-toolbar">${markdownCopyButton(
      "table",
      "Copy table",
    )}</div><div class="markdown-table-scroll"><table class="markdown-table" data-slot="table">`;
  markdown.renderer.rules.table_close = () => "</table></div></div>";
  markdown.renderer.rules.thead_open = () => '<thead data-slot="table-header">';
  markdown.renderer.rules.tbody_open = () => '<tbody data-slot="table-body">';
  markdown.renderer.rules.tr_open = () => '<tr class="markdown-table-row" data-slot="table-row">';
  markdown.renderer.rules.th_open = () => '<th class="markdown-table-head" data-slot="table-head" scope="col">';
  markdown.renderer.rules.td_open = () => '<td class="markdown-table-cell" data-slot="table-cell">';

  return markdown;
}

const markdown = configureMarkdown();

const RENDER_CACHE_LIMIT = 30;
const renderCache = new Map<string, string>();

export type MarkdownRenderResult = {
  cacheHit: boolean;
  durationMs: number;
  html: string;
  key: string;
};

function nowMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function headingsCachePart(headings: Heading[]) {
  return headings.map((heading) => `${heading.level}:${heading.slug}:${heading.title}`).join("\u0001");
}

function renderCacheKey(
  content: string,
  obsidian: boolean,
  headings: Heading[],
  context?: MarkdownRenderContext,
  options: MarkdownRenderOptions = {},
) {
  const ctxKey = context ? `${context.vaultId}|${context.currentPath}` : "";
  return `${obsidian ? 1 : 0}|${options.diagramControls ? 1 : 0}|${options.mermaid ? 1 : 0}|${
    options.mermaidControls ? 1 : 0
  }|${options.bionicReading ? 1 : 0}|${ctxKey}|${stableHash(headingsCachePart(headings))}|${
    content.length
  }:${stableHash(content)}`;
}

export function renderMarkdownWithMetadata(
  content: string,
  obsidian = false,
  headings: Heading[] = [],
  context?: MarkdownRenderContext,
  options: MarkdownRenderOptions = {},
): MarkdownRenderResult {
  const key = renderCacheKey(content, obsidian, headings, context, options);
  const startedAt = nowMs();
  const cached = renderCache.get(key);
  if (cached !== undefined) {
    renderCache.delete(key);
    renderCache.set(key, cached);
    return {
      cacheHit: true,
      durationMs: nowMs() - startedAt,
      html: cached,
      key,
    };
  }
  const env: MarkdownRenderEnv = {
    context,
    headingIndex: 0,
    headings,
    linkCloseStack: [],
    renderOptions: options,
  };
  const source = preprocessMarkdownLinks(content, obsidian);
  let html = sanitizeHtml(markdown.render(source, env));
  if (options.bionicReading) {
    html = applyBionicReading(html);
  }
  if (renderCache.size >= RENDER_CACHE_LIMIT) {
    const oldestKey = renderCache.keys().next().value;
    if (oldestKey !== undefined) renderCache.delete(oldestKey);
  }
  renderCache.set(key, html);
  return {
    cacheHit: false,
    durationMs: nowMs() - startedAt,
    html,
    key,
  };
}

export function preRenderMarkdown(
  content: string,
  obsidian = false,
  headings: Heading[] = [],
  context?: MarkdownRenderContext,
  options: MarkdownRenderOptions = {},
) {
  return renderMarkdownWithMetadata(content, obsidian, headings, context, options);
}

export function renderMarkdown(
  content: string,
  obsidian = false,
  headings: Heading[] = [],
  context?: MarkdownRenderContext,
  options: MarkdownRenderOptions = {},
) {
  const { html } = renderMarkdownWithMetadata(content, obsidian, headings, context, options);
  return html;
}
