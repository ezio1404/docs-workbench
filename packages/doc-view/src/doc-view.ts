import "./reset.css";
import "virtual:document.css";

import { applyReaderHighlights, captureSelection, type ReaderSelection } from "@/components/reader/readerMarks";
import type { Annotation, AssetSummary, DocumentSummary, Heading } from "@/lib/api";
import { renderMarkdownWithMetadata } from "@/lib/markdown";
import { handleMarkdownCopyClick, headingKey, slugifyTitle } from "@/lib/markdown/shared";

const FRONTMATTER_RE = /^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const SELECTION_SETTLE_MS = 120;

export type DocInput = {
  /** Path of this document. Relative links resolve from it. */
  path: string;
  /** Raw Markdown. Frontmatter is hidden. */
  content: string;
  /** Paths that exist. Links to anything else show as "missing link". */
  documents?: string[];
  /** Image path to the address the host serves it from. */
  assets?: Record<string, string>;
};

/** Same shape the Docs Workbench API stores; only these four fields are required. */
export type DocAnnotation = Pick<Annotation, "id" | "selected_text" | "start_offset" | "end_offset"> & Partial<Annotation>;
export type DocSelection = ReaderSelection;
export type DocOutlineItem = Pick<Heading, "level" | "title" | "slug">;

export interface DocViewEventMap {
  /** The document or its highlights were drawn. `missing`: annotations whose text is no longer there. */
  docrender: CustomEvent<{ outline: DocOutlineItem[]; missing: string[] }>;
  /** A link to another document was clicked. The host opens it. */
  doclink: CustomEvent<{ path: string; heading: string }>;
  /** An image was clicked. Opens in a new tab unless the host calls `preventDefault()`. */
  docimage: CustomEvent<{ src: string; path: string; alt: string }>;
  /** Text was selected, or the selection was cleared (`null`). Add an id to make it an annotation. */
  docselect: CustomEvent<DocSelection | null>;
  /** A highlight was clicked, or Enter was pressed on it. */
  docmark: CustomEvent<{ id: string }>;
}

/**
 * `<doc-view>`: shows one Markdown document. It needs no server and no framework, and it never saves anything.
 * Light DOM on purpose: text selection does not work reliably across a shadow root.
 */
export class DocViewElement extends HTMLElement {
  #doc: DocInput | null = null;
  #annotations: DocAnnotation[] = [];
  #activeMark: string | null = null;
  #article = document.createElement("article");
  #headings: Heading[] = [];
  #documentChanged = false;
  #drawn: string | null = null;
  #scheduled = false;
  #hasSelection = false;
  #selectionTimer = 0;

  get doc() {
    return this.#doc;
  }
  set doc(value: DocInput | null) {
    this.#doc = value;
    this.#documentChanged = true;
    this.#schedule();
  }

  get annotations() {
    return this.#annotations;
  }
  set annotations(value: DocAnnotation[]) {
    this.#annotations = value ?? [];
    this.#schedule();
  }

  /** Id of the annotation to emphasise. */
  get activeMark() {
    return this.#activeMark;
  }
  set activeMark(value: string | null) {
    this.#activeMark = value ?? null;
    this.#schedule();
  }

  /** `light` (default) or `dark`. Mirrors the `theme` attribute. */
  get theme() {
    return this.getAttribute("theme") === "dark" ? "dark" : "light";
  }
  set theme(value: "light" | "dark") {
    this.setAttribute("theme", value);
  }

  connectedCallback() {
    this.#article.className = "markdown-body";
    if (!this.contains(this.#article)) this.replaceChildren(this.#article);
    this.#adoptEarlyProperties();
    this.addEventListener("click", this.#onClick);
    this.addEventListener("keydown", this.#onKeydown);
    document.addEventListener("selectionchange", this.#onSelectionChange);
    this.#schedule();
  }

  disconnectedCallback() {
    this.removeEventListener("click", this.#onClick);
    this.removeEventListener("keydown", this.#onKeydown);
    document.removeEventListener("selectionchange", this.#onSelectionChange);
    window.clearTimeout(this.#selectionTimer);
  }

  /** Scroll to a heading by its slug. Returns false when the document has no such heading. */
  scrollToHeading(slug: string) {
    const heading = this.#headings.find((item) => item.slug === slug);
    return heading ? this.#scrollTo(`[data-heading-key="${headingKey(heading)}"]`) : false;
  }

  /** Scroll to an annotation. Returns false when its text is not in the document. */
  scrollToMark(id: string) {
    return this.#scrollTo(`[data-annotation-id="${CSS.escape(id)}"]`);
  }

  #scrollTo(selector: string) {
    const target = this.#article.querySelector(selector);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    return target !== null;
  }

  /** A page may set `el.doc` before this file has loaded; that plain property would hide the setter. */
  #adoptEarlyProperties() {
    for (const name of ["doc", "annotations", "activeMark", "theme"] as const) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name];
      delete (this as Partial<DocViewElement>)[name];
      Object.assign(this, { [name]: value });
    }
  }

  /** Draw once per turn, before paint, however many properties the host set. */
  #schedule() {
    if (this.#scheduled || !this.isConnected) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      if (this.#documentChanged) this.#drawDocument();
      const missing = this.#drawHighlights();
      const outline = this.#headings.map(({ level, title, slug }) => ({ level, title, slug }));
      this.#emit("docrender", { outline, missing });
    });
  }

  #drawDocument() {
    this.#documentChanged = false;
    const html = this.#doc ? renderDocument(this.#doc) : "";
    // Frameworks often hand over the same document again. Redrawing it would lose the reader's selection.
    const drawn = `${html}${JSON.stringify([this.#doc?.path, this.#doc?.assets])}`;
    if (drawn === this.#drawn) return;
    this.#drawn = drawn;
    const template = document.createElement("template"); // inert: nothing loads until it is in the page
    template.innerHTML = html;
    for (const [path, src] of Object.entries(this.#doc?.assets ?? {})) {
      for (const holder of template.content.querySelectorAll<HTMLElement>(`[data-image-path="${CSS.escape(path)}"]`)) {
        holder.dataset.imageSrc = src;
        holder.querySelector("img")?.setAttribute("src", src);
      }
    }
    // Headings come from the drawn page, so they always match it. `line` is only their order here.
    this.#headings = Array.from(template.content.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"), (element, index) => {
      const title = element.textContent?.trim() ?? "";
      const heading = { level: Number(element.tagName[1]), line: index + 1, slug: slugifyTitle(title), title };
      element.dataset.headingKey = headingKey(heading);
      return heading;
    });
    if (this.#doc && !template.content.textContent?.trim() && !template.content.querySelector("img")) {
      template.innerHTML = '<p class="doc-view-empty">This document is empty.</p>';
    }
    this.#article.replaceChildren(template.content);
  }

  #drawHighlights() {
    const marks = this.#annotations.map((annotation) => ({
      comment: "",
      created_at: "",
      document_version: "",
      path: this.#doc?.path ?? "",
      prefix: "",
      resolved: false,
      stale: false,
      suffix: "",
      updated_at: "",
      ...annotation,
    }));
    const painted = applyReaderHighlights(this.#article, marks, [], this.#activeMark, null);
    return marks.filter((mark) => !painted.has(mark.id)).map((mark) => mark.id);
  }

  #emit<K extends keyof DocViewEventMap>(type: K, detail: DocViewEventMap[K]["detail"]) {
    return this.dispatchEvent(new CustomEvent(type, { bubbles: true, cancelable: true, detail }));
  }

  #onClick = (event: MouseEvent) => {
    if (handleMarkdownCopyClick(event)) return;
    const target = event.target instanceof Element ? event.target : null;
    const image = target?.closest<HTMLElement>("[data-image-src]");
    if (image) {
      event.preventDefault();
      const { imageSrc: src = "", imagePath: path = src, imageAlt: alt = "" } = image.dataset;
      if (this.#emit("docimage", { alt, path, src })) window.open(src, "_blank", "noopener");
      return;
    }
    const link = target?.closest<HTMLElement>("[data-doc-path]");
    if (link) {
      event.preventDefault();
      const { docPath: path = "", headingSlug: heading = "" } = link.dataset;
      if (path === this.#doc?.path && heading) this.scrollToHeading(heading);
      else this.#emit("doclink", { heading, path });
      return;
    }
    const mark = target?.closest<HTMLElement>("[data-annotation-id]");
    if (mark && window.getSelection()?.isCollapsed !== false) this.#emit("docmark", { id: mark.dataset.annotationId ?? "" });
  };

  #onKeydown = (event: KeyboardEvent) => {
    const id = event.target instanceof HTMLElement ? event.target.dataset.annotationId : undefined;
    if (event.key === "Enter" && id) this.#emit("docmark", { id });
  };

  #onSelectionChange = () => {
    window.clearTimeout(this.#selectionTimer);
    this.#selectionTimer = window.setTimeout(() => {
      // Moving to a comment box also changes the selection. Only this document may clear it.
      const anchor = window.getSelection()?.anchorNode;
      if (!anchor || !this.#article.contains(anchor)) return;
      const selection = captureSelection(this.#article, this.#headings);
      if (!selection && !this.#hasSelection) return;
      this.#hasSelection = selection !== null;
      this.#emit("docselect", selection);
    }, SELECTION_SETTLE_MS);
  };
}

function renderDocument({ assets = {}, content, documents = [], path }: DocInput) {
  const byPath = <T>(paths: string[]) => Object.fromEntries(paths.map((item) => [item, { path: item } as T]));
  return renderMarkdownWithMetadata(content.replace(FRONTMATTER_RE, ""), true, [], {
    assetsByPath: byPath<AssetSummary>(Object.keys(assets)),
    currentPath: path,
    documentsByPath: byPath<DocumentSummary>([path, ...documents]),
    // The renderer's cache key covers `vaultId` but not the two lists, so the lists go in here.
    vaultId: JSON.stringify([documents, Object.keys(assets)]),
  }).html;
}

declare global {
  interface HTMLElementTagNameMap {
    "doc-view": DocViewElement;
  }
}

if (!customElements.get("doc-view")) customElements.define("doc-view", DocViewElement);
