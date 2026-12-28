import type { DocAnnotation } from "../src/doc-view";

const KEY = "doc-view-sample.notes.v1";

function readAll(): Record<string, DocAnnotation[]> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {}; // unreadable or blocked storage: start empty, the sample still works
  }
}

export const loadNotes = (path: string) => readAll()[path] ?? [];

/** Returns false when the browser would not store them. */
export function saveNotes(path: string, notes: DocAnnotation[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [path]: notes }));
    return true;
  } catch {
    return false;
  }
}
