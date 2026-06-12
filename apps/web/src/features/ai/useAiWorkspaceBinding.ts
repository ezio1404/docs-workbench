import { useEffect, useMemo } from "react";

import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import { useCompare } from "@/features/compare/CompareProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { folderPath, isTextContextDocument } from "@/lib/workbench";
import { headingKey } from "@/lib/markdown/shared";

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
  const {
    activeDocument,
    activeHeadingKey,
  } = useReader();
  const { vaultId } = useVault();
  const {
    aiContextMode,
    askPromptPrefill,
    askRemovedPaths,
    currentSubject,
    setAskRemovedPaths,
    setCurrentSubject,
  } = useWorkspace();

  const activeHeading = activeDocument?.headings.find((heading) => headingKey(heading) === activeHeadingKey);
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
      currentSection: aiMode === "reader" ? activeHeading?.title || null : null,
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
      activeHeading?.title,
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

  useEffect(() => {
    if (!activeDocument || !isTextContextDocument(activeDocument) || !activeHeading) return;
    setCurrentSubject((previous) => {
      if (!previous || previous.path !== activeDocument.path || previous.selectedText) return previous;
      if (previous.headingLine === activeHeading.line && previous.headingTitle === activeHeading.title) return previous;
      return {
        ...previous,
        headingTitle: activeHeading.title,
        headingLine: activeHeading.line,
      };
    });
  }, [activeDocument, activeHeading, setCurrentSubject]);

  return {
    activeHeading,
    aiIncludedPaths,
    aiReady,
    aiWorkspace,
  };
}
