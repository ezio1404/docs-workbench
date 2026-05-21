import type { Heading, ReadResult } from "@/lib/api";
import { useReader } from "@/features/reader/ReaderProvider";
import type { SearchRunOptions } from "@/features/search/searchHelpers";
import { useSearch } from "@/features/search/SearchProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import {
  compactChipText,
  folderPath,
  isTextContextDocument,
  type CurrentSubject,
  type WorkspacePage,
} from "@/lib/workbench";
import type { ReaderSelection } from "@/components/ReaderWorkspace";

export function subjectFromDocument(
  document: Pick<ReadResult, "display_title" | "headings" | "name" | "path" | "source">,
  originPage: WorkspacePage,
  details: { heading?: Heading | null; selectedText?: string } = {},
): CurrentSubject {
  const heading = details.heading || null;
  return {
    path: document.path,
    name: document.display_title || document.name,
    source: document.source,
    folder: folderPath(document.path),
    headingTitle: heading?.title,
    headingLine: heading?.line,
    selectedText: details.selectedText?.trim() || undefined,
    originPage,
  };
}

export function subjectFromSelection(document: ReadResult, selection: ReaderSelection, originPage: WorkspacePage): CurrentSubject {
  const heading =
    (selection.heading_slug
      ? document.headings.find((item) => item.slug === selection.heading_slug)
      : undefined) ||
    (selection.heading_title
      ? document.headings.find((item) => item.title === selection.heading_title)
      : undefined) ||
    null;
  return subjectFromDocument(document, originPage, {
    heading,
    selectedText: selection.selected_text,
  });
}

export function askSelectionPrompt(selection: ReaderSelection) {
  const lines = compactChipText(selection.selected_text, 700)
    .split("\n")
    .map((line) => `> ${line}`);
  return ["Explain this selection:", "", ...lines].join("\n");
}

export type UseReaderHandoffsBindings = {
  runSearch: (options?: SearchRunOptions) => Promise<void>;
  setError: (message: string) => void;
};

export function useReaderHandoffs(bindings: UseReaderHandoffsBindings) {
  const { runSearch, setError } = bindings;
  const { activeDocument } = useReader();
  const {
    query,
    setQuery,
    setSearchScopeMode,
    setSearchScopeSubject,
  } = useSearch();
  const {
    activatePageFromHandoff,
    setAiContextMode,
    setAskPromptPrefill,
    setAskRemovedPaths,
    setCurrentSubject,
  } = useWorkspace();

  const handoffReaderToSearch = (selection?: ReaderSelection) => {
    if (!activeDocument) return;
    if (!isTextContextDocument(activeDocument)) {
      setError("Search handoff is available for Markdown and text files.");
      return;
    }
    const subject = selection
      ? subjectFromSelection(activeDocument, selection, "reader")
      : subjectFromDocument(activeDocument, "reader");
    setCurrentSubject(subject);
    setSearchScopeMode("document");
    setSearchScopeSubject(subject);
    const nextQuery = selection?.selected_text.trim() ? compactChipText(selection.selected_text, 240) : query;
    if (selection?.selected_text.trim()) {
      setQuery(nextQuery);
    }
    activatePageFromHandoff({
      fromPage: "reader",
      toPage: "search",
      subjectPath: activeDocument.path,
      detail: selection?.selected_text.trim()
        ? `query: "${compactChipText(selection.selected_text, 80)}"`
        : `scope: ${activeDocument.name}`,
    });
    if (nextQuery.trim()) {
      void runSearch({ query: nextQuery, scopeMode: "document", scopeSubject: subject, offset: 0, activatePage: false });
    }
  };

  const handoffReaderToAsk = (selection?: ReaderSelection) => {
    if (!activeDocument) return;
    if (!isTextContextDocument(activeDocument)) {
      setError("Ask context is available for Markdown and text files.");
      return;
    }
    const subject = selection
      ? subjectFromSelection(activeDocument, selection, "reader")
      : subjectFromDocument(activeDocument, "reader");
    setCurrentSubject(subject);
    setAiContextMode("reader");
    setAskRemovedPaths([]);
    if (selection?.selected_text.trim()) {
      setAskPromptPrefill({
        key: `${activeDocument.path}:${selection.start_offset}:${selection.end_offset}:${Date.now()}`,
        prompt: askSelectionPrompt(selection),
      });
    }
    activatePageFromHandoff({
      fromPage: "reader",
      toPage: "ask",
      subjectPath: activeDocument.path,
      detail: selection?.selected_text.trim()
        ? `selection: "${compactChipText(selection.selected_text, 80)}"`
        : `file: ${activeDocument.name}`,
    });
  };

  return { handoffReaderToAsk, handoffReaderToSearch };
}
