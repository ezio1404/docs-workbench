import qrcode from "qrcode-generator";
import { useMemo } from "react";

import { QR_ERROR_CORRECTION, QR_QUIET_ZONE, QR_TYPE_AUTO } from "@/features/devices/constants";

/** One SVG path that draws every dark module of the code as a 1×1 square. */
function darkModulesPath(text: string): { path: string; size: number } {
  const code = qrcode(QR_TYPE_AUTO, QR_ERROR_CORRECTION);
  code.addData(text);
  code.make();
  const modules = code.getModuleCount();
  const squares: string[] = [];
  for (let row = 0; row < modules; row += 1) {
    for (let column = 0; column < modules; column += 1) {
      if (code.isDark(row, column)) squares.push(`M${column + QR_QUIET_ZONE} ${row + QR_QUIET_ZONE}h1v1h-1z`);
    }
  }
  return { path: squares.join(""), size: modules + QR_QUIET_ZONE * 2 };
}

/**
 * A QR code for `text`. A code is read most reliably as black on white, so the box
 * stays white in the dark theme too.
 */
export function QrCode({ label, text }: { label: string; text: string }) {
  const { path, size } = useMemo(() => darkModulesPath(text), [text]);
  return (
    <svg
      aria-label={label}
      className="block h-auto w-full rounded-md border bg-white"
      role="img"
      shapeRendering="crispEdges"
      viewBox={`0 0 ${size} ${size}`}
    >
      <rect fill="#ffffff" height={size} width={size} />
      <path d={path} fill="#000000" />
    </svg>
  );
}
