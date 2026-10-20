import {
  BaseBoxShapeUtil,
  createShapePropsMigrationSequence,
  HTMLContainer,
  T,
  type RecordProps,
  type TLShape,
} from "tldraw";

import { readCitation, type BoardCitation } from "@/features/board/citation";

// Custom doc-card shape. Registering the type requires augmenting tldraw's global
// shape-props map (below) — that makes TLShape<"docCard"> a real box shape, so
// BaseBoxShapeUtil can supply geometry from w/h and this only adds the render.
// The source path lives in meta.path (single source: the rail and Open-in-Reader
// read it off any shape) and the rest of the citation in meta.citation (see
// citation.ts); props hold layout only.
declare module "@tldraw/tlschema" {
  interface TLGlobalShapePropsMap {
    docCard: { w: number; h: number };
  }
}

export type DocCardShape = TLShape<"docCard">;

export const DOC_CARD_SIZE = { w: 220, h: 92 } as const;
export const PASSAGE_CARD_SIZE = { w: 260, h: 156 } as const;

// Double-click a card -> open it in the Reader at its heading. Shape utils live
// outside React, so the route listens for this event and does the navigation.
export const OPEN_CITATION_EVENT = "board:open-citation";

const ORIGIN_LABEL: Record<BoardCitation["origin"], string> = {
  reader: "Reader",
  search: "Search",
  ask: "Ask",
  compare: "Compare",
  board: "Board",
};

export class DocCardShapeUtil extends BaseBoxShapeUtil<DocCardShape> {
  static override type = "docCard" as const;
  static override props: RecordProps<DocCardShape> = { w: T.number, h: T.number };
  // Saved boards carry this shape's props version. Any future prop change (e.g.
  // citation fields) must add a step here, or older boards fail to load.
  static override migrations = createShapePropsMigrationSequence({ sequence: [] });

  override canEdit() {
    return false;
  }

  getDefaultProps(): DocCardShape["props"] {
    return { ...DOC_CARD_SIZE };
  }

  override onDoubleClick(shape: DocCardShape) {
    const citation = readCitation(shape);
    if (citation) window.dispatchEvent(new CustomEvent(OPEN_CITATION_EVENT, { detail: citation }));
  }

  component(shape: DocCardShape) {
    const citation = readCitation(shape);
    const path = citation?.path ?? "";
    const name = path.split("/").pop() ?? path;
    const where = citation?.page ? `p. ${citation.page}` : citation?.line && citation.kind === "passage" ? `line ${citation.line}` : null;
    // tldraw 5 only defines --tl-color-* tokens; the old --color-* names resolved
    // to nothing, so cards rendered with no border or background.
    return (
      <HTMLContainer
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: 12,
          width: shape.props.w,
          height: shape.props.h,
          boxSizing: "border-box",
          borderRadius: 10,
          border: "1px solid var(--tl-color-muted-2)",
          background: "var(--tl-color-panel)",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.12)",
          color: "var(--tl-color-text)",
          overflow: "hidden",
          pointerEvents: "all",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{citation?.heading || name}</span>
        <span style={{ fontSize: 11, color: "var(--tl-color-text-3)", wordBreak: "break-all", lineHeight: 1.3 }}>
          {path}
        </span>
        {citation?.quote ? (
          <span
            style={{
              fontSize: 12,
              lineHeight: 1.35,
              fontStyle: "italic",
              borderLeft: "2px solid var(--tl-color-muted-2)",
              paddingLeft: 6,
              display: "-webkit-box",
              WebkitLineClamp: 4,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {citation.quote}
          </span>
        ) : null}
        {citation && citation.origin !== "board" ? (
          <span style={{ marginTop: "auto", fontSize: 10, color: "var(--tl-color-text-3)" }}>
            {ORIGIN_LABEL[citation.origin]}
            {where ? ` · ${where}` : ""}
          </span>
        ) : null}
      </HTMLContainer>
    );
  }

  getIndicatorPath(shape: DocCardShape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 10);
    return path;
  }
}

export const boardShapeUtils = [DocCardShapeUtil];
