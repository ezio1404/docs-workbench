import type { ReadResult } from "@/lib/api";
import { type MarkdownRenderContext, renderMarkdown } from "@/lib/markdown";

const RENDERED_MARKDOWN_CACHE_LIMIT = 48;

export type RenderedMarkdownResult = {
  cacheHit: boolean;
  cacheKey: string;
  durationMs: number;
  html: string;
  source: "backend" | "cache" | "render";
};

const renderedMarkdownCache = new Map<string, string>();

function now() {
  return typeof performance === "undefined" ? Date.now() : performance.now();
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function recordKeySignature(record: Record<string, unknown> | undefined) {
  if (!record) return "0:0";
  const keys = Object.keys(record).sort();
  return `${keys.length}:${hashString(keys.join("\u0000"))}`;
}

function headingSignature(document: ReadResult) {
  return `${document.headings.length}:${hashString(
    document.headings.map((heading) => `${heading.line}:${heading.level}:${heading.slug}:${heading.title}`).join("\u0000"),
  )}`;
}

function contextSignature(context?: MarkdownRenderContext) {
  if (!context) return "no-context";
  return [
    context.vaultId,
    context.currentPath,
    recordKeySignature(context.documentsByPath),
    recordKeySignature(context.assetsByPath),
  ].join("\u0001");
}

function backendRenderedMarkdown(document: ReadResult, context?: MarkdownRenderContext) {
  if (!document.rendered_html) return null;
  const contextKey = contextSignature(context);
  if (document.rendered_html_context_key && document.rendered_html_context_key !== contextKey) {
    return null;
  }
  return document.rendered_html;
}

function renderedMarkdownCacheKey(document: ReadResult, context?: MarkdownRenderContext) {
  return [
    document.path,
    document.renderer,
    document.has_obsidian ? "obsidian" : "markdown",
    `${document.content.length}:${hashString(document.content)}`,
    headingSignature(document),
    contextSignature(context),
  ].join("\u0002");
}

function rememberRenderedMarkdown(cacheKey: string, html: string) {
  renderedMarkdownCache.delete(cacheKey);
  renderedMarkdownCache.set(cacheKey, html);
  while (renderedMarkdownCache.size > RENDERED_MARKDOWN_CACHE_LIMIT) {
    const oldestKey = renderedMarkdownCache.keys().next().value;
    if (!oldestKey) break;
    renderedMarkdownCache.delete(oldestKey);
  }
}

export function resolveRenderedMarkdown(document: ReadResult, context?: MarkdownRenderContext): RenderedMarkdownResult {
  const startedAt = now();
  const cacheKey = renderedMarkdownCacheKey(document, context);
  const cachedHtml = renderedMarkdownCache.get(cacheKey);
  if (cachedHtml !== undefined) {
    return {
      cacheHit: true,
      cacheKey,
      durationMs: now() - startedAt,
      html: cachedHtml,
      source: "cache",
    };
  }

  const backendHtml = backendRenderedMarkdown(document, context);
  if (backendHtml !== null) {
    return {
      cacheHit: false,
      cacheKey,
      durationMs: now() - startedAt,
      html: backendHtml,
      source: "backend",
    };
  }

  const html = renderMarkdown(document.content, document.renderer === "obsidian", document.headings, context);
  return {
    cacheHit: false,
    cacheKey,
    durationMs: now() - startedAt,
    html,
    source: "render",
  };
}

export function commitRenderedMarkdown(result: RenderedMarkdownResult) {
  rememberRenderedMarkdown(result.cacheKey, result.html);
}

export function warmRenderedMarkdown(document: ReadResult, context?: MarkdownRenderContext) {
  const result = resolveRenderedMarkdown(document, context);
  commitRenderedMarkdown(result);
  return result;
}
