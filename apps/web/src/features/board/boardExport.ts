import { Box, type Editor, type TLShapeId } from "tldraw";

import { exportBoardPdf } from "@/lib/api";
import { type BoardPage } from "@/features/board/pages";

// Board export: pages -> one HTML print document -> vector PDF (server-side
// Chromium, see apps/api/docs_workbench_api/board_pdf.py) or the browser's
// print dialog as the fallback. Every page is an SVG from tldraw's own
// exporter (fonts embedded, custom ink applied), always in light mode: it's
// going to paper. The canvas paper pattern isn't exported (ink on white).
// ponytail: paper pattern in exports skipped; add an SVG <pattern> when asked.

export const mmToPx = (mm: number) => (mm * 96) / 25.4;
// Readability floor for "fit to one page": tldraw's smallest text (size s, 18
// px) must stay >= 6 pt (8 px).
export const MIN_FIT_SCALE = 8 / 18;
export const MANY_PAGES = 50;
const TILE_OVERLAP = mmToPx(5);

/** One printed page: its paper size, and where the drawing sits on it. */
export type ExportPage = {
  name: string;
  pageW: number;
  pageH: number;
  // The drawing's region on the board, printed at `scale` with its top-left at (x, y) on the page.
  bounds: Box;
  ids: TLShapeId[];
  scale: number;
  x: number;
  y: number;
  label?: string;
};

export type WholeBoardOptions = { paperW: number; paperH: number; marginMm: number; mode: "fit" | "tile" };

export function planFramePages(pages: BoardPage[], editor: Editor): ExportPage[] {
  return pages.flatMap((page) => {
    const bounds = editor.getShapePageBounds(page.id);
    return bounds ? [{ name: page.name, pageW: page.w, pageH: page.h, bounds, ids: [page.id], scale: 1, x: 0, y: 0 }] : [];
  });
}

// Top-level shapes, so children export with (and clipped by) their frames.
function topLevelShapes(editor: Editor) {
  return editor
    .getSortedChildIdsForParent(editor.getCurrentPageId())
    .flatMap((id) => {
      const bounds = editor.getShapePageBounds(id);
      return bounds ? [{ id, bounds }] : [];
    });
}

export type WholeBoardPlan = { pages: ExportPage[]; scale: number; cols: number; rows: number; content: Box | null; tooSmall: boolean };

export function planWholeBoard(editor: Editor, options: WholeBoardOptions): WholeBoardPlan {
  const shapes = topLevelShapes(editor);
  const content = Box.Common(shapes.map((shape) => shape.bounds));
  const margin = mmToPx(options.marginMm);
  const areaW = options.paperW - 2 * margin;
  const areaH = options.paperH - 2 * margin;
  if (!shapes.length || areaW <= TILE_OVERLAP * 2 || areaH <= TILE_OVERLAP * 2) {
    return { pages: [], scale: 1, cols: 0, rows: 0, content: shapes.length ? content : null, tooSmall: false };
  }
  const base = { pageW: options.paperW, pageH: options.paperH };

  if (options.mode === "fit") {
    const scale = Math.min(areaW / content.w, areaH / content.h);
    const x = margin + (areaW - content.w * scale) / 2;
    const y = margin + (areaH - content.h * scale) / 2;
    const page = { ...base, name: "Board", bounds: content, ids: shapes.map((shape) => shape.id), scale, x, y };
    return { pages: [page], scale, cols: 1, rows: 1, content, tooSmall: scale < MIN_FIT_SCALE };
  }

  // Tile at 100%: neighbouring pages overlap a little, for trimming and taping.
  const stepX = areaW - TILE_OVERLAP;
  const stepY = areaH - TILE_OVERLAP;
  const cols = Math.max(1, Math.ceil((content.w - TILE_OVERLAP) / stepX));
  const rows = Math.max(1, Math.ceil((content.h - TILE_OVERLAP) / stepY));
  const pages: ExportPage[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const bounds = new Box(content.x + col * stepX, content.y + row * stepY, areaW, areaH);
      const ids = shapes.filter((shape) => shape.bounds.collides(bounds)).map((shape) => shape.id);
      // Blank tiles of a sparse board are skipped; labels keep the grid position.
      if (ids.length) pages.push({ ...base, name: `r${row + 1}c${col + 1}`, bounds, ids, scale: 1, x: margin, y: margin, label: `row ${row + 1}, column ${col + 1}` });
    }
  }
  return { pages, scale: 1, cols, rows, content, tooSmall: false };
}

async function pageSvg(editor: Editor, page: ExportPage) {
  const result = await editor.getSvgString(page.ids, { bounds: page.bounds, scale: page.scale, padding: 0, background: false, darkMode: false });
  return result?.svg ?? "";
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The print document: CSS named pages give every page its own paper size. */
export async function buildExportHtml(editor: Editor, title: string, pages: ExportPage[]) {
  const sizes = [...new Set(pages.map((page) => `${page.pageW}x${page.pageH}`))];
  const pageRules = sizes.map((size, i) => {
    const [w, h] = size.split("x");
    return `@page s${i} { size: ${w}px ${h}px; margin: 0 }`;
  });
  // Every tldraw SVG embeds its fonts (~200 KB of @font-face per SVG). Inline
  // SVG styles apply document-wide, so each distinct block goes in once.
  const styles = new Set<string>();
  const body: string[] = [];
  for (const [i, page] of pages.entries()) {
    const svg = (await pageSvg(editor, page)).replace(/<style>([\s\S]*?)<\/style>/g, (_, css: string) => {
      styles.add(css);
      return "";
    });
    const sizeClass = sizes.indexOf(`${page.pageW}x${page.pageH}`);
    const number = pages.length > 1 ? `${i + 1} / ${pages.length}${page.label ? ` · ${page.label}` : ""}` : "";
    body.push(
      `<section class="page" style="page:s${sizeClass};width:${page.pageW}px;height:${page.pageH}px">` +
        `<div class="art" style="left:${page.x}px;top:${page.y}px">${svg}</div>` +
        (number ? `<div class="num">${escapeHtml(number)}</div>` : "") +
        `</section>`,
    );
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
${pageRules.join("\n")}
html, body { margin: 0; background: #fff; }
.page { position: relative; overflow: hidden; break-after: page; }
.page:last-child { break-after: auto; }
.art { position: absolute; line-height: 0; }
/* tldraw outlines text with background-coloured text-shadows; Chromium prints
   each shadow as another copy of the text, so PDF search/copy saw "PPPPaaaa". */
.art * { text-shadow: none !important; }
.num { position: absolute; right: 12px; bottom: 6px; font: 8pt system-ui, sans-serif; color: #777; }
@media screen { body { background: #888; } .page { background: #fff; margin: 16px auto; } }
</style><style>${[...styles].join("\n")}</style></head><body>${body.join("")}</body></html>`;
}

export function safeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").trim() || "board";
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;left:-9999px";
  frame.srcdoc = html;
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.addEventListener("afterprint", () => frame.remove());
    win.print();
  };
  document.body.append(frame);
}

/** Server PDF; null when the server can't print (no Chromium) so the caller can fall back. */
export async function downloadPdf(html: string, fileName: string) {
  const blob = await exportBoardPdf(html);
  if (!blob) return false;
  downloadBlob(blob, fileName);
  return true;
}

export async function downloadPageImages(editor: Editor, board: string, pages: ExportPage[], format: "svg" | "png") {
  for (const [i, page] of pages.entries()) {
    const number = pages.length > 1 ? `${String(i + 1).padStart(2, "0")} ` : "";
    const fileName = `${safeFileName(board)} - ${number}${safeFileName(page.name)}.${format}`;
    if (format === "svg") {
      downloadBlob(new Blob([await pageSvg(editor, page)], { type: "image/svg+xml" }), fileName);
    } else {
      const image = await editor.toImage(page.ids, { format: "png", bounds: page.bounds, scale: 2 * page.scale, padding: 0, background: true, darkMode: false });
      downloadBlob(image.blob, fileName);
    }
  }
}
