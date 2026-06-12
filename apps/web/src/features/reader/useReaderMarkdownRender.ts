import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import type { ReadResult } from "@/lib/api";
import { renderMarkdownWithMetadata } from "@/lib/markdown";
import type { MarkdownRenderOptions } from "@/lib/markdown";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import { isViewOnlyDocument } from "@/lib/workbench";

type RenderMetric = {
  cacheHit: boolean;
  completedAt: number;
  durationMs: number;
  key: string;
  path: string;
  vaultId?: string;
};

const DEFAULT_MARKDOWN_RENDER_OPTIONS: MarkdownRenderOptions = {};

export function useReaderMarkdownRender(
  document: ReadResult | null,
  markdownContext?: MarkdownRenderContext,
  renderOptions: MarkdownRenderOptions = DEFAULT_MARKDOWN_RENDER_OPTIONS,
) {
  const renderMetricRef = useRef<RenderMetric | null>(null);
  const lastDomCommitKeyRef = useRef("");
  const lastRenderMetricKeyRef = useRef("");

  const renderedMarkdown = useMemo(() => {
    if (!document || isViewOnlyDocument(document) || document.renderer === "text") {
      renderMetricRef.current = null;
      return "";
    }
    const result = renderMarkdownWithMetadata(
      document.content,
      document.renderer === "obsidian",
      document.headings,
      markdownContext,
      renderOptions,
    );
    renderMetricRef.current = {
      cacheHit: result.cacheHit,
      completedAt: performance.now(),
      durationMs: result.durationMs,
      key: result.key,
      path: document.path,
      vaultId: markdownContext?.vaultId,
    };
    return result.html;
  }, [document, markdownContext, renderOptions]);

  const renderMetricKey = renderMetricRef.current?.key || "";

  useEffect(() => {
    const metric = renderMetricRef.current;
    if (!metric || lastRenderMetricKeyRef.current === metric.key) return;
    lastRenderMetricKeyRef.current = metric.key;
    emitReaderPerf({
      kind: "markdown_render_ms",
      path: metric.path,
      reason: metric.cacheHit ? "cache" : "render",
      resource: "markdown",
      value: metric.durationMs,
      vaultId: metric.vaultId,
    });
  }, [renderMetricKey]);

  useLayoutEffect(() => {
    const metric = renderMetricRef.current;
    if (!metric || lastDomCommitKeyRef.current === metric.key) return;
    lastDomCommitKeyRef.current = metric.key;
    emitReaderPerf({
      kind: "markdown_dom_commit_ms",
      path: metric.path,
      reason: metric.cacheHit ? "cache" : "render",
      resource: "markdown",
      value: performance.now() - metric.completedAt,
      vaultId: metric.vaultId,
    });
  }, [renderMetricKey]);

  return renderedMarkdown;
}
