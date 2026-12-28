import type { DocAnnotation, DocOutlineItem } from "../src/doc-view";

function row(className: string, label: string, onClick: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function emptyRow(text: string) {
  const item = document.createElement("li");
  item.className = "empty";
  item.textContent = text;
  return item;
}

export function drawOutline(list: HTMLElement, outline: DocOutlineItem[], onOpen: (slug: string) => void) {
  const items = outline.map(({ level, slug, title }) => {
    const item = document.createElement("li");
    item.style.setProperty("--level", String(level - 1));
    item.append(row("outline-row", title, () => onOpen(slug)));
    return item;
  });
  list.replaceChildren(...(items.length ? items : [emptyRow("No headings in this document.")]));
}

type NoteActions = { onOpen: (id: string) => void; onRemove: (id: string) => void };

export function drawNotes(list: HTMLElement, notes: DocAnnotation[], active: string | null, missing: string[], actions: NoteActions) {
  const items = notes.map((note) => {
    const item = document.createElement("li");
    const quote = row("note-quote", note.selected_text, () => actions.onOpen(note.id));
    const isMissing = missing.includes(note.id);
    quote.disabled = isMissing;
    const remove = row("note-remove", "Remove", () => actions.onRemove(note.id));
    remove.setAttribute("aria-label", `Remove highlight: ${note.selected_text.slice(0, 60)}`);
    const comment = document.createElement("p");
    comment.textContent = isMissing ? "This text is no longer in the document." : note.comment || "No comment";
    item.className = "note";
    item.toggleAttribute("data-active", note.id === active);
    item.append(quote, comment, remove);
    return item;
  });
  list.replaceChildren(...(items.length ? items : [emptyRow("Select text in the document to highlight it.")]));
}
