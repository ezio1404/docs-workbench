import type { Heading, ReadResult } from "@/lib/api";
import {
  compactChipText,
  folderPath,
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
