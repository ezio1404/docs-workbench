import { useEffect, useMemo } from "react";

import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import { useCompare } from "@/features/compare/CompareProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { findActiveHeading, useReaderHeading } from "@/features/reader/readerHeadingStore";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { folderPath, isTextContextDocument } from "@/lib/workbench";

const HEADING_SUBJECT_SYNC_MS = 400;

function uniquePaths(paths: string[], limit = 24) {
  const seen = new Set<string>();
  return paths
    .filter((path) => {
      const clean = path.trim();
      if (!clean || seen.has(clean)) return false;
      seen.add(clean);
      return true;
    })
    .slice(0, limit);
}

export function useAiWorkspaceBinding() {
  const {
    compareResult,
    compareTargetName,
  } = useCompare();
  const { activeDocument } = useReader();
  const { vaultId } = useVault();
  const {
    aiContextMode,
    askPromptPrefill,
    askRemovedPaths,
    currentSubject,
    setAskRemovedPaths,
    setCurrentSubject,
  } = useWorkspace();

  const aiMode = aiContextMode;
  const aiBaseIncludedPaths = useMemo(
    () =>
      aiMode === "compare"
        ? compareResult?.panes.map((pane) => pane.path) || []
        : activeDocument && isTextContextDocument(activeDocument)
          ? [activeDocument.path]
          : [],
    [activeDocument, aiMode, compareResult?.panes],
  );
  const aiBaseIncludedPathKey = aiBaseIncludedPaths.join("\u0000");
  const aiIncludedPaths = useMemo(
    () => aiBaseIncludedPaths.filter((path) => !askRemovedPaths.includes(path)),
    [aiBaseIncludedPaths, askRemovedPaths],
  );
  const aiReady = aiMode === "reader" ? aiIncludedPaths.length === 1 : aiIncludedPaths.length >= 2;
  const aiReaderPath = aiMode === "reader" ? aiIncludedPaths[0] || null : null;
  const aiContextFolder = aiReaderPath ? folderPath(aiReaderPath) : null;
  const aiContextLabel =
    aiMode === "reader"
      ? aiReaderPath || "Reader context"
      : compareTargetName
        ? `Compare: ${compareTargetName}`
        : "Compare context";
  const aiWorkspace = useMemo<AIChatWorkspace>(
    () => ({
      vaultId,
      mode: aiMode,
      includedPaths: aiIncludedPaths,
      ready: aiReady,
      contextFolder: aiContextFolder,
      contextLabel: aiContextLabel,
      // The subject carries the settled heading (synced below), so the shell
      // does not subscribe to every heading change.
      currentSection:
        aiMode === "reader" && currentSubject?.path === activeDocument?.path ? currentSubject?.headingTitle || null : null,
      selectedText:
        currentSubject?.selectedText && currentSubject.path && aiBaseIncludedPaths.includes(currentSubject.path)
          ? currentSubject.selectedText
          : null,
      subject: currentSubject?.path && aiBaseIncludedPaths.includes(currentSubject.path) ? currentSubject : null,
      readerPath: aiReaderPath,
      title: aiMode === "reader" ? activeDocument?.name || "Reader session" : compareTargetName || "Compare session",
      promptPrefill: askPromptPrefill?.prompt || null,
      promptPrefillKey: askPromptPrefill?.key || null,
      onRemoveIncludedPath: (path) => setAskRemovedPaths((previous) => uniquePaths([...previous, path], 100)),
      resetKey: [
        aiMode,
        aiIncludedPaths.join("\u0000"),
        aiMode === "compare" ? compareResult?.base_path || "" : "",
        aiMode === "compare" ? compareResult?.mode || "" : "",
      ].join("\u0001"),
    }),
    [
      activeDocument?.name,
      activeDocument?.path,
      aiBaseIncludedPaths,
      aiContextFolder,
      aiContextLabel,
      aiIncludedPaths,
      aiMode,
      aiReaderPath,
      aiReady,
      askPromptPrefill,
      compareResult?.base_path,
      compareResult?.mode,
      compareTargetName,
      currentSubject,
      setAskRemovedPaths,
      vaultId,
    ],
  );

  useEffect(() => {
    setAskRemovedPaths([]);
  }, [aiBaseIncludedPathKey, aiMode, setAskRemovedPaths]);

  // Copy the active heading into the subject once it settles, from a store
  // subscription rather than a render: the subject lives in WorkspaceProvider,
  // so a write per scroll section (or 2–3 per file switch) re-rendered the shell.
  useEffect(() => {
    if (!activeDocument || !isTextContextDocument(activeDocument)) return undefined;
    let timer: number | undefined;
    const sync = () => {
      const activeHeading = findActiveHeading(activeDocument.headings, useReaderHeading.getState().key);
      if (!activeHeading) return;
      setCurrentSubject((previous) => {
        if (!previous || previous.path !== activeDocument.path || previous.selectedText) return previous;
        if (previous.headingLine === activeHeading.line && previous.headingTitle === activeHeading.title) return previous;
        return {
          ...previous,
          headingTitle: activeHeading.title,
          headingLine: activeHeading.line,
        };
      });
    };
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, HEADING_SUBJECT_SYNC_MS);
    };
    schedule();
    const unsubscribe = useReaderHeading.subscribe(schedule);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [activeDocument, setCurrentSubject]);

  return {
    aiIncludedPaths,
    aiReady,
    aiWorkspace,
  };
}
