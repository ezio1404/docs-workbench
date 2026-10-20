import {
  BaseBoxShapeUtil,
  createShapePropsMigrationSequence,
  HTMLContainer,
  T,
  type RecordProps,
  type TLShape,
} from "tldraw";

// Custom doc-card shape. Registering the type requires augmenting tldraw's global
// shape-props map (below) — that makes TLShape<"docCard"> a real box shape, so
// BaseBoxShapeUtil can supply geometry from w/h and this only adds the render.
// The source path lives in meta.path (single source: the rail and Open-in-Reader
// read it off any shape); props hold layout only.
declare module "@tldraw/tlschema" {
  interface TLGlobalShapePropsMap {
    docCard: { w: number; h: number };
  }
}

export type DocCardShape = TLShape<"docCard">;

export const DOC_CARD_SIZE = { w: 220, h: 92 } as const;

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

  component(shape: DocCardShape) {
    const path = typeof shape.meta?.path === "string" ? shape.meta.path : "";
    const name = path.split("/").pop() ?? path;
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
        <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{name}</span>
        <span style={{ fontSize: 11, color: "var(--tl-color-text-3)", wordBreak: "break-all", lineHeight: 1.3 }}>
          {path}
        </span>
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
